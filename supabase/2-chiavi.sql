-- Crea o sostituisce la chiave di una persona ('a' oppure 'b'). La chiave vecchia smette subito di funzionare.
-- Il risultato è la parte finale del link personale: va aggiunta all'indirizzo del sito e non viene conservata.

with nuova as (select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') as chiave),
salvata as (
  insert into public.portafoglio_chiavi (who, impronta)
  select 'b', encode(sha256(convert_to(chiave, 'UTF8')), 'hex') from nuova
  on conflict (who) do update set impronta = excluded.impronta
  returning who
)
select salvata.who, '#chiave=' || nuova.chiave as fine_del_link from nuova, salvata;
