{
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const CLS = { etf: 'ETF azionari', azioni: 'Azioni singole', obbligazioni: 'Obbligazioni', oro: 'Oro', bitcoin: 'Bitcoin', altro: 'Altro' };
const KIND = { buy: 'Acquisto', sell: 'Vendita', income: 'Dividendo o cedola', tax: 'Bollo sui titoli', adjust: 'Rettifica di cassa' };
const S = { moves: null, deposits: null, instruments: null, config: null, imports: null };
let me = '', rev = 0, D, W = null, who = 'fund', query = '', busy = false;

const nf = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
const eur = v => nf.format(Math.abs(v) < .005 ? 0 : v).replace('-', '−') + '\u00a0€', sgn = v => (v >= .005 ? '+' : '') + eur(v);
const pct = v => ((v || 0) * 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace('-', '−') + '%';
const day = s => s ? new Date(s + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const cnt = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const qty = v => v.toLocaleString('it-IT', { maximumFractionDigits: 6 }), today = () => { const d = new Date; return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };
const list = o => Object.entries(o || {}).map(([id, v]) => ({ id, ...v })), max = a => a.sort().pop() || '';

// Tutto quello che le sezioni mostrano, ricavato dai dati salvati (più le eventuali novità in arrivo).
function derive(moves, deps, instruments) {
  const C = Core.compute({ moves, deposits: deps, instruments }), all = C.cost + C.cash, g = {};
  for (const p of C.open) (g[p.inst.cls] ||= []).push(p);
  const groups = Object.entries(g).map(([c, l]) => ({ c, n: CLS[c] || c, l: l.sort((x, y) => y.cost - x.cost), v: l.reduce((t, p) => t + p.cost, 0) })).sort((x, y) => y.v - x.v);
  if (Math.abs(C.cash) >= .01) groups.push({ c: 'cassa', n: 'Cassa non ancora investita', l: [], v: C.cash });
  return { C, all, groups, k: Core.costs(moves), paid: C.shares.paid, a: C.shares.paidA, b: C.shares.paidB, moves, deps };
}
const lastDate = () => S.config.main?.upTo || max([...D.moves, ...D.deps].map(x => x.date));
const split = (a, b) => `<div class="split">${[[D.conf.a, a], [D.conf.b, b]].map(([n, v]) => `<div style="flex:${Math.max(.01, v / (a + b) || 0)} 1 0">${esc(n)}, ${pct(v / (a + b))}<b>${eur(v)}</b></div>`).join('')}</div>`;
const bar = v => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, v * 100))}%"></i></div>`;

// Torta con legenda: ogni categoria ha sempre lo stesso colore. Le voci negative restano solo in legenda.
const COLOR = { etf: '#257de0', azioni: '#f47230', obbligazioni: '#00b894', oro: '#f2a600', bitcoin: '#ee7fac', altro: '#008a17', cassa: '#98a1b5' };
function pie(groups, all) {
  const tot = groups.reduce((t, g) => t + Math.max(0, g.v), 0), at = f => `${(100 * Math.sin(2 * Math.PI * f)).toFixed(3)} ${(-100 * Math.cos(2 * Math.PI * f)).toFixed(3)}`, color = g => COLOR[g.c] || COLOR.altro;
  let from = 0;
  const slices = groups.map((g, i) => {
    const f = g.v / tot, to = from + f, tag = f >= .9999 ? '<circle r="100"' : `<path d="M0 0L${at(from)}A100 100 0 ${f > .5 ? 1 : 0} 1 ${at(to)}Z"`;
    if (!(f > 0)) return ''; from = to;
    return `${tag} fill="${color(g)}" data-slice="${i}"><title>${esc(g.n)}: ${eur(g.v)}, ${pct(g.v / all)}</title></${f >= .9999 ? 'circle' : 'path'}>`;
  }).join('');
  return `<div class="pie"><svg viewBox="-102 -102 204 204" role="img" aria-label="Torta con la divisione del portafoglio; i valori sono nell'elenco accanto">${slices}</svg><ul>${groups.map((g, i) => `<li class="row" data-slice="${i}"><span><i style="background:${color(g)}"></i>${esc(g.n)}</span><span><b>${eur(g.v)}</b> <small>${pct(g.v / all)}</small></span></li>`).join('')}</ul></div>`;
}

const VIEWS = {
  riepilogo() {
    if (!D.deps.length && !D.moves.length) return `<section class="pad"><h1>Non c'è ancora nulla da vedere</h1><p class="intro">Comincia caricando la copia dei dati (il file .json), oppure il file di Trade Republic.</p><a class="btn main" href="#carica">Carica un file</a></section>`;
    const recent = D.moves.filter(m => m.owner === 'fund').sort(Core.byDate).reverse().slice(0, 4);
    return `<section class="hero pad"><div class="big">${eur(D.paid)}</div><p>versati in tutto nel fondo, dati aggiornati al ${day(lastDate())}</p>${split(D.a, D.b)}</section>
    <section class="pad figs">${[['Investito in titoli', D.C.cost, 'Vedi gli investimenti', 'investimenti'], ['Cassa non investita', D.C.cash, 'Vedi i versamenti', 'versamenti'], ['Spese e imposte', D.k.total, 'Vedi le spese', 'spese']].map(([n, v, l, h]) => `<a class="fig" href="#${h}"><span class="dim">${n}</span><b>${eur(v)}</b><span>${l}</span></a>`).join('')}</section>
    <section class="zone pad"><h2>Com'è diviso il portafoglio</h2>${pie(D.groups, D.all)}</section>
    <section class="pad"><h2>Ultime operazioni</h2>${table(recent)}</section>`;
  },
  investimenti() {
    const extra = D.all - D.paid;
    return `<section class="pad"><h1>In cosa abbiamo investito</h1><p class="intro dim">Soldi spesi per i titoli che abbiamo ancora, commissioni comprese, più la cassa. Non sono i valori di mercato di oggi.</p>
    ${D.groups.map(g => `<div class="cls"><div class="row"><h3>${esc(g.n)}</h3><b>${pct(g.v / D.all)}</b></div>${bar(g.v / D.all)}${g.l.length > 1 ? `<div class="row"><small>Totale</small><b>${eur(g.v)}</b></div>` : ''}${(g.l.length ? g.l.map(p => [p.inst.name, p.cost]) : [['Disponibile', g.v]]).map(([n, v]) => `<div class="row"><span>${esc(n)}</span><span>${eur(v)} <small>${pct(v / D.all)}</small></span></div>`).join('')}</div>`).join('')}
    <div class="cls row"><h3>Totale</h3><b>${eur(D.all)}</b></div>${Math.abs(extra) >= .01 ? `<p><small>${eur(Math.abs(extra))} in ${extra > 0 ? 'più' : 'meno'} rispetto ai versamenti: è il saldo tra vendite chiuse, dividendi e bollo.</small></p>` : ''}</section>`;
  },
  versamenti() {
    return `<section class="pad"><h1>Quanto abbiamo versato</h1><p class="intro dim">${eur(D.paid)} in tutto, al netto di eventuali prelievi.</p></section><section class="zone pad">${split(D.a, D.b)}<table><thead><tr><th>Versamento</th><th>${esc(D.conf.a)}</th><th>${esc(D.conf.b)}</th></tr></thead><tbody>${[...D.deps].sort(Core.byDate).map(d => `<tr><th>${esc(d.note || (d.amount < 0 ? 'Prelievo' : 'Versamento'))}<small>${day(d.date)}</small></th><td>${d.who === 'a' ? eur(d.amount) : ''}</td><td>${d.who === 'b' ? eur(d.amount) : ''}</td></tr>`).join('')}<tr class="sum"><th>Totale</th><td>${eur(D.a)}</td><td>${eur(D.b)}</td></tr></tbody></table></section>
    <section class="pad"><button class="btn main" data-money>Aggiungi un versamento</button></section>`;
  },
  spese() {
    const k = D.k, by = {};
    for (const m of D.moves) if (m.owner === 'fund') { const c = m.kind === 'tax' ? -m.net : -(m.fee || 0) + Math.max(0, -(m.tax || 0)), n = m.kind === 'tax' ? 'Bollo sui titoli' : S.instruments[m.isin]?.name || m.isin; if (c) by[n] = (by[n] || 0) + c }
    const rows = [['Commissioni', k.fees, `${k.count} operazioni`], ['Bollo sui titoli', k.stamp, 'Al netto degli storni'], ['Imposte sulle vendite', k.sellTax, 'Trattenute sulle vendite in guadagno'], ['Ritenute su dividendi e cedole', k.withheld, 'Già tolte dagli importi incassati'], ['Imposte sugli acquisti', k.buyTax, 'Per esempio sulle azioni italiane']].filter(x => Math.abs(x[1]) >= .005);
    return `<section class="pad"><h1>Quante spese abbiamo avuto</h1><p class="intro dim">Costi e imposte delle sole operazioni del fondo comune.</p><table><tbody>${rows.map(([n, v, t]) => `<tr><th>${n}<small>${t}</small></th><td>${eur(v)}</td></tr>`).join('')}<tr class="sum"><th>Totale spese e imposte</th><td>${eur(k.total)}</td></tr></tbody></table></section>
    <section class="zone pad"><h2>Da dove arrivano</h2><div class="bars">${Object.entries(by).sort((x, y) => y[1] - x[1]).map(([n, v]) => `<div><div class="row"><span>${esc(n)}</span><b>${eur(v)}</b></div>${bar(v / k.total)}</div>`).join('')}</div></section>
    <section class="pad"><p class="dim"><small>Restano fuori le operazioni personali di ${esc(D.conf.a)}, il bollo e le tasse sulla liquidità del conto e i costi interni degli ETF, che Trade Republic non riporta.${k.credit ? ` Sugli acquisti di obbligazioni ci sono stati accrediti fiscali per ${eur(k.credit)}, non sottratti qui.` : ''}</small></p></section>`;
  },
  operazioni() {
    return `<section class="pad"><h1>Operazioni</h1><div class="chips">${[['fund', 'Fondo comune'], ['a', 'Personali di ' + esc(D.conf.a)]].map(([v, l]) => `<button class="btn" data-who="${v}" aria-pressed="${who === v}">${l}</button>`).join('')}</div><input id="q" type="search" aria-label="Cerca nelle operazioni" placeholder="Cerca titolo, tipo o data" value="${esc(query)}"><div id="ops">${ops()}</div></section>`;
  },
  carica() { return `<section class="pad">${({ review, money, check, restore })[W?.step]?.() || start()}</section>` }
};
const table = l => l.length ? `<table><tbody>${l.map(m => `<tr><th>${esc(S.instruments[m.isin]?.name || KIND[m.kind])}<small>${day(m.date)}, ${KIND[m.kind].toLowerCase()}${m.qty ? ', ' + qty(m.qty) + (S.instruments[m.isin]?.unit === 'pct' ? ' € nominali' : ' quote') : ''}</small></th><td>${sgn(m.net)}</td></tr>`).join('')}</tbody></table>` : '<p class="note">Nessuna operazione trovata.</p>';
function ops() {
  const q = query.trim().toLowerCase();
  return table(D.moves.filter(m => m.owner === who && (!q || [S.instruments[m.isin]?.name, m.isin, KIND[m.kind], day(m.date), m.date, m.note].join(' ').toLowerCase().includes(q))).sort(Core.byDate).reverse());
}

/* Caricamento: file, novità, versamenti, conferma */
function start() {
  const last = list(S.imports).filter(i => !i.undone).sort((x, y) => x.at < y.at ? 1 : -1)[0];
  return `<h1>Carica un file</h1><p class="intro">Il sito legge il file di Trade Republic, riconosce le operazioni che ci sono già e aggiunge solo quelle nuove. Prima di salvare ti fa vedere tutto.</p>
  <label class="drop"><b>Scegli il file oppure trascinalo qui</b><span class="dim">CSV o Excel (.xlsx), oppure una copia dei dati (.json)</span><input type="file" id="file" accept=".csv,.txt,.xlsx,.xls,.json" multiple></label><p id="err" class="note warn" role="alert" hidden></p>
  <h2>Dove trovo il file</h2><ol class="how"><li>Apri l'app Trade Republic e vai sul tuo profilo, poi nei documenti.</li><li>Cerca lo storico delle transazioni e scegli l'esportazione in CSV.</li><li>Va bene anche tutto lo storico: i doppioni vengono scartati.</li></ol>
  <p class="note">Avete aggiunto soldi ma non hai un file? <button class="btn" data-money style="margin-inline-start:8px">Aggiungi un versamento</button></p>
  ${last ? `<p class="dim">Ultimo caricamento: ${esc(last.name)}, ${last.by ? 'di ' + esc(D.conf[last.by]) + ', ' : ''}${day(last.at.slice(0, 10))}, ${cnt(last.moves.length, 'operazione', 'operazioni')} e ${cnt(last.deposits.length, 'versamento', 'versamenti')}. <button class="btn" data-undo="${esc(last.id)}">Annulla questo caricamento</button></p>` : ''}
  <h2 style="margin-top:36px">Copie dei dati</h2><p class="dim" style="margin-top:8px">Ogni tanto scarica una copia e conservala: per ripristinarla basta caricarla qui sopra. Contiene tutti i vostri dati, quindi tienila privata.</p><div class="chips"><button class="btn" data-copy>Scarica una copia</button></div><h2 style="margin-top:36px">Il tuo link personale</h2><p class="dim" style="margin-top:8px">Serve per aprire il sito da un altro dispositivo. Chi ha il link vede e modifica tutto, quindi non condividerlo.</p><div class="chips"><button class="btn" data-link>Copia il mio link</button><button class="btn" data-logout>Scollega questo dispositivo</button></div>`;
}
const opt = (o, v) => o.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const steps = (next, l) => `<div class="chips" style="margin-top:28px"><button class="btn main" data-step="${next}">${l}</button><button class="btn" data-cancel>Annulla</button></div>`;
function review() {
  const n = W.fresh.length, news = Object.entries(W.inst);
  return `<h1>${n ? n === 1 ? 'C\'è 1 operazione nuova' : `Ci sono ${n} operazioni nuove` : 'Nessuna operazione nuova'}</h1><p class="intro dim">${esc(W.name)}, dati fino al ${day(W.last)}. ${W.known} operazioni c'erano già, ${W.ignored} righe non riguardano i titoli (carta, interessi, bonifici vecchi).</p>
  ${W.fresh.map((m, i) => `<div class="pick"><span><b>${esc(S.instruments[m.isin]?.name || m.name || KIND[m.kind])}</b><small>${day(m.date)}, ${KIND[m.kind].toLowerCase()}${m.qty ? ', ' + qty(m.qty) : ''}</small></span><b>${sgn(m.net)}</b><select data-owner="${i}" aria-label="Di chi è">${opt([['fund', 'Fondo comune'], ['a', 'Personale di ' + D.conf.a]], m.owner)}</select></div>`).join('')}
  ${news.length ? `<h2 style="margin-top:32px">Titoli mai visti prima</h2><p class="dim" style="margin-bottom:12px">Controlla in quale categoria metterli.</p>${news.map(([id, v]) => `<div class="pick"><span><b>${esc(v.name)}</b><small>${esc(id)}</small></span><span></span><select data-cls="${esc(id)}" aria-label="Categoria di ${esc(v.name)}">${opt(Object.entries(CLS), v.cls)}</select></div>`).join('')}` : ''}
  ${W.review.length ? `<div class="note warn"><b>${W.review.length === 1 ? '1 riga non è stata capita' : W.review.length + ' righe non sono state capite'}</b> e non verrà salvata:${W.review.slice(0, 20).map(r => `<br><small>${day(r.date)}, ${esc(r.name || r.type)}, ${eur(r.net)}. ${esc(r.why)}</small>`).join('')}</div>` : ''}${steps('money', 'Avanti')}`;
}
function money() {
  const ins = W.transfers.map((t, i) => [t, i]), row = ([t, i]) => `<div class="pick"><span><b>${esc(t.from || 'Bonifico')}</b><small>${day(t.date)}</small></span><b>${sgn(t.net)}</b><select data-tr="${i}" aria-label="A chi va questo bonifico">${opt([['', 'Non riguarda il fondo'], ['a', D.conf.a], ['b', D.conf.b]], t.who || '')}</select></div>`;
  const inn = ins.filter(x => x[0].net > 0), out = ins.filter(x => x[0].net < 0);
  return `<h1>Avete incrementato il patrimonio?</h1><p class="intro">Cioè: uno di voi ha messo altri soldi nel fondo comune dopo il ${day(lastDate())}?</p>
  <div class="chips"><button class="btn" data-more="1" aria-pressed="${W.more === true}">Sì</button><button class="btn" data-more="0" aria-pressed="${W.more === false}">No</button></div>
  ${W.more ? `${inn.length ? `<h2>Bonifici trovati nel file</h2><p class="dim" style="margin-bottom:12px">Indica chi li ha messi. Quelli personali lasciali fuori dal fondo.</p>${inn.map(row).join('')}` : ''}
  <h2 style="margin:28px 0 12px">${inn.length ? 'Altri soldi, non compresi qui sopra' : 'Chi ha messo quanto'}</h2><div class="pair"><label>${esc(D.conf.a)}, in €<input id="m-a" inputmode="decimal" autocomplete="off" value="${esc(W.a)}"></label><label>${esc(D.conf.b)}, in €<input id="m-b" inputmode="decimal" autocomplete="off" value="${esc(W.b)}"></label><label>Data<input id="m-date" type="date" value="${esc(W.date)}"></label></div>
  <p class="dim" style="margin-top:8px"><small>Se qualcuno ha tolto soldi, scrivi un numero negativo.</small></p>${out.length ? `<details style="margin-top:20px"><summary>Bonifici in uscita (${out.length})</summary>${out.map(row).join('')}</details>` : ''}` : ''}
  <div id="live">${live()}</div><p id="err" class="note warn" role="alert" hidden></p>${steps('check', 'Avanti')}`;
}
function added() {
  if (!W.more) return [];
  const l = W.transfers.filter(t => t.who).map(t => ({ id: t.id, date: t.date, who: t.who, amount: t.net, note: t.net < 0 ? 'Prelievo' : 'Bonifico', tx: t.tx }));
  for (const w of ['a', 'b']) { const v = Core.num(W[w].replace('−', '-')); if (v) l.push({ id: 'v' + W.stamp + w, date: W.date, who: w, amount: v, note: v < 0 ? 'Prelievo' : 'Versamento' }) }
  return l.map((d, i) => ({ ...d, seq: W.seq + i }));
}
function preview() {
  const fresh = W.fresh.map((m, i) => ({ id: m.id, date: m.date, kind: m.kind, isin: m.isin, qty: m.qty, gross: m.gross, fee: m.fee, tax: m.tax, net: m.net, owner: m.owner, note: m.note, tx: m.tx || '', seq: W.seq + i }));
  const deps = added(), merge = (o, n) => list({ ...o, ...Object.fromEntries(n.map(x => [x.id, x])) });
  return { ...derive(merge(S.moves, fresh), merge(S.deposits, deps), { ...S.instruments, ...W.inst }), fresh, deps };
}
function live() {
  if (W.more == null) return '';
  const p = preview(), bad = p.C.cash < -.5;
  return `<div class="note${bad ? ' warn' : ''}"><b>${esc(D.conf.a)} ${eur(p.a)} (${pct(p.a / p.paid)}), ${esc(D.conf.b)} ${eur(p.b)} (${pct(p.b / p.paid)})</b><br>Cassa del fondo dopo l'aggiornamento: ${eur(p.C.cash)}.${bad ? ' È negativa: probabilmente manca un versamento, oppure un acquisto è personale e non del fondo.' : ''}</div>`;
}
function check() {
  const p = preview(), r = (n, x, y, f = eur) => `<tr><th>${n}</th><td>${f(x)}</td><td>${Math.abs(x - y) < 1e-6 ? 'invariato' : f(y)}</td></tr>`, over = p.C.errors.length > D.C.errors.length;
  return `<h1>Controlla e salva</h1><p class="intro dim">${cnt(W.fresh.length, 'operazione', 'operazioni')} e ${cnt(p.deps.length, 'versamento', 'versamenti')} da aggiungere.</p><table><thead><tr><th></th><th>Ora</th><th>Dopo</th></tr></thead><tbody>${r('Versato in tutto', D.paid, p.paid)}${r(esc(D.conf.a), D.a, p.a)}${r(esc(D.conf.b), D.b, p.b)}${r('Quota di ' + esc(D.conf.a), D.a / D.paid || 0, p.a / p.paid || 0, pct)}${r('Investito in titoli', D.C.cost, p.C.cost)}${r('Cassa', D.C.cash, p.C.cash)}${r('Spese e imposte', D.k.total, p.k.total)}</tbody></table>
  ${p.C.cash < -.5 ? '<p class="note warn">La cassa diventa negativa. Torna indietro e controlla se manca un versamento o se un acquisto è personale.</p>' : ''}${over ? '<p class="note warn">Una vendita supera le quote che risultano possedute. Controlla di chi è l\'operazione, oppure se nel file manca un acquisto.</p>' : ''}<p id="err" class="note warn" role="alert" hidden></p>
  <div class="chips" style="margin-top:28px"><button class="btn main" data-save ${W.fresh.length || p.deps.length || W.name ? '' : 'disabled'}>Salva e aggiorna</button><button class="btn" data-step="money">Indietro</button><button class="btn" data-cancel>Annulla</button></div>`;
}
const blank = () => ({ step: 'money', name: '', fresh: [], known: 0, ignored: 0, review: [], transfers: [], inst: {}, keys: [], last: '', more: null, a: '', b: '', date: today(), stamp: Date.now().toString(36), seq: Date.now() });
function err(m) { const e = $('#err'); if (e) { e.textContent = m; e.hidden = !m } }
function lib() { return window.XLSX || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = () => ok(window.XLSX); s.onerror = () => no({ user: 'Non riesco a caricare il lettore di Excel. Prova con il file CSV.' }); document.head.append(s) }) }
async function read(files) {
  err(''); if (!D) return;
  try {
    let rec = [];
    for (const f of files) {
      if (/\.pdf$/i.test(f.name)) throw { user: 'I PDF non si possono leggere: serve l\'esportazione in CSV o Excel.' };
      if (/\.json$/i.test(f.name)) {
        let o; try { o = JSON.parse(await f.text()) } catch { }
        if (o?.formato !== 'portafoglio-comune' || !o.data?.moves) throw { user: `"${f.name}" non è una copia di questo sito.` };
        W = { step: 'restore', name: f.name, copy: { moves: {}, deposits: {}, instruments: {}, config: {}, imports: {}, ...o.data } }; render(); return scrollTo(0, 0);
      }
      let tabs;
      if (/\.xlsx?$/i.test(f.name)) { const X = await lib(), b = X.read(await f.arrayBuffer()); tabs = b.SheetNames.map(n => X.utils.sheet_to_json(b.Sheets[n], { header: 1, raw: true, defval: '' })) }
      else tabs = [Import.csv(await f.text())];
      const got = tabs.map(Import.table).filter(Boolean).flat();
      if (!got.length) throw { user: `In "${f.name}" non trovo le colonne di Trade Republic (data, tipo, importo). Controlla di aver esportato lo storico delle transazioni.` };
      rec = rec.concat(got);
    }
    const c = S.config.main || {}, d = Import.diff(rec, { moves: D.moves, deposits: D.deps, since: lastDate(), seen: c.seen || [] });
    W = { ...blank(), ...d, step: 'review', name: [...files].map(f => f.name).join(', ') };
    for (const m of W.fresh) {
      m.owner = Import.owner(m, [...D.moves, ...W.fresh.filter(x => x.owner)]);
      if (m.isin && !S.instruments[m.isin]) W.inst[m.isin] ||= { name: m.name || m.isin, cls: m.cls, unit: m.cls === 'obbligazioni' ? 'pct' : 'eur', price: null, priceDate: '', priceNote: '' };
    }
    if (W.transfers.some(t => t.net > 0)) W.more = true;
    render();scrollTo(0, 0);
  } catch (x) { err(x?.user || 'Non riesco a leggere questo file. Prova a esportarlo di nuovo in CSV.') }
}
const strip = ({ id, ...r }) => r;
async function save(b) {
  if (busy) return; busy = true; b.disabled = true; b.textContent = 'Salvo…'; err('');
  const p = preview(), c = S.config.main || {}, prev = { upTo: c.upTo || '', seen: c.seen || [] }, up = [lastDate(), W.last].sort().pop();
  const seen = W.name ? W.keys.filter(k => k[0] >= up).map(k => k[1]) : prev.seen, inst = Object.entries(W.inst).filter(([id]) => p.fresh.some(m => m.isin === id));
  const ops = [{ c: 'imports', id: W.stamp, v: { at: new Date().toISOString(), by: me, name: W.name || 'Versamento a mano', moves: p.fresh.map(m => m.id), deposits: p.deps.map(d => d.id), instruments: inst.map(i => i[0]), prev } },
    ...inst.map(([id, v]) => ({ c: 'instruments', id, v })), ...p.fresh.map(m => ({ c: 'moves', id: m.id, v: strip(m) })), ...p.deps.map(d => ({ c: 'deposits', id: d.id, v: strip(d) }))];
  if (W.name) ops.push({ c: 'config', id: 'main', v: { ...c, upTo: up, seen: [...new Set([...(up === prev.upTo ? prev.seen : []), ...seen])] } });
  try { done(await commit(ops), 'Portafoglio aggiornato') }
  catch (x) { failed(x, b, 'Riprova a salvare') }
}
function done(o, m) { W = null; busy = false; location.hash = 'riepilogo'; take(o); toast(m); scrollTo(0, 0) }
async function failed(x, b, label) { busy = false; b.disabled = false; b.textContent = label; if (x.code === 'chiave') { W = null; await load() } else { if (x.code === 'conflitto') await load(); err(why(x)); toast(why(x)) } }
async function undo(id, b) {
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tocca ancora per annullarlo'; return }
  if (busy) return; busy = true; b.disabled = true; const i = S.imports[id], ops = [['moves', i.moves], ['deposits', i.deposits], ['instruments', i.instruments]].flatMap(([c, l]) => l.map(x => ({ c, id: x, v: null })));
  if (S.config.main) ops.push({ c: 'config', id: 'main', v: { ...S.config.main, ...i.prev } });
  ops.push({ c: 'imports', id, v: { ...i, undone: true } });
  try { done(await commit(ops), 'Caricamento annullato') } catch (x) { failed(x, b, 'Annulla questo caricamento') }
}
// Copie di sicurezza: un file .json con tutto il contenuto del sito.
function copy() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ formato: 'portafoglio-comune', data: S })], { type: 'application/json' }));
  a.download = `portafoglio-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function restore() {
  const n = derive(list(W.copy.moves), list(W.copy.deposits), W.copy.instruments), r = (t, x, y) => `<tr><th>${t}</th><td>${x}</td><td>${y}</td></tr>`;
  return `<h1>Ripristina da una copia</h1><p class="intro">Tutto il contenuto del sito verrà sostituito da quello di ${esc(W.name)}.</p><table><thead><tr><th></th><th>Ora</th><th>Dopo</th></tr></thead><tbody>${r('Operazioni', D.moves.length, n.moves.length)}${r('Versato in tutto', eur(D.paid), eur(n.paid))}${r('Investito in titoli', eur(D.C.cost), eur(n.C.cost))}${r('Cassa', eur(D.C.cash), eur(n.C.cash))}</tbody></table><p id="err" class="note warn" role="alert" hidden></p><div class="chips" style="margin-top:28px"><button class="btn main" data-restore>Sostituisci i dati</button><button class="btn" data-cancel>Annulla</button></div>`;
}
async function doRestore(b) { if (busy) return; busy = true; b.disabled = true; try { done(await store(Object.fromEntries(Object.keys(S).map(c => [c, W.copy[c]]))), 'Dati ripristinati') } catch (x) { failed(x, b, 'Riprova') } }
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 5000) }

function refresh() {
  if (Object.values(S).some(v => !v)) return;
  D = derive(list(S.moves), list(S.deposits), S.instruments); D.conf = { a: 'Primo', b: 'Secondo', ...S.config.main };
  if (!(W && location.hash === '#carica') && !busy) render();
}
function render() {
  if (!D) return;
  const v = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'riepilogo', q = document.activeElement?.id === 'q';
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const n = $('nav'), c = $('nav [aria-current]'); if (c) n.scrollLeft = c.offsetLeft - 60;
  $('#main').innerHTML = VIEWS[v](); if (q) { $('#q')?.focus(); $('#q')?.setSelectionRange(query.length, query.length) }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.who) { who = d.who; render() }
  else if ('money' in d) { W = { ...blank(), more: true }; if (location.hash === '#carica') render(); else location.hash = 'carica' }
  else if ('cancel' in d) { W = null; render() }
  else if (d.more) { W.more = d.more === '1'; render() }
  else if (d.step) {
    if (d.step === 'check') {
      if (W.more == null) return err('Rispondi Sì o No per andare avanti.');
      if (W.more && [W.a, W.b].some(x => Number.isNaN(Core.num(x.replace('−', '-'))))) return err('Controlla gli importi: servono numeri, per esempio 1.500,00.');
      if (W.more && !added().length) return err('Hai risposto Sì ma non c\'è nessun importo. Indica chi ha messo quanto, oppure rispondi No.');
      if (W.more && (W.a || W.b) && !W.date) return err('Scegli la data del versamento.');
    }
    W.step = d.step; render(); scrollTo(0, 0);
  }
  else if ('save' in d) save(b); else if ('restore' in d) doRestore(b); else if ('copy' in d) copy(); else if ('logout' in d) { if (!d.sure) { d.sure = 1; b.textContent = 'Tocca ancora per scollegarlo' } else { keep(''); location.hash = ''; location.reload() } } else if ('link' in d) navigator.clipboard.writeText(location.href.split('#')[0] + '#chiave=' + key).then(() => toast('Link copiato. Dà accesso a tutti i dati: non condividerlo.'), () => toast('Il browser non permette di copiare.')); else if (d.undo) undo(d.undo, b);
});
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'q') { query = t.value; $('#ops').innerHTML = ops(); return }
  if (!W) return;
  if (d.owner) W.fresh[d.owner].owner = t.value; else if (d.cls) { W.inst[d.cls].cls = t.value; W.inst[d.cls].unit = t.value === 'obbligazioni' ? 'pct' : 'eur' } else if (d.tr) W.transfers[d.tr].who = t.value;
  else if (t.id === 'm-a') W.a = t.value; else if (t.id === 'm-b') W.b = t.value; else if (t.id === 'm-date') W.date = t.value;
  if ($('#live')) $('#live').innerHTML = live();
});
// Passando su uno spicchio, o sulla sua riga, si evidenziano entrambi.
document.addEventListener('pointerover', e => { const n = e.target.closest?.('[data-slice]')?.dataset.slice; for (const x of document.querySelectorAll('[data-slice]')) x.classList.toggle('off', n != null && x.dataset.slice !== n) });
document.addEventListener('change', e => { if (e.target.id === 'file' && e.target.files.length) read(e.target.files) });
for (const t of ['dragover', 'dragleave', 'drop']) document.addEventListener(t, e => { e.preventDefault(); const z = $('.drop'); z?.classList.toggle('over', t === 'dragover'); if (t === 'drop' && z && e.dataTransfer.files.length) read(e.dataTransfer.files) });
addEventListener('hashchange', () => { const k = inLink(location.hash); if (k && k !== key) { key = k; W = null; load(); return } render(); scrollTo(0, 0) });

/* Collegamento con Supabase: si entra con la chiave contenuta nel link personale */
const conf = window.CONFIG || {}, KEEP = 'portafoglio-chiave';
const inLink = t => t.match(/#chiave=([\w-]{40,100})$/)?.[1] || '';
let key = inLink(location.hash);
if (!key) try { key = localStorage.getItem(KEEP) || '' } catch { }
function keep(v) { try { v ? localStorage.setItem(KEEP, v) : localStorage.removeItem(KEEP) } catch { } }
async function rpc(name, body) {
  let r; try { r = await fetch(`${conf.url}/rest/v1/rpc/portafoglio_${name}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: conf.key }, body: JSON.stringify({ chiave: key, ...body }), cache: 'no-store' }) } catch { throw { code: 'rete' } }
  const o = await r.json().catch(() => null);
  if (!r.ok) throw { code: o?.code === '23514' ? 'grande' : 'server' };
  if (!o || o.errore) throw { code: o?.errore || 'chiave' };
  return o;
}
// Salva tutto insieme, ma solo se nessun altro ha salvato dopo l'ultima lettura (rev).
const store = nuovi => rpc('salva', { letta: rev, nuovi });
async function commit(ops) {
  const data = structuredClone(S);
  for (const { c, id, v } of ops) if (v === null) delete data[c][id]; else data[c][id] = v;
  return store(data);
}
function take(o) { me = o.who; rev = o.rev; for (const c in S) S[c] = o.data[c] || {}; refresh() }
const WHY = { chiave: 'Questo link non è valido, oppure è stato sostituito con uno nuovo.', conflitto: 'Nel frattempo qualcun altro ha salvato. Ho ricaricato i dati: annulla e ripeti il caricamento.', rete: 'Il sito non riesce a raggiungere i dati. Controlla la connessione; se funziona, il progetto Supabase potrebbe essere in pausa.', grande: 'I dati sono troppo grandi per essere salvati.', configurazione: 'Il sito non è ancora collegato: mancano indirizzo e chiave pubblica di Supabase nel file config.js.' };
const why = x => WHY[x?.code] || 'Qualcosa non ha funzionato. Riprova tra poco.';
function show(id) { for (const x of ['site', 'door', 'boot']) $('#' + x).hidden = x !== id }
async function load() {
  if (!conf.url || !conf.key) { show('boot'); $('#boot').textContent = why({ code: 'configurazione' }); return }
  if (!key) return show('door');
  try { const o = await rpc('apri'); keep(key); show('site'); take(o) }
  catch (x) {
    if (x.code === 'chiave') { key = ''; keep(''); D = null; show('door'); $('#doorerr').textContent = why(x) }
    else if (D) toast(why(x)); else { show('boot'); $('#boot').textContent = why(x) }
  }
}
$('#door').addEventListener('submit', async e => {
  e.preventDefault(); $('#doorerr').textContent = ''; key = inLink($('#link').value.trim());
  if (!key) return $('#doorerr').textContent = 'Incolla il link intero, compresa la parte dopo il simbolo #.';
  $('#link').value = ''; await load();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && D && !W && !busy) load() });
load();
}
