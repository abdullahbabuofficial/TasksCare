import { useState, useEffect } from "react";
import { Plus, Edit, Trash2, Eye, EyeOff, BookOpen, Save, X, Globe, AlertTriangle, CheckCircle2, FileText } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Badge } from "../../components/ui/badge";
import { Switch } from "../../components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState";
import { StatCard } from "../../components/StatCard";
import { TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { SearchInput } from "../../components/ui/filter-bar";
import { IconActionButton } from "../../components/ui/icon-action-button";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { toast } from "sonner";
import {
  fetchAllBlogPostsRemote,
  createBlogPostRemote,
  updateBlogPostRemote,
  deleteBlogPostRemote,
  type BlogPostRow,
  type BlogPostPayload,
} from "@/lib/api/mutationApi";
import { isSafeImageUrl } from "@/lib/safeUrl";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

const emptyForm: BlogPostPayload = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  cover_image_url: "",
  published: false,
};

export function AdminBlogPosts() {
  const [posts, setPosts] = useState<BlogPostRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [previewPost, setPreviewPost] = useState<BlogPostRow | null>(null);
  const [form, setForm] = useState<BlogPostPayload>(emptyForm);
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const loadPosts = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const rows = await fetchAllBlogPostsRemote();
      setPosts(rows);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load blog posts";
      setLoadError(msg);
      toast.error("Failed to load blog posts");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (post: BlogPostRow) => {
    setEditingId(post.id);
    setForm({
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      content: post.content,
      cover_image_url: post.cover_image_url ?? "",
      published: post.published,
    });
    setShowForm(true);
  };

  const handleTitleChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      title: value,
      slug: editingId ? prev.slug : slugify(value),
    }));
  };

  const handleSave = async () => {
    if (!form.title.trim()) { toast.error("Please enter a title for your blog post"); return; }
    if (!form.slug.trim()) { toast.error("A URL slug is required for the post"); return; }
    if (!form.content.trim()) { toast.error("Post content cannot be empty"); return; }
    const coverTrimmed = form.cover_image_url?.trim() || "";
    if (coverTrimmed && !isSafeImageUrl(coverTrimmed)) {
      toast.error("Cover image URL must be a valid https://, http://, or relative / URL");
      return;
    }

    setIsSaving(true);
    try {
      const payload: BlogPostPayload = {
        ...form,
        cover_image_url: coverTrimmed || null,
      };

      if (editingId) {
        await updateBlogPostRemote(editingId, payload);
        toast.success("Blog post updated");
      } else {
        await createBlogPostRemote(payload);
        toast.success("Blog post created");
      }
      setShowForm(false);
      await loadPosts();
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to save blog post");
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublished = async (post: BlogPostRow) => {
    try {
      await updateBlogPostRemote(post.id, { published: !post.published });
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, published: !p.published } : p))
      );
      toast.success(post.published ? "Post unpublished" : "Post published");
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to update post");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteBlogPostRemote(deleteTarget);
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget));
      toast.success("Blog post deleted");
    } catch (err) {
      toast.error((err as Error).message ?? "Failed to delete post");
    } finally {
      setDeleteTarget(null);
    }
  };

  const filtered = posts.filter((p) => {
    if (activeTab === "published" && !p.published) return false;
    if (activeTab === "draft" && p.published) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      (p.excerpt ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <PageContainer variant="dashboard">
      {/* Header */}
      <PageHeader
        eyebrow="Admin"
        title="Blog Posts"
        icon={BookOpen}
        description={(
          <>
            Manage public blog content at{" "}
            <a
              href="https://taskscare.com/blogs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              <Globe className="size-3" aria-hidden="true" />
              taskscare.com/blogs
            </a>
          </>
        )}
        action={(
          <Button onClick={openCreate} className="gap-2">
            <Plus className="size-4" />
            New Post
          </Button>
        )}
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 tabular-nums">
        <StatCard
          icon={BookOpen}
          label="Total Posts"
          value={posts.length.toString()}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={CheckCircle2}
          label="Published"
          value={posts.filter((p) => p.published).length.toString()}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
        <div className="col-span-2 sm:col-span-1">
          <StatCard
            icon={FileText}
            label="Drafts"
            value={posts.filter((p) => !p.published).length.toString()}
            iconColor="text-muted-foreground"
            iconBgColor="bg-muted"
          />
        </div>
      </div>

      <SearchInput
        value={searchQuery}
        onValueChange={setSearchQuery}
        placeholder="Search posts by title, slug, or excerpt..."
      />

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="all">All ({posts.length})</TabsTrigger>
          <TabsTrigger value="published">Published ({posts.filter((p) => p.published).length})</TabsTrigger>
          <TabsTrigger value="draft">Drafts ({posts.filter((p) => !p.published).length})</TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4 space-y-3">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <TaskCardSkeleton key={i} />
              ))}
            </div>
          ) : loadError ? (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Failed to load blog posts</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>{loadError}</span>
                <Button size="sm" variant="outline" onClick={() => void loadPosts()}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          ) : filtered.length === 0 ? (
            <Card className="gap-0 border-dashed px-4">
              <EmptyState
                compact
                icon={BookOpen}
                title={searchQuery ? "No matching blog posts" : "No blog posts yet"}
                description={
                  searchQuery
                    ? "Try a different title, slug, or keyword."
                    : "Publish articles and platform updates to the public blog."
                }
                actionLabel={searchQuery ? undefined : "Create your first post"}
                onAction={searchQuery ? undefined : openCreate}
              />
            </Card>
          ) : (
            filtered.map((post) => (
              <Card key={post.id} className="gap-0 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  {post.cover_image_url && isSafeImageUrl(post.cover_image_url) && (
                    <img
                      src={post.cover_image_url}
                      alt={post.title}
                      className="h-36 w-full shrink-0 rounded-md object-cover sm:h-20 sm:w-32"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start gap-2">
                      <h2 className="font-semibold leading-snug">{post.title}</h2>
                      <Badge variant={post.published ? "default" : "secondary"}>
                        {post.published ? "Published" : "Draft"}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{post.excerpt}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      <span className="font-mono text-xs opacity-60">/{post.slug}</span>
                      {" · "}
                      {new Date(post.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <IconActionButton
                      variant="ghost"
                      size="icon"
                      label={post.published ? "Unpublish post" : "Publish post"}
                      onClick={() => handleTogglePublished(post)}
                    >
                      {post.published ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                    </IconActionButton>
                    <IconActionButton
                      variant="ghost"
                      size="icon"
                      label="Preview post"
                      onClick={() => setPreviewPost(post)}
                    >
                      <BookOpen className="size-4" aria-hidden="true" />
                    </IconActionButton>
                    <IconActionButton
                      variant="ghost"
                      size="icon"
                      label="Edit post"
                      onClick={() => openEdit(post)}
                    >
                      <Edit className="size-4" aria-hidden="true" />
                    </IconActionButton>
                    <IconActionButton
                      tone="destructive"
                      size="icon"
                      label="Delete post"
                      onClick={() => setDeleteTarget(post.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </IconActionButton>
                  </div>
                </div>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Create / Edit Dialog */}
      <Dialog open={showForm} onOpenChange={(open) => { if (!open) setShowForm(false); }}>
        <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <DialogTitle>{editingId ? "Edit Blog Post" : "New Blog Post"}</DialogTitle>
            <DialogDescription>
              {editingId ? "Update the blog post content and settings." : "Create a new blog post for the public blog."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            <div className="space-y-1.5">
              <Label htmlFor="bp-title">Title *</Label>
              <Input
                id="bp-title"
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Post title"
                className="text-base lg:text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bp-slug">Slug *</Label>
              <Input
                id="bp-slug"
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder="post-url-slug"
                className="font-mono text-base lg:text-sm"
              />
              <p className="break-all text-xs text-muted-foreground">
                URL: taskscare.com/blogs/{form.slug || "…"}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bp-excerpt">Excerpt</Label>
              <Textarea
                id="bp-excerpt"
                value={form.excerpt}
                onChange={(e) => setForm((p) => ({ ...p, excerpt: e.target.value }))}
                placeholder="Short description shown in the blog listing"
                rows={2}
                className="text-base lg:text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bp-content">Content *</Label>
              <Textarea
                id="bp-content"
                value={form.content}
                onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                placeholder="Full blog post content (supports plain text or Markdown)"
                rows={10}
                className="text-base lg:text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bp-cover">Cover Image URL</Label>
              <Input
                id="bp-cover"
                value={form.cover_image_url ?? ""}
                onChange={(e) => setForm((p) => ({ ...p, cover_image_url: e.target.value }))}
                placeholder="https://example.com/image.jpg"
                type="url"
                inputMode="url"
                className="text-base lg:text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0">
                <Label htmlFor="blog-publish" className="cursor-pointer text-sm font-medium">Publish</Label>
                <p className="text-xs text-muted-foreground">Make this post visible on the public blog</p>
              </div>
              <Switch
                id="blog-publish"
                aria-label="Publish blog post"
                checked={form.published ?? false}
                onCheckedChange={(v) => setForm((p) => ({ ...p, published: v }))}
              />
            </div>
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t bg-card px-4 py-3 sm:px-6">
            <Button variant="outline" onClick={() => setShowForm(false)}>
              <X className="mr-2 size-4" />
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSaving}>
              <Save className="mr-2 size-4" />
              {isSaving ? "Saving…" : editingId ? "Update Post" : "Create Post"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={!!previewPost} onOpenChange={(open) => { if (!open) setPreviewPost(null); }}>
        <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <DialogTitle className="break-words">Preview: {previewPost?.title}</DialogTitle>
            <DialogDescription className="sr-only">
              Preview of blog post content and cover image
            </DialogDescription>
          </DialogHeader>
          {previewPost && (
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              {previewPost.cover_image_url && isSafeImageUrl(previewPost.cover_image_url) && (
                <img
                  src={previewPost.cover_image_url}
                  alt={previewPost.title}
                  className="max-h-[45dvh] w-full rounded-lg bg-muted/30 object-contain"
                />
              )}
              <div className="flex items-center gap-2">
                <Badge variant={previewPost.published ? "default" : "secondary"}>
                  {previewPost.published ? "Published" : "Draft"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {new Date(previewPost.created_at).toLocaleDateString()}
                </span>
              </div>
              {previewPost.excerpt && (
                <p className="break-words text-sm font-medium text-muted-foreground">{previewPost.excerpt}</p>
              )}
              <div className="whitespace-pre-wrap break-words rounded-lg bg-muted/50 p-4 text-sm leading-relaxed">
                {previewPost.content}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Blog Post"
        description="This will permanently delete the blog post. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDelete}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
      />
    </PageContainer>
  );
}
