// Safe, pure-data Markdown parser for study notes and personal notes.
// Supports headings, paragraphs, bullet/ordered lists, checklists, tables, blockquotes,
// fenced code blocks, inline code, bold, italic, KaTeX math ($...$ and $$...$$),
// [[internal note links]], and strictly https:// external links.

/** Splits a line into safe inline tokens. */
export function parseInline(text) {
  const parts = [];
  const pattern =
    /`([^`]+)`|\$\$([^$\n]+)\$\$|\$([^$\n]+)\$|\*\*([^*]+)\*\*|\*([^*\n]+)\*|\[\[([^\]]+)\]\]|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push({ t: "text", v: text.slice(last, match.index) });
    if (match[1] !== undefined) parts.push({ t: "code", v: match[1] });
    else if (match[2] !== undefined) parts.push({ t: "math", v: match[2], display: true });
    else if (match[3] !== undefined) parts.push({ t: "math", v: match[3], display: false });
    else if (match[4] !== undefined) parts.push({ t: "bold", v: match[4] });
    else if (match[5] !== undefined) parts.push({ t: "italic", v: match[5] });
    else if (match[6] !== undefined) parts.push({ t: "notelink", v: match[6].trim() });
    else parts.push({ t: "link", v: match[7], href: match[8] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ t: "text", v: text.slice(last) });
  return parts;
}

/** Extracts [[Note Title]] references from Markdown source for backlink indexing. */
export function extractNoteLinks(source) {
  const links = new Set();
  const re = /\[\[([^\]]+)\]\]/g;
  for (const m of String(source ?? "").matchAll(re)) {
    const title = m[1].trim();
    if (title) links.add(title);
  }
  return [...links];
}

function isTableDivider(line) {
  return /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(line);
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => parseInline(cell.trim()));
}

/** Parses Markdown into structured blocks. Never emits raw HTML strings from user input. */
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
    const trimmed = line.trim();

    if (/^```/.test(trimmed)) {
      flush();
      const lang = trimmed.slice(3).trim();
      const code = [];
      for (i += 1; i < lines.length && !/^```/.test(lines[i].trim()); i += 1) code.push(lines[i]);
      blocks.push({ type: "code", lang, text: code.join("\n") });
      continue;
    }

    if (trimmed === "$$") {
      flush();
      const mathLines = [];
      for (i += 1; i < lines.length && lines[i].trim() !== "$$"; i += 1) mathLines.push(lines[i]);
      blocks.push({ type: "math", text: mathLines.join("\n") });
      continue;
    }
    const singleMath = /^\$\$(.+)\$\$$/.exec(trimmed);
    if (singleMath) {
      flush();
      blocks.push({ type: "math", text: singleMath[1].trim() });
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ type: "heading", level: heading[1].length, inline: parseInline(heading[2].trim()) });
      continue;
    }

    // Markdown table: header line followed by divider line
    if (line.includes("|") && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      flush();
      const headers = splitTableRow(line);
      i += 1; // skip divider
      const rows = [];
      while (i + 1 < lines.length && lines[i + 1].includes("|") && lines[i + 1].trim()) {
        i += 1;
        rows.push(splitTableRow(lines[i]));
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      flush();
      const quoteLines = [line.replace(/^\s*>\s?/, "").trim()];
      while (i + 1 < lines.length && /^\s*>\s?/.test(lines[i + 1])) {
        i += 1;
        quoteLines.push(lines[i].replace(/^\s*>\s?/, "").trim());
      }
      blocks.push({ type: "quote", inline: parseInline(quoteLines.join(" ")) });
      continue;
    }

    const checklist = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(line);
    if (checklist) {
      if (paragraph.length) {
        blocks.push({ type: "paragraph", inline: parseInline(paragraph.join(" ")) });
        paragraph = [];
      }
      if (!list || !list.checklist) {
        if (list) blocks.push(list);
        list = { type: "list", ordered: false, checklist: true, items: [] };
      }
      list.items.push({ checked: checklist[1].toLowerCase() === "x", inline: parseInline(checklist[2].trim()) });
      continue;
    }

    const item = /^\s*(?:([-*])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (item) {
      if (paragraph.length) {
        blocks.push({ type: "paragraph", inline: parseInline(paragraph.join(" ")) });
        paragraph = [];
      }
      const ordered = item[2] !== undefined;
      if (!list || list.ordered !== ordered || list.checklist) {
        if (list) blocks.push(list);
        list = { type: "list", ordered, checklist: false, start: ordered ? Number(item[2]) : 1, items: [] };
      }
      list.items.push(parseInline(item[3].trim()));
      continue;
    }

    if (!trimmed) {
      flush();
      continue;
    }

    if (list && !list.checklist) {
      const lastItem = list.items[list.items.length - 1];
      lastItem.push({ t: "text", v: " " }, ...parseInline(trimmed));
      continue;
    }
    paragraph.push(trimmed);
  }
  flush();
  return blocks;
}

/** Plain text of a note, for search indexing and short previews. */
export function markdownToText(source) {
  return String(source ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*(?:[-*]|\d+[.)])\s+/gm, "")
    .replace(/[#*`>$]/g, "")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
