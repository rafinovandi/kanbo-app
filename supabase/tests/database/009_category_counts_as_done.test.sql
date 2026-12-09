begin;
select plan(12);

-- Alice owns the project (admin), Bob is an active member, Carol is a stranger.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'alice@example.com'),
  ('00000000-0000-4000-8000-0000000000b2', 'bob@example.com'),
  ('00000000-0000-4000-8000-0000000000e3', 'carol@example.com');

insert into public.projects (id, owner_id, name)
values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'Alice project');

insert into public.project_members (project_id, user_id, email, status, accepted_at)
values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b2', 'bob@example.com', 'active', now());

insert into public.categories (id, project_id, name, position)
values ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 'LogBook', 5);

insert into public.tasks (id, project_id, category_id, title, due_date)
select v.id, c.project_id, c.id, v.title, current_date - 1
from public.categories c
join (values
  ('00000000-0000-4000-8000-0000000000d1'::uuid, 'Done task', 'done'),
  ('00000000-0000-4000-8000-0000000000d2'::uuid, 'Todo task', 'todo')
) as v(id, title, key) on v.key = c.key::text
where c.project_id = '00000000-0000-4000-8000-0000000000c1';

insert into public.tasks (id, project_id, category_id, title, due_date)
values ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000c1',
        '00000000-0000-4000-8000-0000000000f1', 'LogBook task', current_date - 1);

insert into public.task_assignees (task_id, user_id) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000a1');

select is(
  (select counts_as_done from public.categories where project_id = '00000000-0000-4000-8000-0000000000c1' and key = 'done'),
  true,
  'a new project has the Done column counting as done'
);
select is(
  (select counts_as_done from public.categories where id = '00000000-0000-4000-8000-0000000000f1'),
  false,
  'a new custom category does not count as done'
);
select isnt(
  (select completed_at from public.tasks where id = '00000000-0000-4000-8000-0000000000d1'),
  null,
  'a task in Done is completed'
);
select is(
  (select completed_at from public.tasks where id = '00000000-0000-4000-8000-0000000000d3'),
  null,
  'a task in a category that does not count as done is open'
);

select throws_ok(
  $$update public.categories set counts_as_done = false where project_id = '00000000-0000-4000-8000-0000000000c1' and key = 'done'$$,
  'P0001',
  'The Done category always counts as done',
  'the Done column cannot stop counting as done'
);

set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
update public.categories set counts_as_done = true where id = '00000000-0000-4000-8000-0000000000f1';
select is(
  (select counts_as_done from public.categories where id = '00000000-0000-4000-8000-0000000000f1'),
  false,
  'a member who is not an admin cannot change the setting'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.my_due_notifications(current_date, 3) where task_id = '00000000-0000-4000-8000-0000000000d3'),
  1,
  'an overdue task shows in the bell while its category does not count as done'
);

update public.categories set counts_as_done = true where id = '00000000-0000-4000-8000-0000000000f1';
select isnt(
  (select completed_at from public.tasks where id = '00000000-0000-4000-8000-0000000000d3'),
  null,
  'turning the setting on completes the tasks already in the category'
);
select is(
  (select count(*)::int from public.my_due_notifications(current_date, 3) where task_id = '00000000-0000-4000-8000-0000000000d3'),
  0,
  'a task in a category that counts as done is not in the bell'
);
select is(
  (select (public.dashboard_stats() ->> 'done')::int),
  2,
  'dashboard stats count the tasks of every done category as done'
);

update public.categories set counts_as_done = false where id = '00000000-0000-4000-8000-0000000000f1';
select is(
  (select completed_at from public.tasks where id = '00000000-0000-4000-8000-0000000000d3'),
  null,
  'turning the setting off reopens the tasks in the category'
);

reset role;
create temp table done_at as
  select completed_at from public.tasks where id = '00000000-0000-4000-8000-0000000000d1';
update public.categories set counts_as_done = true where id = '00000000-0000-4000-8000-0000000000f1';
update public.tasks set category_id = '00000000-0000-4000-8000-0000000000f1'
  where id = '00000000-0000-4000-8000-0000000000d1';
select is(
  (select completed_at from public.tasks where id = '00000000-0000-4000-8000-0000000000d1'),
  (select completed_at from done_at),
  'moving between two done categories keeps the original completion time'
);

select * from finish();
rollback;
