/**
 * Splits an answer into its simple and technical versions. `null` when it does
 * not have both, such as older answers, so the page shows it unchanged.
 */
export function splitReply(
  body: string
): { simple: string; technical: string } | null {
  const match = body.match(
    /^([\s\S]*?)^\[\[SIMPLE\]\][ \t]*$([\s\S]*?)^\[\[TECHNICAL\]\][ \t]*$([\s\S]*)$/m
  );
  if (!match) return null;
  const [, before, simple, technical] = match;
  // Anything written before the first marker stays with the simple version.
  const plain = [before.trim(), simple.trim()].filter(Boolean).join('\n\n');
  if (!plain || !technical.trim()) return null;
  return { simple: plain, technical: technical.trim() };
}
