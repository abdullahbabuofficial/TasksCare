-- Allow message authors (and admins) to remove their uploaded attachment:
-- clears nullable columns on support_messages and deletes the storage object.
-- SECURITY DEFINER so callers need no direct UPDATE privilege on support_messages.

alter table public.support_messages replica identity full;

create or replace function public.support_remove_message_attachment(p_message uuid)
returns void
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_path text;
  v_author uuid;
  v_body text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select m.attachment_path, m.author_id, m.body
  into v_path, v_author, v_body
  from public.support_messages m
  where m.id = p_message;

  if v_path is null or length(trim(v_path)) = 0 then
    raise exception 'No attachment on this message';
  end if;

  select p.role into v_role from public.profiles p where p.id = v_uid;

  if v_author is distinct from v_uid and coalesce(v_role, '') <> 'admin' then
    raise exception 'Only the uploader or an admin can remove this attachment';
  end if;

  update public.support_messages
  set
    attachment_path = null,
    attachment_name = null,
    attachment_mime = null,
    attachment_size = null,
    body = case
      when trim(coalesce(v_body, '')) = '(attachment)' then 'Attachment removed.'
      else v_body
    end
  where id = p_message;

  delete from storage.objects o
  where o.bucket_id = 'support-attachments'
    and o.name = v_path;
end;
$$;

grant execute on function public.support_remove_message_attachment(uuid) to authenticated;

comment on function public.support_remove_message_attachment(uuid) is
  'Clears attachment metadata on a support_messages row and deletes the file from support-attachments. Caller must be the message author or an admin.';
