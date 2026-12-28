-- Portafoglio comune: tabelle e permessi.
-- Da incollare nell'SQL Editor di Supabase. Si può rieseguire senza perdere i dati.

begin;

-- Chi può entrare: 'a' e 'b' sono le due persone del portafoglio.
create table if not exists public.portafoglio_membri (
  user_id uuid primary key references auth.users (id) on delete cascade,
  who text not null unique check (who in ('a', 'b'))
);

-- Tutto il portafoglio sta in una sola riga: ogni salvataggio riesce per intero oppure non cambia niente.
create table if not exists public.portafoglio_stato (
  id int primary key default 1 check (id = 1),
  rev int not null default 0,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 5000000),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- Le ultime 30 versioni, messe da parte da sole a ogni salvataggio.
create table if not exists public.portafoglio_copie (
  rev int primary key,
  data jsonb not null,
  saved_at timestamptz not null,
  saved_by uuid
);

insert into public.portafoglio_stato (id) values (1) on conflict do nothing;

create or replace function public.portafoglio_prima_di_salvare() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.portafoglio_copie (rev, data, saved_at, saved_by)
    values (old.rev, old.data, old.updated_at, old.updated_by)
    on conflict (rev) do update set data = excluded.data, saved_at = excluded.saved_at, saved_by = excluded.saved_by;
  delete from public.portafoglio_copie where rev <= old.rev - 30;
  new.id := 1;
  new.rev := old.rev + 1;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end $$;
revoke all on function public.portafoglio_prima_di_salvare() from public, anon, authenticated;

drop trigger if exists portafoglio_prima_di_salvare on public.portafoglio_stato;
create trigger portafoglio_prima_di_salvare before update on public.portafoglio_stato
  for each row execute function public.portafoglio_prima_di_salvare();

-- Permessi: nessuno senza accesso; chi è entrato può solo leggere e aggiornare i dati, e solo se è tra i membri.
alter table public.portafoglio_membri enable row level security;
alter table public.portafoglio_stato enable row level security;
alter table public.portafoglio_copie enable row level security;

revoke all on public.portafoglio_membri, public.portafoglio_stato, public.portafoglio_copie from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.portafoglio_membri, public.portafoglio_stato to authenticated;
grant update (data) on public.portafoglio_stato to authenticated;

drop policy if exists "vedo solo me" on public.portafoglio_membri;
create policy "vedo solo me" on public.portafoglio_membri for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "i membri leggono" on public.portafoglio_stato;
create policy "i membri leggono" on public.portafoglio_stato for select to authenticated
  using (exists (select 1 from public.portafoglio_membri m where m.user_id = (select auth.uid())));

drop policy if exists "i membri salvano" on public.portafoglio_stato;
create policy "i membri salvano" on public.portafoglio_stato for update to authenticated
  using (exists (select 1 from public.portafoglio_membri m where m.user_id = (select auth.uid())))
  with check (exists (select 1 from public.portafoglio_membri m where m.user_id = (select auth.uid())));

commit;
