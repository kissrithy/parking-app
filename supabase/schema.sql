-- ==========================================================================
-- schema.sql — មូលដ្ឋានទិន្នន័យ PostgreSQL សម្រាប់កម្មវិធីចំណតផ្ញើ (Supabase)
-- --------------------------------------------------------------------------
-- របៀបប្រើ៖ Supabase Dashboard → SQL Editor → New query → បិទភ្ជាប់ឯកសារនេះ → Run
-- ដំណើរការម្ដងគត់។ ដំណើរការម្ដងទៀតក៏គ្មានបញ្ហា (if not exists)។
-- ==========================================================================

-- ១. តារាងសំបុត្រ (មួយជួរ = យានមួយគ្រឿងផ្ញើម្ដង)
create table if not exists public.tickets (
  id         text primary key,                                   -- ឧ. M29-4821-lx3k2a
  code       text not null,                                      -- លេខសំបុត្រឲ្យភ្ញៀវ
  type       text not null check (type in ('moto', 'car')),     -- ម៉ូតូ / ឡាន
  plate      text,                                               -- ផ្លាកលេខ
  note       text,                                               -- កំណត់សម្គាល់
  in_at      timestamptz not null default now(),                 -- ម៉ោងចូល
  out_at     timestamptz,                                        -- ម៉ោងចេញ
  status     text not null default 'in' check (status in ('in', 'out')),
  fee        integer not null default 0 check (fee >= 0),        -- ប្រាក់បានបង់ (រៀល)
  lost       boolean not null default false,                     -- បាត់សំបុត្រ
  created_by uuid default auth.uid() references auth.users (id), -- បុគ្គលិកដែលកត់ត្រា
  updated_at timestamptz not null default now()
);

create index if not exists tickets_status_idx on public.tickets (status);
create index if not exists tickets_in_at_idx  on public.tickets (in_at desc);
create index if not exists tickets_out_at_idx on public.tickets (out_at desc);
-- លេខសំបុត្រមិនអាចជាន់គ្នាក្នុងចំណោមយានកំពុងផ្ញើ
create unique index if not exists tickets_code_parked_uq on public.tickets (code) where status = 'in';

-- ធ្វើបច្ចុប្បន្នភាព updated_at ស្វ័យប្រវត្តិ
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists tickets_touch on public.tickets;
create trigger tickets_touch before update on public.tickets
  for each row execute function public.touch_updated_at();

-- ២. តារាងការកំណត់តម្លៃ (មានតែមួយជួរ id = 1)
create table if not exists public.settings (
  id         integer primary key default 1 check (id = 1),
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.settings (id, data) values (1, '{
  "moto": {"slots": 200, "base": 1000, "hours": 4, "extra": 500,  "cap": 5000,  "lost": 10000},
  "car":  {"slots": 40,  "base": 3000, "hours": 2, "extra": 1000, "cap": 20000, "lost": 30000}
}') on conflict (id) do nothing;

-- ៣. សុវត្ថិភាព (Row Level Security)
--    មានតែបុគ្គលិកដែលបាន Login ទេ ទើបអាន/សរសេរបាន។ អ្នកគ្មានគណនីមើលមិនឃើញអ្វីទាំងអស់។
alter table public.tickets  enable row level security;
alter table public.settings enable row level security;

drop policy if exists "staff all tickets"  on public.tickets;
create policy "staff all tickets"  on public.tickets  for all to authenticated using (true) with check (true);

drop policy if exists "staff all settings" on public.settings;
create policy "staff all settings" on public.settings for all to authenticated using (true) with check (true);

-- ៤. Realtime — ឧបករណ៍ទាំងអស់ឃើញការផ្លាស់ប្តូរភ្លាមៗ
do $$ begin
  begin alter publication supabase_realtime add table public.tickets;  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.settings; exception when duplicate_object then null; end;
end $$;

-- ៥. View របាយការណ៍ចំណូលប្រចាំថ្ងៃ (ម៉ោងកម្ពុជា) — សម្រាប់វិភាគក្នុង SQL / Excel / Power BI
create or replace view public.daily_revenue with (security_invoker = true) as
select
  (out_at at time zone 'Asia/Phnom_Penh')::date as day,
  type,
  count(*)                    as vehicles,
  sum(fee)                    as revenue_riel,
  count(*) filter (where lost) as lost_tickets
from public.tickets
where status = 'out'
group by 1, 2
order by 1 desc, 2;
