-- Blog posts table for public blog (/blogs) and admin post management (/post)

create table if not exists public.blog_posts (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  slug         text not null unique,
  excerpt      text not null default '',
  content      text not null default '',
  cover_image_url text,
  author_id    uuid references public.profiles (id) on delete set null,
  published    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists idx_blog_posts_published on public.blog_posts (published, created_at desc);
create index if not exists idx_blog_posts_slug      on public.blog_posts (slug);

-- Auto-update updated_at on row change
create or replace function public.set_blog_post_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_blog_posts_updated_at on public.blog_posts;
create trigger trg_blog_posts_updated_at
  before update on public.blog_posts
  for each row execute function public.set_blog_post_updated_at();

-- RLS
alter table public.blog_posts enable row level security;

-- Anyone can read published posts (public blog)
create policy "blog_posts_public_read"
  on public.blog_posts for select
  using (published = true);

-- Admins can read all posts
create policy "blog_posts_admin_read"
  on public.blog_posts for select
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- Admins can insert
create policy "blog_posts_admin_insert"
  on public.blog_posts for insert
  with check (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- Admins can update
create policy "blog_posts_admin_update"
  on public.blog_posts for update
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- Admins can delete
create policy "blog_posts_admin_delete"
  on public.blog_posts for delete
  using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );
