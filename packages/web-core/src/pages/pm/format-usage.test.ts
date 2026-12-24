import { describe, expect, it } from 'vitest';
import { formatUsage } from './format-usage';

describe('formatUsage', () => {
  it('shows cost and tokens', () => {
    expect(
      formatUsage({
        cost_usd: 0.0298,
        input_tokens: 33950,
        cached_input_tokens: 27179,
        output_tokens: 4,
      })
    ).toBe('$0.0298 · 33,950 input tokens (27,179 cached) · 4 output tokens');
  });

  it('skips what was not reported', () => {
    const none = {
      cost_usd: null,
      input_tokens: null,
      cached_input_tokens: null,
      output_tokens: null,
    };
    expect(formatUsage(null)).toBeNull();
    expect(formatUsage(none)).toBeNull();
    expect(formatUsage({ ...none, output_tokens: 7 })).toBe('7 output tokens');
  });
});
