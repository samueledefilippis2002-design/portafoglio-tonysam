# Portafoglio comune

Sito per vedere com'è diviso un portafoglio tenuto in due, quanto ha versato ciascuno e quante spese ci sono state. Si aggiorna caricando il file esportato da Trade Republic.

**In questo repository c'è solo il codice.** I dati stanno su Supabase e si vedono solo dopo l'accesso. Non aggiungere mai qui file CSV, Excel o copie dei dati.

## Cosa c'è dentro

- `docs/`: il sito (HTML, CSS e JavaScript, senza passaggi di compilazione).
  - `core.js`: calcoli (costo medio ponderato, quote, spese).
  - `import.js`: lettura del file di Trade Republic e riconoscimento dei doppioni.
  - `app.js`: sezioni, caricamento, collegamento con Supabase.
  - `config.js`: indirizzo e chiave pubblica del progetto Supabase.
- `supabase/`: tabelle, permessi e collegamento dei due utenti.

## Messa in funzione

1. Supabase, SQL Editor: esegui `supabase/1-tabelle.sql`.
2. Supabase, Authentication, Users: crea i due utenti con email e password.
3. SQL Editor: esegui `supabase/2-accessi.sql` con le due email al posto di quelle di esempio.
   I nomi delle due persone si trovano nei dati (sezione `config`), non nel codice.
4. Scrivi in `docs/config.js` l'indirizzo del progetto e la chiave pubblica (`sb_publishable_...`).
5. Pubblica la cartella `docs/`, per esempio con GitHub Pages.
6. Entra nel sito e, in Dati, carica la copia iniziale (`.json`).

## Sicurezza e copie

- Le regole nel database permettono di leggere e salvare solo ai due utenti elencati in `portafoglio_membri`, anche se qualcuno conosce la chiave pubblica.
- Il database conserva da solo le ultime 30 versioni in `portafoglio_copie`. Dal sito si può scaricare una copia in ogni momento.
- Con il piano gratuito Supabase mette in pausa i progetti poco usati per 7 giorni: si riattivano dal pannello, senza perdere i dati.

## Librerie incluse

supabase-js 2.121.0 (MIT) e SheetJS 0.18.5 (Apache 2.0), con le licenze in `docs/vendor/`. Caratteri Inter e Space Grotesk (SIL Open Font License).
