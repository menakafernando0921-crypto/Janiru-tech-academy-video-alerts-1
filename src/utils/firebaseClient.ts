import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AdminChatMessage } from '../types';

export const PRIMARY_ADMIN_EMAIL = 'ishaanmadushanka@gmail.com';
export const OWNER_ADMIN_EMAILS: readonly string[] = [
  'ishaanmadushanka@gmail.com',
  'menakafernando0921@gmail.com',
];

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const firebaseDb =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);

export const firebaseAuth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(firebaseDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function emailToAdminDocId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

export async function signInWithGoogleForAdminSync(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(firebaseAuth, provider);
  return cred.user;
}

export async function signOutFirebaseAdmin(): Promise<void> {
  await signOut(firebaseAuth);
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const msg = error instanceof Error ? error.message : String(error ?? '');

  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return 'Google sign-in window was closed before completing.';
  }
  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return 'Browser blocked the Google sign-in popup. Allow popups in your browser settings and try again.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    return 'This app domain is not authorized for Google Sign-In in Firebase Console yet.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google. Check your internet connection and retry.';
  }
  return 'Could not complete Google sign-in for cloud sync. Please try again.';
}

export async function checkAdminCloudAccess(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified || !user.email) {
    return false;
  }
  const normalizedEmail = user.email.trim().toLowerCase();
  if (OWNER_ADMIN_EMAILS.includes(normalizedEmail)) {
    return true;
  }

  const adminPath = `admins/${user.uid}`;
  try {
    const adminSnap = await getDoc(doc(firebaseDb, 'admins', user.uid));
    if (adminSnap.exists()) return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, adminPath);
  }

  const emailKey = emailToAdminDocId(normalizedEmail);
  if (!emailKey) return false;

  const authEmailPath = `authorizedAdmins/${emailKey}`;
  try {
    const emailSnap = await getDoc(doc(firebaseDb, 'authorizedAdmins', emailKey));
    return emailSnap.exists() && emailSnap.data()?.email === normalizedEmail;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, authEmailPath);
  }
}

export interface AuthorizedAdminEntry {
  id: string;
  email: string;
  addedBy: string;
}

export function subscribeAuthorizedAdmins(
  onUpdate: (entries: AuthorizedAdminEntry[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = 'authorizedAdmins';
  const q = query(collection(firebaseDb, path), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AuthorizedAdminEntry[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (typeof data.email === 'string' && data.email) {
          items.push({
            id: docSnap.id,
            email: data.email,
            addedBy: typeof data.addedBy === 'string' ? data.addedBy : '',
          });
        }
      });
      items.sort((a, b) => a.email.localeCompare(b.email));
      onUpdate(items);
    },
    (error) => {
      const info = buildFirestoreErrorInfo(error, OperationType.LIST, path);
      console.error('Firestore Error: ', JSON.stringify(info));
      onError(error);
    }
  );
}

export async function addAuthorizedAdminEmail(
  rawEmail: string,
  addedByUid: string
): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  const key = emailToAdminDocId(email);
  if (!email || !key || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Please enter a valid Gmail address.');
  }
  const path = `authorizedAdmins/${key}`;
  try {
    await setDoc(doc(firebaseDb, 'authorizedAdmins', key), {
      email,
      addedBy: addedByUid,
      role: 'admin',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAuthorizedAdminEmail(emailKey: string): Promise<void> {
  const path = `authorizedAdmins/${emailKey}`;
  try {
    await deleteDoc(doc(firebaseDb, 'authorizedAdmins', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function clampText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

function sanitizeVideoUrlForCloud(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (trimmed.startsWith('/api/media/video/') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return '';
}

function sanitizeAudioUrlForCloud(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (trimmed.length > 700000) return '';
  if (trimmed.startsWith('/api/media/audio/') || trimmed.startsWith('data:audio/')) {
    return trimmed;
  }
  return '';
}

export function subscribeAdminChatCloud(
  onUpdate: (messages: AdminChatMessage[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = 'adminChats';
  const q = query(collection(firebaseDb, path), orderBy('publishAt', 'asc'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdminChatMessage[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const publishAt = typeof d.publishAt === 'number' ? d.publishAt : Date.now();
        const pinnedAt = typeof d.pinnedAt === 'number' && d.pinnedAt > 0 ? d.pinnedAt : undefined;
        items.push({
          id: docSnap.id,
          senderName: typeof d.senderName === 'string' && d.senderName.trim() ? d.senderName : 'Admin',
          text: typeof d.text === 'string' ? d.text : '',
          imageData: typeof d.imageData === 'string' ? d.imageData : '',
          videoUrl: typeof d.videoUrl === 'string' && d.videoUrl ? d.videoUrl : undefined,
          audioUrl: typeof d.audioUrl === 'string' && d.audioUrl ? d.audioUrl : undefined,
          audioDurationSec:
            typeof d.audioDurationSec === 'number' && d.audioDurationSec > 0
              ? d.audioDurationSec
              : undefined,
          published: typeof d.published === 'boolean' ? d.published : true,
          publishAt,
          createdAt: publishAt,
          pinned: Boolean(d.pinned),
          pinnedAt,
        });
      });
      onUpdate(items);
    },
    (error) => {
      const info = buildFirestoreErrorInfo(error, OperationType.LIST, path);
      console.error('Firestore Error: ', JSON.stringify(info));
      onError(error);
    }
  );
}

export async function createAdminChatCloudMessage(
  msg: AdminChatMessage,
  user: User
): Promise<void> {
  if (!user.email) return;
  const path = `adminChats/${msg.id}`;
  const docRef = doc(firebaseDb, 'adminChats', msg.id);
  const payload = {
    authorUid: user.uid,
    authorEmail: user.email.trim().toLowerCase(),
    senderName: clampText(msg.senderName || 'Admin', 40) || 'Admin',
    text: clampText(msg.text || '', 1000),
    imageData: (msg.imageData || '').slice(0, 700000),
    videoUrl: sanitizeVideoUrlForCloud(msg.videoUrl),
    audioUrl: sanitizeAudioUrlForCloud(msg.audioUrl),
    audioDurationSec:
      typeof msg.audioDurationSec === 'number' && Number.isFinite(msg.audioDurationSec)
        ? Math.min(120, Math.max(0, Math.round(msg.audioDurationSec)))
        : 0,
    published: Boolean(msg.published),
    publishAt: Number(msg.publishAt) || Date.now(),
    pinned: Boolean(msg.pinned),
    pinnedAt: typeof msg.pinnedAt === 'number' && msg.pinnedAt > 0 ? msg.pinnedAt : 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) return;
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminChatCloudPin(
  chatId: string,
  pinned: boolean,
  pinnedAt?: number
): Promise<void> {
  const path = `adminChats/${chatId}`;
  try {
    await updateDoc(doc(firebaseDb, 'adminChats', chatId), {
      pinned,
      pinnedAt: pinned ? pinnedAt || Date.now() : 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function promoteAdminChatCloudMessage(
  chatId: string,
  publishAt: number
): Promise<void> {
  const path = `adminChats/${chatId}`;
  try {
    await updateDoc(doc(firebaseDb, 'adminChats', chatId), {
      published: true,
      publishAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminChatCloudMessage(chatId: string): Promise<void> {
  const path = `adminChats/${chatId}`;
  try {
    await deleteDoc(doc(firebaseDb, 'adminChats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
