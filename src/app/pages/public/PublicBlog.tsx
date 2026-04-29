/**
 * PublicBlog – standalone blog reader accessible without authentication.
 *
 * Routes handled internally:
 *   /blogs          → post listing
 *   /blogs/:slug    → single post detail
 *
 * Navigation to other parts of the site uses window.location.href so the
 * full app (with AppProvider) re-initialises cleanly.
 */

import React, { useState, useEffect, useCallback } from "react";
import {
  BookOpen,
  Calendar,
  ArrowLeft,
  Clock,
  Search,
  X,
  Moon,
  Sun,
  Share2,
  LogIn,
  UserPlus,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { useTheme } from "next-themes";
import { fetchPublishedBlogPostsRemote, type BlogPostRow } from "@/lib/api/mutationApi";
import { renderMarkdown, estimateReadingTime } from "@/lib/renderMarkdown";
import { publicSiteOrigin } from "@/lib/siteUrl";

// ── helpers ──────────────────────────────────────────────────────────────────

function getSlugFromPath(): string | null {
  const parts = window.location.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  // /blogs/:slug  →  parts = ["blogs", ":slug"]
  if (parts.length >= 2 && parts[0] === "blogs") {
    return decodeURIComponent(parts[1]);
  }
  return null;
}

// ── dark-mode toggle ─────────────────────────────────────────────────────────

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  return (
    <Button
      size="icon"
      variant="ghost"
      className="size-9"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      title="Toggle dark mode"
    >
      <Sun className="size-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute size-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
    </Button>
  );
}

// ── public header ─────────────────────────────────────────────────────────────

function PublicHeader({ onHome }: { onHome: () => void }) {
  return (
    <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
        {/* Logo */}
        <button
          className="flex items-center gap-2 text-sm font-semibold"
          onClick={onHome}
        >
          <div className="flex size-7 items-center justify-center rounded-md bg-gradient-to-br from-primary to-primary/80 text-primary-foreground">
            <BookOpen className="size-4" />
          </div>
          <span>TasksCare Blog</span>
        </button>

        {/* Actions */}
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            className="hidden gap-1.5 sm:flex"
            onClick={() => { window.location.href = publicSiteOrigin; }}
          >
            Home
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5"
            onClick={() => { window.location.href = "/sign-up"; }}
          >
            <UserPlus className="size-3.5" />
            <span className="hidden sm:inline">Register</span>
          </Button>
          <Button
            size="sm"
            className="gap-1.5"
            onClick={() => { window.location.href = "/sign-in"; }}
          >
            <LogIn className="size-3.5" />
            Sign In
          </Button>
        </div>
      </div>
    </header>
  );
}

// ── post card ──────────────────────────────────────────────────────────────────

function PostCard({ post, onClick }: { post: BlogPostRow; onClick: () => void }) {
  const readMins = estimateReadingTime(post.content);
  return (
    <Card
      className="flex cursor-pointer flex-col overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-md"
      onClick={onClick}
    >
      {post.cover_image_url && (
        <img
          src={post.cover_image_url}
          alt={post.title}
          className="h-44 w-full object-cover"
          loading="lazy"
        />
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h2 className="font-semibold leading-snug">{post.title}</h2>
        {post.excerpt && (
          <p className="line-clamp-3 flex-1 text-sm text-muted-foreground">{post.excerpt}</p>
        )}
        <div className="mt-auto flex items-center justify-between pt-2">
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="gap-1 text-xs">
              <Calendar className="size-3" />
              {new Date(post.created_at).toLocaleDateString(undefined, {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </Badge>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="size-3" />
              {readMins} min read
            </span>
          </div>
          <ArrowLeft className="size-4 rotate-180 text-muted-foreground" />
        </div>
      </div>
    </Card>
  );
}

// ── post list ─────────────────────────────────────────────────────────────────

function PostList({
  posts,
  isLoading,
  onPostClick,
}: {
  posts: BlogPostRow[];
  isLoading: boolean;
  onPostClick: (post: BlogPostRow) => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = query.trim()
    ? posts.filter(
        (p) =>
          p.title.toLowerCase().includes(query.toLowerCase()) ||
          p.excerpt.toLowerCase().includes(query.toLowerCase()),
      )
    : posts;

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">TasksCare Blog</h1>
        <p className="mx-auto max-w-lg text-muted-foreground">
          Tips, updates, and guides from the TasksCare team — no account needed.
        </p>
      </div>

      {/* Search */}
      <div className="relative mx-auto max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9 pr-8"
          placeholder="Search posts…"
          value={query}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
        />
        {query && (
          <button
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onClick={() => setQuery("")}
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <Card key={n} className="h-64 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed py-20 text-center">
          <BookOpen className="mx-auto mb-3 size-10 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">
            {query ? "No posts match your search." : "No blog posts published yet."}
          </p>
          {query && (
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setQuery("")}>
              <X className="mr-1 size-3" />
              Clear search
            </Button>
          )}
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "post" : "posts"}
            {query && ` matching "${query}"`}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((post) => (
              <PostCard key={post.id} post={post} onClick={() => onPostClick(post)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── post detail ───────────────────────────────────────────────────────────────

function PostDetail({ post, onBack }: { post: BlogPostRow; onBack: () => void }) {
  const readMins = estimateReadingTime(post.content);
  const [copied, setCopied] = useState(false);

  const share = useCallback(async () => {
    const url = `${window.location.origin}/blogs/${encodeURIComponent(post.slug)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // ignore – user cancelled share
    }
  }, [post.slug, post.title]);

  // Update document title for SEO
  useEffect(() => {
    const prev = document.title;
    document.title = `${post.title} — TasksCare Blog`;
    return () => { document.title = prev; };
  }, [post.title]);

  return (
    <article className="mx-auto max-w-2xl space-y-6">
      {/* Back */}
      <Button variant="ghost" size="sm" className="-ml-2 gap-1.5" onClick={onBack}>
        <ArrowLeft className="size-4" />
        All posts
      </Button>

      {/* Cover */}
      {post.cover_image_url && (
        <img
          src={post.cover_image_url}
          alt={post.title}
          className="w-full rounded-xl object-cover"
          style={{ maxHeight: 340 }}
        />
      )}

      {/* Meta */}
      <div className="space-y-2">
        <h1 className="text-2xl font-bold leading-snug sm:text-3xl">{post.title}</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Calendar className="size-3.5" />
            {new Date(post.created_at).toLocaleDateString(undefined, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="size-3.5" />
            {readMins} min read
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-7 gap-1.5 px-2 text-xs"
            onClick={share}
          >
            <Share2 className="size-3" />
            {copied ? "Copied!" : "Share"}
          </Button>
        </div>
      </div>

      {/* Excerpt */}
      {post.excerpt && (
        <p className="border-l-4 border-primary/40 pl-4 text-sm font-medium italic text-muted-foreground">
          {post.excerpt}
        </p>
      )}

      {/* Body */}
      <div className="prose-sm max-w-none space-y-1 text-sm leading-relaxed">
        {renderMarkdown(post.content)}
      </div>

      {/* Footer CTA */}
      <div className="rounded-xl border bg-muted/30 p-5 text-center">
        <p className="mb-3 text-sm font-medium">Want to earn with TasksCare?</p>
        <div className="flex justify-center gap-2">
          <Button size="sm" onClick={() => { window.location.href = "/sign-up"; }}>
            <UserPlus className="mr-1.5 size-3.5" />
            Create Account
          </Button>
          <Button variant="outline" size="sm" onClick={() => { window.location.href = "/sign-in"; }}>
            <LogIn className="mr-1.5 size-3.5" />
            Sign In
          </Button>
        </div>
      </div>

      {/* Back bottom */}
      <Button variant="outline" className="w-full gap-2" onClick={onBack}>
        <ArrowLeft className="size-4" />
        Back to all posts
      </Button>
    </article>
  );
}

// ── public blog ────────────────────────────────────────────────────────────────

export function PublicBlog() {
  const [posts, setPosts] = useState<BlogPostRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPost, setCurrentPost] = useState<BlogPostRow | null>(null);

  // Fetch all published posts once
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchPublishedBlogPostsRemote()
      .then((rows) => { if (!cancelled) setPosts(rows); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // Resolve post from URL slug once posts are loaded
  useEffect(() => {
    const slug = getSlugFromPath();
    if (!slug) {
      setCurrentPost(null);
      return;
    }
    if (!isLoading) {
      const found = posts.find((p) => p.slug === slug);
      setCurrentPost(found ?? null);
    }
  }, [posts, isLoading]);

  // Handle browser back/forward within the blog
  useEffect(() => {
    const onPop = () => {
      const slug = getSlugFromPath();
      if (!slug) {
        setCurrentPost(null);
      } else {
        const found = posts.find((p) => p.slug === slug);
        setCurrentPost(found ?? null);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [posts]);

  const navigateToPost = useCallback((post: BlogPostRow) => {
    window.history.pushState({}, "", `/blogs/${encodeURIComponent(post.slug)}`);
    setCurrentPost(post);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateToList = useCallback(() => {
    window.history.pushState({}, "", "/blogs");
    setCurrentPost(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    document.title = "TasksCare Blog";
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicHeader onHome={navigateToList} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {currentPost ? (
          <PostDetail post={currentPost} onBack={navigateToList} />
        ) : (
          <PostList posts={posts} isLoading={isLoading} onPostClick={navigateToPost} />
        )}
      </main>

      <footer className="mt-16 border-t py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} TasksCare · All rights reserved ·{" "}
        <a
          href={publicSiteOrigin}
          className="underline underline-offset-2 hover:text-foreground"
        >
          Visit taskscare.com
        </a>
      </footer>
    </div>
  );
}
