-- 030: a category can count as done. Tasks in such a category are completed (completed_at set).
-- The built-in Done column always counts as done.

alter table public.categories add column counts_as_done boolean not null default false;

update public.categories set counts_as_done = true where key = 'done';

alter table public.categories
  add constraint categories_done_counts_as_done check (key is distinct from 'done' or counts_as_done);

grant insert (counts_as_done) on public.categories to authenticated;
grant update (counts_as_done) on public.categories to authenticated;

-- The Done column is forced on at insert and can never be switched off.
create or replace function private.guard_done_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.key = 'done' then
    if tg_op = 'UPDATE' and not new.counts_as_done then
      raise exception 'The Done category always counts as done' using errcode = 'P0001';
    end if;
    new.counts_as_done := true;
  end if;
  return new;
end;
$$;

create trigger categories_guard_done
  before insert or update of counts_as_done on public.categories
  for each row execute function private.guard_done_category();

-- completed_at follows the category: set when a task enters a done category, cleared when it
-- leaves for one that is not. Moving between two done categories keeps the original time.
create or replace function private.set_completed_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_done boolean;
begin
  if tg_op = 'UPDATE' and new.category_id is not distinct from old.category_id then
    return new;
  end if;

  select c.counts_as_done into v_is_done
  from public.categories c
  where c.id = new.category_id;

  if coalesce(v_is_done, false) then
    new.completed_at := case when tg_op = 'UPDATE' then coalesce(old.completed_at, now()) else now() end;
  else
    new.completed_at := null;
  end if;

  return new;
end;
$$;

-- Switching the setting completes or reopens every task already in the category.
create or replace function private.sync_category_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tasks
  set completed_at = case when new.counts_as_done then now() else null end
  where category_id = new.id;
  return null;
end;
$$;

create trigger categories_sync_completion
  after update of counts_as_done on public.categories
  for each row when (old.counts_as_done is distinct from new.counts_as_done)
  execute function private.sync_category_completion();

-- done now means completed_at is set, not the Done key

create or replace function public.get_profile(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  p      public.profiles%rowtype;
  v_self boolean;
  v_tz   text;
begin
  if v_uid is null then return null; end if;

  select * into p from public.profiles where username = lower(btrim(p_username));
  if not found then return null; end if;

  v_self := p.id = v_uid;
  if not v_self and not private.shares_project(p.id) then
    return null;
  end if;

  v_tz := case when exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p.timezone)
               then p.timezone else 'UTC' end;

  return jsonb_build_object(
    'id', p.id,
    'is_self', v_self,
    'name', p.name,
    'username', p.username,
    'avatar_url', p.avatar_url,
    'avatar_bg', p.avatar_bg,
    'avatar_fg', p.avatar_fg,
    'headline', p.headline,
    'bio', p.bio,
    'location', p.location,
    'website', p.website,
    'privacy', case when v_self then jsonb_build_object(
      'show_stats', p.show_stats,
      'show_activity', p.show_activity,
      'show_pinned', p.show_pinned,
      'show_recent_tasks', p.show_recent_tasks
    ) end,
    'stats', case when v_self or p.show_stats then jsonb_build_object(
      'projects', (
        select count(*) from public.project_members m
        where m.user_id = p.id and m.status = 'active'
      ),
      'open_tasks', (
        select count(*)
        from public.task_assignees a
        join public.tasks t on t.id = a.task_id
        where a.user_id = p.id and t.completed_at is null
      ),
      'completed_this_year', (
        select count(*)
        from public.task_assignees a
        join public.tasks t on t.id = a.task_id
        where a.user_id = p.id
          and t.completed_at >= (date_trunc('year', now() at time zone v_tz) at time zone v_tz)
      )
    ) end,
    'pinned', case when v_self or p.show_pinned then coalesce((
      select jsonb_agg(
        case when x.can_open then jsonb_build_object(
          'project_id', x.id, 'name', x.name, 'color', x.color, 'description', x.description,
          'can_open', true, 'total', x.total, 'done', x.done
        ) else jsonb_build_object(
          'name', x.name, 'color', x.color, 'can_open', false
        ) end
        order by x.pinned_at
      )
      from (
        select pr.id, pr.name, pr.color, pr.description, pp.pinned_at,
               private.is_project_member(pr.id) as can_open,
               (select count(*) from public.tasks t where t.project_id = pr.id) as total,
               (select count(*) from public.tasks t
                 where t.project_id = pr.id and t.completed_at is not null) as done
        from public.project_pins pp
        join public.projects pr on pr.id = pp.project_id
        where pp.user_id = p.id
      ) x
    ), '[]'::jsonb) end
  );
end;
$$;

create or replace function public.dashboard_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with my as (
    select m.project_id
    from public.project_members m
    where m.user_id = (select auth.uid()) and m.status = 'active'
  ),
  t as (
    select t.project_id, c.key, (t.completed_at is not null) as done
    from public.tasks t
    join public.categories c on c.id = t.category_id
    where t.project_id in (select project_id from my)
  )
  select jsonb_build_object(
    'project_count', (select count(*) from my),
    'total',    (select count(*) from t),
    'todo',     (select count(*) from t where key = 'todo' and not done),
    'progress', (select count(*) from t where key = 'progress' and not done),
    'review',   (select count(*) from t where key = 'review' and not done),
    'done',     (select count(*) from t where done),
    'other',    (select count(*) from t where key is null and not done),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', pr.id, 'name', pr.name, 'color', pr.color,
               'total', (select count(*) from t where t.project_id = pr.id),
               'done',  (select count(*) from t where t.project_id = pr.id and t.done)
             ) order by pr.created_at)
      from public.projects pr
      where pr.id in (select project_id from my)
    ), '[]'::jsonb)
  );
$$;

create or replace function public.my_due_notifications(p_today date, p_days integer default 3)
returns table (
  task_id uuid,
  project_id uuid,
  project_name text,
  project_color public.project_color,
  title text,
  due_date date,
  status_key public.category_key
)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.id, t.project_id, p.name, p.color, t.title, t.due_date, c.key
  from public.tasks t
  join public.task_assignees a on a.task_id = t.id and a.user_id = (select auth.uid())
  join public.categories c on c.id = t.category_id
  join public.projects p on p.id = t.project_id
  where t.due_date is not null
    and t.due_date <= p_today + least(greatest(p_days, 0), 30)
    and t.completed_at is null
  order by t.due_date, t.title
  limit 50;
$$;
