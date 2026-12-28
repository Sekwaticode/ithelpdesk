-- TriageDesk foundation: tables, and who may touch them.
--
-- Two layers protect every table:
--   1. Grants decide which operations and columns a signed-in user may use at all.
--   2. Row Level Security (RLS) decides which rows. With RLS on and no matching policy, the answer is "none".

create type public.user_role as enum ('client', 'technician');
create type public.ticket_source as enum ('client', 'alert');
create type public.ticket_category as enum ('hardware', 'software', 'network', 'email', 'access', 'security', 'other');
-- Listed from least to most pressing, so sorting by priority works.
create type public.ticket_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.ticket_status as enum ('new', 'in_progress', 'waiting_on_client', 'resolved');
create type public.triage_confidence as enum ('high', 'medium', 'low');
create type public.triage_mode as enum ('live', 'sample');

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid references public.companies (id),
  full_name text not null,
  role public.user_role not null,
  constraint clients_have_a_company check ((role = 'client') = (company_id is not null))
);

-- The policies below call these. They live outside the public schema so the API does not expose them, and they are
-- "security definer" because a policy on profiles that read profiles directly would call itself forever.
create schema private;

create function private.my_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid())
$$;

create function private.my_company() returns uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.profiles where id = (select auth.uid())
$$;

create sequence public.ticket_reference_seq start 1001;

-- The defaults matter for security: a client may only supply title and description (see the grants), so the database
-- itself fills in the company, author, source, status and priority.
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default 'TD-' || nextval('public.ticket_reference_seq'),
  company_id uuid not null default private.my_company() references public.companies (id),
  created_by uuid default auth.uid() references public.profiles (id),
  source public.ticket_source not null default 'client',
  title text not null check (char_length(btrim(title)) between 1 and 140),
  description text not null check (char_length(btrim(description)) between 1 and 10000),
  category public.ticket_category not null default 'other',
  priority public.ticket_priority not null default 'normal',
  status public.ticket_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint only_alerts_have_no_author check ((source = 'alert') = (created_by is null)),
  constraint resolved_tickets_have_a_time check ((status = 'resolved') = (resolved_at is not null))
);
create index on public.tickets (company_id);
create index on public.tickets (created_by);
create index on public.tickets (status, priority desc, created_at);

-- AI output has its own table because RLS hides rows, not columns.
create table public.ticket_triage (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  category public.ticket_category not null,
  priority public.ticket_priority not null,
  summary text not null,
  suggested_fix text[] not null,
  draft_reply text not null,
  confidence public.triage_confidence not null,
  needs_human_reason text,
  mode public.triage_mode not null,
  created_at timestamptz not null default now()
);
create index on public.ticket_triage (ticket_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  created_at timestamptz not null default now()
);
create index on public.messages (ticket_id, created_at);
create index on public.messages (author_id);

create table public.ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  event_type text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.ticket_events (ticket_id, created_at);
create index on public.ticket_events (actor_id);

create table public.alert_receipts (
  id uuid primary key default gen_random_uuid(),
  external_id text not null unique,
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  received_at timestamptz not null default now()
);
create index on public.alert_receipts (ticket_id);

-- Layer 1: grants. Supabase can hand out broad access to new tables, so take everything back first.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema private from public;

grant usage on schema private to authenticated, service_role;
grant execute on all functions in schema private to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to authenticated, service_role;

grant select on public.companies, public.profiles, public.tickets, public.messages,
  public.ticket_triage, public.ticket_events to authenticated;
-- Column lists: sending company_id, status, author_id and so on is an error, not something we have to check for.
grant insert (title, description) on public.tickets to authenticated;
grant insert (ticket_id, body) on public.messages to authenticated;
-- No grants on alert_receipts, and none to anon: a visitor who is not signed in can reach nothing.

-- Layer 2: Row Level Security. The "(select ...)" wrappers make Postgres run each function once, not once per row.
alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_triage enable row level security;
alter table public.messages enable row level security;
alter table public.ticket_events enable row level security;
alter table public.alert_receipts enable row level security;

create policy "Clients see their company, technicians see all" on public.companies
  for select to authenticated
  using (id = (select private.my_company()) or (select private.my_role()) = 'technician');

create policy "People see themselves and their company, technicians see all" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or company_id = (select private.my_company())
    or (select private.my_role()) = 'technician');

create policy "Clients see their company's tickets, technicians see all" on public.tickets
  for select to authenticated
  using (company_id = (select private.my_company()) or (select private.my_role()) = 'technician');

create policy "Clients open tickets for their own company" on public.tickets
  for insert to authenticated
  with check ((select private.my_role()) = 'client' and company_id = (select private.my_company())
    and created_by = (select auth.uid()));

-- The subqueries on tickets obey the ticket policies above, so "a ticket I can see" is all these need to say.
create policy "People read messages on tickets they can see" on public.messages
  for select to authenticated
  using (exists (select 1 from public.tickets t where t.id = ticket_id));

create policy "People write messages on tickets they can see" on public.messages
  for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from public.tickets t where t.id = ticket_id));

create policy "Technicians read AI triage" on public.ticket_triage
  for select to authenticated using ((select private.my_role()) = 'technician');

create policy "Technicians read the audit log" on public.ticket_events
  for select to authenticated using ((select private.my_role()) = 'technician');
