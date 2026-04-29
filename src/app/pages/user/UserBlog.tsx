import { useState, useEffect } from "react";
import { BookOpen, Calendar, ArrowRight, X, Clock, Share2 } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { fetchPublishedBlogPostsRemote, type BlogPostRow } from "@/lib/api/mutationApi";
import { renderMarkdown, estimateReadingTime } from "@/lib/renderMarkdown";
import { getRuntimePublicOrigin } from "@/lib/siteUrl";

export function UserBlog() {
  const [posts, setPosts] = useState<BlogPostRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [openPost, setOpenPost] = useState<BlogPostRow | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    (async () => {
      setIsLoading(true);
      try {
        const rows = await fetchPublishedBlogPostsRemote();
        setPosts(rows);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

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
      // user cancelled share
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
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <BookOpen className="size-6 text-primary" />
          Blog
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tips, updates, and guides from the TasksCare team
        </p>
      </div>

      {/* Search */}
      <Input
        placeholder="Search posts…"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        className="max-w-sm"
      />

      {/* Post list */}
      {isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed py-16 text-center">
          <BookOpen className="mx-auto mb-3 size-10 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">
            {searchQuery ? "No posts match your search" : "No blog posts published yet"}
          </p>
          {searchQuery && (
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setSearchQuery("")}>
              <X className="mr-1 size-3" />
              Clear search
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((post) => (
            <Card
              key={post.id}
              className="flex cursor-pointer flex-col overflow-hidden transition-shadow hover:shadow-md"
              onClick={() => setOpenPost(post)}
            >
              {post.cover_image_url && (
                <img
                  src={post.cover_image_url}
                  alt={post.title}
                  className="h-44 w-full object-cover"
                />
              )}
              <div className="flex flex-1 flex-col gap-2 p-4">
                <h2 className="font-semibold leading-snug">{post.title}</h2>
                {post.excerpt && (
                  <p className="line-clamp-3 flex-1 text-sm text-muted-foreground">
                    {post.excerpt}
                  </p>
                )}
                <div className="mt-auto flex items-center justify-between pt-2">
                  <div className="flex items-center gap-3">
                    <Badge variant="secondary" className="gap-1 text-xs">
                      <Calendar className="size-3" />
                      {new Date(post.created_at).toLocaleDateString()}
                    </Badge>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="size-3" />
                      {estimateReadingTime(post.content)} min
                    </span>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Post reader dialog */}
      <Dialog open={!!openPost} onOpenChange={(open) => { if (!open) setOpenPost(null); }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{openPost?.title}</DialogTitle>
          </DialogHeader>
          {openPost && (
            <div className="space-y-4">
              {openPost.cover_image_url && (
                <img
                  src={openPost.cover_image_url}
                  alt={openPost.title}
                  className="w-full rounded-lg object-cover"
                  style={{ maxHeight: 260 }}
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
                  className="h-6 gap-1 px-2 text-xs"
                  onClick={() => handleShare(openPost)}
                >
                  <Share2 className="size-3" />
                  {copied ? "Copied!" : "Share"}
                </Button>
              </div>
              {openPost.excerpt && (
                <p className="border-l-4 border-primary/40 pl-3 text-sm font-medium italic text-muted-foreground">
                  {openPost.excerpt}
                </p>
              )}
              <div className="text-sm leading-relaxed">
                {renderMarkdown(openPost.content)}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
