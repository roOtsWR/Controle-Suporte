# Security Specification — Controle Suporte Técnico - Antares

## 1. Data Invariants
1. **Verified Google Collaborators + Master Blocklist**: Any verified Google account (`request.auth != null && request.auth.token.email_verified == true`) that is NOT present in `/blockedUsers/{request.auth.uid}` can read and collaborate on shared operational collections (`entradas`, `devolucoes`, `saidas`, `protocolosEnvio`, `assistencias`, `orcamentos`, `historico`). Master admins (`wilton.rocha@gruposaltaedu.com`, `wiltond187@gmail.com`) always retain access and control `/blockedUsers`.
2. **Strict Schema & Size Bounds**: Every collection enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, exact field types, and bounded string/array lengths (including `items` <= 100 on `protocolosEnvio` and `changes` <= 25 on `historico`).
3. **Path Variable Hardening**: Every document ID matches `^[a-zA-Z0-9_-]+$` and is at most 128 characters.
4. **Identity Integrity & Immutability**: `ownerUid` must equal `request.auth.uid` on create and remain immutable on update; `createdAt` remains immutable on update.
5. **Audit Log Integrity**: Entries in `/historico/{historyId}` are append-only (`allow update: if false;`) and only Master admins may delete audit log records.
6. **Privilege Escalation & PII Protection**: `/collaborators/{userId}` stores only `displayName` and `role` (no email or password hashes). Non-Master users cannot assign themselves `role: 'master'` and cannot write to `/blockedUsers`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/entradas` (`request.auth == null`).
2. Authenticated user with `email_verified: false` reading or writing `/entradas`.
3. Blocked collaborator (UID present in `/blockedUsers/{uid}`) reading or writing `/entradas`.
4. Shadow update adding ghost key `{ isVerified: true }` on `/entradas/{id}`.
5. Path ID poisoning on `/entradas/../../admin` or 200-char ID string.
6. Value poisoning: 50KB `descricao` string exceeding `maxLength: 1000`.
7. Forged `ownerUid` (`ownerUid: "someone_else"`) on `/entradas` create.
8. Mutating immutable `createdAt` or `ownerUid` on `/entradas` update.
9. Missing required fields (`ano`, `patrimonio`) on `/devolucoes` create.
10. Invalid enum value `situacaoServico: "Hacked"` on `/assistencias` create.
11. Unbounded `items` array (> 100) on `/protocolosEnvio` or `changes` array (> 25) on `/historico`.
12. Non-Master collaborator assigning `role: "master"` in `/collaborators/{uid}` or deleting `/blockedUsers/{uid}`.
