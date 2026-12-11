import { parseMarkdown } from "@/lib/markdown";
import { cn } from "@/lib/format";

function Inline({ parts }) {
  return parts.map((p, i) => {
    if (p.t === "code") return <code key={i} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em] text-slate-800">{p.v}</code>;
    if (p.t === "bold") return <strong key={i} className="font-semibold text-slate-900">{p.v}</strong>;
    if (p.t === "link") return <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-700 underline">{p.v}</a>;
    return <span key={i}>{p.v}</span>;
  });
}

/** Renders a study note. Everything goes through React, so a note can't inject HTML or scripts. */
export function Markdown({ source, className }) {
  const blocks = parseMarkdown(source);
  return (
    <div className={cn("space-y-3 text-slate-700", className)}>
      {blocks.map((b, i) => {
        if (b.type === "heading") {
          const Tag = `h${b.level + 1}`;
          return <Tag key={i} className={cn("font-display font-semibold text-slate-900", b.level === 1 ? "text-xl" : b.level === 2 ? "mt-4 text-lg" : "mt-3 text-base")}><Inline parts={b.inline} /></Tag>;
        }
        if (b.type === "code") return <pre key={i} className="overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-sm leading-relaxed text-slate-100"><code>{b.text}</code></pre>;
        if (b.type === "list") {
          const Tag = b.ordered ? "ol" : "ul";
          return (
            <Tag key={i} start={b.ordered && b.start !== 1 ? b.start : undefined} className={cn("space-y-1 pl-5", b.ordered ? "list-decimal" : "list-disc")}>
              {b.items.map((item, j) => <li key={j}><Inline parts={item} /></li>)}
            </Tag>
          );
        }
        return <p key={i} className="leading-relaxed"><Inline parts={b.inline} /></p>;
      })}
    </div>
  );
}
