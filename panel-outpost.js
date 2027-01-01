// FoE Reader – panel-outpost.js
// Kulturní osada: přehled odemykání (kolik zboží, diplomacie a hlavní suroviny chybí), rozšíření, diplomacie,
// a pomocník aztécké minihry (obchodník – hledání pokladů, podobné hledání min).
// Soubory panel-*.js se načítají v pořadí z manifestu a sdílejí globální rozsah izolovaného světa content scriptu.
'use strict';

// ===================== Data osady =====================
Object.assign(H, {
  'OutpostService.start'(d) {
    if (!d?.content) return;
    const list = (S.outposts ||= []), i = list.findIndex((o) => o.content === d.content);
    if (i >= 0) list[i] = d; else list.push(d);
  },
  'AdvancementService.unlock'(d) {
    if (d?.__class__ !== 'Success' || !S.advancements) return;
    const a = S.advancements.find((x) => !x.isUnlocked);
    if (a) a.isUnlocked = true;
  },
  // ---- Aztécká minihra (obchodník) ----
  'CollectingMinigameService.start'(d) { mgStart(d); },
  'CollectingMinigameService.submitMove'(d) { mgMove(d); },
});

// Právě rozehraná kulturní osada.
const outpostNow = () => (S.outposts || []).filter((o) => o.gridId === 'cultural_outpost' && o.startedAt && !o.finishedAt)
  .sort((a, b) => b.startedAt - a.startedAt)[0] || null;

// Kolik hlavní suroviny (kakao, mince …) stojí výroba jednoho kusu zboží – z nabídky výroben zboží v osadě (nejlevnější volba).
function outpostGoodRates(info) {
  const prim = info.primaryResourceId === 'deben' ? 'egyptians_loot' : info.primaryResourceId, rates = {};
  const ents = S.gridMap?.cultural_outpost ? [...S.gridMap.cultural_outpost.entities.values()] : [];
  // právě běžící výroba zboží (cena a výnos přímo ze stavu budovy)
  for (const e of ents) {
    const cp = e.state?.current_product, c = cp?.requirements?.cost?.resources?.[prim];
    for (const [g, n] of Object.entries(cp?.product?.resources || {})) if (c && n && g !== prim && (rates[g] == null || c / n < rates[g])) rates[g] = c / n;
  }
  for (const id of new Set(ents.map((e) => e.cityentity_id))) {
    for (const o of S.entGoodsOpt.get(id) || []) {
      const c = o.cost[prim];
      for (const [g, n] of Object.entries(o.product)) {
        if (!c || !n) continue;
        const r = c / n;
        if (rates[g] == null || r < rates[g]) rates[g] = r;
      }
    }
  }
  return rates;
}

let opSums = true; // zobrazit průběžné součty (jinak cena jednotlivých odemčení)
function viewSettlement() {
  const now = nowServer();
  let html = MG && !MG.done ? `<p class="hi">Minihra obchodníka běží – pomocník je v okně 🧩 Minihra. <button class="fbtn" data-act="mgopen">Otevřít</button></p>` : '';
  const info = outpostNow();
  if (!info) return html + '<p class="muted">Žádná rozehraná kulturní osada (nebo ještě nepřišel její přehled – načtěte hru).</p>' + viewOutpost(now);
  const prim = info.primaryResourceId, loot = prim === 'deben' ? 'egyptians_loot' : prim;
  const goods = (info.goodsResourceIds || []).filter((g) => g !== loot);
  const cols = [...goods, 'diplomacy', loot];
  const have = (id) => S.resources[id] || 0;
  const runs = info.playthroughs || [];
  const runIdx = Math.min(info.completedPlaythroughs || 0, Math.max(0, runs.length - 1));
  const p4 = runs[runIdx]?.productionBonusProbability || 0;
  // Produkce hlavní suroviny za 5 h (budovy, které právě vyrábějí).
  let per5h = 0;
  for (const e of S.gridMap?.cultural_outpost ? S.gridMap.cultural_outpost.entities.values() : []) {
    const st = e.state, cp = st?.current_product;
    if (st?.__class__ !== 'ProducingState' || !cp || e.connected === 0) continue;
    const amt = (cp.product?.resources || cp.resources?.resources || {})[prim];
    if (amt && cp.production_time) per5h += (amt / cp.production_time) * 18000;
  }
  const rates = outpostGoodRates(info);
  const DEF_RATE = loot === 'egyptians_loot' ? 10 : 200; // jako FoE Helper: 5 kusů za 1000 (Egypťané 50)
  const primFor = (sums) => goods.reduce((a, g) => a + Math.max(0, Math.ceil(Math.max(0, sums[g] - have(g)) * (rates[g] ?? DEF_RATE))), 0);
  const adv = S.advancements || [];
  const sums = Object.fromEntries(cols.map((c) => [c, 0]));
  const cell = (val, sum, id) => {
    const ok = have(id) >= sum, shown = opSums && id !== 'diplomacy' ? sum : val;
    return `<td class="num ${ok ? 'ok' : 'hi'}"${ok ? '' : ` title="chybí ${fmt(sum - have(id))}"`}>${fmt(shown)}</td>`;
  };
  const head = `<tr><th>Odemčení</th><th></th>${cols.map((c) => `<th class="num">${esc(c === 'diplomacy' ? 'Diplomacie' : resLabel(c))}</th>`).join('')}</tr>`;
  let rows = '';
  // Další rozšíření (nezapočítává se do součtů)
  const tiles = (S.gridMap?.cultural_outpost?.tilesets || []).filter((t) => t.available && t.type === 'selectablePrice');
  if (tiles[0]) {
    const c = tiles[0].requirements?.cost?.resources || {};
    rows += `<tr class="muted"><td>Další rozšíření${tiles.length > 1 ? ` <span title="Zbývá rozšíření za zboží">(${tiles.length})</span>` : ''}</td><td></td>${cols.map((id) =>
      `<td class="num">${c[id] ? `<span class="${have(id) >= c[id] ? 'ok' : ''}">${fmt(c[id])}</span>` : ''}</td>`).join('')}</tr>`;
  }
  for (const a of adv) {
    const name = a.rewards?.[0] ? (S.names.get(a.rewards[0]) || a.name) : a.name;
    const cost = a.requirements?.resources || {};
    if (a.isUnlocked) {
      rows += `<tr class="muted"><td>${esc(name)}</td><td>✓</td>${cols.map((id) => `<td class="num">${id === loot ? '' : fmt(cost[id] || 0)}</td>`).join('')}</tr>`;
      continue;
    }
    for (const g of goods) sums[g] += cost[g] || 0;
    sums.diplomacy = cost.diplomacy || 0; // diplomacie se nespotřebuje – stačí jí mít dost
    const pNeed = primFor(sums);
    sums[loot] = pNeed;
    rows += `<tr><td>${esc(name)}</td><td>✗</td>${cols.map((id) => (id === loot ? cell(pNeed, pNeed, id) : cell(cost[id] || 0, sums[id], id))).join('')}</tr>`;
  }
  const miss = (id) => have(id) - sums[id];
  const foot = `<tr class="tot"><td>Potřeba</td><td></td>${cols.map((id) => `<td class="num">${fmt(sums[id])}</td>`).join('')}</tr>
    <tr><td>Máte</td><td></td>${cols.map((id) => `<td class="num">${fmt(have(id))}</td>`).join('')}</tr>
    <tr class="tot"><td><b>Chybí / zbývá</b></td><td></td>${cols.map((id) => {
      const d = miss(id);
      const x4 = id !== 'diplomacy' && d < 0 && p4 ? ` title="Se šancí ${fmt(Math.round(p4 * 100))} % na 4× produkci v průměru jen ${fmt(Math.floor(d / (1 + 3 * p4)))}"` : '';
      return `<td class="num ${d < 0 ? 'hi' : 'ok'}"${x4}>${d < 0 ? fmt(d) : '+' + fmt(d)}</td>`;
    }).join('')}</tr>`;
  // Kdy bude dost hlavní suroviny (při současné produkci)
  const primMiss = Math.max(0, sums[loot] - have(loot));
  const eta = primMiss && per5h > 0 ? ` · chybějící ${esc(resLabel(loot))} za ~${durLong((primMiss / per5h) * 18000)}` : '';
  html += `<h4>${esc(info.name || 'Osada')}</h4>
    <p><span class="chip">průchod ${runIdx + 1} / ${runs.length || '?'}</span>${p4 ? `<span class="chip">šance na 4× ${fmt(Math.round(p4 * 100))} %</span>` : ''}
      <span class="chip">${esc(resLabel(prim))} <b>${fmt(have(prim))}</b>${per5h ? ` (+${fmt(Math.round(per5h))} / 5 h)` : ''}</span>${have('aztecs_collecting_minigame_turns') ? `<span class="chip">tahy minihry: <b>${fmt(have('aztecs_collecting_minigame_turns'))}</b></span>` : ''}</p>
    ${adv.length ? `<p><button class="fbtn ${opSums ? 'on' : ''}" data-opsums="1">průběžné součty</button><button class="fbtn ${opSums ? '' : 'on'}" data-opsums="0">cena odemčení</button><span class="muted">${eta}</span></p>
    <table class="op"><thead>${head}</thead><tbody>${rows}${foot}</tbody></table>${diploHtml(adv, Math.max(0, sums.diplomacy - have('diplomacy')))}`
    : '<p class="muted">Seznam odemčení přijde po otevření osady ve hře.</p>'}
    <p class="muted">Zboží a hlavní surovina: průběžný součet všech dalších odemčení (zeleně = na to už máte, červeně = chybí – kolik, ukáže najetí myší). Diplomacie se nespotřebuje – stačí jí mít dost pro dané odemčení. Sloupec ${esc(resLabel(loot))} = kolik ho padne na výrobu chybějícího zboží${Object.keys(rates).length ? ' (podle nejlevnější výroby ve vaší osadě)' : ' (odhad 1000 za 5 kusů)'}. Další rozšíření se do součtů nepočítá.</p>`;
  return html + viewOutpost(now);
}
// Diplomacie: odemčené budovy s diplomacií a kolik kterých by pokrylo, co chybí (nejvíc diplomacie na pole první).
function diploHtml(adv, missing) {
  const list = [];
  for (const a of adv) {
    if (!a.isUnlocked) continue;
    for (const id of a.rewards || []) {
      const dip = S.entDipl.get(id);
      if (!dip) continue;
      const sz = S.ent.get(id), tiles = sz ? sz.w * sz.l : null;
      list.push({ id, name: S.names.get(id) || a.name, dip, tiles, per: tiles ? dip / tiles : null });
    }
  }
  if (!list.length) return '';
  list.sort((a, b) => (b.per ?? 0) - (a.per ?? 0) || b.dip - a.dip);
  return `<details${missing ? ' open' : ''}><summary><b>Diplomacie</b>${missing ? ` – chybí <span class="hi">${fmt(missing)}</span>` : ' ✓'}</summary>
    <table><thead><tr><th>Budova</th><th class="num">Diplomacie</th><th class="num">Polí</th><th class="num">Na pole</th>${missing ? '<th class="num">Kolik na chybějící</th>' : ''}</tr></thead><tbody>${
    list.map((x) => `<tr><td>${esc(x.name)}</td><td class="num">${fmt(x.dip)}</td><td class="num">${x.tiles ?? '?'}</td><td class="num">${x.per != null ? dec((Math.round(x.per * 10) / 10).toFixed(1)) : '?'}</td>${missing ? `<td class="num">${fmt(Math.ceil(missing / x.dip))}×</td>` : ''}</tr>`).join('')}</tbody></table></details>`;
}

// ===================== Aztécká minihra =====================
// Mřížka (obvykle 11 × 7) se skrytými poklady. Odkryté prázdné pole ukazuje, kolik pokladů je v 8 okolních polích.
// Pravděpodobnost u každého neodkrytého pole se počítá přesně: projdou se všechna rozmístění pokladů, která sedí na všechna čísla,
// a každé se zváží počtem možností, jak rozmístit zbylé poklady do polí mimo dosah čísel (FoE Helper počítá jen místní odhad).
let MG = null; // {w, h, total, grid: [y][x] = 'u' | 'r' | číslo, t}
function mgStart(d) {
  if (!d || d.context && d.context !== 'merchant' || !d.width || !d.height) return;
  const total = Object.values(d.reward?.resources || {}).filter((v) => typeof v === 'number')[0] || 0;
  MG = { w: d.width, h: d.height, total, grid: Array.from({ length: d.height }, () => Array(d.width).fill('u')), t: Date.now(), rev: 0 };
  // Rozehraná hra (pokud ji server pošle i s odkrytými poli)
  for (const v of Object.values(d)) if (Array.isArray(v)) mgApply(v);
  if (cfg.mgPopup !== false) setTimeout(() => { openTabWin('mg'); renderIcons(); }, 50);
  renderIcons();
}
// Jako FoE Helper: okno se zavře, když dojdou tahy nebo jsou nalezené všechny poklady; po dokoupení tahů se otevře znovu.
function mgWatch() {
  if (!MG || MG.done) return;
  const turns = S.resources.aztecs_collecting_minigame_turns;
  const found = MG.grid.flat().filter((v) => v === 'r').length;
  if (MG.total && found >= MG.total) {
    MG.done = true;
    setTimeout(() => { closeTabWin('mg'); renderIcons(); }, 4000);
    return;
  }
  if (turns === 0 && !MG.paused) { MG.paused = true; closeTabWin('mg'); renderIcons(); }
  else if (turns > 0 && MG.paused) { MG.paused = false; if (cfg.mgPopup !== false) openTabWin('mg'); renderIcons(); }
}
function viewMinigame() {
  return MG ? mgHtml() : '<p class="muted">Pomocník se ukáže po zahájení minihry obchodníka v aztécké osadě.</p>';
}
function mgApply(tiles) {
  for (const t of tiles) {
    if (!t || typeof t !== 'object' || !/CollectingMinigame\w*Tile/.test(t.__class__ || '')) continue;
    const x = t.x || 0, y = t.y || 0;
    if (!MG.grid[y] || MG.grid[y][x] === undefined) continue;
    MG.grid[y][x] = /Reward/.test(t.__class__) ? 'r' : (t.adjacentRewards || 0);
  }
}
function mgMove(d) {
  if (!MG || !Array.isArray(d)) return;
  mgApply(d);
  MG.t = Date.now(); MG.rev = (MG.rev || 0) + 1;
}
// Přesný výpočet pravděpodobností (rozdělení hranice na nezávislé části, výčet s ořezáváním).
let mgCache = null;
function mgSolve() {
  if (mgCache && mgCache.rev === MG.rev && mgCache.mg === MG) return mgCache.r;
  const r = mgSolveRaw();
  mgCache = { rev: MG.rev, mg: MG, r };
  return r;
}
function mgSolveRaw() {
  const { w, h, grid, total } = MG;
  const nb = (x, y) => { const o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) o.push([X, Y]); } return o; };
  let found = 0;
  const unknown = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (grid[y][x] === 'r') found++; else if (grid[y][x] === 'u') unknown.push(y * w + x); }
  const R = Math.max(0, total - found);
  const prob = new Map();
  if (!unknown.length) return { prob, R, found, exact: true };
  if (R === 0) { for (const c of unknown) prob.set(c, 0); return { prob, R, found, exact: true }; }
  // Omezení z čísel
  const cons = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = grid[y][x];
    if (typeof v !== 'number') continue;
    const cells = [], ns = nb(x, y);
    let r = 0;
    for (const [X, Y] of ns) { if (grid[Y][X] === 'u') cells.push(Y * w + X); else if (grid[Y][X] === 'r') r++; }
    if (cells.length) cons.push({ cells, need: v - r });
  }
  const front = new Set(cons.flatMap((c) => c.cells));
  const others = unknown.filter((c) => !front.has(c));
  // Nezávislé části hranice (pole spojená společným číslem)
  const parent = new Map([...front].map((c) => [c, c]));
  const find = (c) => { while (parent.get(c) !== c) { parent.set(c, parent.get(parent.get(c))); c = parent.get(c); } return c; };
  for (const c of cons) for (const x of c.cells.slice(1)) parent.set(find(x), find(c.cells[0]));
  const groups = new Map();
  for (const c of front) { const r = find(c); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(c); }
  let budget = 4e6, exact = true;
  const comps = [];
  for (const cells of groups.values()) {
    const idx = new Map(cells.map((c, i) => [c, i]));
    const cs = cons.filter((c) => idx.has(c.cells[0])).map((c) => ({ ids: c.cells.map((x) => idx.get(x)), need: c.need }));
    const byCell = cells.map(() => []);
    cs.forEach((c, ci) => c.ids.forEach((i) => byCell[i].push(ci)));
    const n = cells.length, val = new Int8Array(n), sum = new Int16Array(cs.length), left = Int16Array.from(cs, (c) => c.ids.length);
    const cnt = new Float64Array(n + 1), cellCnt = Array.from({ length: n }, () => new Float64Array(n + 1));
    let k = 0, ok = true;
    const rec = (i) => {
      if (--budget < 0) { ok = false; return; }
      if (i === n) { cnt[k]++; for (let j = 0; j < n; j++) if (val[j]) cellCnt[j][k]++; return; }
      for (const v of [0, 1]) {
        if (v && k >= R) continue;
        let good = true;
        for (const ci of byCell[i]) { sum[ci] += v; left[ci]--; const c = cs[ci]; if (sum[ci] > c.need || sum[ci] + left[ci] < c.need) good = false; }
        if (good) { val[i] = v; k += v; rec(i + 1); k -= v; val[i] = 0; }
        for (const ci of byCell[i]) { sum[ci] -= v; left[ci]++; }
        if (!ok) return;
      }
    };
    rec(0);
    if (!ok) { exact = false; break; }
    comps.push({ cells, cnt, cellCnt });
  }
  const lnC = (n, k) => { if (k < 0 || k > n) return -Infinity; let s = 0; for (let i = 1; i <= k; i++) s += Math.log((n - k + i) / i); return s; };
  if (!exact) { // příliš mnoho možností – místní odhad
    for (const c of unknown) prob.set(c, R / unknown.length);
    for (const c of cons) for (const x of c.cells) prob.set(x, Math.max(prob.get(x), Math.min(1, c.need / c.cells.length)));
    return { prob, R, found, exact: false };
  }
  // Konvoluce počtů přes části: conv[k] = počet rozmístění k pokladů na celé hranici
  const conv = (arrs) => arrs.reduce((acc, a) => { const o = new Float64Array(Math.min(R, acc.length - 1 + a.length - 1) + 1); acc.forEach((x, i) => { if (x) a.forEach((y, j) => { if (y && i + j <= R) o[i + j] += x * y; }); }); return o; }, Float64Array.of(1));
  const O = others.length;
  const weight = (k) => (R - k > O || R - k < 0 ? 0 : Math.exp(lnC(O, R - k)));
  const all = conv(comps.map((c) => c.cnt));
  let Z = 0, Ek = 0;
  all.forEach((x, k) => { const wk = x * weight(k); Z += wk; Ek += wk * k; });
  if (!Z) { for (const c of unknown) prob.set(c, R / unknown.length); return { prob, R, found, exact: false }; }
  comps.forEach((c, ci) => {
    const rest = conv(comps.filter((_, j) => j !== ci).map((x) => x.cnt));
    c.cells.forEach((cell, i) => {
      let s = 0;
      c.cellCnt[i].forEach((x, k1) => { if (x) rest.forEach((y, k2) => { if (y) s += x * y * weight(k1 + k2); }); });
      prob.set(cell, s / Z);
    });
  });
  const pOther = O ? (R - Ek / Z) / O : 0;
  for (const c of others) prob.set(c, pOther);
  return { prob, R, found, exact: true };
}
function mgHtml() {
  if (!MG) return '';
  const turns = S.resources.aztecs_collecting_minigame_turns;
  const { prob, R, found, exact } = mgSolve();
  if (!R && found) return `<p>Nalezeny všechny poklady (${fmt(found)}) 🎉</p>`;
  let best = -1, bestCells = [];
  for (const [c, p] of prob) { if (p > best + 1e-9) { best = p; bestCells = [c]; } else if (Math.abs(p - best) <= 1e-9) bestCells.push(c); }
  const bestSet = new Set(best > 0 ? bestCells : []);
  const col = (p) => { const t = Math.max(0, Math.min(1, p)); const g = Math.round(200 - 120 * t), r = Math.round(235 - 200 * t); return `rgb(${r},${g + 30},${Math.round(150 - 110 * t)})`; };
  let rows = '';
  for (let y = 0; y < MG.h; y++) {
    rows += '<tr>';
    for (let x = 0; x < MG.w; x++) {
      const v = MG.grid[y][x], c = y * MG.w + x;
      if (v === 'r') rows += '<td class="mg r" title="poklad">✓</td>';
      else if (typeof v === 'number') rows += `<td class="mg n">${v || ''}</td>`;
      else {
        const p = prob.get(c) ?? 0;
        const txt = p >= 0.995 ? '★' : p <= 0.005 ? '·' : Math.round(p * 100);
        rows += `<td class="mg u${bestSet.has(c) ? ' best' : ''}" style="background:${p <= 0.005 ? '#e9e2d2' : col(p)}" title="šance na poklad ${fmt(Math.round(p * 1000) / 10)} %">${txt}</td>`;
      }
    }
    rows += '</tr>';
  }
  const legend = [[0, '0 %'], [0.2, ''], [0.4, '33 %'], [0.55, '50 %'], [0.7, '66 %'], [0.85, '75 %'], [1, '100 %']]
    .map(([p, l]) => `<span class="mgl" style="background:${p === 0 ? '#e9e2d2' : col(p)}">${l}</span>`).join('');
  return `<p><span class="chip">nalezeno <b>${fmt(found)}</b> / ${fmt(MG.total)}</span>${turns != null ? `<span class="chip">tahy <b>${fmt(turns)}</b></span>` : ''}${best > 0 ? `<span class="chip">nejlepší tah: <b>${fmt(Math.round(best * 1000) / 10)} %</b></span>` : ''}${exact ? '' : '<span class="chip">odhad</span>'}</p>
    <table class="mgt"><tbody>${rows}</tbody></table>
    <div class="mgleg">${legend}</div>
    ${turns === 0 ? '<p class="hi">Došly tahy – po dokoupení se okno otevře znovu.</p>' : turns != null && R > turns ? `<p class="muted">Zbývá ${fmt(R)} pokladů a ${fmt(turns)} tahů – na všechny tahy nestačí.</p>` : ''}
    <p class="muted">Čísla = šance v % na poklad v poli, ★ = jistý poklad, · = jistě prázdné, rámeček = nejlepší tah. Počítá se přesně ze všech možných rozmístění zbývajících pokladů. Tah dělejte ve hře – pomocník jen radí.</p>`;
}

// ===================== Události (sezónní): kolo štěstí (Halloween), dárky (Vánoce), hlavní cena =====================
// Jen čte to, co hra posílá – nic neodesílá. Kolo je společné pro celé sousedství: ostatní z něj berou odměny (updateItem přes WebSocket).
S.wheel = null; S.presents = null;
const wheelUpd = (arr) => {
  if (!S.wheel || !Array.isArray(arr)) return;
  for (const x of arr) {
    if (x?.__class__ !== 'FortuneWheelItem') continue;
    const i = S.wheel.items.findIndex((y) => y.id === x.id);
    const v = { ...x, itemsLeft: x.itemsLeft ?? 0 }; // poslední kus: itemsLeft chybí
    if (i >= 0) S.wheel.items[i] = v; else S.wheel.items.push(v);
  }
  S.wheel.t = Date.now();
};
const wheelSet = (d) => { if (d && Array.isArray(d.items)) S.wheel = { ...d, items: d.items.map((x) => ({ ...x, itemsLeft: x.itemsLeft ?? 0 })), stale: false, t: Date.now() }; else if (Array.isArray(d)) wheelUpd(d); };
const presentUpd = (list) => { if (!S.presents || !Array.isArray(list)) return; for (const p of list) S.presents.list[p.presentId || 0] = p; S.presents.t = Date.now(); };
Object.assign(H, {
  'FortuneWheelService.getFortuneWheel': wheelSet,
  'FortuneWheelService.spin': wheelSet,
  'FortuneWheelService.refresh': wheelSet,
  'FortuneWheelService.updateItem': wheelUpd,
  'FortuneWheelService.refreshWheel'(d) { if (S.wheel) { S.wheel.stale = true; S.wheel.staleBy = d; } },
  'FortuneWheelService.neighborhoodEventLogUpdate'(d) { if (S.wheel && Array.isArray(d)) S.wheel.eventLog = [...d, ...(S.wheel.eventLog || [])].slice(0, 30); },
  'PresentGameService.getOverview'(d) { if (Array.isArray(d?.presentList)) { const list = []; for (const p of d.presentList) list[p.presentId || 0] = p; S.presents = { ...d, presentList: undefined, list, t: Date.now() }; } },
  'PresentGameService.openPresent'(d) { presentUpd(d?.updatedPresentList); },
  'PresentGameService.useBooster'(d) { presentUpd(d?.updatedPresentList); },
});
const RAR = { rare: ['vzácné', '#8e24aa'], uncommon: ['neobvyklé', '#1e88e5'], common: ['běžné', '#6d6d6d'] };
const rarOf = (r) => (r?.flags || []).find((f) => RAR[f]);
// Hlavní cena z náhledu pasu události (body, kolik chybí).
function evPassHtml(ctx) {
  const p = S.evPrev?.[ctx], gp = p?.teaserPrizes?.grandPrizes?.[0];
  if (!gp) return '';
  const need = Math.max(0, (gp.totalNeedPoints || 0) - (gp.currentPoints || 0));
  const names = (p.teaserPrizes.grandPrizes || []).map((g) => g.reward?.name).filter(Boolean);
  return `<p><span class="chip">Hlavní cena: <b>${fmt(gp.currentPoints || 0)} / ${fmt(gp.totalNeedPoints || 0)}</b> bodů${need ? ` · chybí ${fmt(need)}` : ' ✓'}</span>
    ${names.length ? `<span class="muted">${esc(names.join(' · '))}</span>` : ''}</p>`;
}
function wheelHtml() {
  const W = S.wheel;
  if (!W) return '';
  const items = W.items || [], total = items.reduce((a, x) => a + (x.itemsLeft || 0), 0);
  const p = S.evPrev?.halloween_event?.teaserPrizes?.grandPrizes?.[0];
  const spins = (W.spins || []).map((s) => { const [res, c] = Object.entries(s.cost?.resources || {}).filter(([k]) => k !== '__class__')[0] || []; return { n: s.amount, res, c, gp: s.gpGain || 0, per: c ? (s.gpGain || 0) / c : 0 }; });
  const best = spins.reduce((a, s) => (s.per > (a?.per || 0) ? s : a), null);
  const ticket = spins[0]?.res, have = ticket ? S.resources[ticket] || 0 : 0;
  // kolik bodů hlavní ceny dají lístky, které máte (nejvýhodnější hody, zbytek menšími)
  let left = have, pts = 0;
  for (const s of spins.slice().sort((a, b) => b.per - a.per)) { if (!s.c) continue; const k = Math.floor(left / s.c); pts += k * s.gp; left -= k * s.c; }
  const need = p ? Math.max(0, p.totalNeedPoints - p.currentPoints) : null;
  const rows = items.slice().sort((a, b) => (rarOf(b.reward) === 'rare') - (rarOf(a.reward) === 'rare') || (b.itemsLeft || 0) - (a.itemsLeft || 0)).map((x) => {
    const r = rarOf(x.reward), ch = total ? (x.itemsLeft || 0) / total : 0, [rl, rc] = RAR[r] || ['', '#6d6d6d'];
    return `<tr class="${x.itemsLeft ? '' : 'muted'}"><td><span style="color:${rc};font-weight:${r === 'rare' ? 700 : 400}">${esc(x.reward?.name || '?')}</span>${x.extraReward ? ` <span class="muted">+ ${esc(x.extraReward.name)}</span>` : ''}</td>
      <td class="muted">${esc(rl)}</td><td class="num">${fmt(x.itemsLeft || 0)}</td><td class="num">${x.itemsLeft ? `${dec((Math.round(ch * 1000) / 10).toFixed(1))} %` : `<span class="muted">${x.rewardedPlayer ? esc(x.rewardedPlayer.name || '') : '—'}</span>`}</td></tr>`;
  }).join('');
  const rare = items.filter((x) => rarOf(x.reward) === 'rare' && x.itemsLeft);
  return `<h4>🎯 Kolo štěstí</h4>
    ${W.stale ? '<p class="hi">Kolo někdo ze sousedství obnovil – otevřete ho ve hře znovu, ať je obsah aktuální.</p>' : ''}
    <p>${ticket ? `<span class="chip">${esc(resLabel(ticket))}: <b>${fmt(have)}</b></span>` : ''}${pts ? `<span class="chip" title="Při nejvýhodnějších hodech">= ~${fmt(pts)} bodů hlavní ceny${need != null ? ` (chybí ${fmt(need)})` : ''}</span>` : ''}
      ${rare.length ? `<span class="chip ok">vzácné na kole: ${esc(rare.map((x) => x.reward.name).join(', '))}</span>` : '<span class="chip">vzácné už na kole nejsou – zvažte obnovení</span>'}</p>
    ${spins.length ? `<table><thead><tr><th>Hod</th><th class="num">Cena</th><th class="num">Body</th><th class="num">Bodů na lístek</th></tr></thead><tbody>${spins.map((s) =>
      `<tr class="${s === best ? 'me' : ''}"><td>${s.n}× nůž${s === best ? ' <b class="ok">nejvýhodnější</b>' : ''}</td><td class="num">${fmt(s.c)}</td><td class="num">${fmt(s.gp)}</td><td class="num">${dec(s.per.toFixed(2))}</td></tr>`).join('')}</tbody></table>` : ''}
    <table><thead><tr><th>Odměna na kole</th><th></th><th class="num">Zbývá</th><th class="num" title="Odhad: zbývající kusy / všechny zbývající kusy na kole (hra skutečné šance neposílá)">Šance ~</th></tr></thead><tbody>${rows}</tbody></table>
    ${(W.eventLog || []).length ? `<details><summary class="muted">Co padlo v sousedství (${(W.eventLog || []).length})</summary><table><tbody>${W.eventLog.slice(0, 15).map((l) =>
      `<tr><td class="muted">${esc(l.time || '')}</td><td>${esc(l.player?.name || '')}</td><td>${l.type === 'refresh' ? '<i>obnovil kolo</i>' : esc(l.rewardName || '')}</td></tr>`).join('')}</tbody></table></details>` : ''}
    <p class="muted">Kolo je společné pro celé sousedství – co vezme soused, z kola zmizí (aktualizuje se samo). Šance je odhad podle počtu zbývajících kusů. „Bodů na lístek“ říká, který hod nejrychleji vede k hlavní ceně.</p>`;
}
function presentsHtml() {
  const P = S.presents;
  if (!P) return '';
  const all = P.list.filter(Boolean), left = all.filter((p) => p.status?.value !== 'used');
  const ACT = { shuffle: 'zamíchat', show: 'ukázat dva', multiplyReward: 'dvojnásobná výhra' };
  const grp = new Map();
  for (const p of left) { const a = p.action?.value; const k = p.reward?.name || (ACT[a] ? `⚡ ${ACT[a]}` : '?'); const g = grp.get(k) || { n: 0, vis: 0, r: p.reward }; g.n++; if (p.status?.value === 'visible') g.vis++; grp.set(k, g); }
  const res = P.presentOpenResource, cost = P.presentOpenCost || 0, have = res ? S.resources[res] || 0 : 0, opens = cost ? Math.floor(have / cost) : 0;
  const now = nowServer();
  return `<h4>🎁 Dárky</h4>
    <p>${res ? `<span class="chip">${esc(resLabel(res))}: <b>${fmt(have)}</b> = ${fmt(opens)}× otevřít (po ${fmt(cost)})</span>` : ''}
      ${P.gpGainMin != null ? `<span class="chip" title="Každé otevření dá ${P.gpGainMin}–${P.gpGainMax} bodů hlavní ceny">~${fmt(Math.round(opens * (P.gpGainMin + P.gpGainMax) / 2))} bodů hlavní ceny</span>` : ''}
      ${P.resetsAt > now ? `<span class="chip">deska se obnoví za ${durLong(P.resetsAt - now)}</span>` : ''}</p>
    <p class="muted">Zbývá ${fmt(left.length)} z ${fmt(all.length)} dárků – šance na konkrétní dárek při dalším otevření je ${left.length ? `1 : ${fmt(left.length)}` : '–'}.</p>
    <table><thead><tr><th>Co je ještě v dárcích</th><th class="num">Kusů</th></tr></thead><tbody>${[...grp].map(([k, g]) =>
      `<tr><td>${g.r?.isHighlighted ? '<b>' : ''}${esc(k)}${g.r?.isHighlighted ? '</b>' : ''}${g.vis ? ' <span class="muted" title="Odkryté (viditelné)">👁</span>' : ''}</td><td class="num">${fmt(g.n)}</td></tr>`).join('')}</tbody></table>`;
}
// Přehled události: linka úkolů (počítadla), minivýzva, denní výzva, liga a měny události – vše z dat, která hra posílá.
const qProg = (q) => (q.successConditions || []).map((c) => [c.currentProgress || 0, c.maxProgress || 0, c.description || '', c.id]);
// podmínky ve skupině „or“ stačí splnit jednu z nich
const qCondHtml = (q) => {
  const cs = qProg(q), orG = (q.successConditionGroups || []).filter((g) => g.type === 'or' && (g.conditionIds || []).length > 1);
  const raw = new Map((q.successConditions || []).map((c) => [c.id, c]));
  const one = (c) => { const tip = raw.get(c[3]) ? qTip(raw.get(c[3])) : ''; return `${esc(c[2])} <b>${fmt(c[0])}/${fmt(c[1])}</b>${tip ? ` <span class="tip2">💡 ${tip}</span>` : ''}`; };
  const used = new Set();
  const parts = [];
  for (const c of cs) {
    if (used.has(c[3])) continue;
    const g = orG.find((x) => x.conditionIds.includes(c[3]));
    if (g) { const grp = cs.filter((x) => g.conditionIds.includes(x[3])); grp.forEach((x) => used.add(x[3])); parts.push(grp.map(one).join(' <i>nebo</i> ')); }
    else parts.push(one(c));
  }
  return parts.join(' · ');
};
// Tipy k úkolům události podle druhu podmínky (iconType je stejný ve všech jazycích; záloha podle textu).
function qTip(c) {
  const t = c.iconType || '', d = (c.description || '').toLowerCase(), left = Math.max(0, (c.maxProgress || 0) - (c.currentProgress || 0));
  if (!left) return '';
  const invB = (() => { try { return ratedInventory().list; } catch { return []; } })();
  if (t === 'goods' || /goods building|budov.*zbož|budyn.*towar/.test(d)) {
    const g = invB.filter((b) => (b.v.g_cur || 0) > 0);
    return g.length ? `🎁 v inventáři ${g.length} budov se zbožím vašeho věku: ${g.slice(0, 3).map((b) => esc(b.name)).join(', ')}` : 'postavte nejlevnější manufakturu vašeho věku a pak ji zbourejte';
  }
  if (t === 'workshop' || /production|výrob|produkc/.test(d)) {
    const n = [...S.entities.values()].filter((e) => e.type === 'production').length;
    // nejmenší sada, která dokončí všechny výroby zásob (15min výroba → stačí 30min hromadné urychlení)
    const need = /(\d+)\s*-?\s*min/.exec(d)?.[1] * 60 || 900;
    const kit = [...S.inv.values()].filter((v) => v.item?.target === 'all_supplies' && v.item.duration >= need && v.stock > 0).sort((a, b) => a.item.duration - b.item.duration)[0];
    return `${n ? `máte ${n} výrobních budov – spusťte výrobu ve všech naráz (${Math.ceil(left / n)}× kolo)` : ''}${kit ? `${n ? ' · ' : ''}🎁 ${esc(kit.name)} (${kit.stock}×)` : ''}`;
  }
  if (t === 'tavern_silver' || /tavern silver|stříbr|srebr/.test(d)) return `stříbro v hospodě: ${fmt(S.resources.tavern_silver || 0)}`;
  if (t === 'icon_quest_map' || /infiltrat|sektor|sector/.test(d)) return `pokusy expedice: ${fmt(S.resources.guild_expedition_attempt || 0)}`;
  if (t === 'icon_negotiation' || /negotiat|vyjedn|negocj/.test(d)) return 'pomocník: záložka Vyjednávání 🤝';
  if (/forge point|\bfp\b|bodů forge|punkt/.test(d)) {
    const gbs = [...S.entities.values()].filter((e) => e.type === 'greatbuilding' && (e.player_id == null || e.player_id === myId()) && e.state?.forge_points_for_level_up)
      .map((e) => ({ e, rest: e.state.forge_points_for_level_up - (e.state.invested_forge_points || 0) })).sort((a, b) => a.rest - b.rest).slice(0, 2);
    return gbs.length ? `VB nejblíž další úrovni: ${gbs.map((x) => `${esc(entName(x.e.cityentity_id))} (chybí ${fmt(x.rest)})`).join(', ')}` : '';
  }
  if (t === 'residential' || /population|obyvatel|ludno/.test(d)) return `chybí ${fmt(left)} obyvatel – domy z inventáře nebo dočasné budovy s obyvateli`;
  if (t === 'icon_quest_alchemie' || /research|zkoumej|výzkum|zbadaj/.test(d)) return 'ceny technologií: záložka Výzkum 🔬';
  return '';
}
// Tempo události: denní záznam počítadla úkolů (a minivýzvy) → kolik úkolů za den a kdy dosáhnete dalších odměn.
// Hra konec události neposílá, proto jen odhad data podle dosavadního tempa.
const EVT_KEY = 'foeReaderEvTempo';
function evCounterNow(cat) {
  const cs = [...(S.quests?.values() || [])].filter((q) => q.category === cat && /_counter$/.test(q.type || ''));
  if (!cs.length) return null;
  const ctx = cs[0].context || cs[0].type.replace(/_counter$/, '');
  return { ctx, val: Math.max(...cs.map((q) => qProg(q)[0]?.[0] || 0)) };
}
function evTempoRecord() {
  let all; try { all = JSON.parse(localStorage.getItem(EVT_KEY) || '{}'); } catch { all = {}; }
  const day = new Date().toISOString().slice(0, 10);
  let ch = false;
  for (const cat of ['events', 'miniChallenge']) {
    const c = evCounterNow(cat);
    if (!c) continue;
    const k = `${cat}:${c.ctx}`, rec = (all[k] ||= {});
    if (rec[day] !== c.val) { rec[day] = Math.max(rec[day] || 0, c.val); ch = true; }
  }
  if (ch) try { localStorage.setItem(EVT_KEY, JSON.stringify(all)); } catch { /* ignore */ }
}
function evTempo(cat) {
  const c = evCounterNow(cat);
  if (!c) return null;
  let all; try { all = JSON.parse(localStorage.getItem(EVT_KEY) || '{}'); } catch { all = {}; }
  const rec = Object.entries(all[`${cat}:${c.ctx}`] || {}).sort();
  if (rec.length < 2) return { val: c.val, per: null };
  const recent = rec.slice(-8), [d0, v0] = recent[0], [d1, v1] = recent[recent.length - 1];
  const days = (new Date(d1) - new Date(d0)) / 86400e3;
  return { val: c.val, per: days > 0 ? (v1 - v0) / days : null };
}
const qReward = (q) => (q.genericRewards || []).map((r) => r.name).filter(Boolean).join(', ');
function evOverviewHtml() {
  const qs = [...(S.quests?.values() || [])].filter((q) => q.state !== 'closed' && q.state !== 'collected');
  const now = nowServer();
  let h = '';
  const counters = (cat) => qs.filter((q) => q.category === cat && /_counter$/.test(q.type || '')).sort((a, b) => (qProg(a)[0]?.[1] || 0) - (qProg(b)[0]?.[1] || 0));
  const line = (cat) => qs.filter((q) => q.category === cat && !/_(counter|waiting)$/.test(q.type || ''));
  const waiting = (cat) => qs.some((q) => q.category === cat && /_waiting$/.test(q.type || ''));
  const endOf = (cat) => S.questTimes?.find((t) => t.questCategory === cat)?.questCategoryEndTime;
  const block = (cat, title) => {
    const cs = counters(cat), ln = line(cat);
    if (!cs.length && !ln.length && !waiting(cat)) return '';
    const end = endOf(cat);
    let b = `<h4>${title}${end && end > now ? ` <span class="muted">– končí za ${durLong(end - now)}</span>` : ''}</h4>`;
    for (const q of ln) b += `<p><b>${esc(q.title || '')}</b>: ${qCondHtml(q)}${qReward(q) ? ` <span class="muted">→ ${esc(qReward(q))}</span>` : ''}</p>`;
    if (!ln.length && waiting(cat)) b += '<p class="muted">Další úkol se odemkne později.</p>';
    if (cs.length) {
      const [c, m] = qProg(cs[0])[0] || [0, 0];
      b += `<p>Splněno úkolů <b>${fmt(c)}</b> · další odměna za ${fmt(m)} (chybí ${fmt(Math.max(0, m - c))}): ${esc(qReward(cs[0]))}</p>`;
      if (cs.length > 1) b += `<p class="muted">Dál: ${cs.slice(1).map((q) => `${fmt(qProg(q)[0]?.[1] || 0)} → ${esc(qReward(q))}`).join(' · ')}</p>`;
      const tp = evTempo(cat);
      if (tp?.per > 0) {
        const eta = (m) => new Date(Date.now() + Math.max(0, m - c) / tp.per * 86400e3).toLocaleDateString(LOC(), { day: 'numeric', month: 'numeric' });
        const lastM = qProg(cs[cs.length - 1])[0]?.[1] || m;
        b += `<p>📈 Tempo ~<b>${dec(tp.per.toFixed(1))}</b> úkolů/den → další odměna kolem <b>${eta(m)}</b>${cs.length > 1 ? `, poslední (${fmt(lastM)}) kolem <b>${eta(lastM)}</b>` : ''} ${end && end > now ? '' : ' <span class="muted">(odhad; konec události hra neposílá)</span>'}</p>`;
        if (end && end > now) {
          const proj = c + tp.per * (end - now) / 86400, got = cs.filter((q) => (qProg(q)[0]?.[1] || 0) <= proj);
          b += `<p>Do konce stihnete ~<b>${fmt(Math.floor(proj))}</b> úkolů → ${got.length === cs.length ? '<span class="ok">✓ všechny odměny počítadla</span>' : `<span class="hi">dalších odměn: ${got.length}/${cs.length}</span>`}</p>`;
        }
      } else if (tp) b += '<p class="muted">📈 Tempo se ukáže, až bude záznam aspoň ze dvou dní.</p>';
    }
    return b;
  };
  h += block('events', '📜 Úkoly události') + block('miniChallenge', '🏁 Minivýzva');
  for (const c of S.challenges || []) {
    const t = (c.tasks || []).map((x) => `${esc(x.description || '')} <b>${fmt(x.currentProgress || 0)}/${fmt(x.maxProgress || 0)}</b>`).join(' · ');
    if (t) h += `<p>🎯 <b>${esc(c.title || 'Výzva')}</b>: ${t}${(c.rewards || []).length ? ` <span class="muted">→ ${esc(c.rewards.map((r) => r.name).join(', '))}</span>` : ''}</p>`;
  }
  const lg = S.league;
  if (lg?.rank) {
    const data = lg.data || [], i = data.findIndex((x) => x.name === lg.rank.leagueName), next = i >= 0 ? data[i + 1] : null;
    // novější události posílají místo bodových hranic jen podíl hráčů (bracketPercentage) – liga podle pořadí na světě
    const nc = (lg.cfg || []).find((x) => (x.leagueIndex || 0) === (lg.rank.league || 0) + 1);
    h += `<p>🏆 Liga <b>${esc(lg.rank.leagueName)}</b> · ${fmt(lg.rank.points || 0)} bodů${next?.pointsMin != null ? ` · do ligy ${esc(next.name)} chybí <b>${fmt(Math.max(0, next.pointsMin - (lg.rank.points || 0)))}</b>`
      : nc?.bracketPercentage ? ` · další liga ${esc(nc.name)}: nejlepších ${fmt(nc.bracketPercentage)} % hráčů světa` : ''}</p>`;
  }
  // měny události: zdroje z odměn úkolů události, které máte ve skladu
  const cur = new Map();
  for (const q of [...(S.quests?.values() || [])]) if (q.category === 'events' || q.category === 'miniChallenge') for (const r of q.genericRewards || []) if (r.type === 'resource' && r.subType && S.resources[r.subType] != null) cur.set(r.subType, (r.name || '').replace(/^[\d\s.,]+/, ''));
  if (cur.size) h += `<p>💰 ${[...cur].map(([id, n]) => `${esc(n || resLabel(id))}: <b>${fmt(S.resources[id])}</b>`).join(' · ')}</p>`;
  return h;
}
function viewEvent() {
  const ov0 = evOverviewHtml();
  const ov = ov0 ? '<p><button class="fbtn" data-openwin="w_ev" title="Malé samostatné okno s úkoly události">📜 Úkoly v okně</button></p>' + ov0 : '';
  const ctxs = Object.keys(S.evPrev || {});
  const html = (S.wheel ? evPassHtml('halloween_event') + wheelHtml() : '') + (S.presents ? evPassHtml(S.presents.context) + presentsHtml() : '')
    + (!S.wheel && !S.presents ? ctxs.map(evPassHtml).join('') : '');
  return ov + (html || '<p class="muted">Otevřete ve hře událost a její hru (kolo štěstí, dárky…) – pomocník ukáže, co v ní zbývá a co se vyplatí.</p>');
}
