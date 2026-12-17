# Security Specification — Controle Suporte Técnico - Antares

## 1. Data Invariants
1. **Exclusive Email Allowlist**: Only verified Google Accounts (`request.auth.token.email_verified == true`) with email `wilton.rocha@gruposaltaedu.com` or `wiltond187@gmail.com` may read or write any document.
2. **Strict Schema & Size Bounds**: Every collection enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, exact field types, and bounded string/array lengths.
3. **Path Variable Hardening**: Every document ID matches `^[a-zA-Z0-9_-]+$` and is at most 128 characters.
4. **Identity Integrity & Immutability**: `ownerUid` must equal `request.auth.uid` on create and remain immutable on update; `createdAt` remains immutable on update.
5. **Audit Log Integrity**: Entries in `/historico/{historyId}` are append-only (no updates allowed).
6. **Master Account Protection**: `/appUsers/master-admin` cannot be deleted or blocked.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/entradas` (`request.auth == null`).
2. Authenticated user with non-allowlisted email (`attacker@gmail.com`) reading `/entradas`.
3. Authenticated allowlisted email with `email_verified: false` attempting write on `/entradas`.
4. Shadow update adding ghost key `{ isVerified: true }` on `/entradas/{id}`.
5. Path ID poisoning on `/entradas/../../admin` or 200-char ID string.
6. Value poisoning: 50KB `descricao` string exceeding `maxLength: 1000`.
7. Forged `ownerUid` (`ownerUid: "someone_else"`) on `/entradas` create.
8. Mutating immutable `createdAt` or `ownerUid` on `/entradas` update.
9. Missing required fields (`ano`, `patrimonio`) on `/entradas` create.
10. Invalid enum value `situacaoServico: "Hacked"` on `/assistencias` create.
11. Unbounded `changes` array (> 25 items) on `/historico` create.
12. Deleting protected Master account `/appUsers/master-admin`.
