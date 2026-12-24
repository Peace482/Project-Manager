import { describe, expect, it } from 'vitest';
import { isServerDown } from './server-down';

const answered = (status: number, message: string) =>
  Object.assign(new Error(message), { status });

describe('isServerDown', () => {
  it('is true when the server cannot be reached', () => {
    expect(isServerDown(new TypeError('Failed to fetch'))).toBe(true);
    expect(isServerDown(answered(500, 'Internal Server Error'))).toBe(true);
    expect(isServerDown(answered(502, 'Request failed with status 502'))).toBe(
      true
    );
  });

  it('is false when the server answered with a reason', () => {
    expect(isServerDown(answered(400, 'That project no longer exists.'))).toBe(
      false
    );
    expect(isServerDown(answered(500, 'Could not read the inbox'))).toBe(false);
    expect(isServerDown(null)).toBe(false);
  });
});
