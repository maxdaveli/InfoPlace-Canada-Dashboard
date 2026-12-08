# Staff Targets

A fifth tool: monthly targets and actuals for everyone on the team, from
the Staff Targets sheet (Jan to May 2027, with December 2026 as a warm-up
month).

- Staff see only their own block. Admins see every block and can edit.
- Targets and the actuals with no feed in the synced data are stored in two
  tables (below) and edited in the tool, at `/tools/staff-targets/edit`.
- Applications submitted and applications supported to completion are
  counted from the synced matters table (the submission date currently on
  the matter, by responsible attorney / responsible staff).

## Tables

Created in Supabase on Dec 8, 2026. RLS is enabled; the app reads and
writes through the service-role client after a role check, like every
other table.

```sql
create table if not exists public.staff_targets (
  id bigint generated always as identity primary key,
  person text not null,
  measure text not null,
  month date not null,
  target numeric,
  updated_by text,
  updated_at timestamptz not null default now(),
  unique (person, measure, month)
);

create table if not exists public.staff_manual_actuals (
  id bigint generated always as identity primary key,
  person text not null,
  measure text not null,
  month date not null,
  value numeric,
  updated_by text,
  updated_at timestamptz not null default now(),
  unique (person, measure, month)
);

alter table public.staff_targets enable row level security;
alter table public.staff_manual_actuals enable row level security;
```

Who is measured on what lives in `lib/targets/definitions.ts`.
