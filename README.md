# Portafoglio TonySam

Sito per vedere com'è diviso un portafoglio tenuto in due, quanto ha versato ciascuno e quante spese ci sono state. Si aggiorna caricando il file esportato da Trade Republic.

**In questo repository c'è solo il codice.** I dati stanno su Supabase e si vedono solo con un link personale. Non aggiungere mai qui file CSV, Excel o copie dei dati.

## Cosa c'è dentro

- `docs/`: il sito (HTML, CSS e JavaScript, senza passaggi di compilazione).
  - `core.js`: calcoli (costo medio ponderato, quote, spese).
  - `import.js`: lettura del file di Trade Republic e riconoscimento dei doppioni.
  - `app.js`: sezioni, caricamento, collegamento con Supabase.
  - `config.js`: indirizzo e chiave pubblica del progetto Supabase.
- `supabase/`: tabelle, funzioni, permessi e chiavi dei link personali.

## Messa in funzione

1. Supabase, SQL Editor: esegui `supabase/1-tabelle.sql`.
2. Esegui `supabase/2-chiavi.sql` due volte, una con `a` e una con `b`: il risultato è la parte finale dei due link personali.
3. I nomi delle due persone si trovano nei dati (sezione `config`), non nel codice.
4. Scrivi in `docs/config.js` l'indirizzo del progetto e la chiave pubblica (`sb_publishable_...`).
5. Pubblica la cartella `docs/`, per esempio con GitHub Pages.
6. Apri il link personale e, in Dati, carica la copia iniziale (`.json`).

## Sicurezza e copie

- Le tabelle non sono raggiungibili dall'esterno. Si leggono e si salvano solo con due funzioni che chiedono la chiave segreta del link personale; nel database c'è soltanto la sua impronta.
- Chi ha un link vede e modifica tutto. Se un link finisce in mani sbagliate, rieseguire `supabase/2-chiavi.sql` per quella persona lo disattiva subito.
- Il database conserva da solo le ultime 30 versioni in `portafoglio_copie`. Dal sito si può scaricare una copia in ogni momento.
- Con il piano gratuito Supabase mette in pausa i progetti poco usati per 7 giorni: si riattivano dal pannello, senza perdere i dati.

## Librerie incluse

SheetJS 0.18.5 (Apache 2.0), con la licenza in `docs/vendor/`. Caratteri Inter e Space Grotesk (SIL Open Font License).
