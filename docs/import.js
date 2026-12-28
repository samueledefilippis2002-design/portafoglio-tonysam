// Legge le esportazioni di Trade Republic (CSV o Excel) e trova cosa c'è di nuovo.
(function (root) {
  const COLS = {
    date: ['date', 'data', 'datetime'], type: ['type', 'tipo', 'tipooriginale', 'operazione', 'transactiontype'],
    symbol: ['symbol', 'isin', 'isinsimbolo', 'simbolo'], name: ['name', 'nome', 'strumento', 'titolo'],
    shares: ['shares', 'quote', 'quantita', 'quantity'], amount: ['amount', 'importo', 'lordo', 'importolordo', 'lordoimporto'],
    fee: ['fee', 'commissioni', 'commissione', 'spese'], tax: ['tax', 'imposte', 'imposteoperazione', 'ritenute'],
    asset: ['assetclass', 'classe'], text: ['description', 'descrizione', 'descrizionenormalizzata'], tx: ['transactionid'],
    from: ['counterpartyname', 'controparte'], currency: ['currency', 'valuta']
  };
  const norm = h => String(h ?? '').replace(/\(.*?\)/g, '').normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();

  function csv(text) {
    text = text.replace(/^\ufeff/, '');
    const head = text.slice(0, (text.indexOf('\n') + 1 || text.length + 1) - 1);
    const sep = [',', ';', '\t'].sort((x, y) => head.split(y).length - head.split(x).length)[0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // Trade Republic scrive i decimali sempre col punto; i fogli fatti a mano possono usare la virgola.
  const number = v => typeof v === 'number' ? v : /^-?\d+(\.\d+)?$/.test(String(v ?? '').trim()) ? +v : root.Core.num(v) || 0;
  function date(v) {
    if (v instanceof Date) return isNaN(v) ? '' : v.toISOString().slice(0, 10);
    if (typeof v === 'number') return v > 20000 && v < 80000 ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : '';
    const s = String(v ?? '').trim(), it = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
    return it ? `${it[3]}-${it[2].padStart(2, 0)}-${it[1].padStart(2, 0)}` : /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : '';
  }

  // Una tabella diventa un elenco di righe; null se non ha le colonne che servono.
  function table(rows) {
    for (let h = 0; h < Math.min(rows.length, 25); h++) {
      const names = Array.from(rows[h] || [], norm), at = {};
      for (const k in COLS) { const hit = COLS[k].find(n => names.includes(n)); if (hit) at[k] = names.indexOf(hit); }
      if (!('date' in at && 'type' in at && 'amount' in at)) continue;
      return rows.slice(h + 1).map(r => {
        const g = k => k in at ? r[at[k]] : undefined, s = k => String(g(k) ?? '').trim();
        return { date: date(g('date')), type: s('type').toUpperCase(), symbol: s('symbol').toUpperCase(), name: s('name'), shares: number(g('shares')), amount: number(g('amount')), fee: number(g('fee')), tax: number(g('tax')), asset: s('asset').toUpperCase(), text: s('text'), tx: s('tx'), from: s('from'), currency: s('currency').toUpperCase() };
      }).filter(r => r.date && r.type);
    }
    return null;
  }

  const ALIAS = { XF000BTC0017: 'BTC' }, r2 = v => Math.round(v * 100) / 100;
  function cls(r) {
    const a = r.asset, n = r.name;
    if (r.symbol === 'BTC') return 'bitcoin';
    if (/GOLD|\bORO\b/i.test(n) && !/STOCK/.test(a)) return 'oro';
    if (/BOND|OBBLIG/.test(a)) return 'obbligazioni';
    if (/FUND|ETF/.test(a)) return 'etf';
    if (/STOCK|AZION|EQUITY/.test(a)) return 'azioni';
    return 'altro';
  }

  // Ogni riga finisce in un gruppo: operazione sui titoli, bonifico, estranea al fondo, da controllare.
  function sort(r) {
    const t = r.type, isin = ALIAS[r.symbol] || r.symbol, fee = r.fee ? -Math.abs(r.fee) : 0;
    const m = { date: r.date, isin, qty: 0, gross: r2(r.amount), fee: r2(fee), tax: r2(r.tax), net: r2(r.amount + fee + r.tax), note: '', tx: r.tx, name: r.name, cls: cls({ ...r, symbol: isin }) };
    const review = why => ({ group: 'review', ...m, why, type: t });
    if (/TRANSFER|INPAYMENT|PAYOUT|BONIFICO|DEPOSIT|WITHDRAWAL/.test(t) && !isin) return { group: 'transfer', ...m, from: r.from || r.text };
    if (r.currency && r.currency !== 'EUR') return review('Importo in ' + r.currency);
    const sell = /^(SELL|VENDITA)$/.test(t) || (/MATURITY|REDEMPTION/.test(t) && r.shares && r.amount > 0), buy = /^(BUY|ACQUISTO)$/.test(t);
    if (buy || sell) {
      if (!isin || !r.shares) return review('Mancano titolo o quantità');
      m.qty = Math.abs(r.shares); m.gross = r2(Math.abs(r.amount) * (buy ? -1 : 1)); m.net = r2(m.gross + m.fee + m.tax);
      return { group: 'move', kind: buy ? 'buy' : 'sell', ...m };
    }
    if (/DIVIDEND/.test(t) || (/INTEREST|COUPON|CEDOLA/.test(t) && isin)) return { group: 'move', kind: 'income', ...m, note: /DIVIDEND/.test(t) ? 'Dividendo' : 'Cedola' };
    if (/STAMP|BOLLO|TAX_OPTIMI/.test(t + ' ' + r.text.toUpperCase())) {
      if (/PORTFOLIO|PORTAFOGLIO|TITOLI/i.test(r.text)) return { group: 'move', kind: 'tax', ...m, isin: '', gross: 0, note: m.net > 0 ? 'Storno' : '' };
      if (/CASH|LIQUID/i.test(r.text)) return { group: 'ignored', ...m };
      return review('Imposta non riconosciuta: ' + (r.text || t));
    }
    if (isin && !/CARD/.test(t)) return review('Tipo non riconosciuto: ' + t);
    return { group: 'ignored', ...m };
  }

  const days = (x, y) => Math.abs(new Date(x) - new Date(y)) / 864e5;
  const same = (x, y) => x.kind === y.kind && (x.isin || '') === (y.isin || '') && Math.abs(x.qty - y.qty) < 1e-5 && Math.abs(x.net - y.net) < .015 && days(x.date, y.date) <= 1;
  const key = (m, n) => 'i' + (m.tx || [m.date, m.kind || 't', m.isin, m.qty, m.net, n].join('_')).replace(/[^\w.-]/g, '');

  // state: { moves, deposits, since, seen } con gli elenchi già salvati.
  function diff(records, { moves, deposits, since, seen = [] }) {
    const out = { fresh: [], known: 0, transfers: [], ignored: 0, review: [], last: '', keys: [] };
    const used = new Set, ids = new Set(moves.map(m => m.tx).filter(Boolean)), inFile = new Set, usedDep = new Set, count = {};
    const items = records.map(sort).filter(r => !(r.tx && inFile.has(r.tx)) && (inFile.add(r.tx), true));
    for (const r of items) {
      if (r.date > out.last) out.last = r.date;
      const base = key(r, ''); r.id = r.tx ? key(r) : key(r, count[base] = (count[base] || 0) + 1);
      if (r.group === 'ignored') out.ignored++;
      else if (r.group === 'review') { if (r.date > since) out.review.push(r); else out.ignored++; }
      else if (r.group === 'transfer') {
        out.keys.push([r.date, r.id]);
        const d = deposits.find(d => !usedDep.has(d) && (d.tx ? d.tx === r.tx : Math.abs(d.amount - r.net) < .015 && days(d.date, r.date) <= 3));
        if (d) usedDep.add(d);
        else if (r.date >= since && !seen.includes(r.id)) out.transfers.push(r); else out.ignored++;
      } else {
        const hit = r.tx && ids.has(r.tx) ? true : moves.find(m => !used.has(m) && !(m.tx && r.tx) && same(m, r));
        if (hit) { if (hit !== true) used.add(hit); out.known++; } else out.fresh.push(r);
      }
    }
    out.fresh.sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
    return out;
  }

  // Di chi è una nuova operazione: di chi possiede già quel titolo, altrimenti del fondo.
  function owner(m, moves) {
    const held = o => moves.filter(x => x.owner === o && x.isin === m.isin && x.date <= m.date).reduce((q, x) => q + (x.kind === 'buy' ? x.qty : x.kind === 'sell' ? -x.qty : 0), 0) > 1e-6;
    const had = o => moves.some(x => x.owner === o && x.isin === m.isin);
    if (!m.isin || held('fund')) return 'fund';
    return held('a') || (m.kind !== 'buy' && had('a') && !had('fund')) ? 'a' : 'fund';
  }
  root.Import = { csv, table, sort, diff, owner };
})(typeof window === 'undefined' ? globalThis : window);
