-- Allow anonymous readers to access resources belonging to published posts.
-- Existing authenticated read/write policies are unchanged.
create policy resources_public_read
on public.post_resources
for select
to anon
using (
  exists (
    select 1
    from public.posts
    where posts.id = post_resources.post_id
      and posts.is_published = true
  )
);
