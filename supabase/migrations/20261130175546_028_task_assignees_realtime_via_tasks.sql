-- 028: assignee changes reach boards through the tasks realtime feed (filtered per project) instead of an
-- unfiltered task_assignees feed, which made Realtime check every change against every connected user.
-- A change to a task's assignees stamps tasks.assignees_updated_at, so the board knows to refetch it.

alter table public.tasks add column assignees_updated_at timestamptz not null default now();

create or replace function private.touch_task_assignees()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.tasks t set assignees_updated_at = now()
    where t.id in (select distinct r.task_id from new_rows r);
  else
    update public.tasks t set assignees_updated_at = now()
    where t.id in (select distinct r.task_id from old_rows r);
  end if;
  return null;
end;
$$;

revoke all on function private.touch_task_assignees() from public, anon, authenticated;

create trigger task_assignees_touch_on_insert
  after insert on public.task_assignees
  referencing new table as new_rows
  for each statement execute function private.touch_task_assignees();

create trigger task_assignees_touch_on_delete
  after delete on public.task_assignees
  referencing old table as old_rows
  for each statement execute function private.touch_task_assignees();

alter publication supabase_realtime drop table public.task_assignees;
