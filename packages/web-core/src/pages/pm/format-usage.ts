import type { RunUsage } from 'shared/types';

/** One line saying what a run used, or null when nothing was reported. */
export function formatUsage(usage: RunUsage | null): string | null {
  if (!usage) return null;
  const { cost_usd, input_tokens, cached_input_tokens, output_tokens } = usage;
  const count = (n: number) => n.toLocaleString('en-US');
  const parts: string[] = [];
  if (cost_usd !== null) parts.push(`$${cost_usd.toFixed(4)}`);
  if (input_tokens !== null) {
    const cached =
      cached_input_tokens === null
        ? ''
        : ` (${count(cached_input_tokens)} cached)`;
    parts.push(`${count(input_tokens)} input tokens${cached}`);
  }
  if (output_tokens !== null) {
    parts.push(`${count(output_tokens)} output tokens`);
  }
  return parts.length ? parts.join(' · ') : null;
}
