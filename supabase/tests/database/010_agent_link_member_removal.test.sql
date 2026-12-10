begin;
select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'alice@example.com'),
  ('00000000-0000-4000-8000-0000000000b2', 'bob@example.com'),
  ('00000000-0000-4000-8000-0000000000d3', 'carol@example.com');

insert into public.projects (id, owner_id, name) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'Alice project'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000a1', 'Second project');

-- Bob and Carol are plain members of the first project, Bob also of the second
insert into public.project_members (project_id, user_id, email, status, is_admin, accepted_at) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000b2', 'bob@example.com', 'active', false, now()),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d3', 'carol@example.com', 'active', false, now()),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000b2', 'bob@example.com', 'active', false, now());

insert into public.agent_links (id, project_id, kind, chat_id, token_hash, linked_by) values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 'mcp', 'mcp-bob-1', 'hash-bob-1', '00000000-0000-4000-8000-0000000000b2'),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000c2', 'mcp', 'mcp-bob-2', 'hash-bob-2', '00000000-0000-4000-8000-0000000000b2'),
  ('00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000c1', 'mcp', 'mcp-carol-1', 'hash-carol-1', '00000000-0000-4000-8000-0000000000d3');

insert into public.agent_link_codes (code_hash, project_id, kind, created_by) values
  ('code-bob', '00000000-0000-4000-8000-0000000000c1', 'mcp', '00000000-0000-4000-8000-0000000000b2');

-- a plain member being demoted-or-not never matters: promote then demote Carol, her link stays
update public.project_members set is_admin = true
where project_id = '00000000-0000-4000-8000-0000000000c1' and user_id = '00000000-0000-4000-8000-0000000000d3';
update public.project_members set is_admin = false
where project_id = '00000000-0000-4000-8000-0000000000c1' and user_id = '00000000-0000-4000-8000-0000000000d3';

select is(
  (select revoked_at from public.agent_links where id = '00000000-0000-4000-8000-0000000000f3'),
  null,
  'demoting an admin keeps their link active'
);

-- removing a non-admin member revokes their link in that project
delete from public.project_members
where project_id = '00000000-0000-4000-8000-0000000000c1' and user_id = '00000000-0000-4000-8000-0000000000b2';

select isnt(
  (select revoked_at from public.agent_links where id = '00000000-0000-4000-8000-0000000000f1'),
  null,
  'removing a non-admin member revokes their link'
);

select is(
  (select count(*)::int from public.agent_link_codes where code_hash = 'code-bob'),
  0,
  'removing a non-admin member deletes their unused link codes'
);

select is(
  (select revoked_at from public.agent_links where id = '00000000-0000-4000-8000-0000000000f2'),
  null,
  'their link in another project stays active'
);

select is(
  (select revoked_at from public.agent_links where id = '00000000-0000-4000-8000-0000000000f3'),
  null,
  'other members links in the project stay active'
);

-- a member leaving on their own goes through the same delete
delete from public.project_members
where project_id = '00000000-0000-4000-8000-0000000000c1' and user_id = '00000000-0000-4000-8000-0000000000d3';

select isnt(
  (select revoked_at from public.agent_links where id = '00000000-0000-4000-8000-0000000000f3'),
  null,
  'a member who leaves has their link revoked'
);

select * from finish();
rollback;
