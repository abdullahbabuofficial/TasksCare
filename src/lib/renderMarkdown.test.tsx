import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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

  it("renders safe https images cleanly", () => {
    const html = renderHtml("![TasksCare Logo](https://taskscare.com/logo.png)");
    expect(html).toContain("<img");
    expect(html).toContain('src="https://taskscare.com/logo.png"');
    expect(html).toContain('alt="TasksCare Logo"');
  });
});

describe("renderMarkdown block & inline rendering", () => {
  it("renders headings with deterministic slug IDs", () => {
    const html = renderHtml("# Welcome Guide\n## Getting Started\n### Step One");
    expect(html).toContain('<h1 id="welcome-guide"');
    expect(html).toContain('<h2 id="getting-started"');
    expect(html).toContain('<h3 id="step-one"');
  });

  it("renders bullet lists and ordered lists", () => {
    const html = renderHtml("- Alpha\n* Beta\n\n1. First\n2. Second");
    expect(html).toContain("<ul");
    expect(html).toContain(">Alpha</li>");
    expect(html).toContain(">Beta</li>");
    expect(html).toContain("<ol");
    expect(html).toContain(">First</li>");
    expect(html).toContain(">Second</li>");
  });

  it("renders inline code and fenced code blocks with language class", () => {
    const html = renderHtml("Use `npm test`:\n```ts\nconst total = 1 + 2;\n```");
    expect(html).toContain("<code");
    expect(html).toContain(">npm test</code>");
    expect(html).toContain("<pre");
    expect(html).toContain('class="language-ts"');
    expect(html).toContain("const total = 1 + 2;");
  });

  it("renders bold, italic, strikethrough, blockquotes, and GFM tables", () => {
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
    expect(html).toContain("<table");
    expect(html).toContain(">Plan</th>");
    expect(html).toContain(">$10</td>");
  });

  it("handles null and undefined input safely", () => {
    expect(renderHtml(null)).toContain("<div");
    expect(renderHtml(undefined)).toContain("<div");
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
