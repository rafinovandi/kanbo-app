-- 029: checklist progress for task cards. A checklist item is a list line ("- ", "• " or "1. ") that starts with
-- "[ ]" or "[x]" and has text after it, the same rule as checklistCounts() in src/lib/task-description.ts.
-- Counted by Postgres so the board loads two numbers instead of every description, whoever wrote the task.

alter table public.tasks
  add column checklist_total integer not null
    generated always as (regexp_count(description, '^(-|•|[0-9]+\.) \[[ xX]\] +[^[:space:]]', 1, 'n')) stored,
  add column checklist_done integer not null
    generated always as (regexp_count(description, '^(-|•|[0-9]+\.) \[[xX]\] +[^[:space:]]', 1, 'n')) stored;
