-- Seided API tables for waitlist + analytics event capture.

create table if not exists public.waitlist_leads (
  lead_id text primary key,
  email text not null,
  name text,
  source text not null default 'landing_page',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists waitlist_leads_email_idx on public.waitlist_leads (email);
create index if not exists waitlist_leads_created_at_idx on public.waitlist_leads (created_at desc);

create table if not exists public.analytics_events (
  event_id text primary key,
  event_name text not null,
  properties jsonb not null default '{}'::jsonb,
  path text,
  method text,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_name_idx on public.analytics_events (event_name);
create index if not exists analytics_events_created_at_idx on public.analytics_events (created_at desc);
