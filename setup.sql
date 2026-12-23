-- Выполни один раз: Supabase > SQL Editor > вставить всё > Run

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login text not null unique check (login ~ '^[a-z0-9_-]{3,20}$'),
  first text not null check (char_length(first) between 1 and 24),
  last text not null check (char_length(last) between 1 and 24),
  row jsonb check (pg_column_size(row) < 8000),
  photo text check (char_length(photo) < 400000 and photo ~ '^data:image/(webp|png);base64,[A-Za-z0-9+/=]+$'),
  updated_at timestamptz not null default now()
);

create table public.sessions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (char_length(id) < 60),
  data jsonb not null check (pg_column_size(data) < 100000),
  primary key (user_id, id)
);

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;

-- Таблицу лидеров видят все, менять можно только свою строку и только итоги
create policy "read all" on public.profiles for select to anon, authenticated using (true);
create policy "update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Записи видит и меняет только их хозяин
create policy "own sessions" on public.sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.profiles, public.sessions from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (row, photo, updated_at) on public.profiles to authenticated;
grant select, insert, update, delete on public.sessions to authenticated;

-- Профиль создаётся сам при регистрации
create function public.new_player() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, login, first, last) values (
    new.id,
    split_part(new.email, '@', 1),
    left(trim(new.raw_user_meta_data ->> 'first'), 24),
    left(trim(new.raw_user_meta_data ->> 'last'), 24)
  );
  return new;
end $$;
revoke execute on function public.new_player() from public, anon, authenticated;

create trigger on_player_created after insert on auth.users
  for each row execute function public.new_player();
