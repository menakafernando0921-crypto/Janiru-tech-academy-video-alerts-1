# Security Specification: Janiru tech academy - Video Alerts

## 1. Data Invariants
1. **Admin-Only Publishing & Scheduling**: Only verified administrators (`ishaanmadushanka@gmail.com`, `menakafernando0921@gmail.com`, UIDs listed in `/admins/{uid}`, or emails in `/authorizedAdmins/{emailKey}`) may create, edit, schedule, or delete `/messages/{messageId}` documents or initialize `/channels/{channelId}` settings.
2. **Scheduled Broadcast Isolation**: Unpublished scheduled posts (`published == false`) must never be readable (`get` or `list`) by non-admin subscribers or unauthenticated visitors.
3. **Reaction & Follow Atomicity**: A signed-in, email-verified user may increment or decrement `likesCount`, `heartsCount`, or `followerCount` by exactly `1` if and only if they atomically create or delete their corresponding deterministic `/reactions/{uid}_{type}` or `/followers/{uid}` record in the same write batch.
4. **Immutable Authorship & Server Timestamps**: `authorId`, `createdAt`, and `updatedAt` are bound to `request.auth.uid` and `request.time`; clients cannot forge timestamps or authorship.
5. **PII Isolation**: `/admins/{userId}` and `/authorizedAdmins/{emailKey}` containing admin email addresses are strictly restricted to admins (and the matching user's own lookup); public collections (`channels`, `messages`, `followers`, `reactions`) contain zero emails or phone numbers.
6. **Private Admin Team Chat Isolation**: `/adminChats/{chatId}` is strictly readable and writable only by verified admins (`isAdmin()`), preserving authorship (`authorUid == request.auth.uid`) and server timestamps (`request.time`).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated Message Creation**: Unauthenticated client posts to `/messages/msg1` -> `PERMISSION_DENIED`.
2. **Non-Admin Message Creation**: Signed-in subscriber (non-admin) posts to `/messages/msg2` -> `PERMISSION_DENIED`.
3. **Scheduled Draft Scrape**: Subscriber queries `/messages` without `where('published', '==', true)` or tries `get` on a `published: false` message -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Admin or user includes `extraField: true` or `isAdmin: true` on `/messages`, `/adminChats`, or `/followers` -> `PERMISSION_DENIED` via `hasOnly()`.
5. **Unverified Email Spoof**: Signed-in account with `email_verified: false` attempts admin, `/adminChats`, or reaction write -> `PERMISSION_DENIED`.
6. **Reaction Count Inflation**: Signed-in subscriber updates `/messages/msg1` with `likesCount: 999` without creating a reaction doc -> `PERMISSION_DENIED` via `existsAfter()` & `+1` check.
7. **Orphaned Reaction**: User creates `/messages/msg1/reactions/{uid}_likes` without updating `likesCount` on `/messages/msg1` -> `PERMISSION_DENIED` via `getAfter()`.
8. **Duplicate Reaction**: User attempts to create a second reaction document with an arbitrary ID `custom_id` -> `PERMISSION_DENIED` via deterministic ID check `reactionId == request.auth.uid + '_' + incoming().type`.
9. **Follower Count Tampering**: User increments `/channels/janiru-tech-academy` `followerCount` by `+5` -> `PERMISSION_DENIED`.
10. **Path ID Poisoning**: Request uses a 200-char or invalid-char document ID like `../../evil` -> `PERMISSION_DENIED` via `isValidId()`.
11. **Timestamp Forgery**: Client sends backdated `createdAt` or `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
12. **PII & Admin Chat Scraping**: Non-admin authenticated user attempts `list` or `get` on `/admins`, `/authorizedAdmins`, or `/adminChats` -> `PERMISSION_DENIED`.
13. **Self-Promotion to Admin**: Non-admin user attempts `create` on `/authorizedAdmins/{theirEmailKey}` -> `PERMISSION_DENIED`.

