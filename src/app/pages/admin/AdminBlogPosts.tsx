import { useState, useEffect } from "react";
import { Plus, Edit, Trash2, Eye, EyeOff, BookOpen, Save, X, Globe } from "lucide-react";
import { Card } from "../../components/ui/card";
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
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [previewPost, setPreviewPost] = useState<BlogPostRow | null>(null);
  const [form, setForm] = useState<BlogPostPayload>(emptyForm);
  const [activeTab, setActiveTab] = useState("all");

  const loadPosts = async () => {
    setIsLoading(true);
    try {
      const rows = await fetchAllBlogPostsRemote();
      setPosts(rows);
    } catch {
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

    setIsSaving(true);
    try {
      const payload: BlogPostPayload = {
        ...form,
        cover_image_url: form.cover_image_url?.trim() || null,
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

  const filtered = activeTab === "published"
    ? posts.filter((p) => p.published)
    : activeTab === "draft"
      ? posts.filter((p) => !p.published)
      : posts;

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <BookOpen className="size-6 text-primary" />
            Blog Posts
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage public blog content at{" "}
            <a
              href="https://taskscare.com/blogs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              <Globe className="size-3" />
              taskscare.com/blogs
            </a>
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="size-4" />
          New Post
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3 text-center">
          <p className="text-2xl font-bold">{posts.length}</p>
          <p className="text-xs text-muted-foreground">Total</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-2xl font-bold text-success">{posts.filter((p) => p.published).length}</p>
          <p className="text-xs text-muted-foreground">Published</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-2xl font-bold text-muted-foreground">{posts.filter((p) => !p.published).length}</p>
          <p className="text-xs text-muted-foreground">Drafts</p>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="all">All ({posts.length})</TabsTrigger>
          <TabsTrigger value="published">Published ({posts.filter((p) => p.published).length})</TabsTrigger>
          <TabsTrigger value="draft">Drafts ({posts.filter((p) => !p.published).length})</TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4 space-y-3">
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
          ) : filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed py-12 text-center">
              <BookOpen className="mx-auto mb-3 size-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">No blog posts yet</p>
              <Button variant="outline" size="sm" className="mt-3 gap-2" onClick={openCreate}>
                <Plus className="size-3" />
                Create your first post
              </Button>
            </div>
          ) : (
            filtered.map((post) => (
              <Card key={post.id} className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  {post.cover_image_url && (
                    <img
                      src={post.cover_image_url}
                      alt={post.title}
                      className="h-20 w-32 shrink-0 rounded-md object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start gap-2">
                      <h3 className="font-semibold leading-snug line-clamp-2">{post.title}</h3>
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
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      title={post.published ? "Unpublish" : "Publish"}
                      onClick={() => handleTogglePublished(post)}
                    >
                      {post.published ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </Button>
                    <Button variant="ghost" size="icon" title="Preview" onClick={() => setPreviewPost(post)}>
                      <BookOpen className="size-4" />
                    </Button>
                    <Button variant="ghost" size="icon" title="Edit" onClick={() => openEdit(post)}>
                      <Edit className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Delete"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(post.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Create / Edit Dialog */}
      <Dialog open={showForm} onOpenChange={(open) => { if (!open) setShowForm(false); }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Blog Post" : "New Blog Post"}</DialogTitle>
            <DialogDescription>
              {editingId ? "Update the blog post content and settings." : "Create a new blog post for the public blog."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="bp-title">Title *</Label>
              <Input
                id="bp-title"
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Post title"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bp-slug">Slug *</Label>
              <Input
                id="bp-slug"
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder="post-url-slug"
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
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
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Publish</p>
                <p className="text-xs text-muted-foreground">Make this post visible on the public blog</p>
              </div>
              <Switch
                checked={form.published ?? false}
                onCheckedChange={(v) => setForm((p) => ({ ...p, published: v }))}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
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
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Preview: {previewPost?.title}</DialogTitle>
          </DialogHeader>
          {previewPost && (
            <div className="space-y-4">
              {previewPost.cover_image_url && (
                <img
                  src={previewPost.cover_image_url}
                  alt={previewPost.title}
                  className="w-full rounded-lg object-cover"
                  style={{ maxHeight: 240 }}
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
                <p className="text-sm font-medium text-muted-foreground">{previewPost.excerpt}</p>
              )}
              <div className="whitespace-pre-wrap rounded-lg bg-muted/50 p-4 text-sm leading-relaxed">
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
    </div>
  );
}
