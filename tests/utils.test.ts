import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_BYTES, MIN_PASSWORD_LENGTH, PAGE_SIZE } from '../src/lib/constants';
import { buildWhatsAppShareUrl, isValidEmail, isValidPhone } from '../src/lib/utils';

describe('Core constants & validation helpers', () => {
  it('enforces Master Plan limits', () => {
    expect(PAGE_SIZE).toBe(20);
    expect(MIN_PASSWORD_LENGTH).toBe(10);
    expect(MAX_IMAGE_BYTES).toBe(307_200);
  });

  it('validates emails and 10-digit phone numbers', () => {
    expect(isValidEmail('student@example.com')).toBe(true);
    expect(isValidEmail('bad-email')).toBe(false);
    expect(isValidPhone('9876543210')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
  });

  it('builds WhatsApp share URL with item, place, and link only', () => {
    const url = buildWhatsAppShareUrl(
      'Black Wallet',
      'Main Library',
      'https://campus.example/post/123'
    );
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain('Black Wallet — Main Library');
    expect(decoded).toContain('https://campus.example/post/123');
    expect(decoded).not.toContain('@');
  });
});
