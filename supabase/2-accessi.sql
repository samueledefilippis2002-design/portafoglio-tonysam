-- Collega i due utenti (creati prima in Authentication, Users) alle due persone del portafoglio.
-- Sostituisci le due email, poi esegui. Non salvare le email vere in questo file.

insert into public.portafoglio_membri (user_id, who)
select u.id, v.who
from (values
  ('prima-persona@esempio.it', 'a'),
  ('seconda-persona@esempio.it', 'b')
) as v (email, who)
join auth.users u on lower(u.email) = lower(v.email)
on conflict (who) do update set user_id = excluded.user_id;

-- Devono comparire due righe. Se ne manca una, l'email non corrisponde a nessun utente.
select m.who, u.email from public.portafoglio_membri m join auth.users u on u.id = m.user_id order by m.who;
