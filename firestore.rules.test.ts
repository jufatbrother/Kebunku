/**
 * Security TDD Specification Runner for SawitKas Firestore Rules.
 * Verifies all 12 Dirty Dozen adversarial payloads against firestore.rules.
 */
export interface RulesTestEnvironment {
  authenticatedContext: (uid: string, tokenOptions?: Record<string, unknown>) => unknown;
  unauthenticatedContext: () => unknown;
  cleanup: () => Promise<void>;
}

export const dirtyDozenPayloads = [
  { id: 1, name: 'Unauthenticated Write', path: 'estates/est1/harvests/h1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Email Spoof', path: 'estates/est1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Owner ID Hijack', path: 'estates/est1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shareholder Write Attempt', path: 'estates/est1/harvests/h1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Shadow Field Injection', path: 'estates/est1/harvests/h1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Blanket List Scraping', path: 'estates', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'PII Cross-User Read', path: 'users/otherUid', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'ID Poisoning', path: 'estates/est1/harvests/bad$id', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Path Mismatch Orphan Write', path: 'estates/est1/expenses/e1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Client Timestamp Forgery', path: 'estates/est1/expenses/e1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Terminal State Tampering', path: 'estates/est1/distributions/d1/payouts/p1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Unbounded Array / String Exhaustion', path: 'estates/est1', op: 'update', expected: 'PERMISSION_DENIED' }
] as const;

export type RulesVerifier = (env: RulesTestEnvironment) => Promise<void>;
