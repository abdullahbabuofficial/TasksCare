import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  estimateReadingTime,
  extractMarkdownHeadings,
  renderMarkdown,
} from "./renderMarkdown";

function renderHtml(
  markdown: string | null | undefined,
  options?: Parameters<typeof renderMarkdown>[1],
): string {
  return renderToStaticMarkup(<>{renderMarkdown(markdown, options)}</>);
}

function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean,
): React.ReactElement<Record<string, unknown>>[] {
  const results: React.ReactElement<Record<string, unknown>>[] = [];
  const walk = (current: React.ReactNode) => {
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }
    if (!React.isValidElement<Record<string, unknown>>(current)) return;
    if (predicate(current)) {
      results.push(current);
    }
    if (current.props && "children" in current.props) {
      walk(current.props.children as React.ReactNode);
    }
  };
  walk(node);
  return results;
}

describe("renderMarkdown URL sanitization & XSS protection", () => {
  const dangerousUrls = [
    ["javascript scheme", "javascript:alert(1)"],
    ["mixed-case javascript scheme", "JaVaScRiPt:alert(1)"],
    ["data URI html/script", "data:text/html,<script>alert(1)</script>"],
    ["protocol-relative //", "//evil.com/phish"],
    ["protocol-relative /\\", "/\\evil.com/phish"],
    ["protocol-relative \\/", "\\/evil.com/phish"],
    ["NUL control char", "https://taskscare.com/\u0000evil"],
    ["tab control char in scheme", "java\tscript:alert(1)"],
    ["unit separator control char", "https://taskscare.com/\u001ftest"],
    ["DEL control char", "https://taskscare.com/\u007ftest"],
    ["vbscript scheme", "vbscript:msgbox(1)"],
    ["file scheme", "file:///etc/passwd"],
    ["whitespace-only URL", "   "],
  ] as const;

  it.each(dangerousUrls)(
    "blocks dangerous link URL (%s) and falls back to inert span",
    (_label, url) => {
      const html = renderHtml(`[Click me](${url})`);
      expect(html).not.toContain("<a ");
      expect(html).not.toContain("href=");
      expect(html).toContain("<span>Click me</span>");
    },
  );

  it.each(dangerousUrls)(
    "blocks dangerous standalone image URL (%s)",
    (_label, url) => {
      const html = renderHtml(`![Banner](${url})`);
      expect(html).not.toContain("<img");
      expect(html).not.toContain("src=");
      expect(html).toContain("<span>Banner</span>");
    },
  );

  it("blocks dangerous inline image URL inside a paragraph", () => {
    const html = renderHtml("Before ![Inline](javascript:alert(1)) after");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("src=");
    expect(html).toContain("<span>Inline</span>");
  });

  it("escapes raw HTML/script tags in paragraphs and code blocks", () => {
    const html = renderHtml('<script>alert("xss")</script>');
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  });

  it("renders safe https links with target=_blank and rel=noopener noreferrer", () => {
    const html = renderHtml("Visit [TasksCare](https://taskscare.com/about)");
    expect(html).toContain('href="https://taskscare.com/about"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain(">TasksCare</a>");
  });

  it("renders safe relative and hash links without external target/rel", () => {
    const relHtml = renderHtml("[Blogs](/blogs/launch)");
    expect(relHtml).toContain('href="/blogs/launch"');
    expect(relHtml).not.toContain('target="_blank"');
    expect(relHtml).not.toContain("noopener");

    const hashHtml = renderHtml("[Jump](#getting-started)");
    expect(hashHtml).toContain('href="#getting-started"');
    expect(hashHtml).not.toContain('target="_blank"');
  });

  it("wires onInternalNavigate for plain left-click on internal links only", () => {
    const onInternalNavigate = vi.fn();
    const tree = renderMarkdown(
      "See [Withdrawal Guide](/blogs/how-to-withdraw-bkash-nagad-usdt), [Jump](#faq), and [External](https://example.com).",
      { onInternalNavigate },
    );

    const anchors = findElements(tree, (el) => el.type === "a");
    expect(anchors).toHaveLength(3);

    const [internalAnchor, hashAnchor, externalAnchor] = anchors;
    expect(typeof internalAnchor.props.onClick).toBe("function");
    expect(hashAnchor.props.onClick).toBeUndefined();
    expect(externalAnchor.props.onClick).toBeUndefined();

    const plainPreventDefault = vi.fn();
    (internalAnchor.props.onClick as (e: Record<string, unknown>) => void)({
      button: 0,
      defaultPrevented: false,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault: plainPreventDefault,
    });
    expect(plainPreventDefault).toHaveBeenCalledTimes(1);
    expect(onInternalNavigate).toHaveBeenCalledWith("/blogs/how-to-withdraw-bkash-nagad-usdt");

    const modifiedPreventDefault = vi.fn();
    (internalAnchor.props.onClick as (e: Record<string, unknown>) => void)({
      button: 0,
      defaultPrevented: false,
      metaKey: true,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault: modifiedPreventDefault,
    });
    expect(modifiedPreventDefault).not.toHaveBeenCalled();
    expect(onInternalNavigate).toHaveBeenCalledTimes(1);
  });

  it("renders safe https standalone images inside figure with figcaption", () => {
    const html = renderHtml("![TasksCare Logo](https://taskscare.com/logo.png)");
    expect(html).toContain("<figure");
    expect(html).toContain("<img");
    expect(html).toContain('src="https://taskscare.com/logo.png"');
    expect(html).toContain('alt="TasksCare Logo"');
    expect(html).toContain("<figcaption");
  });
});

describe("renderMarkdown block & inline rendering", () => {
  it("renders headings with deterministic slug IDs and no redundant scroll-mt-24", () => {
    const html = renderHtml("# Welcome Guide\n## Getting Started\n### Step One");
    expect(html).toContain('<h1 id="welcome-guide"');
    expect(html).toContain('<h2 id="getting-started"');
    expect(html).toContain('<h3 id="step-one"');
    expect(html).not.toContain("scroll-mt-24");
  });

  it("strips leading H1 even when wording differs from stripLeadingTitle and preserves H2 levels", () => {
    const md = [
      "",
      "# How to Withdraw: bKash, Nagad, Rocket, Upay, Bank, USDT",
      "",
      "Intro paragraph.",
      "",
      "## Mobile wallets",
      "Details.",
      "",
      "## Bank transfer",
      "Details.",
      "",
      "## USDT",
      "Details.",
    ].join("\n");

    const options = {
      headingLevelOffset: 1,
      stripLeadingTitle: "How to Withdraw on TasksCare: bKash, Nagad, Bank, USDT",
    };

    const html = renderHtml(md, options);
    expect(html).not.toContain("How to Withdraw: bKash, Nagad, Rocket");
    expect(html).toContain('<h2 id="mobile-wallets"');
    expect(html).toContain('<h2 id="bank-transfer"');
    expect(html).toContain('<h2 id="usdt"');
    expect(html).not.toContain("<h3 ");

    const headings = extractMarkdownHeadings(md, options);
    expect(headings).toEqual([
      { id: "mobile-wallets", text: "Mobile wallets", level: 2 },
      { id: "bank-transfer", text: "Bank transfer", level: 2 },
      { id: "usdt", text: "USDT", level: 2 },
    ]);
  });

  it("renders nested inline formatting like bold code and italic links", () => {
    const html = renderHtml(
      "Use **`create_task_atomic`** and read *[our guide](/about)* plus ~~*deprecated*~~.",
    );
    expect(html).toContain("<strong><code");
    expect(html).toContain(">create_task_atomic</code></strong>");
    expect(html).not.toContain("`create_task_atomic`");
    expect(html).toContain('<em><a href="/about"');
    expect(html).toContain(">our guide</a></em>");
    expect(html).toContain("<del><em>deprecated</em></del>");
  });

  it("renders bullet lists and ordered lists with list-outside hanging indents", () => {
    const html = renderHtml("- Alpha\n* Beta\n\n1. First\n2. Second");
    expect(html).toContain("<ul");
    expect(html).toContain("list-outside");
    expect(html).toContain("pl-5");
    expect(html).not.toContain("list-inside");
    expect(html).toContain(">Alpha</li>");
    expect(html).toContain(">Beta</li>");
    expect(html).toContain("<ol");
    expect(html).toContain(">First</li>");
    expect(html).toContain(">Second</li>");
  });

  it("renders inline code and accessible fenced code blocks with language class", () => {
    const html = renderHtml("Use `npm test`:\n```ts\nconst total = 1 + 2;\n```");
    expect(html).toContain("<code");
    expect(html).toContain(">npm test</code>");
    expect(html).toContain("<pre");
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Code example"');
    expect(html).toContain("overscroll-x-contain");
    expect(html).toContain('class="language-ts"');
    expect(html).toContain("const total = 1 + 2;");
  });

  it("renders bold, italic, strikethrough, blockquotes, and responsive GFM tables", () => {
    const md = [
      "**Bold** *Italic* ~~Old~~",
      "> Quoted wisdom",
      "| Plan | Price |",
      "| :--- | ---: |",
      "| Pro | $10 |",
    ].join("\n");
    const html = renderHtml(md);
    expect(html).toContain("<strong>Bold</strong>");
    expect(html).toContain("<em>Italic</em>");
    expect(html).toContain("<del>Old</del>");
    expect(html).toContain("<blockquote");
    expect(html).toContain("scroll-fade-x");
    expect(html).toContain("min-w-[32rem]");
    expect(html).not.toContain("min-w-max");
    expect(html).toContain("<table");
    expect(html).toContain(">Plan</th>");
    expect(html).toContain(">$10</td>");
  });

  it("collapses blank lines without emitting spacer divs and handles null/undefined safely", () => {
    const html = renderHtml("## Heading\n\n\nOpening paragraph.\n\nSecond paragraph.");
    expect(html).not.toContain('class="h-3"');
    expect(html).not.toContain("aria-hidden");
    expect(html).toContain(">Heading</h2>");
    expect(html).toContain(">Opening paragraph.</p>");
    expect(html).toContain(">Second paragraph.</p>");

    expect(renderHtml(null)).toBe("");
    expect(renderHtml(undefined)).toBe("");
  });
});

describe("extractMarkdownHeadings & estimateReadingTime", () => {
  it("extracts headings, deduplicates slugs, ignores fenced code, and strips leading title", () => {
    const md = [
      "# Main Title",
      "```md",
      "# Fake Heading Inside Code",
      "```",
      "## Overview",
      "## Overview",
    ].join("\n");

    const headings = extractMarkdownHeadings(md, {
      stripLeadingTitle: "main title",
    });

    expect(headings).toEqual([
      { id: "overview", text: "Overview", level: 2 },
      { id: "overview-2", text: "Overview", level: 2 },
    ]);
  });

  it("estimates reading time with a 1-minute floor", () => {
    expect(estimateReadingTime("")).toBe(1);
    expect(estimateReadingTime(null)).toBe(1);
    expect(estimateReadingTime("word ".repeat(450))).toBe(3);
  });
});
