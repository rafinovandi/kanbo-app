-- Members can create agent links too, so any member who leaves takes their links with them.
-- private.revoke_links_on_admin_lost() already revokes by linked_by; only the triggers change.
drop trigger if exists project_members_revoke_links_on_removed on public.project_members;
drop trigger if exists project_members_revoke_links_on_demote on public.project_members;

create trigger project_members_revoke_links_on_removed
  after delete on public.project_members
  for each row
  execute function private.revoke_links_on_admin_lost();

-- one-time cleanup of links and unused codes left behind by members who are no longer active
update public.agent_links l
set revoked_at = now()
where l.revoked_at is null
  and not exists (
    select 1
    from public.project_members m
    where m.project_id = l.project_id
      and m.user_id = l.linked_by
      and m.status = 'active'
  );

delete from public.agent_link_codes c
where c.used_at is null
  and not exists (
    select 1
    from public.project_members m
    where m.project_id = c.project_id
      and m.user_id = c.created_by
      and m.status = 'active'
  );
