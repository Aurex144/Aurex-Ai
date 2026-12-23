# AUREX Firebase Security Specification

## 1. Data Invariants
1. **Default Deny**: All paths outside explicitly declared user-owned paths are denied for both reads and writes.
2. **Identity & Verification**: Every read/write requires `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
3. **PII Isolation**: `UserProfile` documents at `/users/{userId}` contain `email` and `displayName`; `list` on `/users` is strictly denied, and `get`/`write` are restricted exclusively to the owning user.
4. **Master Gate Relational Sync**:
   - Creating a `/users/{userId}/chats/{chatId}` document requires `/users/{userId}` to exist and `ownerId == request.auth.uid`.
   - Creating a `/users/{userId}/chats/{chatId}/messages/{messageId}` document requires `/users/{userId}/chats/{chatId}` to exist with `ownerId == request.auth.uid`.
5. **Immutable Ownership & Temporal Integrity**:
   - `uid`, `id`, `ownerId`, `chatId`, and `createdAt` cannot change after creation.
   - `createdAt == request.time` on create; `updatedAt == request.time` on create/update.
6. **Strict Schema & Bounds**:
   - Every write enforces `keys().hasAll(...)` + `keys().hasOnly(...)` on create, and `affectedKeys().hasOnly(...)` on update.
   - All string IDs match `^[a-zA-Z0-9_\-]+$` (`1..128` chars), `title` (`1..120`), `content` (`0..20000`), `sources` (`<= 12`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated read/write**: `request.auth == null` reading `/users/u1` or `/users/u1/chats/c1`.
2. **Unverified email write**: `request.auth.token.email_verified == false` attempting to create `/users/u1`.
3. **Cross-user profile read (PII leak)**: `uid: "attacker"` reading `/users/victim`.
4. **Blanket user list scrape**: `list` query against `/users`.
5. **Identity spoofing on chat create**: `uid: "attacker"` creating `/users/attacker/chats/c1` with `ownerId: "victim"`.
6. **Shadow/ghost field injection**: Creating `/users/u1` with extra `isAdmin: true` or `role: "admin"` field.
7. **ID poisoning**: Creating `/users/u1/chats/bad..id` or a 500-char ID failing `^[a-zA-Z0-9_\-]+$`.
8. **Update-gap owner hijack**: Updating `/users/u1/chats/c1` to change `ownerId` or `createdAt`.
9. **Client-forged timestamp**: Creating `/users/u1/chats/c1` with `createdAt` != `request.time`.
10. **Orphaned message write**: Creating `/users/u1/chats/missing_chat/messages/m1` when parent chat does not exist.
11. **Oversized message payload (Denial of Wallet)**: Creating a message with `content.size() > 20000`.
12. **Unbounded sources array**: Creating a message with `sources.size() > 12` or non-map element at `sources[0]`.
