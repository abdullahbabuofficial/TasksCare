/**
 * Lightweight Markdown → React renderer.
 *
 * Supported syntax:
 *   Block: # – ###### headings, > blockquote, - / * bullet list,
 *          numbered list, ```code block```, GFM pipe tables, standalone images,
 *          horizontal rules, blank lines
 *   Inline: **bold**, *italic*, ~~strike~~, `code`, ![alt](url), [link](url)
 *
 * This is intentionally minimal – no external deps needed.
 */

import React from "react";

export interface RenderMarkdownOptions {
  /** Shift rendered heading levels (e.g. `1` renders `#` as `<h2>`, capped at `<h6>`). */
  headingLevelOffset?: number;
  /** When this matches the first `# ` heading (case-insensitive trimmed), omit it from body. */
  stripLeadingTitle?: string;
}

export interface MarkdownHeading {
  id: string;
  text: string;
  level: number;
}

// ── url safety ───────────────────────────────────────────────────────────────

const BASE_ORIGIN_FOR_CHECK = "https://taskscare.invalid";
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

interface SafeUrlResult {
  safe: boolean;
  external: boolean;
  href: string;
}

function sanitizeUrl(rawHref: string): SafeUrlResult {
  const trimmed = rawHref.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) {
    return { safe: false, external: false, href: "" };
  }

  if (trimmed.startsWith("#")) {
    return { safe: true, external: false, href: trimmed };
  }

  // Reject protocol-relative URLs (//evil.com, /\evil.com, \/evil.com)
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\") || trimmed.startsWith("\\/")) {
    return { safe: false, external: false, href: "" };
  }

  if (trimmed.startsWith("/")) {
    try {
      const parsed = new URL(trimmed, BASE_ORIGIN_FOR_CHECK);
      if (parsed.origin !== BASE_ORIGIN_FOR_CHECK) {
        return { safe: false, external: false, href: "" };
      }
      return { safe: true, external: false, href: trimmed };
    } catch {
      return { safe: false, external: false, href: "" };
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return { safe: true, external: true, href: parsed.toString() };
    }
  } catch {
    return { safe: false, external: false, href: "" };
  }

  return { safe: false, external: false, href: "" };
}

// ── heading helpers ──────────────────────────────────────────────────────────

const HEADING_RE = /^(#{1,6})\s+(.+)$/;

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function createSlugger() {
  const counts = new Map<string, number>();
  return (rawText: string): string => {
    const base =
      stripInlineMarkdown(rawText)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "section";
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen + 1}`;
  };
}

function renderHeadingElement(
  level: number,
  key: number,
  id: string,
  children: React.ReactNode,
): React.ReactNode {
  switch (level) {
    case 1:
      return (
        <h1 key={key} id={id} className="mb-4 mt-8 scroll-mt-24 break-words text-2xl font-bold">
          {children}
        </h1>
      );
    case 2:
      return (
        <h2 key={key} id={id} className="mb-3 mt-8 scroll-mt-24 break-words text-xl font-bold">
          {children}
        </h2>
      );
    case 3:
      return (
        <h3 key={key} id={id} className="mb-2 mt-6 scroll-mt-24 break-words text-lg font-semibold">
          {children}
        </h3>
      );
    case 4:
      return (
        <h4 key={key} id={id} className="mb-2 mt-5 scroll-mt-24 break-words text-base font-semibold">
          {children}
        </h4>
      );
    case 5:
      return (
        <h5 key={key} id={id} className="mb-2 mt-4 scroll-mt-24 break-words text-sm font-semibold">
          {children}
        </h5>
      );
    default:
      return (
        <h6 key={key} id={id} className="mb-2 mt-4 scroll-mt-24 break-words text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {children}
        </h6>
      );
  }
}

/**
 * Extracts deterministic heading metadata (`id`, plain `text`, `level`) from
 * Markdown content for table-of-contents rendering. Skips fenced code blocks.
 */
export function extractMarkdownHeadings(
  markdown: string | null | undefined,
  options?: RenderMarkdownOptions,
): MarkdownHeading[] {
  const safeMarkdown = typeof markdown === "string" ? markdown : "";
  const offset = options?.headingLevelOffset ?? 0;
  const normalizedStripTitle = options?.stripLeadingTitle?.trim().toLowerCase();
  const slugify = createSlugger();
  const lines = safeMarkdown.split("\n");
  const headings: MarkdownHeading[] = [];
  let seenFirstH1 = false;
  let hasDifferentH1 = false;
  if (offset > 0) {
    let inFence = false;
    for (const line of lines) {
      if (line.startsWith("```")) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const hm = line.match(HEADING_RE);
      if (hm && hm[1].length === 1) {
        const plain = stripInlineMarkdown(hm[2].trim()).toLowerCase();
        if (!normalizedStripTitle || plain !== normalizedStripTitle) {
          hasDifferentH1 = true;
          break;
        }
      }
    }
  }
  const effectiveOffset = hasDifferentH1 ? offset : 0;
  const minLevel = offset > 0 ? 2 : 1;
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    if (raw.startsWith("```")) {
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        i++;
      }
      i++;
      continue;
    }

    const match = raw.match(HEADING_RE);
    if (match) {
      const rawLevel = match[1].length;
      const rawText = match[2].trim();
      const plainText = stripInlineMarkdown(rawText);
      if (rawLevel === 1 && !seenFirstH1) {
        seenFirstH1 = true;
        if (normalizedStripTitle && plainText.toLowerCase() === normalizedStripTitle) {
          i++;
          continue;
        }
      }
      const level = Math.min(6, Math.max(minLevel, rawLevel + effectiveOffset));
      headings.push({
        id: slugify(rawText),
        text: plainText,
        level,
      });
    }
    i++;
  }

  return headings;
}

// ── table helpers ────────────────────────────────────────────────────────────

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) {
    trimmed = trimmed.slice(1);
  }
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function parseTableAlignments(
  separatorLine: string,
): Array<"left" | "center" | "right" | undefined> {
  return splitTableRow(separatorLine).map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return undefined;
  });
}

function alignClass(alignment: "left" | "center" | "right" | undefined): string {
  if (alignment === "center") return "text-center";
  if (alignment === "right") return "text-right";
  return "text-left";
}

// ── inline ──────────────────────────────────────────────────────────────────

const INLINE_RE =
  /(\*\*(.+?)\*\*|\*(.+?)\*|~~(.+?)~~|`([^`]+)`|!\[([^\]]*)\]\(([^)]+)\)|\[([^\]]+)\]\(([^)]+)\))/g;

const STANDALONE_IMAGE_RE = /^!\[([^\]]*)\]\(([^)]+)\)$/;

function renderImageNode(alt: string, rawSrc: string, key: number): React.ReactNode {
  const checked = sanitizeUrl(rawSrc);
  if (!checked.safe) {
    return alt ? <span key={key}>{alt}</span> : null;
  }
  return (
    <img
      key={key}
      src={checked.href}
      alt={alt}
      loading="lazy"
      decoding="async"
      className="my-4 h-auto max-w-full rounded-xl border"
    />
  );
}

function renderInline(text: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  INLINE_RE.lastIndex = 0;
  while ((match = INLINE_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    if (match[2] !== undefined) {
      parts.push(<strong key={key++}>{match[2]}</strong>);
    } else if (match[3] !== undefined) {
      parts.push(<em key={key++}>{match[3]}</em>);
    } else if (match[4] !== undefined) {
      parts.push(<del key={key++}>{match[4]}</del>);
    } else if (match[5] !== undefined) {
      parts.push(
        <code
          key={key++}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] [overflow-wrap:anywhere]"
        >
          {match[5]}
        </code>,
      );
    } else if (match[6] !== undefined && match[7] !== undefined) {
      parts.push(renderImageNode(match[6], match[7], key++));
    } else if (match[8] !== undefined && match[9] !== undefined) {
      const checked = sanitizeUrl(match[9]);
      parts.push(
        checked.safe ? (
          <a
            key={key++}
            href={checked.href}
            target={checked.external ? "_blank" : undefined}
            rel={checked.external ? "noopener noreferrer" : undefined}
            className="rounded-sm text-primary underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [overflow-wrap:anywhere]"
          >
            {match[8]}
          </a>
        ) : (
          <span key={key++}>{match[8]}</span>
        ),
      );
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  return <React.Fragment>{parts}</React.Fragment>;
}

// ── block ────────────────────────────────────────────────────────────────────

export function renderMarkdown(
  content: string | null | undefined,
  options?: RenderMarkdownOptions,
): React.ReactNode {
  const safeContent = typeof content === "string" ? content : "";
  const offset = options?.headingLevelOffset ?? 0;
  const normalizedStripTitle = options?.stripLeadingTitle?.trim().toLowerCase();
  const slugify = createSlugger();
  const lines = safeContent.split("\n");
  const nodes: React.ReactNode[] = [];
  let seenFirstH1 = false;
  let hasDifferentH1 = false;
  if (offset > 0) {
    let inFence = false;
    for (const line of lines) {
      if (line.startsWith("```")) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const hm = line.match(HEADING_RE);
      if (hm && hm[1].length === 1) {
        const plain = stripInlineMarkdown(hm[2].trim()).toLowerCase();
        if (!normalizedStripTitle || plain !== normalizedStripTitle) {
          hasDifferentH1 = true;
          break;
        }
      }
    }
  }
  const effectiveOffset = hasDifferentH1 ? offset : 0;
  const minLevel = offset > 0 ? 2 : 1;
  let i = 0;

  while (i < lines.length) {
    const blockKey = i;
    const raw = lines[i];

    // ── fenced code block ────────────────────────────────────────────────────
    if (raw.startsWith("```")) {
      const lang = raw.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      nodes.push(
        <pre
          key={blockKey}
          tabIndex={0}
          className="my-4 overflow-x-auto rounded-lg bg-muted p-4 font-mono text-sm leading-relaxed"
        >
          <code className={lang ? `language-${lang}` : undefined}>
            {codeLines.join("\n")}
          </code>
        </pre>,
      );
      i++; // skip closing ```
      continue;
    }

    // ── GFM pipe table ───────────────────────────────────────────────────────
    if (
      i + 1 < lines.length &&
      raw.includes("|") &&
      isTableSeparatorLine(lines[i + 1]) &&
      splitTableRow(raw).length === splitTableRow(lines[i + 1]).length
    ) {
      const headers = splitTableRow(raw);
      const alignments = parseTableAlignments(lines[i + 1]);
      i += 2;
      const bodyRows: string[][] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== "" &&
        lines[i].includes("|") &&
        !lines[i].startsWith("```")
      ) {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }
      nodes.push(
        <div
          key={blockKey}
          className="my-6 w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border"
          role="region"
          aria-label="Article data table"
          tabIndex={0}
        >
          <table className="w-full min-w-max border-collapse text-sm [overflow-wrap:normal]">
            <thead className="bg-muted/60">
              <tr className="border-b">
                {headers.map((cell, ci) => (
                  <th
                    key={ci}
                    scope="col"
                    className={`px-3 py-2 align-top font-semibold ${alignClass(alignments[ci])}`}
                  >
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="border-b last:border-b-0">
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      className={`px-3 py-2 align-top ${alignClass(alignments[ci])}`}
                    >
                      {renderInline(row[ci] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // ── headings ─────────────────────────────────────────────────────────────
    const headingMatch = raw.match(HEADING_RE);
    if (headingMatch) {
      const rawLevel = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      const plainText = stripInlineMarkdown(headingText);
      if (rawLevel === 1 && !seenFirstH1) {
        seenFirstH1 = true;
        if (normalizedStripTitle && plainText.toLowerCase() === normalizedStripTitle) {
          i++;
          continue;
        }
      }
      const level = Math.min(6, Math.max(minLevel, rawLevel + effectiveOffset));
      nodes.push(renderHeadingElement(level, blockKey, slugify(headingText), renderInline(headingText)));
      i++;
      continue;
    }

    // ── horizontal rule ──────────────────────────────────────────────────────
    if (/^---+$/.test(raw.trim()) || /^\*\*\*+$/.test(raw.trim())) {
      nodes.push(<hr key={blockKey} className="my-6 border-t border-border" />);

      // ── standalone image ───────────────────────────────────────────────────
    } else if (STANDALONE_IMAGE_RE.test(raw.trim())) {
      const imgMatch = raw.trim().match(STANDALONE_IMAGE_RE);
      if (imgMatch) {
        nodes.push(renderImageNode(imgMatch[1], imgMatch[2], blockKey));
      }

      // ── blockquote ─────────────────────────────────────────────────────────
    } else if (raw.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) {
        quoteLines.push(lines[i].slice(2));
        i++;
      }
      nodes.push(
        <blockquote
          key={blockKey}
          className="my-4 break-words border-l-4 border-primary/50 pl-4 italic text-muted-foreground"
        >
          {quoteLines.map((l, j) => (
            <p key={j} className="break-words">
              {renderInline(l)}
            </p>
          ))}
        </blockquote>,
      );
      continue;

      // ── bullet list ────────────────────────────────────────────────────────
    } else if (/^[*-] /.test(raw)) {
      const items: string[] = [];
      while (i < lines.length && /^[*-] /.test(lines[i])) {
        items.push(lines[i].slice(2));
        i++;
      }
      nodes.push(
        <ul key={blockKey} className="my-3 list-inside list-disc space-y-1">
          {items.map((item, j) => (
            <li key={j} className="break-words leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
      continue;

      // ── ordered list ───────────────────────────────────────────────────────
    } else if (/^\d+\. /.test(raw)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\. /, ""));
        i++;
      }
      nodes.push(
        <ol key={blockKey} className="my-3 list-inside list-decimal space-y-1">
          {items.map((item, j) => (
            <li key={j} className="break-words leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
      continue;

      // ── blank line ─────────────────────────────────────────────────────────
    } else if (raw.trim() === "") {
      nodes.push(<div key={blockKey} className="h-3" aria-hidden="true" />);

      // ── paragraph ──────────────────────────────────────────────────────────
    } else {
      nodes.push(
        <p key={blockKey} className="break-words leading-relaxed">
          {renderInline(raw)}
        </p>,
      );
    }

    i++;
  }

  return <>{nodes}</>;
}

/** Estimate reading time in minutes (200 wpm). */
export function estimateReadingTime(content: string | null | undefined): number {
  const safeContent = typeof content === "string" ? content : "";
  const words = safeContent.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}
