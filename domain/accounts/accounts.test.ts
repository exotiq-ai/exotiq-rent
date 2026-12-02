import { describe, expect, it } from 'vitest';
import { codeMatches, demoCode, demoCodeValid, hashCode, looksLikeCode, looksLikeEmail, newCode } from './codes';
import { demoSessionValue, readDemoSession } from './session';

describe('renter account codes', () => {
  it('makes six-digit codes', () => {
    for (let i = 0; i < 50; i += 1) expect(newCode()).toMatch(/^\d{6}$/);
  });

  it('binds a code to its address and secret', () => {
    const stored = hashCode('Jordan@Example.com ', '123456', 'secret-a');
    expect(codeMatches('jordan@example.com', '123456', stored, 'secret-a')).toBe(true);
    expect(codeMatches('jordan@example.com', '123457', stored, 'secret-a')).toBe(false);
    expect(codeMatches('other@example.com', '123456', stored, 'secret-a')).toBe(false);
    expect(codeMatches('jordan@example.com', '123456', stored, 'secret-b')).toBe(false);
  });

  it('accepts a demo code in its own window and the one before, not later', () => {
    const now = Date.UTC(2026, 11, 2, 10, 9);
    const code = demoCode('jordan@example.com', now);
    expect(demoCodeValid('jordan@example.com', code, now)).toBe(true);
    expect(demoCodeValid('jordan@example.com', code, now + 10 * 60_000)).toBe(true);
    expect(demoCodeValid('jordan@example.com', code, now + 25 * 60_000)).toBe(false);
    expect(demoCodeValid('other@example.com', code, now)).toBe(false);
  });

  it('checks the shapes of what the routes accept', () => {
    expect(looksLikeCode('012345')).toBe(true);
    expect(looksLikeCode('12345')).toBe(false);
    expect(looksLikeEmail('jordan@example.com')).toBe(true);
    expect(looksLikeEmail('jordan@example')).toBe(false);
  });
});

describe('demo sessions', () => {
  it('reads back a signed session and rejects a forged or expired one', () => {
    const now = Date.UTC(2026, 11, 2);
    const value = demoSessionValue('Jordan@example.com', now);
    expect(readDemoSession(value, now)).toBe('jordan@example.com');
    const [, expires, signature] = value.split('.');
    const forged = `${Buffer.from('admin@example.com').toString('base64url')}.${expires}.${signature}`;
    expect(readDemoSession(forged, now)).toBeNull();
    expect(readDemoSession(value, now + 31 * 86_400_000)).toBeNull();
    expect(readDemoSession('not-a-session', now)).toBeNull();
  });
});
