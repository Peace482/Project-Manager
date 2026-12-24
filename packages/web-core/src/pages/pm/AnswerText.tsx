import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

type Node = { type: string; value?: string; children?: Node[] };

/** Keeps each line Claude wrote on its own line, inside lists too. */
function lineBreaks() {
  const walk = (node: Node) => {
    node.children = node.children?.flatMap((child) => {
      if (child.type !== 'text') {
        walk(child);
        return [child];
      }
      return (child.value ?? '')
        .split('\n')
        .flatMap((value, index) => [
          ...(index > 0 ? [{ type: 'break' }] : []),
          { type: 'text', value },
        ]);
    });
  };
  return walk;
}

const heading = ({ children }: { children?: React.ReactNode }) => (
  <p className="pt-half font-semibold text-high">{children}</p>
);

const LOOK: Components = {
  h1: heading,
  h2: heading,
  h3: heading,
  h4: heading,
  ul: ({ children }) => <ul className="list-disc pl-[1.5em]">{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className="list-decimal pl-[1.5em]">
      {children}
    </ol>
  ),
  code: ({ children }) => (
    <code className="rounded-sm bg-primary px-[0.25em] font-mono text-xs">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-sm border bg-primary p-half">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="border-collapse text-left">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border px-half">{children}</th>,
  td: ({ children }) => <td className="border px-half">{children}</td>,
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-brand underline"
    >
      {children}
    </a>
  ),
  // An answer must not make the page fetch anything by itself.
  img: ({ alt, src }) => <span className="text-low">[{alt || src}]</span>,
};

/** An answer's text, with headings, lists and bold shown as such. */
export function AnswerText({ text }: { text: string }) {
  return (
    <div className="space-y-half break-words text-sm text-high">
      <Markdown remarkPlugins={[remarkGfm, lineBreaks]} components={LOOK}>
        {text}
      </Markdown>
    </div>
  );
}
