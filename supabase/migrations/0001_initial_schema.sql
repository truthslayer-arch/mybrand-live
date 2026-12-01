-- MyBrand Live: initial schema
-- Run in Supabase SQL Editor. Fan polls are independent and are not official show voting.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Fan' check (char_length(display_name) between 1 and 40),
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin','moderator')),
  created_at timestamptz not null default now()
);

create table if not exists public.contestants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  slug text unique not null,
  tagline text,
  image_url text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.vote_rounds (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  status text not null default 'draft' check (status in ('draft','open','closed')),
  starts_at timestamptz,
  ends_at timestamptz,
  votes_per_user int not null default 1 check (votes_per_user between 1 and 20),
  created_at timestamptz not null default now()
);

create unique index if not exists one_open_vote_round on public.vote_rounds ((status)) where status = 'open';

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.vote_rounds(id) on delete cascade,
  contestant_id uuid not null references public.contestants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists votes_round_contestant_idx on public.votes(round_id, contestant_id);
create index if not exists votes_user_round_idx on public.votes(user_id, round_id);

create table if not exists public.nominations (
  id uuid primary key default gen_random_uuid(),
  round_id uuid references public.vote_rounds(id) on delete set null,
  contestant_id uuid not null references public.contestants(id) on delete cascade,
  status text not null default 'nominated' check (status in ('nominated','safe','evicted')),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists chat_created_idx on public.chat_messages(created_at desc);

create table if not exists public.streams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  youtube_video_id text,
  is_live boolean not null default false,
  description text,
  created_at timestamptz not null default now()
);
create index if not exists streams_live_idx on public.streams(is_live, created_at desc);

create table if not exists public.episodes (
  id uuid primary key default gen_random_uuid(),
  episode_number int,
  title text not null,
  slug text unique not null,
  description text,
  youtube_video_id text,
  thumbnail_url text,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.supporters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contestant_id uuid references public.contestants(id) on delete set null,
  points int not null default 0 check (points >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  message_id uuid references public.chat_messages(id) on delete cascade,
  reason text not null,
  status text not null default 'open' check (status in ('open','reviewed','dismissed')),
  created_at timestamptz not null default now()
);

-- Profile creation on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.admin_roles where user_id = auth.uid());
$$;

-- Vote submission is transactional and checks the open round and per-user limit.
create or replace function public.cast_fan_vote(p_contestant_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_round public.vote_rounds%rowtype;
  v_count int;
begin
  if v_user is null then raise exception 'Please sign in to vote.'; end if;
  select * into v_round from public.vote_rounds
    where status='open' and (starts_at is null or starts_at <= now())
      and (ends_at is null or ends_at >= now())
    order by created_at desc limit 1 for update;
  if not found then raise exception 'Voting is currently closed.'; end if;
  if not exists(select 1 from public.contestants where id=p_contestant_id and is_active=true) then
    raise exception 'Contestant is not available for this poll.';
  end if;
  select count(*) into v_count from public.votes
    where round_id=v_round.id and user_id=v_user;
  if v_count >= v_round.votes_per_user then raise exception 'You have reached your vote limit for this round.'; end if;
  insert into public.votes(round_id,contestant_id,user_id) values(v_round.id,p_contestant_id,v_user);
  return jsonb_build_object('success',true,'round_id',v_round.id);
end;
$$;

-- Public aggregate view. No voter identities are exposed.
create or replace view public.contestant_vote_totals as
select c.id as contestant_id, c.name, c.slug, c.tagline, c.image_url, c.is_active, c.sort_order,
       count(v.id)::bigint as vote_count
from public.contestants c
left join public.votes v on v.contestant_id=c.id
group by c.id;

-- Public aggregate RPC: exposes counts only, never voter identities.
create or replace function public.get_fan_rankings()
returns table (
  id uuid, name text, slug text, tagline text, image_url text,
  is_active boolean, sort_order int, vote_count bigint
)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.slug, c.tagline, c.image_url, c.is_active, c.sort_order,
         count(v.id)::bigint as vote_count
  from public.contestants c
  left join public.votes v on v.contestant_id = c.id
  where c.is_active = true
  group by c.id
  order by count(v.id) desc, c.sort_order asc;
$$;

grant execute on function public.get_fan_rankings() to anon, authenticated;
grant execute on function public.cast_fan_vote(uuid) to authenticated;

-- RLS
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.contestants enable row level security;
alter table public.vote_rounds enable row level security;
alter table public.votes enable row level security;
alter table public.nominations enable row level security;
alter table public.chat_messages enable row level security;
alter table public.streams enable row level security;
alter table public.episodes enable row level security;
alter table public.supporters enable row level security;
alter table public.reports enable row level security;

create policy "profiles public read" on public.profiles for select using (true);
create policy "users update own profile" on public.profiles for update using (auth.uid()=id) with check (auth.uid()=id);
create policy "admins manage profiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin());

create policy "contestants public read" on public.contestants for select using (is_active or public.is_admin());
create policy "admins manage contestants" on public.contestants for all using (public.is_admin()) with check (public.is_admin());

create policy "rounds public read" on public.vote_rounds for select using (status='open' or public.is_admin());
create policy "admins manage rounds" on public.vote_rounds for all using (public.is_admin()) with check (public.is_admin());

create policy "users read own votes" on public.votes for select using (auth.uid()=user_id or public.is_admin());
-- No direct insert/update/delete policy: all votes go through cast_fan_vote RPC.

create policy "nominations public read" on public.nominations for select using (true);
create policy "admins manage nominations" on public.nominations for all using (public.is_admin()) with check (public.is_admin());

create policy "chat visible read" on public.chat_messages for select using (not is_hidden or public.is_admin());
create policy "signed-in users send chat" on public.chat_messages for insert with check (auth.uid()=user_id and char_length(body) between 1 and 500);
create policy "admins moderate chat" on public.chat_messages for update using (public.is_admin()) with check (public.is_admin());
create policy "admins delete chat" on public.chat_messages for delete using (public.is_admin());

create policy "streams public read" on public.streams for select using (true);
create policy "admins manage streams" on public.streams for all using (public.is_admin()) with check (public.is_admin());

create policy "episodes public read" on public.episodes for select using (true);
create policy "admins manage episodes" on public.episodes for all using (public.is_admin()) with check (public.is_admin());

create policy "supporters public read" on public.supporters for select using (true);
create policy "users create own supporter record" on public.supporters for insert with check (auth.uid()=user_id);
create policy "admins manage supporters" on public.supporters for all using (public.is_admin()) with check (public.is_admin());

create policy "users submit reports" on public.reports for insert with check (auth.uid()=reporter_id);
create policy "admins manage reports" on public.reports for all using (public.is_admin()) with check (public.is_admin());

create policy "admins read admin roles" on public.admin_roles for select using (public.is_admin());
-- Admin role assignment is intentionally manual in Supabase SQL editor.

-- Seed starter demo contestants (rename these in admin panel or SQL editor).
insert into public.contestants(name,slug,tagline,sort_order) values
('Contestant One','contestant-one','The strategic player',1),
('Contestant Two','contestant-two','The audience favourite',2),
('Contestant Three','contestant-three','The game changer',3),
('Contestant Four','contestant-four','The underdog',4)
on conflict (slug) do nothing;

-- Enable realtime publication for chat messages.
do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

-- IMPORTANT: after creating your own account, promote it manually:
-- insert into public.admin_roles(user_id, role)
-- select id, 'admin' from auth.users where email = 'YOUR-EMAIL@example.com';
