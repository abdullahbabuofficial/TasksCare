/**
 * PublicBlog – standalone blog reader accessible without authentication.
 *
 * Routes handled internally:
 *   /blogs          → post listing
 *   /blogs/:slug    → single post detail
 *
 * Public route transitions use `usePublicNavigate()` from `PublicSite`; auth
 * links (`/sign-in`, `/sign-up`) use standard `<a href>` navigations so the
 * full app (with AppProvider) initializes cleanly.
 */

import React, { useState, useEffect, useCallback, useId, useMemo, useRef } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Info,
  List,
  LogIn,
  Mail,
  RefreshCw,
  Search,
  Share2,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { EmptyState } from "../../components/EmptyState";
import { BlogCardSkeleton, BlogDetailSkeleton } from "../../components/LoadingSkeletons";
import { applyPublicMeta, usePublicNavigate } from "./PublicSite";
import { fetchPublishedBlogPostsRemote, type BlogPostRow } from "@/lib/api/mutationApi";
import { submitBlogSubscriptionRemote } from "@/lib/api/newsletterApi";
import {
  renderMarkdown,
  extractMarkdownHeadings,
  estimateReadingTime,
} from "@/lib/renderMarkdown";
import {
  CANONICAL_SITE_ORIGIN,
  prefersReducedMotion,
  safeDecodeURIComponent,
  shouldHandleClientNavigation,
  stripBasePath,
} from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { isValidEmail } from "@/lib/validators";

// ── constants & helpers ──────────────────────────────────────────────────────

const BLOG_LIST_DESCRIPTION =
  "How to earn more on TasksCare, withdrawal guides, success stories, escrow explained, and the three-level referral program.";
const POSTS_PER_PAGE = 9;

type BlogTopicId =
  | "all"
  | "getting-started"
  | "payouts"
  | "escrow"
  | "referrals"
  | "stories";

const BLOG_TOPICS: readonly { id: BlogTopicId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "getting-started", label: "Getting Started" },
  { id: "payouts", label: "Payouts" },
  { id: "escrow", label: "Escrow" },
  { id: "referrals", label: "Referrals" },
  { id: "stories", label: "Stories" },
] as const;

const TOPIC_PATTERNS: Record<Exclude<BlogTopicId, "all">, RegExp> = {
  payouts:
    /\b(withdraw|withdrawal|payout|payouts|bkash|nagad|rocket|upay|usdt|bank|cash[- ]?out|payment)\b/i,
  escrow:
    /\b(escrow|escrow-funded|funded|trust|refund|atomic|campaign budget)\b/i,
  referrals:
    /\b(referral|referrals|refer|commission|commissions|invite|three-level)\b/i,
  stories:
    /\b(story|stories|success|journey|case[- ]?study|earner|in-60-days)\b/i,
  "getting-started":
    /\b(how-taskscare-works|getting-started|start|guide|tips|earn-more|step|steps|beginner|walkthrough|how to earn)\b/i,
};

function matchesBlogTopic(post: BlogPostRow, topic: BlogTopicId): boolean {
  if (topic === "all") return true;
  const searchableMeta = `${post.slug} ${post.title} ${post.excerpt}`;
  return TOPIC_PATTERNS[topic].test(searchableMeta);
}

function getPrimaryPostTopic(post: BlogPostRow): BlogTopicId {
  const orderedTopics: Exclude<BlogTopicId, "all">[] = [
    "payouts",
    "escrow",
    "referrals",
    "stories",
    "getting-started",
  ];
  for (const topic of orderedTopics) {
    if (matchesBlogTopic(post, topic)) {
      return topic;
    }
  }
  return "all";
}

function getPostTopicBadgeLabel(post: BlogPostRow): string {
  const topic = getPrimaryPostTopic(post);
  if (topic === "all") return "TasksCare Guide";
  return BLOG_TOPICS.find((t) => t.id === topic)?.label ?? "TasksCare Guide";
}

function getRelatedPosts(
  current: BlogPostRow,
  pool: BlogPostRow[],
  max = 3,
): BlogPostRow[] {
  const candidates = pool.filter((p) => p.slug !== current.slug);
  if (candidates.length === 0) return [];
  const currentTopic = getPrimaryPostTopic(current);
  const scored = candidates.map((post, idx) => ({
    post,
    sameTopic: currentTopic !== "all" && matchesBlogTopic(post, currentTopic) ? 1 : 0,
    idx,
  }));
  scored.sort((a, b) => b.sameTopic - a.sameTopic || a.idx - b.idx);
  return scored.slice(0, max).map((entry) => entry.post);
}

// Built-in offline snapshots for the 3 footer-linked core policy & payout guides
// so critical documentation never dead-ends if live blog storage is temporarily unreachable.
const CORE_GUIDE_FALLBACKS: Record<string, BlogPostRow> = {
  "why-escrow-funded": {
    id: "fallback-why-escrow-funded",
    title: "Why Every TasksCare Campaign is Escrow-Funded",
    slug: "why-escrow-funded",
    excerpt:
      "Escrow keeps the platform fair for both sides. Here is how full reward budgets are reserved upfront at the database level.",
    content: `# Why Every TasksCare Campaign is Escrow-Funded

Every paying microtask platform faces the same question: how do you guarantee workers get paid for valid work *before* they spend their time? On TasksCare, the answer is **mandatory upfront escrow**.

## What escrow means on TasksCare

When an agent or client creates a campaign with 100 slots paying $0.50 each, **the full $50 reward pool is reserved from their wallet at task creation** — before the campaign ever goes live. If the balance is not there, the campaign cannot be published.

## Database-level protection

Escrow is enforced atomically in Postgres rather than relying on manual promises:

- **\`create_task_atomic\`** debits the campaign budget and creates the task in a single transaction.
- **\`submit_task_proof_atomic\`** tracks slot capacity when workers submit proof, and approved submissions credit your wallet directly from the escrowed pool.

## Automatic refunds on unused slots

If a campaign expires with unfilled slots or is archived early, unspent funds are refunded automatically to the agent's wallet via **\`auto_expire_tasks\`** or **\`archive_task\`**.

## What this means for workers

1. Every live task card already has its reward pool funded.
2. Agents cannot withdraw reserved campaign funds while a task is active.
3. Approved submissions credit your wallet immediately instead of waiting on later collection.

Ready to start? [Create a free account](/sign-up) or review our [withdrawal guide](/blogs/how-to-withdraw-bkash-nagad-usdt).`,
    cover_image_url: null,
    author_id: null,
    published: true,
    created_at: "2026-05-01T00:00:00.000Z",
    updated_at: "2026-05-01T00:00:00.000Z",
  },
  "how-to-withdraw-bkash-nagad-usdt": {
    id: "fallback-how-to-withdraw-bkash-nagad-usdt",
    title: "How to Withdraw on TasksCare: bKash, Nagad, Bank, USDT",
    slug: "how-to-withdraw-bkash-nagad-usdt",
    excerpt:
      "A concise walkthrough of all seven withdrawal methods — minimums, timing, account setup, and troubleshooting.",
    content: `# How to Withdraw: bKash, Nagad, Rocket, Upay, Bank, USDT

TasksCare supports seven payout methods so you can cash out locally in Bangladesh or globally with stablecoins.

## Mobile wallets — bKash, Nagad, Rocket, Upay

Add your 11-digit personal wallet number in **Settings → Payment methods**, then choose that wallet on the Withdraw page.

- **Minimum withdrawal**: $5 (≈ ৳600)
- **Processing time**: 24–48 hours after admin review
- **Platform fee**: $0 from TasksCare (standard wallet cash-out fees may apply on your provider)

## Bank transfer

For larger payouts, enter your bank name, 10–20 digit account number, branch (optional), and an account holder name that matches your verified KYC profile. Bank transfers typically settle within 1–2 business days after approval.

## USDT (TRC20 / ERC20)

Two Tether networks are supported:

- **TRC20** (TRON): lowest network fee; address starts with \`T\` (34 characters).
- **ERC20** (Ethereum): higher network fee; address starts with \`0x\` (42 characters).

> **Important**: Only send USDT to an address matching the selected network. Cross-network transfers cannot be recovered.

## Troubleshooting delayed or rejected payouts

- **Pending past 48 hours**: reach out via [Contact](/contact) so our team can check for KYC or review holds.
- **Name mismatch**: ensure your saved payout account name matches your verified KYC profile before resubmitting.
- **Backup method**: save at least two payout methods so provider downtime never blocks your withdrawal.`,
    cover_image_url: null,
    author_id: null,
    published: true,
    created_at: "2026-04-30T00:00:00.000Z",
    updated_at: "2026-04-30T00:00:00.000Z",
  },
  "three-level-referrals": {
    id: "fallback-three-level-referrals",
    title: "Refer Friends and Earn — Three-Level Commissions Explained",
    slug: "three-level-referrals",
    excerpt:
      "Invite a friend and earn automatic commissions across three referral tiers on every approved task they complete.",
    content: `# Refer Friends and Earn — Three-Level Commissions Explained

Instead of a one-time signup bonus, TasksCare pays automatic commissions across **three referral levels** whenever your invited network completes approved tasks.

## How the three tiers work

Anyone who registers through your invite link becomes your **Level 1** referral. Friends they invite become **Level 2**, and one tier deeper becomes **Level 3**.

| Level | Commission | Example on $1.00 earned |
| :--- | :---: | ---: |
| Level 1 (direct invite) | 20% | $0.20 |
| Level 2 (invite's invite) | 5% | $0.05 |
| Level 3 (third tier) | 2% | $0.02 |

Live commission percentages are always displayed on your Referrals dashboard.

## How to share your link

Open the Referrals page in your account to access your personal invite URL, in-person QR code, and quick share buttons. Self-referrals and duplicate accounts are automatically blocked by anti-fraud checks.

## Tips for higher conversion

1. **Share personally** with friends who want flexible microtask work rather than sending cold bulk links.
2. **Help Level 1 invites complete KYC and their first withdrawal** so they stay active long-term.
3. **Explain [how escrow protects earnings](/blogs/why-escrow-funded)** so new workers know rewards are funded upfront.

Ready to grow your network? [Create a free account](/sign-up) to get your invite link.`,
    cover_image_url: null,
    author_id: null,
    published: true,
    created_at: "2026-05-02T00:00:00.000Z",
    updated_at: "2026-05-02T00:00:00.000Z",
  },
};

type ParsedBlogRoute =
  | { kind: "list" }
  | { kind: "post"; slug: string }
  | { kind: "invalid" };

function parseBlogRoute(pathname: string): ParsedBlogRoute {
  const stripped = stripBasePath(pathname);
  const parts = stripped.split("/").filter(Boolean);
  if (parts.length === 0 || (parts.length === 1 && parts[0] === "blogs")) {
    return { kind: "list" };
  }
  if (parts[0] === "blogs" && parts.length === 2) {
    const decoded = safeDecodeURIComponent(parts[1]);
    if (decoded === null || !decoded.trim()) {
      return { kind: "invalid" };
    }
    return { kind: "post", slug: decoded };
  }
  if (parts[0] === "blogs" && parts.length > 2) {
    return { kind: "invalid" };
  }
  return { kind: "list" };
}

function readSearchQueryFromUrl(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q") ?? "";
}

function isSafeImageUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function formatPostDate(iso: string, month: "short" | "long"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month,
    day: "numeric",
  });
}

function scrollToTop() {
  window.scrollTo({
    top: 0,
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}

// ── post card ────────────────────────────────────────────────────────────────

const FALLBACK_COVER_TONES = [
  {
    bg: "from-primary/15 via-primary/[0.06] to-muted/60",
    iconBg: "bg-primary/15 text-primary ring-primary/20",
  },
  {
    bg: "from-info/15 via-info/[0.06] to-muted/60",
    iconBg: "bg-info/15 text-info ring-info/20",
  },
  {
    bg: "from-success/15 via-success/[0.06] to-muted/60",
    iconBg: "bg-success/15 text-success ring-success/20",
  },
  {
    bg: "from-warning/15 via-accent/[0.08] to-muted/60",
    iconBg: "bg-warning/15 text-warning-text ring-warning/20",
  },
] as const;

function PostCard({
  post,
  index,
  onNavigate,
  headingAs = "h2",
}: {
  post: BlogPostRow;
  index: number;
  onNavigate: (post: BlogPostRow) => void;
  headingAs?: "h2" | "h3";
}) {
  const readMins = estimateReadingTime(post.content);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [post.cover_image_url]);

  const href = buildFullPath(`/blogs/${encodeURIComponent(post.slug)}`);
  const formattedDate = formatPostDate(post.created_at, "short");
  const safeCoverUrl =
    isSafeImageUrl(post.cover_image_url) && !imgFailed ? post.cover_image_url : null;
  const fallbackTone = FALLBACK_COVER_TONES[index % FALLBACK_COVER_TONES.length];
  const topicLabel = getPostTopicBadgeLabel(post);
  const Heading = headingAs;

  return (
    <a
      href={href}
      onClick={(event) => {
        if (!shouldHandleClientNavigation(event)) return;
        event.preventDefault();
        onNavigate(post);
      }}
      className="group flex h-full min-w-0 flex-col gap-0 overflow-hidden rounded-2xl border border-border/80 bg-card text-card-foreground shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="relative h-36 w-full shrink-0 overflow-hidden border-b border-border/50 bg-muted">
        {safeCoverUrl ? (
          <img
            src={safeCoverUrl}
            alt={post.title}
            width={640}
            height={360}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            aria-hidden="true"
            className={`relative flex h-full w-full flex-col items-start justify-between bg-gradient-to-br p-5 ${fallbackTone.bg}`}
          >
            <span className="inline-flex items-center rounded-full border border-border/60 bg-card/85 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur-xs">
              {topicLabel}
            </span>
            <span
              className={`flex size-10 items-center justify-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105 ${fallbackTone.iconBg}`}
            >
              <BookOpen className="size-5" />
            </span>
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-5">
        <Heading className="break-words text-lg font-semibold leading-snug tracking-tight transition-colors group-hover:text-primary">
          {post.title}
        </Heading>
        {post.excerpt && (
          <p className="line-clamp-3 flex-1 break-words text-sm leading-relaxed text-muted-foreground">
            {post.excerpt}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            {formattedDate && (
              <Badge
                variant="outline"
                className="gap-1 whitespace-nowrap border-border/60 bg-muted text-xs tabular-nums text-muted-foreground"
              >
                <Calendar className="size-3 shrink-0" aria-hidden="true" />
                <time dateTime={post.created_at}>{formattedDate}</time>
              </Badge>
            )}
            <span className="flex items-center gap-1 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
              <Clock className="size-3 shrink-0" aria-hidden="true" />
              {readMins} min read
            </span>
          </div>
          <ArrowRight
            className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
            aria-hidden="true"
          />
        </div>
      </div>
    </a>
  );
}

// ── newsletter ───────────────────────────────────────────────────────────────

function NewsletterSignup() {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const inFlightRef = useRef(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlightRef.current) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setError("");
    try {
      await submitBlogSubscriptionRemote(normalizedEmail);
      setSubmitted(true);
      setEmail("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not subscribe right now. Please try again shortly.",
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Card className="gap-0 rounded-2xl border-primary/20 bg-primary/[0.04] p-5 shadow-xs sm:p-6">
      {submitted ? (
        <div
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold">Subscribed to TasksCare blog news.</p>
              <p className="text-xs text-muted-foreground">
                We saved your email for future blog updates.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full sm:w-auto [@media(pointer:coarse)]:min-h-11"
            onClick={() => {
              setSubmitted(false);
              setError("");
            }}
          >
            Subscribe another email
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="min-w-0">
            <label
              htmlFor={inputId}
              className="flex items-center gap-2 text-base font-semibold leading-snug text-foreground"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Mail className="size-4" aria-hidden="true" />
              </span>
              Blog news
            </label>
            <p className="mt-1 text-sm text-muted-foreground">
              Get new earning guides, payout walkthroughs, and platform updates in your inbox.
            </p>
          </div>
          <div className="w-full sm:max-w-md lg:shrink-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Input
                id={inputId}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="send"
                placeholder="you@example.com"
                value={email}
                disabled={submitting}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (error) setError("");
                }}
                className={
                  error
                    ? "h-11 w-full min-w-0 border-destructive bg-card sm:flex-1"
                    : "h-11 w-full min-w-0 bg-card sm:flex-1"
                }
              />
              <Button
                type="submit"
                loading={submitting}
                className="h-11 w-full shrink-0 font-semibold sm:w-auto"
              >
                {!submitting && <Mail className="size-4" aria-hidden="true" />}
                {submitting ? "Subscribing…" : "Subscribe"}
              </Button>
            </div>
            {error && (
              <p id={errorId} role="alert" className="mt-1.5 text-xs text-destructive">
                {error}
              </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              No spam — unsubscribe anytime.
            </p>
          </div>
        </form>
      )}
    </Card>
  );
}

// ── error & not-found cards ──────────────────────────────────────────────────

function LoadErrorCard({
  message,
  isLoading,
  onRetry,
  onNavigatePath,
}: {
  message: string;
  isLoading: boolean;
  onRetry: () => void;
  onNavigatePath: (path: string) => void;
}) {
  const contactHref = buildFullPath("/contact");
  return (
    <Card role="alert" className="mx-auto max-w-lg gap-0 p-6 text-center sm:p-8">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertCircle className="size-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-lg font-semibold">Unable to load articles</h2>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button type="button" loading={isLoading} onClick={onRetry}>
          {!isLoading && <RefreshCw className="size-4" aria-hidden="true" />}
          Try again
        </Button>
        <Button asChild variant="outline">
          <a
            href={contactHref}
            onClick={(event) => {
              if (!shouldHandleClientNavigation(event)) return;
              event.preventDefault();
              onNavigatePath(contactHref);
            }}
          >
            Contact support
          </a>
        </Button>
      </div>
    </Card>
  );
}

function PostLoadErrorCard({
  message,
  isLoading,
  onRetry,
  onBackToList,
}: {
  message: string;
  isLoading: boolean;
  onRetry: () => void;
  onBackToList: () => void;
}) {
  const blogsHref = buildFullPath("/blogs");
  return (
    <Card role="alert" className="mx-auto max-w-lg gap-0 p-6 text-center sm:p-8">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertCircle className="size-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-2xl font-semibold sm:text-3xl">
        Unable to load this article
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row sm:flex-wrap">
        <Button asChild className="w-full sm:w-auto">
          <a
            href={blogsHref}
            onClick={(event) => {
              if (!shouldHandleClientNavigation(event)) return;
              event.preventDefault();
              onBackToList();
            }}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to all articles
          </a>
        </Button>
        <Button
          type="button"
          variant="outline"
          loading={isLoading}
          onClick={onRetry}
          className="w-full sm:w-auto"
        >
          {!isLoading && <RefreshCw className="size-4" aria-hidden="true" />}
          Try again
        </Button>
      </div>
    </Card>
  );
}

function ArticleNotFound({ onBrowseAll }: { onBrowseAll: () => void }) {
  useEffect(() => {
    applyPublicMeta({
      title: "Article not found · Blog — TasksCare",
      description: "The requested blog article could not be found.",
      canonicalPath: "/blogs",
      noindex: true,
    });
  }, []);

  const blogsHref = buildFullPath("/blogs");

  return (
    <Card className="mx-auto max-w-lg gap-0 p-6 text-center sm:p-10">
      <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <BookOpen className="size-7" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold sm:text-3xl">Article not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This article may have been removed or the link may be incorrect.
      </p>
      <div className="mt-6">
        <Button asChild>
          <a
            href={blogsHref}
            onClick={(event) => {
              if (!shouldHandleClientNavigation(event)) return;
              event.preventDefault();
              onBrowseAll();
            }}
          >
            Browse all posts
          </a>
        </Button>
      </div>
    </Card>
  );
}

// ── post list ────────────────────────────────────────────────────────────────

function PostList({
  posts,
  isLoading,
  loadError,
  onRetry,
  onPostClick,
  onNavigatePath,
}: {
  posts: BlogPostRow[];
  isLoading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onPostClick: (post: BlogPostRow) => void;
  onNavigatePath: (path: string) => void;
}) {
  const [query, setQuery] = useState<string>(readSearchQueryFromUrl);
  const [activeTopic, setActiveTopic] = useState<BlogTopicId>("all");
  const [visibleCount, setVisibleCount] = useState(POSTS_PER_PAGE);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const trimmedQuery = query.trim();

  // Keep `?q=` synchronized via replaceState cleanly without trailing whitespace.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (trimmedQuery) {
      params.set("q", trimmedQuery);
    } else {
      params.delete("q");
    }
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }, [trimmedQuery]);

  // Sync search input when navigating browser history back/forward.
  useEffect(() => {
    const onPop = () => {
      setQuery(readSearchQueryFromUrl());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Reset pagination when the search query or topic filter changes.
  useEffect(() => {
    setVisibleCount(POSTS_PER_PAGE);
  }, [trimmedQuery, activeTopic]);

  // Focus search on `/` shortcut when user is not already typing in a field.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filtered = useMemo(() => {
    const needle = trimmedQuery.toLowerCase();
    return posts.filter((p) => {
      if (!matchesBlogTopic(p, activeTopic)) return false;
      if (!needle) return true;
      return (
        p.title.toLowerCase().includes(needle) ||
        p.excerpt.toLowerCase().includes(needle) ||
        p.content.toLowerCase().includes(needle)
      );
    });
  }, [posts, trimmedQuery, activeTopic]);

  const visiblePosts = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );
  const hasMore = visibleCount < filtered.length;
  const hasActiveFilter = Boolean(trimmedQuery) || activeTopic !== "all";
  const activeTopicLabel =
    BLOG_TOPICS.find((topic) => topic.id === activeTopic)?.label ?? "All";

  const clearSearch = useCallback(() => {
    setQuery("");
    searchInputRef.current?.focus();
  }, []);

  const resetFilters = useCallback(() => {
    setQuery("");
    setActiveTopic("all");
    searchInputRef.current?.focus();
  }, []);

  const homeHref = buildFullPath("/");
  const contactHref = buildFullPath("/contact");

  return (
    <div>
      {/* Full-bleed Hero */}
      <section className="relative isolate overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06]">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48 bg-[radial-gradient(ellipse_60%_60%_at_50%_-20%,color-mix(in_srgb,var(--primary)_15%,transparent),transparent)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-12 text-center sm:px-6 sm:py-16">
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"
          >
            Blog
          </Badge>
          <h1 className="mt-4 text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl lg:text-5xl">
            TasksCare Blog
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Tips, updates, and guides from the TasksCare team — no account needed.
          </p>

          {/* Search */}
          <div className="relative mx-auto mt-6 max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              ref={searchInputRef}
              type="search"
              aria-label="Search blog posts"
              enterKeyHint="search"
              className="h-11 rounded-xl bg-card pl-10 pr-11 shadow-xs [&::-webkit-search-cancel-button]:hidden"
              placeholder="Search posts…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  setQuery("");
                }
              }}
            />
            {query && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Clear search"
                className="absolute inset-y-0 right-0 h-full w-11 rounded-l-none rounded-r-xl"
                onClick={clearSearch}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>

          {/* Topic Filter Pills */}
          <div
            role="group"
            aria-label="Filter articles by topic"
            className="scroll-fade-x scrollbar-none -mx-4 mt-5 flex items-center gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0"
          >
            {BLOG_TOPICS.map((topic) => {
              const isSelected = activeTopic === topic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveTopic(topic.id)}
                  className={
                    isSelected
                      ? "inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:min-h-9"
                      : "inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border border-border/80 bg-card/90 px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:min-h-9"
                  }
                >
                  {topic.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
        {/* Results / States */}
        {loadError ? (
          <LoadErrorCard
            message={loadError}
            isLoading={isLoading}
            onRetry={onRetry}
            onNavigatePath={onNavigatePath}
          />
        ) : isLoading ? (
          <div className="space-y-4">
            <div className="min-h-5" aria-hidden="true" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <BlogCardSkeleton key={n} />
              ))}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          hasActiveFilter ? (
            <div className="rounded-2xl border border-dashed px-4">
              <EmptyState
                icon={BookOpen}
                headingAs="h2"
                title="No matching articles"
                description={
                  trimmedQuery && activeTopic !== "all"
                    ? `No posts in ${activeTopicLabel} matched "${trimmedQuery}". Try another keyword or view all topics.`
                    : trimmedQuery
                      ? `No posts matched "${trimmedQuery}". Try a different keyword.`
                      : `No posts are listed under ${activeTopicLabel} yet.`
                }
                actionLabel={
                  trimmedQuery && activeTopic !== "all"
                    ? "Reset filters"
                    : trimmedQuery
                      ? "Clear search"
                      : "Show all topics"
                }
                onAction={resetFilters}
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed px-4">
              <EmptyState
                icon={BookOpen}
                headingAs="h2"
                title="No blog posts published yet"
                description="Check back soon for earning guides, payout walkthroughs, and platform updates."
                actionLabel="Go home"
                actionHref={homeHref}
                onAction={() => onNavigatePath(homeHref)}
                secondaryAction={{
                  label: "Contact us",
                  href: contactHref,
                  onClick: () => onNavigatePath(contactHref),
                }}
              />
            </div>
          )
        ) : (
          <div className="space-y-4">
            <p
              className="min-h-5 text-xs tabular-nums text-muted-foreground"
              role="status"
              aria-live="polite"
            >
              Showing {visiblePosts.length} of {filtered.length}{" "}
              {filtered.length === 1 ? "article" : "articles"}
              {activeTopic !== "all" && ` in ${activeTopicLabel}`}
              {trimmedQuery && ` matching "${trimmedQuery}"`}
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visiblePosts.map((post, idx) => (
                <PostCard key={post.id} post={post} index={idx} onNavigate={onPostClick} />
              ))}
            </div>
            {hasMore && (
              <div className="flex justify-center pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto [@media(pointer:coarse)]:min-h-11"
                  onClick={() => setVisibleCount((prev) => prev + POSTS_PER_PAGE)}
                >
                  Show more articles
                </Button>
              </div>
            )}
          </div>
        )}

        <NewsletterSignup />
      </div>
    </div>
  );
}

// ── post detail ──────────────────────────────────────────────────────────────

function PostDetail({
  post,
  relatedPosts,
  isFallback = false,
  isRetrying = false,
  onRetryLive,
  onBack,
  onSelectPost,
  onNavigatePath,
}: {
  post: BlogPostRow;
  relatedPosts: BlogPostRow[];
  isFallback?: boolean;
  isRetrying?: boolean;
  onRetryLive?: () => void;
  onBack: () => void;
  onSelectPost: (post: BlogPostRow) => void;
  onNavigatePath: (path: string) => void;
}) {
  const readMins = estimateReadingTime(post.content);
  const [copied, setCopied] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [reduceMotion, setReduceMotion] = useState<boolean>(prefersReducedMotion);

  const articleBodyRef = useRef<HTMLDivElement>(null);
  const tocDetailsRef = useRef<HTMLDetailsElement>(null);
  const isSharingRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCoverFailed(false);
    setProgress(0);
    if (tocDetailsRef.current) {
      tocDetailsRef.current.open = false;
    }
  }, [post.id, post.cover_image_url]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduceMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReduceMotion(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Subtle top reading progress indicator calculated strictly from the prose body.
  useEffect(() => {
    if (reduceMotion) return;
    let frameId: number | null = null;
    const updateProgress = () => {
      frameId = null;
      const el = articleBodyRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const totalDistance = el.offsetHeight - viewportHeight * 0.6;
      if (totalDistance <= 0) {
        setProgress(rect.top <= viewportHeight * 0.4 ? 1 : 0);
        return;
      }
      const headerOffset = 65;
      const raw = (headerOffset - rect.top) / totalDistance;
      setProgress(Math.min(1, Math.max(0, raw)));
    };

    const onScroll = () => {
      if (frameId === null) {
        frameId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [reduceMotion, post.id]);

  // Apply per-post SEO metadata and structured data.
  useEffect(() => {
    const canonicalPath = `/blogs/${encodeURIComponent(post.slug)}`;
    const canonicalUrl = `${CANONICAL_SITE_ORIGIN}${canonicalPath}`;
    const description = post.excerpt?.trim() || post.title;
    const publishedIso = post.created_at;
    const modifiedIso = post.updated_at || post.created_at;

    applyPublicMeta({
      title: `${post.title} · Blog — TasksCare`,
      description,
      canonicalPath,
      ogType: "article",
      ogImage: isSafeImageUrl(post.cover_image_url) ? post.cover_image_url : undefined,
      publishedTime: publishedIso,
      noindex: false,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: post.title,
          description,
          mainEntityOfPage: {
            "@type": "WebPage",
            "@id": canonicalUrl,
          },
          url: canonicalUrl,
          datePublished: publishedIso,
          dateModified: modifiedIso,
          ...(isSafeImageUrl(post.cover_image_url) ? { image: [post.cover_image_url] } : {}),
          author: {
            "@type": "Organization",
            name: "TasksCare",
            url: CANONICAL_SITE_ORIGIN,
          },
          publisher: {
            "@type": "Organization",
            name: "TasksCare",
            url: CANONICAL_SITE_ORIGIN,
          },
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: CANONICAL_SITE_ORIGIN,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: "Blog",
              item: `${CANONICAL_SITE_ORIGIN}/blogs`,
            },
            {
              "@type": "ListItem",
              position: 3,
              name: post.title,
              item: canonicalUrl,
            },
          ],
        },
      ],
    });
  }, [post]);

  const markdownOptions = useMemo(
    () => ({
      headingLevelOffset: 1,
      stripLeadingTitle: post.title,
      onInternalNavigate: onNavigatePath,
    }),
    [post.title, onNavigatePath],
  );

  const tocHeadings = useMemo(
    () => extractMarkdownHeadings(post.content, markdownOptions).filter((h) => h.level === 2),
    [post.content, markdownOptions],
  );

  const renderedBody = useMemo(
    () => renderMarkdown(post.content, markdownOptions),
    [post.content, markdownOptions],
  );

  const share = useCallback(async () => {
    if (isSharingRef.current) return;
    isSharingRef.current = true;
    const url = `${window.location.origin}${buildFullPath(`/blogs/${encodeURIComponent(post.slug)}`)}`;

    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: post.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        toast.success("Link copied");
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          setCopied(false);
          copyTimerRef.current = null;
        }, 2000);
      }
    } catch (err) {
      const errorName = err && typeof err === "object" && "name" in err ? String(err.name) : "";
      if (errorName !== "AbortError") {
        toast.error("Could not copy link");
      }
    } finally {
      isSharingRef.current = false;
    }
  }, [post.slug, post.title]);

  const blogsHref = buildFullPath("/blogs");
  const signUpHref = buildFullPath("/sign-up");
  const signInHref = buildFullPath("/sign-in");
  const formattedDate = formatPostDate(post.created_at, "short");
  const safeCoverUrl =
    isSafeImageUrl(post.cover_image_url) && !coverFailed ? post.cover_image_url : null;

  const handleBackClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!shouldHandleClientNavigation(event)) return;
    event.preventDefault();
    onBack();
  };

  return (
    <>
      {!reduceMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-[calc(4rem+1px+env(safe-area-inset-top,0px))] z-30 h-0.5 bg-transparent"
        >
          <progress
            value={progress}
            max={1}
            aria-hidden="true"
            className="block h-full w-full appearance-none border-0 bg-transparent [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-primary"
          />
        </div>
      )}

      <article className="mx-auto max-w-2xl space-y-6">
        {/* Back */}
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 min-h-11 gap-1.5 md:min-h-9"
        >
          <a href={blogsHref} onClick={handleBackClick}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            All posts
          </a>
        </Button>

        {/* Subtle offline fallback banner for core guides */}
        {isFallback && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col gap-3 rounded-xl border border-info/25 bg-info/[0.06] px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5 text-foreground">
              <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Live blog updates are temporarily unavailable. You&apos;re reading our built-in
                reference guide.
              </p>
            </div>
            {onRetryLive && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={isRetrying}
                onClick={onRetryLive}
                className="w-full shrink-0 sm:w-auto [@media(pointer:coarse)]:min-h-11"
              >
                {!isRetrying && <RefreshCw className="size-3.5" aria-hidden="true" />}
                Retry live version
              </Button>
            )}
          </div>
        )}

        {/* Cover */}
        {post.cover_image_url && (
          <div className="aspect-[16/9] max-h-[340px] w-full overflow-hidden rounded-xl bg-muted">
            {safeCoverUrl ? (
              <img
                src={safeCoverUrl}
                alt={post.title}
                width={1200}
                height={675}
                fetchPriority="high"
                decoding="async"
                onError={() => setCoverFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/10 via-muted to-muted"
              >
                <BookOpen className="size-10 text-primary/40" />
              </div>
            )}
          </div>
        )}

        {/* Meta */}
        <div className="space-y-3">
          <h1 className="break-words text-3xl font-bold leading-[1.15] tracking-tight sm:text-4xl">
            {post.title}
          </h1>
          <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              {formattedDate && (
                <span className="flex items-center gap-1 whitespace-nowrap tabular-nums">
                  <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                  <time dateTime={post.created_at}>{formattedDate}</time>
                </span>
              )}
              <span className="flex items-center gap-1 whitespace-nowrap tabular-nums">
                <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                {readMins} min read
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 shrink-0 gap-1.5 px-2.5 text-xs md:min-h-9"
              onClick={share}
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Share2 className="size-3.5" aria-hidden="true" />
              )}
              {copied ? "Copied" : "Share"}
            </Button>
            <span className="sr-only" role="status" aria-live="polite">
              {copied ? "Link copied to clipboard" : ""}
            </span>
          </div>
        </div>

        {/* Excerpt */}
        {post.excerpt && (
          <p className="break-words border-l-4 border-primary/40 pl-4 text-sm font-medium italic text-muted-foreground">
            {post.excerpt}
          </p>
        )}

        {/* Auto TOC */}
        {tocHeadings.length >= 3 && (
          <details
            ref={tocDetailsRef}
            className="group rounded-xl border bg-muted/30 px-4 py-1.5"
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-md text-sm font-semibold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              <span className="flex items-center gap-2">
                <List className="size-4 text-primary" aria-hidden="true" />
                In this article
              </span>
              <ChevronDown
                className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <nav aria-label="In this article" className="pb-2 pt-1">
              <ul className="space-y-0.5 text-sm">
                {tocHeadings.map((heading) => (
                  <li key={heading.id}>
                    <a
                      href={`#${heading.id}`}
                      onClick={(event) => {
                        const target = document.getElementById(heading.id);
                        if (!target) return;
                        event.preventDefault();
                        if (tocDetailsRef.current) {
                          tocDetailsRef.current.open = false;
                        }
                        target.scrollIntoView({
                          behavior: prefersReducedMotion() ? "auto" : "smooth",
                        });
                        if (!target.hasAttribute("tabindex")) {
                          target.setAttribute("tabindex", "-1");
                        }
                        target.focus({ preventScroll: true });
                        window.history.replaceState(window.history.state, "", `#${heading.id}`);
                      }}
                      className="inline-flex min-h-11 w-full items-center rounded-md px-2 text-muted-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      {heading.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </details>
        )}

        {/* Body */}
        <div
          ref={articleBodyRef}
          className="max-w-none text-base leading-relaxed [overflow-wrap:anywhere]"
        >
          {renderedBody}
        </div>

        {/* Footer CTA */}
        <div className="rounded-2xl border border-border/80 bg-muted/30 p-6 text-center shadow-xs">
          <p className="mb-3 text-sm font-medium">Want to earn with TasksCare?</p>
          <div className="flex flex-col justify-center gap-2.5 sm:flex-row sm:flex-wrap">
            <Button asChild size="default" className="w-full font-semibold sm:w-auto">
              <a href={signUpHref}>
                <UserPlus className="size-4" aria-hidden="true" />
                Create free account
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              size="default"
              className="w-full font-semibold sm:w-auto"
            >
              <a href={signInHref}>
                <LogIn className="size-4" aria-hidden="true" />
                Sign in
              </a>
            </Button>
          </div>
        </div>

        {/* Back bottom */}
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 w-full gap-2 md:min-h-9"
        >
          <a href={blogsHref} onClick={handleBackClick}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to all posts
          </a>
        </Button>
      </article>

      {/* Continue reading — Related Posts */}
      {relatedPosts.length > 0 && (
        <section
          aria-labelledby="continue-reading-heading"
          className="mt-12 border-t border-border/60 pt-10"
        >
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2
              id="continue-reading-heading"
              className="text-xl font-bold tracking-tight sm:text-2xl"
            >
              Continue reading
            </h2>
            <a
              href={blogsHref}
              onClick={handleBackClick}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-9"
            >
              All articles
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </div>
          <div
            className={
              relatedPosts.length === 2
                ? "grid gap-5 sm:grid-cols-2"
                : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            }
          >
            {relatedPosts.map((related, idx) => (
              <PostCard
                key={related.id}
                post={related}
                index={idx}
                headingAs="h3"
                onNavigate={onSelectPost}
              />
            ))}
          </div>
        </section>
      )}

      {/* Newsletter */}
      <div className="mt-10">
        <NewsletterSignup />
      </div>
    </>
  );
}

// ── public blog ──────────────────────────────────────────────────────────────

export function PublicBlog({ pathname }: { pathname?: string } = {}) {
  const publicNavigate = usePublicNavigate();
  const [posts, setPosts] = useState<BlogPostRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fallbackPathname, setFallbackPathname] = useState<string>(() =>
    typeof window === "undefined" ? "/blogs" : window.location.pathname,
  );
  const requestIdRef = useRef(0);

  const effectivePathname = pathname ?? fallbackPathname;
  const route = useMemo(() => parseBlogRoute(effectivePathname), [effectivePathname]);

  const loadPosts = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    try {
      const rows = await fetchPublishedBlogPostsRemote();
      if (reqId !== requestIdRef.current) return;
      setPosts(rows);
      setLoadError(null);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      console.error("[PublicBlog] Failed to load published blog posts:", err);
      setLoadError("We couldn't load blog articles right now. Please try again shortly.");
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadPosts();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadPosts]);

  // Track browser back/forward when PublicBlog is mounted without a controlled `pathname` prop.
  useEffect(() => {
    if (pathname !== undefined) return;
    const onPop = () => {
      setFallbackPathname(window.location.pathname);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [pathname]);

  // Keep list metadata synced when on the blog listing route.
  useEffect(() => {
    if (route.kind === "list") {
      applyPublicMeta({
        title: "Blog — TasksCare",
        description: BLOG_LIST_DESCRIPTION,
        canonicalPath: "/blogs",
        ogType: "website",
        noindex: false,
      });
    }
  }, [route.kind]);

  const navigateToPost = useCallback(
    (post: BlogPostRow) => {
      const target = buildFullPath(`/blogs/${encodeURIComponent(post.slug)}`);
      publicNavigate(target);
      if (pathname === undefined) {
        setFallbackPathname(target);
      }
      scrollToTop();
    },
    [publicNavigate, pathname],
  );

  const navigateToList = useCallback(() => {
    const target = buildFullPath("/blogs");
    publicNavigate(target);
    if (pathname === undefined) {
      setFallbackPathname(target);
    }
    scrollToTop();
  }, [publicNavigate, pathname]);

  const matchedPost = useMemo(() => {
    if (route.kind !== "post") return null;
    return posts.find((p) => p.slug === route.slug) ?? null;
  }, [posts, route]);

  const fallbackGuide = useMemo(() => {
    if (route.kind !== "post") return null;
    return CORE_GUIDE_FALLBACKS[route.slug] ?? null;
  }, [route]);

  const relatedPosts = useMemo(() => {
    if (matchedPost) {
      return getRelatedPosts(matchedPost, posts, 3);
    }
    if (loadError && fallbackGuide) {
      return getRelatedPosts(fallbackGuide, Object.values(CORE_GUIDE_FALLBACKS), 3);
    }
    return [];
  }, [matchedPost, posts, loadError, fallbackGuide]);

  if (route.kind === "list") {
    return (
      <PostList
        posts={posts}
        isLoading={isLoading}
        loadError={loadError}
        onRetry={() => void loadPosts()}
        onPostClick={navigateToPost}
        onNavigatePath={publicNavigate}
      />
    );
  }

  let content: React.ReactNode;
  if (route.kind === "invalid") {
    content = <ArticleNotFound onBrowseAll={navigateToList} />;
  } else if (loadError) {
    if (fallbackGuide) {
      content = (
        <PostDetail
          post={fallbackGuide}
          relatedPosts={relatedPosts}
          isFallback
          isRetrying={isLoading}
          onRetryLive={() => void loadPosts()}
          onBack={navigateToList}
          onSelectPost={navigateToPost}
          onNavigatePath={publicNavigate}
        />
      );
    } else {
      content = (
        <PostLoadErrorCard
          message={loadError}
          isLoading={isLoading}
          onRetry={() => void loadPosts()}
          onBackToList={navigateToList}
        />
      );
    }
  } else if (isLoading) {
    content = <BlogDetailSkeleton />;
  } else if (matchedPost) {
    content = (
      <PostDetail
        post={matchedPost}
        relatedPosts={relatedPosts}
        onBack={navigateToList}
        onSelectPost={navigateToPost}
        onNavigatePath={publicNavigate}
      />
    );
  } else {
    content = <ArticleNotFound onBrowseAll={navigateToList} />;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {content}
    </div>
  );
}
