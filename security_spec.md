# Security Specification — SawitKas (Pembukuan Panen & Bagi Hasil Sawit)

## 1. Data Invariants
1. **Strict Ownership & Verified Email**: All mutations on `/estates/{estateId}` and its subcollections (`harvests`, `expenses`, `shareholders`, `distributions`, `payouts`) are permitted ONLY to the verified estate owner (`ownerId == request.auth.uid && request.auth.token.email_verified == true`).
2. **Transparent Read-Only Shareholder Access**: Verified shareholders whose email appears in the parent estate's `memberEmails` array (capped at 20) can read (`get`, `list`) the estate and its financial subcollections for full audit transparency, but CANNOT create, update, or delete any ledger records.
3. **PII Isolation**: `/users/{userId}` contains private user metadata and is strictly isolated to `request.auth.uid == userId`. Non-members cannot read any `/estates/{estateId}` or `/estates/{estateId}/shareholders/{shareholderId}` documents.
4. **Master Gate & Path Consistency**: Every subcollection document must match the parent `{estateId}` (and `{distributionId}` for `payouts`), and the parent `/estates/{estateId}` document must exist.
5. **Temporal Integrity & Immortal Fields**: `createdAt` must equal `request.time` on creation and remain immutable on updates; `updatedAt` must equal `request.time` on updates; `ownerId`, `createdBy`, and `estateId` are immutable after creation.
6. **Terminal State Locking**: Once a `payout` reaches `status == 'paid'` or a `distribution` reaches `status == 'settled'`, no subsequent client updates are allowed (immutable audit trail).
7. **Strict Key & Bounds Validation**: Every write passes `isValid[Entity]()` checking exact allowed keys (`hasAll` / `hasOnly`), types, numeric bounds (`> 0` or `>= 0`), regex patterns on IDs/dates, and `.size()` limits on all strings and lists.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating a harvest record with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Creating an estate when `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Owner ID Hijack**: Creating an estate with `ownerId != request.auth.uid` -> `PERMISSION_DENIED`.
4. **Cross-Estate Subcollection Injection**: Shareholder (non-owner) attempting to create or edit a `/harvests/{id}` document in an estate they only view -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Creating/updating a harvest with an extra undeclared key `{ "isAuditedBySystem": true }` -> `PERMISSION_DENIED`.
6. **Blanket List Scraping**: Non-member authenticated user running `list` on `/estates` without owning or being in `memberEmails` -> `PERMISSION_DENIED`.
7. **PII Cross-User Read**: Authenticated user A reading `/users/{userB}` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating a harvest with a 200-char or symbol-injected `harvestId` failing `isValidId()` -> `PERMISSION_DENIED`.
9. **Path Mismatch / Orphan Write**: Creating `/estates/estateA/expenses/exp1` with `data.estateId == 'estateB'` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Creating a record with backdated `createdAt != request.time` -> `PERMISSION_DENIED`.
11. **Terminal State Tampering**: Updating a `payout` whose existing `status == 'paid'` to change `amount` or revert `status` to `'pending'` -> `PERMISSION_DENIED`.
12. **Unbounded Array / String Exhaustion**: Updating `memberEmails` with >20 items or passing a 5,000-char `notes` string -> `PERMISSION_DENIED`.

## 3. Verification Runner
See `/firestore.rules.test.ts` for automated assertion coverage against these 12 adversarial payloads.
