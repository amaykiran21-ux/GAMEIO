-- Mothfold backend. Browsers never touch these tables: only the `mothfold`
-- edge function does, using the service role. RLS is on with no policies.
create table public.players (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  name text not null check (char_length(name) between 3 and 40),
  created_at timestamptz not null default now()
);

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  mode text not null check (mode in ('night', 'rush', 'daily')),
  day date not null default (now() at time zone 'utc')::date,
  seed integer not null,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score integer check (score >= 0),
  moths integer check (moths >= 0),
  best_fold integer check (best_fold >= 0),
  ticks integer check (ticks >= 0)
);

create index runs_board_idx on public.runs (mode, day, score desc) where submitted_at is not null;
create index runs_player_idx on public.runs (player_id, started_at desc);

alter table public.players enable row level security;
alter table public.runs enable row level security;
revoke all on public.players, public.runs from anon, authenticated;
grant select, insert, update, delete on public.players, public.runs to service_role;

-- Best verified run per player since a day: the top 50, plus the asking player.
create function public.mothfold_board(p_mode text, p_from date, p_player uuid default null)
returns table (rank bigint, name text, score integer, moths integer, me boolean)
language sql stable security invoker set search_path = '' as $$
  with best as (
    select distinct on (r.player_id) r.player_id, r.score, r.moths, r.submitted_at
    from public.runs r
    where r.mode = p_mode and r.day >= p_from and r.submitted_at is not null
    order by r.player_id, r.score desc, r.submitted_at
  ), ranked as (
    select row_number() over (order by b.score desc, b.submitted_at) as rank, b.* from best b
  )
  select k.rank, p.name, k.score, k.moths, coalesce(k.player_id = p_player, false)
  from ranked k join public.players p on p.id = k.player_id
  where k.rank <= 50 or k.player_id = p_player
  order by k.rank
$$;
revoke all on function public.mothfold_board(text, date, uuid) from public, anon, authenticated;
grant execute on function public.mothfold_board(text, date, uuid) to service_role;
