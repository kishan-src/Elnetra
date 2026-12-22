# Maison Vell Security Specification

## 1. Data Invariants
- Every document under `/users/{userId}` and its subcollections (`saved`, `cart`, `creations`, `messages`) belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
- Document IDs must satisfy `^[a-zA-Z0-9_\\-]+$` and `<= 128` characters.
- No shadow/unexpected fields are allowed on document creation (`hasAll` + `hasOnly`).
- Updates strictly allowlist mutable keys (`affectedKeys().hasOnly(...)`) and enforce immutability on `ownerId`, `itemIndex`, and `createdAt`.
- All timestamps (`createdAt`, `updatedAt`) must equal `request.time`.
- PII (`email`) in `/users/{userId}` is strictly owner-only (`get` only; `list` denied).
- All `list` queries on subcollections explicitly check `resource.data.ownerId == request.auth.uid` and `isOwner(userId)`.
- Numeric bounds: `itemIndex` in `[0, 11]`, `lookNumber` in `[15, 20]`, `quantity` in `[1, 50]`.

## 2. The "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. User B reading User A's profile `/users/userA` (PII blanket test).
3. User A creating `/users/userA` with unverified email (`email_verified: false`).
4. User A listing `/users` collection.
5. User A creating `/users/userA/saved/item-0` with `ownerId: "userB"` (identity spoofing).
6. User A creating `/users/userA/saved/item-0` with extra ghost field `isAdmin: true` (shadow field).
7. User A creating `/users/userA/saved/item-0` with `itemIndex: 99` (out-of-bounds integer).
8. User A creating `/users/userA/cart/item-0` with `quantity: 500` (value poisoning).
9. User A updating `/users/userA/cart/item-0` changing `ownerId` or `createdAt` (immortal field tampering).
10. User A updating `/users/userA/cart/item-0` with client-forged `updatedAt` timestamp != `request.time`.
11. User A creating `/users/userA/creations/<200-char-invalid-id>` (path variable ID poisoning).
12. User A creating `/users/userA/messages/m1` with `role: "system"` or a 10,000-character `text` field.
