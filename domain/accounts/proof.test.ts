import { describe, expect, it } from 'vitest';
import { mintRenterProof, PROOF_SECONDS } from './proof';

// The contract with the Command Center (supabase/functions/_shared/renterProof.ts tests the same vector).
const SECRET = 'exotiq-renter-proof-test-vector-secret-0001';
const VECTOR = 'v1.eyJlIjoicmVudGVyQGV4YW1wbGUuY29tIiwieCI6MTc5NzAwMDAwMH0.smjqiRloaY1QTjsXXqcMmFZ6Hu59K-4WxNsQwt7Wecg';

describe('renter address proof', () => {
  it('matches the vector the backend checks', () => {
    expect(mintRenterProof(' Renter@Example.com ', 1797000000, SECRET)).toBe(VECTOR);
  });

  it('stays inside the 15 minutes the backend accepts', () => {
    expect(PROOF_SECONDS).toBeLessThanOrEqual(15 * 60);
  });
});
