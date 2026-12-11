// A small, safe Markdown reader for study notes. It understands headings (#, ##, ###), paragraphs,
// bullet and numbered lists, ``` code blocks, `inline code`, **bold** and [links](https://...).
// It returns plain data that a React component renders, so no HTML from a note ever reaches the page.

/** Splits a line of text into inline parts: { t: "text" | "code" | "bold" | "link", v, href? }. */
export function parseInline(text) {
  const parts = [];
  const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push({ t: "text", v: text.slice(last, match.index) });
    if (match[1] !== undefined) parts.push({ t: "code", v: match[1] });
    else if (match[2] !== undefined) parts.push({ t: "bold", v: match[2] });
    else parts.push({ t: "link", v: match[3], href: match[4] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ t: "text", v: text.slice(last) });
  return parts;
}

/** Parses Markdown into blocks: heading, paragraph, list (ordered or not) and code. */
export function parseMarkdown(source) {
  const lines = String(source ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let paragraph = [];
  let list = null;
  const flush = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", inline: parseInline(paragraph.join(" ")) });
    paragraph = [];
    if (list) blocks.push(list);
    list = null;
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^```/.test(line.trim())) {
      flush();
      const code = [];
      for (i += 1; i < lines.length && !/^```/.test(lines[i].trim()); i += 1) code.push(lines[i]);
      blocks.push({ type: "code", text: code.join("\n") });
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ type: "heading", level: heading[1].length, inline: parseInline(heading[2].trim()) });
      continue;
    }
    const item = /^\s*(?:([-*])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (item) {
      if (paragraph.length) {
        blocks.push({ type: "paragraph", inline: parseInline(paragraph.join(" ")) });
        paragraph = [];
      }
      const ordered = item[2] !== undefined;
      if (!list || list.ordered !== ordered) {
        if (list) blocks.push(list);
        list = { type: "list", ordered, start: ordered ? Number(item[2]) : 1, items: [] };
      }
      list.items.push(parseInline(item[3].trim()));
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    if (list) {
      // A plain line straight after a list item continues that item.
      const lastItem = list.items[list.items.length - 1];
      lastItem.push({ t: "text", v: " " }, ...parseInline(line.trim()));
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

/** Plain text of a note, for search and short previews. */
export function markdownToText(source) {
  return String(source ?? "").replace(/```[\s\S]*?```/g, " ").replace(/^\s*(?:[-*]|\d+[.)])\s+/gm, "").replace(/[#*`>]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
}
