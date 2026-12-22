import { useCallback, useState, useEffect } from "react";
import { BookOpen, Calendar, ArrowRight, X, Clock, Share2 } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { SearchInput } from "../../components/ui/filter-bar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { PageContainer } from "../../components/ui/page-container";
import { fetchPublishedBlogPostsRemote, type BlogPostRow } from "@/lib/api/mutationApi";
import { renderMarkdown, estimateReadingTime } from "@/lib/renderMarkdown";
import { getRuntimePublicOrigin } from "@/lib/siteUrl";
import { isSafeImageUrl } from "@/lib/safeUrl";

export function UserBlog() {
  const [posts, setPosts] = useState<BlogPostRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [openPost, setOpenPost] = useState<BlogPostRow | null>(null);
  const [copied, setCopied] = useState(false);

  const loadPosts = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const rows = await fetchPublishedBlogPostsRemote();
      setPosts(rows);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load blog posts");
      setPosts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handleShare = async (post: BlogPostRow) => {
    const url = `${getRuntimePublicOrigin()}/blogs/${encodeURIComponent(post.slug)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* user cancelled share */
    }
  };

  const filtered = searchQuery.trim()
    ? posts.filter(
        (p) =>
          p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.excerpt.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : posts;

  return (
    <PageContainer variant="dashboard">
      <h1 className="sr-only">Blog</h1>
      {/* Search is the visual top */}
      <SearchInput
        placeholder="Search posts…"
        ariaLabel="Search blog posts"
        value={searchQuery}
        onValueChange={setSearchQuery}
      />

      {isLoading ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">Loading…</Card>
      ) : loadError ? (
        <Card className="border-warning/40 bg-warning/10 p-8 text-center">
          <p className="text-sm text-warning-text">{loadError}</p>
          <Button className="mt-4" variant="outline" onClick={() => void loadPosts()}>
            Retry
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="border-dashed p-12 text-center">
          <BookOpen className="mx-auto mb-3 size-10 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">
            {searchQuery ? "No matches" : "No posts yet"}
          </p>
          {searchQuery && (
            <Button variant="ghost" size="sm" className="mt-3 gap-1" onClick={() => setSearchQuery("")}>
              <X className="size-3" />
              Clear
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((post) => {
            const safeCover = isSafeImageUrl(post.cover_image_url) ? post.cover_image_url : null;
            return (
              <Card
                key={post.id}
                role="button"
                tabIndex={0}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border-border/60 p-0 transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                onClick={() => setOpenPost(post)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setOpenPost(post);
                  }
                }}
              >
                {safeCover ? (
                  <div className="relative h-44 w-full overflow-hidden bg-muted">
                    <img
                      src={safeCover}
                      alt={post.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                ) : (
                  <div className="flex h-44 w-full items-center justify-center bg-gradient-to-br from-primary/10 via-muted to-accent/10">
                    <BookOpen className="size-10 text-muted-foreground/50" aria-hidden="true" />
                  </div>
                )}
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <h2 className="text-base font-semibold leading-snug line-clamp-2">{post.title}</h2>
                  {post.excerpt && (
                    <p className="line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                      {post.excerpt}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between border-t border-border/40 pt-3">
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="size-3" aria-hidden="true" />
                        {new Date(post.created_at).toLocaleDateString()}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="size-3" aria-hidden="true" />
                        {estimateReadingTime(post.content)} min
                      </span>
                    </div>
                    <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Post reader dialog */}
      <Dialog open={!!openPost} onOpenChange={(open) => { if (!open) setOpenPost(null); }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold tracking-tight">
              {openPost?.title}
            </DialogTitle>
            <DialogDescription className="sr-only">Blog article details</DialogDescription>
          </DialogHeader>
          {openPost && (
            <div className="space-y-4">
              {isSafeImageUrl(openPost.cover_image_url) && openPost.cover_image_url && (
                <img
                  src={openPost.cover_image_url}
                  alt={openPost.title}
                  className="max-h-[280px] w-full rounded-xl object-cover"
                />
              )}
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Calendar className="size-3" />
                    {new Date(openPost.created_at).toLocaleDateString()}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" />
                    {estimateReadingTime(openPost.content)} min read
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-10 gap-1 px-2 text-xs md:h-8"
                  onClick={() => handleShare(openPost)}
                >
                  <Share2 className="size-3" />
                  {copied ? "Copied!" : "Share"}
                </Button>
              </div>
              {openPost.excerpt && (
                <p className="border-l-4 border-primary/40 pl-4 text-base font-medium italic text-muted-foreground">
                  {openPost.excerpt}
                </p>
              )}
              <Badge variant="outline" className="text-[11px]">
                {new Date(openPost.created_at).toLocaleDateString()}
              </Badge>
              <div className="text-base leading-relaxed">
                {renderMarkdown(openPost.content)}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
