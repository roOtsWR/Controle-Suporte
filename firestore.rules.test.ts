// Security rules verification cases (aligned with security_spec.md).
// Used to verify the Dirty Dozen payloads against firestore.rules constraints.

export const MASTER_ADMIN_EMAILS = [
  'wilton.rocha@gruposaltaedu.com',
  'wiltond187@gmail.com',
] as const;

export const DIRTY_DOZEN_EXPECTATIONS = [
  { id: 1, case: 'Unauthenticated read on /entradas', expected: 'PERMISSION_DENIED' },
  { id: 2, case: 'Unverified Google account accessing /entradas', expected: 'PERMISSION_DENIED' },
  { id: 3, case: 'Blocked collaborator reading or writing /entradas', expected: 'PERMISSION_DENIED' },
  { id: 4, case: 'Shadow update adding ghost field on /entradas', expected: 'PERMISSION_DENIED' },
  { id: 5, case: 'Invalid document ID exceeding 128 chars or bad chars', expected: 'PERMISSION_DENIED' },
  { id: 6, case: 'Oversized string payload > maxLength', expected: 'PERMISSION_DENIED' },
  { id: 7, case: 'Forged ownerUid on create', expected: 'PERMISSION_DENIED' },
  { id: 8, case: 'Mutating immutable createdAt or ownerUid on update', expected: 'PERMISSION_DENIED' },
  { id: 9, case: 'Missing required fields on /devolucoes create', expected: 'PERMISSION_DENIED' },
  { id: 10, case: 'Invalid enum value on /assistencias', expected: 'PERMISSION_DENIED' },
  { id: 11, case: 'Unbounded array on /protocolosEnvio or /historico', expected: 'PERMISSION_DENIED' },
  { id: 12, case: 'Privilege escalation on /collaborators or /blockedUsers', expected: 'PERMISSION_DENIED' },
] as const;
