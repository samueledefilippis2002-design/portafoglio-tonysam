// Calcoli del portafoglio. Nessun dato qui dentro: tutto arriva dall'archivio.
(function (root) {
  const byDate = (x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x.seq || 0) - (y.seq || 0);
  const factor = i => i && i.unit === 'pct' ? 100 : 1; // le obbligazioni si quotano in % del nominale

  // Quote dei due proprietari: ogni versamento pesa sul valore che il fondo aveva appena prima.
  function shares(deposits) {
    let pa = 0, a = 0, b = 0;
    for (const d of [...deposits].sort(byDate)) {
      const before = d.before ?? a + b, after = before + d.amount;
      if (after > 0) pa = (pa * before + (d.who === 'a' ? d.amount : 0)) / after;
      if (d.who === 'a') a += d.amount; else b += d.amount;
    }
    return { a: pa, b: deposits.length ? 1 - pa : 0, paidA: a, paidB: b, paid: a + b };
  }

  function compute({ moves, instruments, deposits }) {
    const books = {}, errors = [], sum = () => ({ realized: 0, income: 0, tax: 0, adjust: 0, net: 0 });
    const fund = sum(), own = sum();
    for (const m of [...moves].sort(byDate)) {
      const t = m.owner === 'fund' ? fund : own;
      t.net += m.net;
      if (m.kind === 'income') t.income += m.net;
      else if (m.kind === 'tax') t.tax += m.net;
      else if (m.kind === 'adjust') t.adjust += m.net;
      const key = m.owner + '|' + m.isin;
      if (m.isin) {
        const p = books[key] ||= { owner: m.owner, isin: m.isin, qty: 0, cost: 0, realized: 0, income: 0, bought: 0, sold: 0 };
        if (m.kind === 'income') p.income += m.net;
        if (m.kind === 'buy') { p.qty += m.qty; p.cost -= m.net; p.bought -= m.net; }
        if (m.kind === 'sell') {
          if (m.qty > p.qty + 1e-6) errors.push(m);
          const out = p.qty ? p.cost * Math.min(1, m.qty / p.qty) : 0;
          p.qty -= m.qty; p.cost -= out; p.sold += m.net;
          p.realized += m.net - out; t.realized += m.net - out;
          if (Math.abs(p.qty) < 1e-6) p.qty = p.cost = 0;
        }
      }
    }
    const all = Object.values(books).map(p => {
      const i = instruments[p.isin] || { name: p.isin, cls: 'azioni' };
      const value = i.price == null ? p.cost : p.qty * i.price / factor(i);
      return { ...p, inst: i, value, latent: value - p.cost };
    });
    const open = all.filter(p => p.owner === 'fund' && p.qty > 0).sort((x, y) => y.value - x.value);
    const add = k => open.reduce((s, p) => s + p[k], 0);
    const sh = shares(deposits), securities = add('value'), cash = sh.paid + fund.net, total = securities + cash;
    const classes = {};
    for (const p of open) classes[p.inst.cls] = (classes[p.inst.cls] || 0) + p.value;
    return {
      open, closed: all.filter(p => p.owner === 'fund' && !p.qty), personal: all.filter(p => p.owner !== 'fund'),
      securities, cost: add('cost'), latent: add('latent'), cash, total, result: total - sh.paid,
      fund, own, shares: sh, classes, errors
    };
  }

  // Spese sostenute dal fondo, divise per tipo. Gli accrediti fiscali (cedole maturate KfW) restano a parte.
  function costs(moves) {
    const r = { fees: 0, count: 0, buyTax: 0, sellTax: 0, withheld: 0, stamp: 0, credit: 0 };
    for (const m of moves) {
      if (m.owner !== 'fund') continue;
      if (m.kind === 'tax') { r.stamp -= m.net; continue; }
      if (m.fee) { r.fees -= m.fee; r.count++; }
      if (m.tax > 0) r.credit += m.tax;
      else r[{ buy: 'buyTax', sell: 'sellTax', income: 'withheld' }[m.kind]] -= m.tax || 0;
    }
    r.total = r.fees + r.buyTax + r.sellTax + r.withheld + r.stamp;
    return r;
  }

  // Come distribuire la cassa tra le classi sotto il peso previsto.
  function plan(classes, targets, cash) {
    const tot = Object.values(classes).reduce((s, v) => s + v, 0) + Math.max(0, cash), gap = {};
    let need = 0;
    for (const k in targets) need += gap[k] = Math.max(0, tot * targets[k] / 100 - (classes[k] || 0));
    for (const k in gap) gap[k] = need ? gap[k] / need * Math.max(0, cash) : 0;
    return gap;
  }

  // "1.234,56" e "1234.56" valgono entrambi; "1.234" sono migliaia solo per gli importi in euro.
  function num(text, money = true) {
    let t = String(text ?? '').replace(/[\s€%\u00a0']/g, '');
    if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (money && /^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? +t : NaN;
  }
  root.Core = { compute, shares, costs, plan, num, factor, byDate };
})(typeof window === 'undefined' ? globalThis : window);
