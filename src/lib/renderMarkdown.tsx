/**
 * Lightweight Markdown → React renderer.
 *
 * Supported syntax:
 *   Block: # / ## / ### headings, > blockquote, - / * bullet list,
 *          numbered list, ```code block```, blank lines
 *   Inline: **bold**, *italic*, `code`, [link](url), ~~strike~~
 *
 * This is intentionally minimal – no external deps needed.
 */

import React from "react";

// ── inline ──────────────────────────────────────────────────────────────────

const INLINE_RE =
  /(\*\*(.+?)\*\*|\*(.+?)\*|~~(.+?)~~|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\))/g;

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
          className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"
        >
          {match[5]}
        </code>,
      );
    } else if (match[6] !== undefined && match[7] !== undefined) {
      const href = match[7];
      // Only allow safe URL schemes to prevent XSS via javascript: or data: URLs
      const safe =
        !href.startsWith("javascript:") &&
        !href.startsWith("data:") &&
        (href.startsWith("http://") ||
          href.startsWith("https://") ||
          href.startsWith("/") ||
          href.startsWith("#"));
      parts.push(
        safe ? (
          <a
            key={key++}
            href={href}
            target={href.startsWith("http") ? "_blank" : undefined}
            rel={href.startsWith("http") ? "noopener noreferrer" : undefined}
            className="text-primary underline underline-offset-2 hover:opacity-80"
          >
            {match[6]}
          </a>
        ) : (
          <span key={key++}>{match[6]}</span>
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
  return <React.Fragment key="f">{parts}</React.Fragment>;
}

// ── block ────────────────────────────────────────────────────────────────────

export function renderMarkdown(content: string): React.ReactNode {
  const lines = content.split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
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
          key={i}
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

    // ── headings ─────────────────────────────────────────────────────────────
    if (raw.startsWith("#### ")) {
      nodes.push(
        <h4 key={i} className="mb-2 mt-5 text-base font-semibold">
          {renderInline(raw.slice(5))}
        </h4>,
      );
    } else if (raw.startsWith("### ")) {
      nodes.push(
        <h3 key={i} className="mb-2 mt-6 text-lg font-semibold">
          {renderInline(raw.slice(4))}
        </h3>,
      );
    } else if (raw.startsWith("## ")) {
      nodes.push(
        <h2 key={i} className="mb-3 mt-8 text-xl font-bold">
          {renderInline(raw.slice(3))}
        </h2>,
      );
    } else if (raw.startsWith("# ")) {
      nodes.push(
        <h1 key={i} className="mb-4 mt-8 text-2xl font-bold">
          {renderInline(raw.slice(2))}
        </h1>,
      );

      // ── horizontal rule ─────────────────────────────────────────────────────
    } else if (/^---+$/.test(raw.trim()) || /^\*\*\*+$/.test(raw.trim())) {
      nodes.push(
        <hr key={i} className="my-6 border-t border-border" />,
      );

      // ── blockquote ────────────────────────────────────────────────────────
    } else if (raw.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) {
        quoteLines.push(lines[i].slice(2));
        i++;
      }
      nodes.push(
        <blockquote
          key={i}
          className="my-4 border-l-4 border-primary/50 pl-4 italic text-muted-foreground"
        >
          {quoteLines.map((l, j) => (
            <p key={j}>{renderInline(l)}</p>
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
        <ul key={i} className="my-3 list-inside list-disc space-y-1">
          {items.map((item, j) => (
            <li key={j} className="leading-relaxed">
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
        <ol key={i} className="my-3 list-inside list-decimal space-y-1">
          {items.map((item, j) => (
            <li key={j} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
      continue;

      // ── blank line ─────────────────────────────────────────────────────────
    } else if (raw.trim() === "") {
      nodes.push(<div key={i} className="h-3" aria-hidden="true" />);

      // ── paragraph ──────────────────────────────────────────────────────────
    } else {
      nodes.push(
        <p key={i} className="leading-relaxed">
          {renderInline(raw)}
        </p>,
      );
    }

    i++;
  }

  return <>{nodes}</>;
}

/** Estimate reading time in minutes (200 wpm). */
export function estimateReadingTime(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}
