-- Portafoglio TonySam: tabelle, funzioni e permessi.
-- Da incollare nell'SQL Editor di Supabase. Si può rieseguire senza perdere i dati.

begin;

-- Una chiave segreta per persona, contenuta nel suo link personale. Qui c'è solo l'impronta, mai la chiave.
create table if not exists public.portafoglio_chiavi (
  who text primary key check (who in ('a', 'b')),
  impronta text not null unique
);

-- Tutto il portafoglio sta in una sola riga: ogni salvataggio riesce per intero oppure non cambia niente.
create table if not exists public.portafoglio_stato (
  id int primary key default 1 check (id = 1),
  rev int not null default 0,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 5000000),
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Le ultime 30 versioni, messe da parte da sole a ogni salvataggio.
create table if not exists public.portafoglio_copie (
  rev int primary key,
  data jsonb not null,
  saved_at timestamptz not null,
  saved_by text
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
  return new;
end $$;

drop trigger if exists portafoglio_prima_di_salvare on public.portafoglio_stato;
create trigger portafoglio_prima_di_salvare before update on public.portafoglio_stato
  for each row execute function public.portafoglio_prima_di_salvare();

-- Le tabelle non sono raggiungibili dal sito: si passa solo dalle due funzioni qui sotto, che chiedono la chiave.
alter table public.portafoglio_chiavi enable row level security;
alter table public.portafoglio_stato enable row level security;
alter table public.portafoglio_copie enable row level security;
revoke all on public.portafoglio_chiavi, public.portafoglio_stato, public.portafoglio_copie from public, anon, authenticated;

create or replace function public.portafoglio_di_chi(chiave text) returns text
language sql stable security definer set search_path = '' as $$
  select who from public.portafoglio_chiavi
  where length(chiave) between 40 and 100 and impronta = encode(sha256(convert_to(chiave, 'UTF8')), 'hex')
$$;

-- Restituisce chi sei e i dati, oppure null se la chiave non è valida.
create or replace function public.portafoglio_apri(chiave text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('who', c.who, 'rev', s.rev, 'data', s.data)
  from (select public.portafoglio_di_chi(chiave) as who) c, public.portafoglio_stato s
  where c.who is not null and s.id = 1
$$;

-- Salva solo se nessuno ha salvato dopo la versione letta. Risponde 'chiave' o 'conflitto' se non può.
create or replace function public.portafoglio_salva(chiave text, letta int, nuovi jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  chi text := public.portafoglio_di_chi(chiave);
  ora int;
begin
  if chi is null then return jsonb_build_object('errore', 'chiave'); end if;
  update public.portafoglio_stato set data = nuovi, updated_by = chi where id = 1 and rev = letta returning rev into ora;
  if ora is null then return jsonb_build_object('errore', 'conflitto'); end if;
  return jsonb_build_object('who', chi, 'rev', ora, 'data', nuovi);
end $$;

revoke all on function public.portafoglio_prima_di_salvare(), public.portafoglio_di_chi(text), public.portafoglio_apri(text), public.portafoglio_salva(text, int, jsonb) from public, anon, authenticated;
grant usage on schema public to anon;
grant execute on function public.portafoglio_apri(text), public.portafoglio_salva(text, int, jsonb) to anon;

commit;
