import Link from "next/link";
import katex from "katex";
import { parseMarkdown } from "@/lib/markdown";
import { cn } from "@/lib/format";

function renderMath(latex, displayMode = false) {
  try {
    return katex.renderToString(String(latex ?? ""), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      output: "htmlAndMathml",
    });
  } catch {
    return null;
  }
}

function MathSpan({ latex, display = false }) {
  const html = renderMath(latex, display);
  if (!html) return <code className="font-mono text-xs">{latex}</code>;
  if (display) {
    return <div className="my-3 overflow-x-auto py-1 text-center" dangerouslySetInnerHTML={{ __html: html }} />;
  }
  return <span className="inline-block align-baseline" dangerouslySetInnerHTML={{ __html: html }} />;
}

function Inline({ parts, noteTargets = {} }) {
  return parts.map((p, i) => {
    if (p.t === "code") {
      return (
        <code key={i} className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[0.88em] text-[var(--text-primary)]">
          {p.v}
        </code>
      );
    }
    if (p.t === "math") return <MathSpan key={i} latex={p.v} display={p.display} />;
    if (p.t === "bold") return <strong key={i} className="font-semibold text-[var(--text-primary)]">{p.v}</strong>;
    if (p.t === "italic") return <em key={i} className="italic">{p.v}</em>;
    if (p.t === "notelink") {
      const targetId = noteTargets[p.v.toLowerCase()];
      const href = targetId ? `/notes/${targetId}` : `/notes?q=${encodeURIComponent(p.v)}`;
      return (
        <Link key={i} href={href} className="rounded bg-[var(--accent-sage-soft)] px-1.5 py-0.5 text-[0.92em] font-medium text-[var(--accent-forest)] hover:underline">
          [[{p.v}]]
        </Link>
      );
    }
    if (p.t === "link") {
      return (
        <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--accent-forest)] underline decoration-[var(--accent-sage)]">
          {p.v}
        </a>
      );
    }
    return <span key={i}>{p.v}</span>;
  });
}

/** Renders a study note safely: Markdown goes through AST React elements; math renders via strict KaTeX. */
export function Markdown({ source, className, noteTargets = {} }) {
  const blocks = parseMarkdown(source);
  return (
    <div className={cn("space-y-3 text-[var(--text-secondary)]", className)}>
      {blocks.map((b, i) => {
        if (b.type === "heading") {
          const Tag = `h${b.level + 1}`;
          return (
            <Tag
              key={i}
              className={cn(
                "font-display font-semibold text-[var(--text-primary)]",
                b.level === 1 ? "text-xl" : b.level === 2 ? "mt-4 text-lg" : "mt-3 text-base",
              )}
            >
              <Inline parts={b.inline} noteTargets={noteTargets} />
            </Tag>
          );
        }
        if (b.type === "math") {
          return <MathSpan key={i} latex={b.text} display />;
        }
        if (b.type === "code") {
          return (
            <div key={i} className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[#1B201E] text-[#EDEAE0]">
              {b.lang && (
                <div className="border-b border-[#2F3733] px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-[#9FB3A6]">
                  {b.lang}
                </div>
              )}
              <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed">
                <code>{b.text}</code>
              </pre>
            </div>
          );
        }
        if (b.type === "quote") {
          return (
            <blockquote key={i} className="border-l-2 border-[var(--accent-ochre)] pl-4 italic text-[var(--text-secondary)]">
              <Inline parts={b.inline} noteTargets={noteTargets} />
            </blockquote>
          );
        }
        if (b.type === "table") {
          return (
            <div key={i} className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
              <table className="w-full text-left text-sm">
                <thead className="bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                  <tr>
                    {b.headers.map((h, hi) => (
                      <th key={hi} className="border-b border-[var(--border-subtle)] px-3 py-2">
                        <Inline parts={h} noteTargets={noteTargets} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {b.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-3 py-2">
                          <Inline parts={cell} noteTargets={noteTargets} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (b.type === "list") {
          if (b.checklist) {
            return (
              <ul key={i} className="space-y-1.5 pl-1">
                {b.items.map((item, j) => (
                  <li key={j} className="flex items-start gap-2">
                    <span
                      aria-label={item.checked ? "Checked" : "Unchecked"}
                      className={cn(
                        "mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px]",
                        item.checked
                          ? "border-[var(--accent-sage)] bg-[var(--accent-sage)] text-white"
                          : "border-[var(--border-strong)] bg-[var(--bg-surface)]",
                      )}
                    >
                      {item.checked ? "✓" : ""}
                    </span>
                    <span className={item.checked ? "line-through opacity-75" : ""}>
                      <Inline parts={item.inline} noteTargets={noteTargets} />
                    </span>
                  </li>
                ))}
              </ul>
            );
          }
          const Tag = b.ordered ? "ol" : "ul";
          return (
            <Tag key={i} start={b.ordered && b.start !== 1 ? b.start : undefined} className={cn("space-y-1 pl-5", b.ordered ? "list-decimal" : "list-disc")}>
              {b.items.map((item, j) => (
                <li key={j}>
                  <Inline parts={item} noteTargets={noteTargets} />
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={i} className="leading-relaxed">
            <Inline parts={b.inline} noteTargets={noteTargets} />
          </p>
        );
      })}
    </div>
  );
}
