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

import React, { useState } from "react";
import { shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";

export interface RenderMarkdownOptions {
  /** Shift rendered heading levels (e.g. `1` renders `#` as `<h2>`, capped at `<h6>`). */
  headingLevelOffset?: number;
  /**
   * When truthy (e.g. the outer page `<h1>` title), strip a leading `# `
   * heading if it appears as the first non-empty block of the document so the
   * page `<h1>` is never duplicated and `##` headings remain at level 2.
   */
  stripLeadingTitle?: string;
  /** Optional SPA navigation callback invoked on plain left-click of safe internal `/...` links. */
  onInternalNavigate?: (href: string) => void;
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
  isInternalRoute: boolean;
  href: string;
}

function sanitizeUrl(rawHref: string): SafeUrlResult {
  const trimmed = rawHref.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) {
    return { safe: false, external: false, isInternalRoute: false, href: "" };
  }

  if (trimmed.startsWith("#")) {
    return { safe: true, external: false, isInternalRoute: false, href: trimmed };
  }

  // Reject protocol-relative URLs (//evil.com, /\evil.com, \/evil.com)
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\") || trimmed.startsWith("\\/")) {
    return { safe: false, external: false, isInternalRoute: false, href: "" };
  }

  if (trimmed.startsWith("/")) {
    try {
      const parsed = new URL(trimmed, BASE_ORIGIN_FOR_CHECK);
      if (parsed.origin !== BASE_ORIGIN_FOR_CHECK) {
        return { safe: false, external: false, isInternalRoute: false, href: "" };
      }
      return {
        safe: true,
        external: false,
        isInternalRoute: true,
        href: buildFullPath(trimmed),
      };
    } catch {
      return { safe: false, external: false, isInternalRoute: false, href: "" };
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return {
        safe: true,
        external: true,
        isInternalRoute: false,
        href: parsed.toString(),
      };
    }
  } catch {
    return { safe: false, external: false, isInternalRoute: false, href: "" };
  }

  return { safe: false, external: false, isInternalRoute: false, href: "" };
}

// ── heading helpers ──────────────────────────────────────────────────────────

const HEADING_RE = /^(#{1,6})\s+(.+)$/;

function stripInlineMarkdown(text: string): string {
  let current = text;
  for (let pass = 0; pass < 4; pass++) {
    const next = current
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/\*(.+?)\*/g, "$1")
      .replace(/~~(.+?)~~/g, "$1")
      .replace(/`([^`]+)`/g, "$1");
    if (next === current) break;
    current = next;
  }
  return current.trim();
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

interface HeadingAnalysis {
  strippedLeadingH1LineIndex: number;
  effectiveOffset: number;
  minLevel: number;
}

/**
 * Shared heading analysis for `extractMarkdownHeadings` and `renderMarkdown`.
 *
 * When `stripLeadingTitle` is truthy, any leading `# ` heading appearing as the
 * first non-empty block is always stripped — even when its wording differs
 * slightly from the outer `<h1>` title — so the page title is never duplicated
 * and `##` subheadings stay cleanly at level 2 for TOC extraction.
 */
function analyzeHeadings(
  lines: string[],
  options?: RenderMarkdownOptions,
): HeadingAnalysis {
  const offset = options?.headingLevelOffset ?? 0;
  const shouldStripLeadingH1 = Boolean(options?.stripLeadingTitle?.trim());

  let strippedLeadingH1LineIndex = -1;
  if (shouldStripLeadingH1) {
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      if (line.trim() === "") continue;
      if (!line.startsWith("```")) {
        const match = line.match(HEADING_RE);
        if (match && match[1].length === 1) {
          strippedLeadingH1LineIndex = idx;
        }
      }
      break;
    }
  }

  let hasRemainingH1 = false;
  if (offset > 0) {
    let inFence = false;
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      if (line.startsWith("```")) {
        inFence = !inFence;
        continue;
      }
      if (inFence || idx === strippedLeadingH1LineIndex) continue;
      const hm = line.match(HEADING_RE);
      if (hm && hm[1].length === 1) {
        hasRemainingH1 = true;
        break;
      }
    }
  }

  return {
    strippedLeadingH1LineIndex,
    effectiveOffset: hasRemainingH1 ? offset : 0,
    minLevel: offset > 0 ? 2 : 1,
  };
}

const HEADING_FOCUS_CLASS =
  "outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring/50";

function renderHeadingElement(
  level: number,
  key: number,
  id: string,
  children: React.ReactNode,
): React.ReactNode {
  switch (level) {
    case 1:
      return (
        <h1
          key={key}
          id={id}
          tabIndex={-1}
          className={`mb-2.5 mt-6 break-words text-2xl font-bold first:mt-0 ${HEADING_FOCUS_CLASS}`}
        >
          {children}
        </h1>
      );
    case 2:
      return (
        <h2
          key={key}
          id={id}
          tabIndex={-1}
          className={`mb-2.5 mt-6 break-words text-xl font-bold first:mt-0 ${HEADING_FOCUS_CLASS}`}
        >
          {children}
        </h2>
      );
    case 3:
      return (
        <h3
          key={key}
          id={id}
          tabIndex={-1}
          className={`mb-2.5 mt-6 break-words text-lg font-semibold first:mt-0 ${HEADING_FOCUS_CLASS}`}
        >
          {children}
        </h3>
      );
    case 4:
      return (
        <h4
          key={key}
          id={id}
          tabIndex={-1}
          className={`mb-2 mt-5 break-words text-base font-semibold first:mt-0 ${HEADING_FOCUS_CLASS}`}
        >
          {children}
        </h4>
      );
    case 5:
      return (
        <h5
          key={key}
          id={id}
          tabIndex={-1}
          className={`mb-1.5 mt-4 break-words text-sm font-semibold first:mt-0 ${HEADING_FOCUS_CLASS}`}
        >
          {children}
        </h5>
      );
    default:
      return (
        <h6
          key={key}
          id={id}
          tabIndex={-1}
          className={`mb-1.5 mt-4 break-words text-xs font-semibold uppercase tracking-wide text-muted-foreground first:mt-0 ${HEADING_FOCUS_CLASS}`}
        >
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
  const slugify = createSlugger();
  const lines = safeMarkdown.split("\n");
  const { strippedLeadingH1LineIndex, effectiveOffset, minLevel } = analyzeHeadings(
    lines,
    options,
  );
  const headings: MarkdownHeading[] = [];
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

    if (i === strippedLeadingH1LineIndex) {
      i++;
      continue;
    }

    const match = raw.match(HEADING_RE);
    if (match) {
      const rawLevel = match[1].length;
      const rawText = match[2].trim();
      const plainText = stripInlineMarkdown(rawText);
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

// ── images & inline ──────────────────────────────────────────────────────────

const INLINE_PATTERN =
  "(\\*\\*(.+?)\\*\\*|\\*(.+?)\\*|~~(.+?)~~|`([^`]+)`|!\\[([^\\]]*)\\]\\(([^)]+)\\)|\\[([^\\]]+)\\]\\(([^)]+)\\))";
const MAX_INLINE_DEPTH = 6;

const STANDALONE_IMAGE_RE = /^!\[([^\]]*)\]\(([^)]+)\)$/;

function MarkdownImage({
  src,
  alt,
  standalone,
}: {
  src: string;
  alt: string;
  standalone: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    if (standalone) {
      return (
        <figure className="my-5 rounded-xl border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-xs text-muted-foreground">
          {alt || "Image unavailable"}
        </figure>
      );
    }
    return (
      <span className="inline-block rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
        {alt || "Image unavailable"}
      </span>
    );
  }

  if (standalone) {
    return (
      <figure className="my-5 space-y-2">
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="block h-auto max-w-full rounded-xl border border-border/80 bg-muted/40"
        />
        {alt && (
          <figcaption className="text-center text-xs text-muted-foreground">
            {alt}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="my-2 inline-block h-auto max-w-full rounded-lg border border-border/80 align-middle"
    />
  );
}

function renderImageNode(
  alt: string,
  rawSrc: string,
  key: number,
  standalone: boolean,
): React.ReactNode {
  const checked = sanitizeUrl(rawSrc);
  if (!checked.safe) {
    return alt ? <span key={key}>{alt}</span> : null;
  }
  return (
    <MarkdownImage
      key={key}
      src={checked.href}
      alt={alt}
      standalone={standalone}
    />
  );
}

function renderInline(
  text: string,
  options?: RenderMarkdownOptions,
  depth = 0,
  insideLink = false,
): React.ReactNode {
  if (depth >= MAX_INLINE_DEPTH) {
    return text;
  }

  const inlineRe = new RegExp(INLINE_PATTERN, "g");
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  while ((match = inlineRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    if (match[2] !== undefined) {
      parts.push(
        <strong key={key++}>
          {renderInline(match[2], options, depth + 1, insideLink)}
        </strong>,
      );
    } else if (match[3] !== undefined) {
      parts.push(
        <em key={key++}>
          {renderInline(match[3], options, depth + 1, insideLink)}
        </em>,
      );
    } else if (match[4] !== undefined) {
      parts.push(
        <del key={key++}>
          {renderInline(match[4], options, depth + 1, insideLink)}
        </del>,
      );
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
      parts.push(renderImageNode(match[6], match[7], key++, false));
    } else if (match[8] !== undefined && match[9] !== undefined) {
      const linkContent = renderInline(match[8], options, depth + 1, true);
      if (insideLink) {
        parts.push(<React.Fragment key={key++}>{linkContent}</React.Fragment>);
      } else {
        const checked = sanitizeUrl(match[9]);
        const onInternalNavigate = options?.onInternalNavigate;
        const handleInternalClick =
          !checked.external && checked.isInternalRoute && onInternalNavigate
            ? (event: React.MouseEvent<HTMLAnchorElement>) => {
                if (!shouldHandleClientNavigation(event)) return;
                event.preventDefault();
                onInternalNavigate(checked.href);
              }
            : undefined;

        parts.push(
          checked.safe ? (
            <a
              key={key++}
              href={checked.href}
              target={checked.external ? "_blank" : undefined}
              rel={checked.external ? "noopener noreferrer" : undefined}
              onClick={handleInternalClick}
              className="rounded-sm text-primary underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [overflow-wrap:anywhere]"
            >
              {linkContent}
            </a>
          ) : (
            <span key={key++}>{linkContent}</span>
          ),
        );
      }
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
  const slugify = createSlugger();
  const lines = safeContent.split("\n");
  const { strippedLeadingH1LineIndex, effectiveOffset, minLevel } = analyzeHeadings(
    lines,
    options,
  );
  const nodes: React.ReactNode[] = [];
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
          role="region"
          aria-label="Code example"
          tabIndex={0}
          className="my-4 overflow-x-auto overscroll-x-contain rounded-lg bg-muted p-4 font-mono text-sm leading-relaxed"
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
          className="scroll-fade-x my-6 w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border"
          role="region"
          aria-label="Article data table"
          tabIndex={0}
        >
          <table className="w-full min-w-[32rem] border-collapse text-sm [overflow-wrap:normal]">
            <thead className="bg-muted/60">
              <tr className="border-b">
                {headers.map((cell, ci) => (
                  <th
                    key={ci}
                    scope="col"
                    className={`px-3 py-2 align-top font-semibold ${alignClass(alignments[ci])}`}
                  >
                    {renderInline(cell, options)}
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
                      {renderInline(row[ci] ?? "", options)}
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
    if (i === strippedLeadingH1LineIndex) {
      i++;
      continue;
    }

    const headingMatch = raw.match(HEADING_RE);
    if (headingMatch) {
      const rawLevel = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      const level = Math.min(6, Math.max(minLevel, rawLevel + effectiveOffset));
      nodes.push(
        renderHeadingElement(
          level,
          blockKey,
          slugify(headingText),
          renderInline(headingText, options),
        ),
      );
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
        nodes.push(renderImageNode(imgMatch[1], imgMatch[2], blockKey, true));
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
          className="my-4 space-y-2 break-words border-l-4 border-primary/50 pl-4 italic text-muted-foreground"
        >
          {quoteLines.map((l, j) => (
            <p key={j} className="break-words">
              {renderInline(l, options)}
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
        <ul key={blockKey} className="my-3.5 list-outside list-disc space-y-1.5 pl-5">
          {items.map((item, j) => (
            <li key={j} className="break-words leading-relaxed">
              {renderInline(item, options)}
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
        <ol key={blockKey} className="my-3.5 list-outside list-decimal space-y-1.5 pl-5">
          {items.map((item, j) => (
            <li key={j} className="break-words leading-relaxed">
              {renderInline(item, options)}
            </li>
          ))}
        </ol>,
      );
      continue;

      // ── blank line (collapsed; rely on semantic block margins) ──────────────
    } else if (raw.trim() === "") {
      // Intentionally omitted so headings stay visually coupled to opening prose.

      // ── paragraph ──────────────────────────────────────────────────────────
    } else {
      nodes.push(
        <p key={blockKey} className="my-3.5 break-words leading-relaxed first:mt-0 last:mb-0">
          {renderInline(raw, options)}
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
