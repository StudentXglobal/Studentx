create or replace function public.notify_video_comment_like()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  comment_owner uuid;
  comment_video uuid;
  actor_display_name text;
begin
  select vc.user_id, vc.video_id
    into comment_owner, comment_video
  from public.video_comments vc
  where vc.id = new.comment_id;

  if comment_owner is not null and comment_owner <> new.user_id then
    select coalesce(nullif(p.full_name, ''), nullif(p.username, ''), 'StudentX User')
      into actor_display_name
    from public.profiles p
    where p.id = new.user_id;

    actor_display_name := coalesce(actor_display_name, 'StudentX User');

    insert into public.notifications (
      recipient_id, actor_id, type, comment_id, message, target, is_read
    ) values (
      comment_owner,
      new.user_id,
      'video_comment_like',
      new.comment_id,
      actor_display_name || ' liked your comment on a video',
      'video.html?video=' || comment_video::text,
      false
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_video_comment_like_notification on public.video_comment_likes;

create trigger trg_video_comment_like_notification
after insert on public.video_comment_likes
for each row
execute function public.notify_video_comment_like();