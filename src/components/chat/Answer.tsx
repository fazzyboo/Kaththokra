import type { ReactNode } from "react";

/** Assistant text: paragraphs, "- " lists and **bold**. Everything else stays plain text, never HTML. */
export function Answer({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (!items.length) return;
    blocks.push(
      <ul key={blocks.length} className="list-disc space-y-1 pl-5">
        {items.map((s, i) => (
          <li key={i}>{bold(s)}</li>
        ))}
      </ul>,
    );
    items = [];
  };
  for (const line of text.split("\n")) {
    const item = line.match(/^\s*[-*•]\s+(.*)$/);
    if (item) {
      items.push(item[1]);
      continue;
    }
    flush();
    if (line.trim()) blocks.push(<p key={blocks.length}>{bold(line.trim())}</p>);
  }
  flush();
  return <div className="space-y-2.5 leading-relaxed [overflow-wrap:anywhere]">{blocks}</div>;
}

const bold = (s: string): ReactNode[] =>
  s.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    ),
  );
