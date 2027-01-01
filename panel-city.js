// FoE Reader – panel-city.js
// Společné pohledy, mapa města a osady, okna kalkulačky VB a mapy.
// Soubory panel-*.js se načítají v pořadí z manifestu a sdílejí globální rozsah izolovaného světa content scriptu.
'use strict';
// ===================== Pohledy =====================
// Kalkulačka náhozů pro naposledy otevřenou vlastní VB (null = není).
function ownCalcHtml() {
  if (!S.ownRanking) return null;
  const ent = [...S.entities.values()].find((e) => e.type === 'greatbuilding' && e.cityentity_id === S.ownRanking.building);
  const c = ent && nahozCalc(S.ownRanking.rankings, ent, S.player?.user_name || '');
  if (!c) return null;
  return viewNahoz(c, 'Náhozy: ' + entName(ent.cityentity_id) + ` · úr. ${ent.level}→${ent.level + 1}`)
    + (ent.max_level != null && ent.level >= ent.max_level ? '<p class="hi">Budova je na maximální odemčené úrovni – další úroveň je potřeba nejdřív odemknout plánky.</p>' : '');
}
function viewGB() {
  const gbs = [...S.entities.values()].filter((e) => e.type === 'greatbuilding');
  if (!gbs.length) return '<p class="muted">Zatím žádná data – načtěte hru (F5).</p>';
  // Jedna záložka pro vlastní i cizí VB: nahoře kalkulačka naposledy otevřené budovy, pod tím přehledy.
  const calc = '<p><button data-act="calcwin">Kalkulačka v okně ⤢</button></p>' + calcWinHtml() + '<h4>Moje VB</h4>';
  const rows = gbs.map((e) => {
    const max = e.max_level ?? S.gbInfo.get(e.cityentity_id)?.max_level;
    const inv = e.state?.invested_forge_points || 0;
    const need = e.state?.forge_points_for_level_up;
    const atMax = max != null && e.level >= max;
    const left = need != null ? need - inv : null;
    return { id: e.id, name: entName(e.cityentity_id), level: e.level, max, inv, need, left, atMax };
  }).sort((a, b) => (a.atMax - b.atMax) || ((a.left ?? 1e15) - (b.left ?? 1e15)));
  return `${calc}<table><thead><tr><th>Velká budova</th><th>Úr.</th><th>Vloženo / potřeba</th><th>Chybí FP</th></tr></thead><tbody>${
    rows.map((r) => `<tr class="${r.atMax ? 'muted' : ''}">
      <td>${esc(r.name)}</td><td>${r.level}${r.max ? ' / ' + r.max : ''} ${gbTier(r.level, r.id)}</td>
      <td class="num">${r.atMax ? 'max' : `${fmt(r.inv)} / ${fmt(r.need)}`}</td>
      <td class="num ${!r.atMax && r.left != null && r.left <= 100 ? 'hi' : ''}">${r.atMax ? '' : fmt(r.left)}</td></tr>`).join('')
  }</tbody></table>` + (tabVisible('lvl') ? '<p><button class="fbtn" data-goto="lvl">📈 Další úrovně VB – ceny, náhozy, odemčení</button></p>' : '') + (S.otherGBs?.list?.length ? otherGBsHtml() : '');
}
// ---------- Další úrovně VB: cena, náhozy míst, vlastní podíl a ceny odemčení (jako „Další úroveň“ ve FoE Helperu) ----------
// Po přepracování prestiže (2026) počítá cenu a odměny míst podle křivky z FoE Helperu (gbdata.js); na starých světech
// cena z metadat (od 10. úrovně +2,5 % za úroveň) bez odměn míst. Ceny odemčení podle tabulky z FoE Helperu, hodnoty,
// které ukáže hra (dialog odemčení), mají přednost.
let gbPlan = { id: null, from: null, to: null };
const GB_UNLOCK_KEY = 'foeReaderGbUnlock';
const gbM = (cid) => S.gbMeta?.get(cid) || null;
const gbTierDef = (t) => (S.gbTiers || []).find((x) => x.tier === t);
function gbMaxLevel(cid) {
  const m = gbM(cid);
  if (!m?.rework) return Infinity;
  return m.maxTier === 'copper' ? gbTierDef('copper')?.to || 200 : Infinity;
}
const gbGoldStart = () => gbTierDef('gold')?.from || 101;
// Úroveň L → L+1 je zlatá (7 míst, zlatý bonus Archy), když jde o zlatou budovu a level-up dosáhne zlatého stupně.
const gbIsGold = (cid, L) => !!gbM(cid)?.rework && gbM(cid).maxTier === 'gold' && L + 1 >= gbGoldStart();
function gbLevelCost(cid, L) {
  const a = S.gbCost?.get(cid);
  if (!a?.length || !(L >= 0)) return null;
  if (!gbM(cid)?.rework) return L < a.length ? a[L] : Math.ceil(a[a.length - 1] * Math.pow(1.025, L - a.length + 1));
  if (L >= gbMaxLevel(cid)) return null;
  if (L < 10) return a[L];
  const G = globalThis.FOE_GB;
  if (G.linear.includes(cid)) { const n = Math.min(2, Math.floor(L / 100)), ex = L === 100 || L === 200 ? 1.5 : 0; return Math.round(a[0] * (L + 1 - n + ex)); }
  const st = G.steps[cid];
  if (!st) return null;
  let cost = a[9], start = 9;
  for (const [end, ix] of [[39, 0], [69, 1], [99, 2], [300, 3], [400, 4], [Infinity, 5]]) {
    if (st[ix] === undefined) return null;
    if (start === 99) { cost = Math.round((cost * 21) / 20); start = 100; }
    if (L <= end) return cost + st[ix] * (L - start);
    cost += st[ix] * (end - start); start = end;
  }
  return null;
}
// Základní odměny míst (bez bonusu Archy): podíl mecenášů z ceny, místo n dostane 1/n! prvního; 1 a 3 FP hra zaokrouhlí na 2 a 4.
function gbRewards(cid, L, cost) {
  if (!gbM(cid)?.rework || !(cost >= 0)) return null;
  const share = globalThis.FOE_GB.shares.find(([end]) => L + 1 <= end)[1], n = gbIsGold(cid, L) ? 7 : 5, w = [];
  for (let i = n, x = 1; i >= 1; i--) { w[i - 1] = x; x *= i; }
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => { const r = Math.round(((cost * share) / 100) * (x / sum)); return r === 1 || r === 3 ? r + 1 : r; });
}
// Nához = odměna × koeficient (stejně jako kalkulačka náhozů).
function gbNahoz(base, gold) {
  const f1000 = Math.round(factorNow(gold) * 1000);
  return cfg.arcFactor === 'arc' ? roundReward((base * f1000) / 1000) : Math.round((base * f1000) / 1000);
}
// Ceny odemčení úrovně target (úroveň, která se odemyká).
function gbUnlockSeen() { try { return JSON.parse(localStorage.getItem(GB_UNLOCK_KEY) || '{}'); } catch { return {}; } }
function gbUnlockCosts(cid, target) {
  const seen = gbUnlockSeen()[cid]?.[target];
  if (seen) return seen;
  const U = globalThis.FOE_GB.unlock, [bp, res, last] = U.buildings[cid] || [];
  if (!bp || target > last) return null;
  const seg = (list) => (list || []).filter(([f]) => f <= target).pop();
  const out = {}, [, cu, au] = seg(U.blueprints[bp]) || [];
  if (cu) out.blueprint_copper = cu;
  if (au) out.blueprint_gold = au;
  const goods = (gbM(cid)?.goods || []).filter((g) => S.goodsEra.has(g));
  for (const [id, segs] of Object.entries(U.resources[res] || {})) {
    const [f, amt, step] = seg(segs) || [];
    if (f === undefined) continue;
    for (const r of id === 'goods' ? (goods.length ? goods : ['goods']) : [id]) out[r] = amt + step * (target - f);
  }
  return out;
}
const gbStock = (cid, id) => (id.startsWith('blueprint_') ? S.gbBlueprints?.get(cid)?.[id] : id === 'goods' ? undefined : S.resources[id] || 0);
const UNLOCK_ORDER = (k) => (k === 'blueprint_copper' ? 0 : k === 'blueprint_gold' ? 1 : k === 'money' ? 8 : k === 'supplies' ? 9 : k === 'medals' ? 10 : 5);
const UNLOCK_NAMES = { money: '🪙 Mince', supplies: '🔨 Zásoby', medals: '🏅 Medaile' };
function unlockLabel(k) {
  if (k === 'blueprint_copper') return '<span title="Sady plánků (měděné)">📜 měď</span>';
  if (k === 'blueprint_gold') return '<span title="Sady plánků (zlaté)">📜 zlato</span>';
  if (k === 'goods') return 'zboží';
  if (UNLOCK_NAMES[k]) return UNLOCK_NAMES[k];
  return S.goodsEra.has(k) ? `<span title="${esc(resLabel(k))}">${goodIcon(k, 18)}</span>` : esc(resLabel(k));
}
// Krátký zápis velkých čísel (2,7 mil.)
const fmtShort = (v) => (v >= 1e9 ? `${dec((v / 1e9).toFixed(2))} mld.` : v >= 1e6 ? `${dec((v / 1e6).toFixed(2))} mil.` : fmt(v));
// Zboží na odemčení dalších úrovní všech VB: potřeba podle věků × sklad, denní produkce a nejlepší budova z inventáře.
// označené řádky (zboží, které právě sháníte) – pamatují se v prohlížeči
const gbGoodMark = (() => { try { return new Set(JSON.parse(localStorage.getItem('foeReaderGoodMark') || '[]')); } catch { return new Set(); } })();
function gbGoodMarkToggle(g) { gbGoodMark.has(g) ? gbGoodMark.delete(g) : gbGoodMark.add(g); try { localStorage.setItem('foeReaderGoodMark', JSON.stringify([...gbGoodMark])); } catch { /* ignore */ } }
function viewGbGoods(gbs) {
  const n = gbPlan.n || 5;
  const need = {}, who = {};
  let unknown = 0;
  for (const e of gbs) {
    const cid = e.cityentity_id;
    if (!gbM(cid)?.rework) continue;
    const unlocked = Math.max(e.level || 0, e.max_level ?? S.gbInfo.get(cid)?.max_level ?? 0), maxL = gbMaxLevel(cid);
    for (let L = unlocked + 1; L <= Math.min(unlocked + n, maxL === Infinity ? 1e6 : maxL); L++) {
      const uc = gbUnlockCosts(cid, L);
      if (!uc) { unknown++; continue; }
      for (const [k, v] of Object.entries(uc)) {
        if (!S.goodsEra.has(k)) continue;
        need[k] = (need[k] || 0) + v;
        (who[k] ||= new Set()).add(entName(cid));
      }
    }
  }
  const me = ERAS.indexOf(S.player?.era);
  const byEra = {};
  for (const [g, v] of Object.entries(need)) (byEra[S.goodsEra.get(g)] ||= []).push([g, v]);
  const eras = Object.keys(byEra).sort((a, b) => ERAS.indexOf(b) - ERAS.indexOf(a));
  const day = (() => { try { return dailyOverview().tot; } catch { return {}; } })();
  const inv = (() => { try { return ratedInventory().list; } catch { return []; } })();
  const REL = { '-1': ['g_prev', 'předchozí věk'], 0: ['g_cur', 'váš věk'], 1: ['g_next', 'následující věk'] };
  let h = `<div class="cfg"><div>Zboží na odemčení dalších <select data-gbn>${[1, 3, 5, 10, 20].map((x) => `<option ${x === n ? 'selected' : ''}>${x}</option>`).join('')}</select> úrovní všech vašich VB</div>
    <div class="muted">Sčítá cenu odemčení (📦 zboží budovy) od první neodemčené úrovně každé VB. Zboží se počítá podle skutečného věku; produkce na den je z Přehledu produkce.</div></div>`;
  if (!eras.length) return h + `<p class="muted">${unknown ? 'Cena odemčení zatím není známá – přijde s metadaty hry (obnovte hru).' : 'Žádné zboží potřeba není (všechny VB jsou na nejvyšší úrovni nebo odemčení zboží nepotřebuje).'}</p>`;
  let totalMiss = 0;
  for (const era of eras) {
    const list = byEra[era].sort((a, b) => b[1] - a[1]);
    const miss = list.reduce((a, [g, v]) => a + Math.max(0, v - (S.resources[g] || 0)), 0);
    totalMiss += miss;
    const perDay = Math.round(day['ge:' + era] || 0);
    const rel = REL[ERAS.indexOf(era) - me];
    const best = rel ? inv.filter((b) => (b.v[rel[0]] || 0) > 0).sort((a, b) => b.v[rel[0]] / b.tiles - a.v[rel[0]] / a.tiles).slice(0, 3) : [];
    h += `<h4>${esc(ERA[era] || era)}${rel ? ` <span class="muted">(${rel[1]})</span>` : ''} – chybí <span class="${miss ? 'hi' : 'ok'}">${miss ? fmt(miss) : '✓'}</span>${perDay ? ` · produkce ${fmt(perDay)}/den${miss ? ` → ~${fmt(Math.ceil(miss / perDay))} dní` : ''}` : ''}</h4>
      <table><thead><tr><th>Zboží</th><th class="num">Potřeba</th><th class="num">Máte</th><th class="num">Chybí</th><th>Pro VB</th></tr></thead><tbody>${list.map(([g, v]) => {
        const have = S.resources[g] || 0, m = Math.max(0, v - have);
        return `<tr class="${gbGoodMark.has(g) ? 'sel' : m ? '' : 'muted'}" data-gbmark="${esc(g)}" style="cursor:pointer" title="Klik = označit řádek"><td>${goodIcon(g, 18)} ${esc(resLabel(g))}</td><td class="num">${fmt(v)}</td><td class="num">${fmt(have)}</td><td class="num">${m ? `<b class="hi">${fmt(m)}</b>` : '<span class="ok">✓</span>'}</td><td class="muted">${esc([...who[g]].join(', '))}</td></tr>`;
      }).join('')}</tbody></table>`;
    if (miss && rel) h += best.length ? `<p class="muted">🎁 Z inventáře nejvíc zboží tohoto věku na pole: ${best.map((b) => `<b>${findLink(esc(b.name), b.id)}</b> ${b.n > 1 ? `(${b.n}×) ` : ''}${fmt(Math.round(b.v[rel[0]]))}/den, ${dec((b.v[rel[0]] / b.tiles).toFixed(1))}/pole`).join(' · ')}</p>`
      : '<p class="muted">V inventáři není budova, která by vyráběla zboží tohoto věku.</p>';
    else if (miss) h += '<p class="muted">Zboží tohoto věku budovy z inventáře ve vašem věku nevyrobí – zbývá trh, cech nebo události.</p>';
  }
  if (unknown) h += `<p class="muted">Cena odemčení zatím není známá u úrovní: ${unknown}.</p>`;
  return h;
}
function viewGbLevels() {
  const gbs = [...S.entities.values()].filter((e) => e.type === 'greatbuilding' && (e.player_id == null || e.player_id === myId()))
    .sort((a, b) => entName(a.cityentity_id).localeCompare(entName(b.cityentity_id)));
  if (!gbs.length) return '<p class="muted">Načtěte hru (F5) – seznam vašich VB přichází při načtení.</p>';
  const modeBtns = `<div style="margin-bottom:4px"><button class="fbtn ${gbPlan.mode !== 'goods' ? 'on' : ''}" data-gbmode="one">Jedna budova</button><button class="fbtn ${gbPlan.mode === 'goods' ? 'on' : ''}" data-gbmode="goods">📦 Zboží všech VB</button></div>`;
  if (gbPlan.mode === 'goods') return modeBtns + viewGbGoods(gbs);
  return modeBtns + viewGbLevel1(gbs);
}
function viewGbLevel1(gbs) {
  let e = gbs.find((x) => x.id === gbPlan.id);
  if (!e) { e = gbs.slice().sort((a, b) => (b.level || 0) - (a.level || 0))[0]; gbPlan = { ...gbPlan, id: e.id, from: null, to: null }; }
  const cid = e.cityentity_id, lvl = e.level || 0, rework = !!gbM(cid)?.rework, maxL = gbMaxLevel(cid);
  const unlocked = Math.max(lvl, e.max_level ?? S.gbInfo.get(cid)?.max_level ?? 0);
  const from = Math.max(0, Math.min(gbPlan.from ?? lvl, maxL === Infinity ? 1e6 : maxL - 1));
  let to = Math.max(from + 1, gbPlan.to ?? Math.min(from + 20, maxL === Infinity ? from + 20 : maxL));
  if (maxL !== Infinity) to = Math.min(to, maxL);
  to = Math.min(to, from + 400); // rozumná délka tabulky
  const inv = e.state?.invested_forge_points || 0, need = e.state?.forge_points_for_level_up;
  // u starých světů kalibrace na skutečnou cenu rozestavěné úrovně
  const base = gbLevelCost(cid, lvl), k = !rework && need && base ? need / base : 1;
  const fpDay = (() => { try { return dailyOverview().tot.strategy_points || 0; } catch { return 0; } })();
  const stock = (S.resources.strategy_points || 0) + (S.packageFP || 0);
  const rows = [], sums = {};
  let cum = 0, maxPlaces = 5, unknown = 0, stop = null;
  for (let L = from; L < to; L++) {
    const raw = L === lvl && need != null ? need : (() => { const b = gbLevelCost(cid, L); return b == null ? null : Math.round(b * k); })();
    if (raw == null) { stop = L; break; }
    const gold = rework ? gbIsGold(cid, L) : isGoldLevel(e, []);
    const rw = gbRewards(cid, L, raw);
    const places = rw ? rw.map((b) => gbNahoz(b, gold)) : null;
    if (places) maxPlaces = Math.max(maxPlaces, places.length);
    const own = places ? Math.max(0, raw - places.reduce((a, b) => a + b, 0)) : raw;
    // rozestavěná úroveň: nejvýš to, co v budově ještě zbývá
    const left = L === lvl && need != null ? Math.min(own, Math.max(0, need - inv)) : own;
    cum += left;
    const miss = Math.max(0, cum - stock);
    // odemčení: úroveň L+1, pokud ještě není odemčená
    const done = L < unlocked, uc = done || !rework ? {} : gbUnlockCosts(cid, L + 1);
    if (!done && rework && !uc) unknown++;
    for (const [id, v] of Object.entries(uc || {})) sums[id] = (sums[id] || 0) + v;
    rows.push({ L, raw, gold, places, own, left, cum, miss, done, uc });
  }
  const pc = maxPlaces;
  const ucCell = (r) => {
    if (r.done) return '<span class="ok">✓</span>';
    if (!rework) return '';
    if (!r.uc) return '<span class="muted">?</span>';
    const g = Object.entries(r.uc).filter(([k2]) => S.goodsEra.has(k2) || k2 === 'goods');
    const tip = Object.entries(r.uc).sort((a, b) => UNLOCK_ORDER(a[0]) - UNLOCK_ORDER(b[0])).map(([k2, v]) => `${k2.startsWith('blueprint_') ? (k2 === 'blueprint_gold' ? 'plánky zlaté (sady)' : 'plánky měděné (sady)') : UNLOCK_NAMES[k2] || resLabel(k2)}: ${fmt(v)}`).join('<br>');
    return `<span data-tip="${esc(tip)}">` + Object.entries(r.uc).sort((a, b) => UNLOCK_ORDER(a[0]) - UNLOCK_ORDER(b[0]))
      .filter(([k2]) => !S.goodsEra.has(k2) && k2 !== 'goods')
      .map(([k2, v]) => (k2.startsWith('blueprint_') ? `📜${k2 === 'blueprint_gold' ? '🥇' : ''}${fmt(v)}` : `${(UNLOCK_NAMES[k2] || k2).split(' ')[0]}${fmtShort(v)}`))
      .concat(g.length ? [`📦${fmt(g[0][1])}×${g.length}`] : []).join(' ') + '</span>';
  };
  const sumKeys = Object.keys(sums).sort((a, b) => UNLOCK_ORDER(a) - UNLOCK_ORDER(b));
  const summary = rework && sumKeys.length ? `<table class="ulk"><thead><tr><th>${from} → ${rows.length ? rows[rows.length - 1].L + 1 : to}</th>${sumKeys.map((k2) => `<th class="num">${unlockLabel(k2)}</th>`).join('')}</tr></thead><tbody>
    <tr><td>Potřeba</td>${sumKeys.map((k2) => `<td class="num">${fmt(sums[k2])}</td>`).join('')}</tr>
    <tr><td>Máte</td>${sumKeys.map((k2) => { const v = gbStock(cid, k2); return `<td class="num">${v == null ? '<span class="muted" title="Otevřete ve hře inventář VB (plánky)">?</span>' : fmt(v)}</td>`; }).join('')}</tr>
    <tr><td>Chybí</td>${sumKeys.map((k2) => { const v = gbStock(cid, k2); return `<td class="num">${v == null ? '' : sums[k2] > v ? `<b class="hi">${fmt(sums[k2] - v)}</b>` : '<span class="ok">✓</span>'}</td>`; }).join('')}</tr></tbody></table>` : '';
  return `<div class="cfg"><div><select data-gbplan>${gbs.map((x) => `<option value="${x.id}" ${x.id === e.id ? 'selected' : ''}>${esc(entName(x.cityentity_id))} (${x.level})</option>`).join('')}</select>
      od úrovně <input type="number" min="0" value="${from}" data-gbfrom style="width:60px"> do <input type="number" min="${from + 1}" value="${to}" data-gbtarget style="width:60px">
      koeficient ${factorPicker(rework && gbIsGold(cid, from))}</div>
    <div class="muted">FP k dispozici ${fmt(stock)} (lišta + balíčky) · produkce ${fmt(Math.round(fpDay))} FP/den · odemčeno do úr. ${fmt(unlocked)}${maxL !== Infinity ? ` · nejvyšší úroveň ${maxL}` : ''}${rework ? '' : ' · starý svět: odměny míst budoucích úrovní nejsou známé'}</div></div>
    ${summary}
    ${rows.length ? `<table class="lvl"><thead><tr><th>Úroveň</th><th class="num">Cena</th>${rework ? Array.from({ length: pc }, (_, i) => `<th class="num">P${i + 1}</th>`).join('') : ''}<th class="num" title="Cena úrovně minus náhozy všech míst (u rozestavěné úrovně jen to, co ještě zbývá)">Vlastní podíl</th>
      <th class="num" title="Součet vlastních podílů od první úrovně tabulky">Celkem</th><th class="num" title="Kolik dní při denní produkci FP (s FP, které máte)">Dní</th>${rework ? '<th>Odemčení</th>' : ''}</tr></thead><tbody>${rows.map((r) =>
      `<tr class="${r.L === lvl ? 'me' : ''}"><td><b>${r.L} → ${r.L + 1}</b>${r.gold ? ' <span title="Zlatý stupeň">🥇</span>' : ''}</td><td class="num">${fmt(r.raw)}</td>
        ${rework ? Array.from({ length: pc }, (_, i) => `<td class="num">${r.places?.[i] != null ? fmt(r.places[i]) : ''}</td>`).join('') : ''}
        <td class="num"><b>${fmt(r.left)}</b></td><td class="num">${fmt(r.cum)}</td>
        <td class="num">${r.miss ? (fpDay > 0 ? `~${fmt(Math.ceil(r.miss / fpDay))}` : '–') : '<span class="ok">✓</span>'}</td>
        ${rework ? `<td>${ucCell(r)}</td>` : ''}</tr>`).join('')}</tbody></table>` : ''}
    ${stop != null && stop < to ? `<p class="muted">Od úrovně ${stop} cena není známá${rework ? '' : ' – přijde s metadaty hry (obnovte hru)'}.</p>` : ''}
    ${unknown ? `<p class="muted">Cena odemčení zatím není známá (úrovní: ${unknown}) – ukáže se, až ve hře otevřete odemčení další úrovně.</p>` : ''}
    <p class="muted">P1–P${pc} = nához na místo (odměna × koeficient, jako kalkulačka náhozů). Vlastní podíl = cena úrovně minus náhozy; u rozestavěné úrovně jen to, co ještě zbývá. „Odemčení“ = cena odemčení úrovně (📜 sady plánků, 📜🥇 zlaté, 🪙 mince, 🔨 zásoby, 🏅 medaile, 📦 každé zboží budovy × počet druhů; podrobně po najetí myší); ✓ = odemčeno.${rework ? ' Křivka cen a odemčení z FoE Helperu; ceny, které ukáže hra v dialogu odemčení, mají přednost.' : ''}</p>`;
}
function viewTaverns() {
  if (!S.taverns.length) return '<p class="muted">Zatím žádná data o hospodách.</p>';
  // Stav bez "state" = volná židle; isSitting = už tam sedíte.
  const LABEL = { undefined: 'volno', isSitting: 'sedíte tam', noChair: 'plno', alreadyVisited: 'navštíveno' };
  const counts = {};
  for (const t of S.taverns) { const k = LABEL[t.state] || t.state; counts[k] = (counts[k] || 0) + 1; }
  const now = nowServer();
  const name = (id) => S.players.get(id)?.name || `#${id}`;
  const free = S.taverns.filter((t) => !['alreadyVisited', 'noChair', 'isSitting'].includes(t.state)
    || (t.state === 'alreadyVisited' && t.nextVisitTime && t.nextVisitTime <= now));
  const soon = S.taverns.filter((t) => t.state === 'alreadyVisited' && t.nextVisitTime > now)
    .sort((a, b) => a.nextVisitTime - b.nextVisitTime).slice(0, 15);
  const mine = S.myTavern ? `<p>Vaše hospoda: <b>${S.myTavern.sitting}/${S.myTavern.unlocked}</b>${S.myTavern.sitting >= S.myTavern.unlocked ? ' <span class="hi">plná</span>' : ''}</p>` : '';
  return `${mine}<p>${Object.entries(counts).map(([k, v]) => `<span class="chip">${esc(k)}: ${v}</span>`).join(' ')}</p>
    <h4>Lze si přisednout (${free.length})</h4>
    ${free.length ? `<ul>${free.map((t) => `<li>${esc(name(t.ownerId))} <span class="muted">${t.state === 'alreadyVisited' ? 'znovu dostupná, pokud je volno' : `${t.sittingPlayerCount ?? '?'}/${t.unlockedChairCount ?? '?'}`}</span></li>`).join('')}</ul>` : '<p class="muted">nikde</p>'}
    <h4>Nejbližší znovu dostupné</h4>
    <ul>${soon.map((t) => `<li>${esc(name(t.ownerId))} <span class="muted">za ${dur(t.nextVisitTime - now)}</span></li>`).join('')}</ul>`;
}

// ===================== Mapa města / osady =====================
let mapGrid = 'main';
// Model mapy se počítá znovu jen při změně rozmístění (rozbor cest a volného místa je náročnější).
let mapCache = null;
function mapModel(gridId) {
  const g = S.grids[gridId];
  const list = gridId === 'main' ? [...S.entities.values()].filter((e) => (e.player_id == null || e.player_id === myId()))
    : (S.gridMap?.[gridId] ? [...S.gridMap[gridId].entities.values()] : []);
  if (!g || !list.length) return null;
  let h = list.length * 7 + S.ent.size;
  for (const e of list) h = (h * 31 + (e.x || 0) * 977 + (e.y || 0) * 131 + e.cityentity_id.length) % 1e9;
  const key = `${gridId}|${h}|${g.unlocked.length}`;
  if (mapCache?.key === key) return mapCache.M;
  const M = mapModelRaw(g, list);
  mapCache = { key, M };
  return M;
}
function mapModelRaw(g, list, plan) {
  const tiles = new Set();
  for (const a of g.unlocked) for (let x = 0; x < a.width; x++) for (let y = 0; y < a.length; y++) tiles.add(`${(a.x || 0) + x},${(a.y || 0) + y}`);
  const occ = new Map(); // "x,y" -> entity
  const items = [];
  let missing = 0;
  for (const e of list) {
    const m = S.ent.get(e.cityentity_id);
    if (!m) { missing++; continue; }
    const x0 = e.x || 0, y0 = e.y || 0;
    const isRoad = m.type === 'street' || /^S_/.test(e.cityentity_id);
    const isImp = m.type === 'impediment' || /^I_/.test(e.cityentity_id);
    const it = { e, m, x0, y0, isRoad, isImp, name: S.names.get(e.cityentity_id) || e.cityentity_id };
    items.push(it);
    for (let x = 0; x < m.w; x++) for (let y = 0; y < m.l; y++) occ.set(`${x0 + x},${y0 + y}`, it);
  }
  // cesty, které nevedou k žádné budově s potřebou cesty (slepé konce) – opakovaně odstraňujeme listy
  const road = new Set([...occ].filter(([, it]) => it.isRoad).map(([k]) => k));
  const nb = (k) => { const [x, y] = k.split(',').map(Number); return [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`]; };
  const needsRoadAt = (k) => nb(k).some((n) => { const it = occ.get(n); return it && !it.isRoad && !it.isImp && (it.m.road > 0 || it.m.type === 'main_building'); });
  const alive = new Set(road);
  let changed = true;
  while (changed) {
    changed = false;
    for (const k of [...alive]) {
      if (needsRoadAt(k)) continue;
      if (nb(k).filter((n) => alive.has(n)).length <= 1) { alive.delete(k); changed = true; }
    }
  }
  const deadRoads = [...road].filter((k) => !alive.has(k));
  const free = [...tiles].filter((k) => !occ.has(k)).length;
  const touchesRoad = (it) => {
    for (let x = -1; x <= it.m.w; x++) for (let y = -1; y <= it.m.l; y++) {
      if ((x === -1 || x === it.m.w) === (y === -1 || y === it.m.l)) continue; // jen hrany, ne rohy ani vnitřek
      if (road.has(`${it.x0 + x},${it.y0 + y}`)) return true;
    }
    return false;
  };
  const noRoadAtRoad = items.filter((it) => !it.isRoad && !it.isImp && it.m.road === 0 && it.m.type !== 'main_building' && touchesRoad(it));
  const removable = removableRoads(items, road, occ, nb);
  // v plánu se připojení počítá z modelu (hra o přesunutých budovách nic neví)
  const notConnected = plan ? removable.unconn : items.filter((it) => !it.isRoad && it.m.road > 0 && !it.e.connected);
  const xs = [...tiles].map((k) => +k.split(',')[0]), ys = [...tiles].map((k) => +k.split(',')[1]);
  return { tiles, items, occ, road, deadRoads, free, noRoadAtRoad, notConnected, missing, removable,
    minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}
// Cesty, které jde odebrat, aniž by se odpojila některá budova, která je teď připojená k radnici.
// Po kusech cest (dvouproudá 2×2 je jeden kus) od konců se zkusí každý odebrat; zůstane-li vše připojené, odebere se natrvalo –
// výsledek je sada, kterou jde odebrat celou najednou. Budovy s dvouproudou cestou potřebují spojení po dvouproudých cestách.
function removableRoads(items, road, occ, nb) {
  const th = items.find((it) => it.m.type === 'main_building');
  const roads = items.filter((it) => it.isRoad);
  if (!th || !roads.length) { const o = []; o.unconn = []; o.adj = new Map(); o.reach = [new Set(), new Set()]; return o; }
  const tilesOf = (it) => { const o = []; for (let x = 0; x < it.m.w; x++) for (let y = 0; y < it.m.l; y++) o.push(`${it.x0 + x},${it.y0 + y}`); return o; };
  const edge = (it) => { const o = []; for (let x = -1; x <= it.m.w; x++) for (let y = -1; y <= it.m.l; y++) { if ((x === -1 || x === it.m.w) === (y === -1 || y === it.m.l)) continue; o.push(`${it.x0 + x},${it.y0 + y}`); } return o; };
  const thEdge = edge(th);
  const gone = new Set();
  const lvlAt = (k) => { const it = occ.get(k); return it && it.isRoad && !gone.has(it) ? it.m.road || 1 : 0; };
  const reach = (L) => { const seen = new Set(), q = thEdge.filter((k) => lvlAt(k) >= L); for (const k of q) seen.add(k);
    while (q.length) { const k = q.pop(); for (const n of nb(k)) if (!seen.has(n) && lvlAt(n) >= L) { seen.add(n); q.push(n); } } return seen; };
  const needers = items.filter((it) => !it.isRoad && !it.isImp && it.m.road > 0 && it.m.type !== 'main_building').map((it) => ({ it, ed: edge(it), L: Math.min(2, it.e._lvl ?? it.m.road) })).filter((n) => n.L > 0);
  const conn = (r1, r2, n) => n.ed.some((k) => (n.L > 1 ? r2 : r1).has(k));
  const b1 = reach(1), b2 = reach(2);
  // Opatrně: budova, kterou hra hlásí jako připojenou, ale model ji při její úrovni cesty nespojí (dvouproudé cesty), se hlídá aspoň
  // jako jednoproudá; když ani to ne, cesty kolem ní se neodebírají.
  const keep = new Set();
  const adj = new Map(); // entita -> úroveň, se kterou model budovu opravdu spojí (pro plánovač)
  for (const n of needers) if (!conn(b1, b2, n) && n.it.e.connected) { if (n.ed.some((k) => b1.has(k))) { n.L = 1; adj.set(n.it.e, 1); } else { adj.set(n.it.e, 0); for (const k of n.ed) { const r = occ.get(k); if (r?.isRoad) keep.add(r); } } }
  const need = needers.filter((n) => conn(b1, b2, n));
  const ok = () => { const r1 = reach(1), r2 = reach(2); return need.every((n) => conn(r1, r2, n)); };
  const deg = (it) => tilesOf(it).reduce((a, k) => a + nb(k).filter((n) => lvlAt(n) && occ.get(n) !== it).length, 0);
  const out = [];
  for (const it of roads.sort((a, b) => deg(a) - deg(b))) {
    if (keep.has(it)) continue;
    gone.add(it);
    if (!tilesOf(it).some((k) => b1.has(k)) || ok()) out.push(...tilesOf(it)); else gone.delete(it);
  }
  out.adj = adj; out.reach = [b1, b2];
  out.unconn = needers.filter((n) => !conn(b1, b2, n)).map((n) => n.it);
  return out;
}
// Volné místo: kolik budov dané velikosti se vejde (hladově, bez překryvu, bez ohledu na cestu) a kam.
function freeFits(M, w, l) {
  const ck = `${w}×${l}`;
  if ((M._fits ||= {})[ck]) return M._fits[ck];
  const used = new Set(M.occ.keys()), spots = [];
  const ys = [], xs = [];
  for (let y = M.minY; y <= M.maxY; y++) ys.push(y);
  for (let x = M.minX; x <= M.maxX; x++) xs.push(x);
  const fits = (x0, y0, W, L) => { for (let x = 0; x < W; x++) for (let y = 0; y < L; y++) { const k = `${x0 + x},${y0 + y}`; if (!M.tiles.has(k) || used.has(k)) return false; } return true; };
  for (const y of ys) for (const x of xs) for (const [W, L] of w === l ? [[w, l]] : [[w, l], [l, w]]) {
    if (!fits(x, y, W, L)) continue;
    spots.push({ x, y, w: W, l: L });
    for (let a = 0; a < W; a++) for (let b = 0; b < L; b++) used.add(`${x + a},${y + b}`);
    break;
  }
  return (M._fits[ck] = spots);
}
// Největší volný obdélník (plocha) – histogram po řádcích.
function largestFree(M) {
  const W = M.maxX - M.minX + 1, hgt = new Array(W).fill(0);
  let best = { a: 0 };
  for (let y = M.minY; y <= M.maxY; y++) {
    for (let i = 0; i < W; i++) { const k = `${M.minX + i},${y}`; hgt[i] = M.tiles.has(k) && !M.occ.has(k) ? hgt[i] + 1 : 0; }
    const st = [];
    for (let i = 0; i <= W; i++) {
      const h = i < W ? hgt[i] : 0;
      while (st.length && hgt[st[st.length - 1]] >= h) {
        const top = st.pop(), hh = hgt[top], left = st.length ? st[st.length - 1] + 1 : 0, ww = i - left;
        if (hh * ww > best.a) best = { a: hh * ww, w: ww, l: hh, x: M.minX + left, y: y - hh + 1 };
      }
      st.push(i);
    }
  }
  return best.a ? best : null;
}
// ---------- Tipy na prohození: budova bez potřeby cesty stojí u cesty, stejně velká budova s potřebou cesty stojí jinde ----------
// Cesty se prohozením nemění, takže připojení na novém místě stačí ověřit proti dosahu cest od radnice. Úspora = o kolik polí cesty
// víc jde po prohození odebrat (stejný výpočet jako oranžové cesty). Zkouší se jen budovy, kterým patří aspoň jedno pole cesty.
const tileNb = (k) => { const [x, y] = k.split(',').map(Number); return [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`]; };
function tileEdge(x0, y0, w, l) { const o = []; for (let x = -1; x <= w; x++) for (let y = -1; y <= l; y++) { if ((x === -1 || x === w) === (y === -1 || y === l)) continue; o.push(`${x0 + x},${y0 + y}`); } return o; }
function swapTips(M) {
  if (M._swaps) return M._swaps;
  const [b1, b2] = M.removable.reach || [new Set(), new Set()], adj = M.removable.adj || new Map();
  const isNeeder = (it) => it && !it.isRoad && !it.isImp && (it.m.road > 0 || it.m.type === 'main_building');
  const needers = M.items.filter((it) => isNeeder(it) && it.m.type !== 'main_building' && !M.notConnected.includes(it) && !M.removable.unconn.includes(it));
  const rem = new Set(M.removable);
  // pole cesty, u kterého stojí jen jedna budova s potřebou cesty
  const users = new Map();
  for (const it of M.items) if (isNeeder(it)) for (const k of tileEdge(it.x0, it.y0, it.m.w, it.m.l)) if (M.road.has(k)) users.set(k, (users.get(k) || 0) + 1);
  const owns = (it) => tileEdge(it.x0, it.y0, it.m.w, it.m.l).some((k) => M.road.has(k) && !rem.has(k) && users.get(k) === 1);
  const out = [], t0 = performance.now();
  for (const b of needers) {
    if (!owns(b)) continue;
    const L = Math.min(2, adj.has(b.e) ? adj.get(b.e) : (b.e._lvl ?? b.m.road));
    if (!L) continue;
    for (const a of M.noRoadAtRoad) {
      if (a.m.w !== b.m.w || a.m.l !== b.m.l) continue;
      if (!tileEdge(a.x0, a.y0, a.m.w, a.m.l).some((k) => (L > 1 ? b2 : b1).has(k))) continue; // na novém místě by nebyla připojená
      if (performance.now() - t0 > 1500) break;
      const occ = new Map(M.occ), a2 = { ...a, x0: b.x0, y0: b.y0 }, bb = { ...b, x0: a.x0, y0: a.y0, e: { ...b.e, connected: false, _lvl: L } };
      for (let x = 0; x < a.m.w; x++) for (let y = 0; y < a.m.l; y++) { occ.set(`${b.x0 + x},${b.y0 + y}`, a2); occ.set(`${a.x0 + x},${a.y0 + y}`, bb); }
      const r = removableRoads(M.items.map((it) => (it === a ? a2 : it === b ? bb : it)), M.road, occ, tileNb);
      if (r.unconn.includes(bb) || r.unconn.length > M.removable.unconn.length) continue;
      const gain = r.length - M.removable.length;
      if (gain > 0) out.push({ a, b, gain });
    }
  }
  out.sort((x, y) => y.gain - x.gain || x.a.name.localeCompare(y.a.name));
  // každá budova jen v jednom tipu (nejlepším)
  const used = new Set(), res = [];
  for (const t of out) { if (used.has(t.a) || used.has(t.b)) continue; used.add(t.a); used.add(t.b); res.push(t); }
  return (M._swaps = res);
}
let mapTip = null; // zvýrazněný tip (index)
// Společná obsluha tlačítek tipů a plánu (panel i okno mapy). Vrací true, když klik obsloužila.
function mapClick(b) {
  const M = curModel();
  if (b.dataset.mtip != null) {
    const i = +b.dataset.mtip, t = M && swapTips(M)[i];
    if (!t) return true;
    if (mapTip !== i) { mapTip = i; render(); renderMapWin(); return true; }
    // druhý klik: vyzkoušet v plánu
    if (planOn()) planSwap(t.a.e, t.b.e);
    else { const ia = M.items.indexOf(t.a), ib = M.items.indexOf(t.b); if (!planStart()) return true; planSwap(mapPlan.list[ia], mapPlan.list[ib]); mapPlan.hist = []; }
    if (!mapWin) openMapWin(); else renderMapWin();
    render(); return true;
  }
  if (b.dataset.mitip != null) {
    const i = +b.dataset.mitip, t = M && invSwapTips(M)[i];
    if (!t) return true;
    if (mapInvTip !== i) { mapInvTip = i; mapTip = null; render(); renderMapWin(); return true; }
    let e = t.it.e;
    if (!planOn()) { const ix = M.items.indexOf(t.it); if (!planStart()) return true; e = mapPlan.list[ix]; mapPlan.hist = []; }
    const invId = [...S.inv.entries()].find(([, v]) => v.item?.cityEntityId === t.b.id && v.stock > 0)?.[0];
    const P = planModel(), it = P.items.find((x) => x.e === e);
    if (it) { planPark(it); const ne = planInvEntity(t.b.id, invId); mapPlan.parked.push(ne); planPlace(planModel(), ne, it.x0, it.y0); }
    mapInvTip = null;
    if (!mapWin) openMapWin(); else renderMapWin();
    render(); return true;
  }
  if (b.dataset.pact === 'start' || b.dataset.pload != null) { if (planStart(b.dataset.pload)) { if (!mapWin) openMapWin(); else renderMapWin(); render(); } return true; }
  if (b.dataset.pdel != null) { const n = b.dataset.pdel; plansWrite(mapGrid, (o) => { delete o[n]; }); if (planOn() && mapPlan.name === n) mapPlan.name = PLAN_AUTO; renderMapWin(); render(); return true; }
  if (!planOn()) return false;
  if (b.dataset.ptool) { mapPlan.tool = b.dataset.ptool; mapPlan.pick = null; }
  else if (b.dataset.ppick != null) { const e = mapPlan.parked[+b.dataset.ppick]; mapPlan.pick = mapPlan.pick === e ? null : e; }
  else if (b.dataset.pshow) mapPlan.show[b.dataset.pshow] = !mapPlan.show[b.dataset.pshow];
  else if (b.dataset.pstep != null) mapPlan.step = mapPlan.step === +b.dataset.pstep ? null : +b.dataset.pstep;
  else if (b.dataset.pinv != null) { const inv = S.inv.get(b.dataset.pinv) ? b.dataset.pinv : +b.dataset.pinv, it = S.inv.get(inv); const cid = it?.item?.cityEntityId;
    if (cid) { const e = planInvEntity(cid, inv); planSnap(); mapPlan.parked.push(e); planChanged(); mapPlan.pick = e; mapPlan.tool = 'move'; } }
  else if (b.dataset.pact === 'save') { const n = (b.getRootNode().querySelector('#planname')?.value || '').trim().slice(0, 40); if (!n || n === PLAN_AUTO) return true; planSave(n); mapPlan.name = n; }
  else if (b.dataset.pact === 'undo') planUndo();
  else if (b.dataset.pact === 'droprem') planDropRemovable(M);
  else if (b.dataset.pact === 'reset') { const n = mapPlan.name; planStart(); mapPlan.name = n; planChanged(); }
  else if (b.dataset.pact === 'end') mapPlan = null;
  else return false;
  renderMapWin(); render(); return true;
}

// ---------- Plánovač: kopie mapy, ve které jde tahat budovy, přidávat a mazat cesty; ve hře se nic nemění ----------
let mapPlan = null;
const planOn = () => !!mapPlan && mapPlan.grid === mapGrid;
// Plán se dá uložit (localStorage tohoto světa) – rozpracovaný se ukládá sám po každé změně, další varianty pod jménem.
const PLANS_KEY = 'foeReaderPlans', PLAN_AUTO = 'Rozpracovaný';
function plansAll() { try { return JSON.parse(localStorage.getItem(PLANS_KEY) || '{}') || {}; } catch { return {}; } }
function plansOf(grid) { return plansAll()[grid] || {}; }
function plansWrite(grid, f) { const all = plansAll(); all[grid] = all[grid] || {}; f(all[grid]); if (!Object.keys(all[grid]).length) delete all[grid]; try { localStorage.setItem(PLANS_KEY, JSON.stringify(all)); } catch { /* plno */ } }
const planPack = (e) => ({ id: e.id, cityentity_id: e.cityentity_id, x: e.x || 0, y: e.y || 0, _lvl: e._lvl, _inv: e._inv });
// Budova z inventáře: postaví se ve věku hráče (jako v Ratingu).
function planInvEntity(cid, invId) { const sz = S.ent.get(cid); return { cityentity_id: cid, x: 0, y: 0, connected: false, _inv: invId ?? true, type: sz?.type, level: ERAS.indexOf(S.player?.era), state: {} }; }
// Nový plán ze stavu hry, nebo načtený uložený (sloučený s aktuálním stavem hry: prodané budovy vypadnou, nové přibudou na svém místě).
function planStart(name) {
  const M0 = mapModel(mapGrid);
  if (!M0) return false;
  const adj = M0.removable.adj || new Map();
  const fromGame = (e, x, y) => ({ ...e, x, y, connected: false, _lvl: adj.has(e) ? adj.get(e) : undefined });
  let list = M0.items.map((it) => fromGame(it.e, it.e.x || 0, it.e.y || 0)), parked = [];
  const saved = name ? plansOf(mapGrid)[name] : null;
  if (saved) {
    const game = new Map(M0.items.filter((it) => it.e.id != null).map((it) => [it.e.id, it.e]));
    const seen = new Set(), mk = (c) => { if (c.id != null) { const g = game.get(c.id); if (!g) return null; seen.add(c.id); return fromGame(g, c.x, c.y); } return c._inv ? { ...planInvEntity(c.cityentity_id, c._inv), x: c.x, y: c.y } : { cityentity_id: c.cityentity_id, x: c.x, y: c.y, connected: false }; };
    list = saved.list.map(mk).filter(Boolean); parked = (saved.parked || []).map(mk).filter(Boolean);
    const extra = M0.items.filter((it) => it.e.id != null && !seen.has(it.e.id)).map((it) => fromGame(it.e, it.e.x || 0, it.e.y || 0));
    list.push(...extra); // nové budovy ze hry: na svém místě, a když tam v plánu něco stojí, do skladu
  }
  // kusy cest, které se v městě už používají (1×1 jednoproudá, nejmenší dvouproudá)
  const rs = M0.items.filter((it) => it.isRoad);
  const pickRoad = (f) => rs.filter(f).sort((a, b) => a.m.w * a.m.l - b.m.w * b.m.l)[0]?.e.cityentity_id
    || [...S.ent].filter(([id, m]) => m.type === 'street' && f({ m, e: { cityentity_id: id } })).sort((a, b) => a[1].w * a[1].l - b[1].w * b[1].l)[0]?.[0];
  mapPlan = { grid: mapGrid, g: S.grids[mapGrid], list, parked, hist: [], tool: 'move', pick: null, rev: 1, name: name || PLAN_AUTO, step: null, show: {},
    r1: pickRoad((it) => (it.m.road || 1) === 1 && it.m.w === 1 && it.m.l === 1), r2: pickRoad((it) => (it.m.road || 1) >= 2),
    base: { roads: M0.road.size, free: M0.free, lf: largestFree(M0), unconn: M0.removable.unconn.length, v: planValue(M0.items.map((it) => it.e)) } };
  if (saved) planFixOverlaps();
  return true;
}
// Po sloučení s hrou se může něco překrývat – pozdější (nové ze hry) jde do skladu.
function planFixOverlaps() {
  const used = new Set(), keep = [];
  for (const e of mapPlan.list) {
    const m = S.ent.get(e.cityentity_id), ks = [];
    if (m) for (let a = 0; a < m.w; a++) for (let b = 0; b < m.l; b++) ks.push(`${(e.x || 0) + a},${(e.y || 0) + b}`);
    if (ks.some((k) => used.has(k))) { if (!/^S_/.test(e.cityentity_id) && m?.type !== 'street') mapPlan.parked.push(e); continue; }
    ks.forEach((k) => used.add(k)); keep.push(e);
  }
  mapPlan.list = keep;
}
// Hodnota podle Ratingu (skóre × pole, stejné váhy jako záložka Rating) a denní produkce po druzích.
function planValue(list) {
  if (typeof rateOne !== 'function') return null;
  const W = rateW().filter((t) => t.on && t.per > 0), bs = rateBs(), out = { val: 0, by: {}, n: 0 };
  for (const e of list) {
    const sz = S.ent.get(e.cityentity_id);
    if (!sz || sz.type === 'street' || sz.type === 'impediment' || rateSkip(e.type || sz.type)) continue;
    let r; try { r = rateOne(e, sz, W, bs); } catch { continue; }
    out.val += r.score * r.tiles; out.n++;
    for (const t of W) if (r.v[t.k]) out.by[t.k] = (out.by[t.k] || 0) + r.v[t.k];
  }
  return out;
}
function planVal() { if (mapPlan._V?.rev !== mapPlan.rev) mapPlan._V = { rev: mapPlan.rev, v: planValue(mapPlan.list) }; return mapPlan._V.v; }
function planSave(name) {
  const M = planModel(), v = planVal();
  plansWrite(mapPlan.grid, (o) => { o[name] = { t: Date.now(), list: mapPlan.list.map(planPack), parked: mapPlan.parked.map(planPack), st: { roads: M.road.size, free: M.free, val: v ? Math.round(v.val) : null, nc: M.notConnected.length } }; });
}
function planModel() {
  if (mapPlan._M?.rev !== mapPlan.rev) mapPlan._M = { rev: mapPlan.rev, M: mapModelRaw(mapPlan.g, mapPlan.list, true) };
  return mapPlan._M.M;
}
function curModel() { return planOn() ? planModel() : mapModel(mapGrid); }
function planSnap() {
  mapPlan.hist.push({ list: mapPlan.list.map((e) => ({ ...e })), parked: mapPlan.parked.map((e) => ({ ...e })) });
  if (mapPlan.hist.length > 80) mapPlan.hist.shift();
}
function planChanged() { mapPlan.rev++; mapTip = null; mapInvTip = null; mapPlan.step = null; try { planSave(PLAN_AUTO); } catch { /* bez uložení */ } }
function planUndo() { const h = mapPlan.hist.pop(); if (!h) return; mapPlan.list = h.list; mapPlan.parked = h.parked; mapPlan.pick = null; planChanged(); }
function planFits(M, e, x, y) {
  const m = S.ent.get(e.cityentity_id);
  if (!m) return false;
  for (let a = 0; a < m.w; a++) for (let b = 0; b < m.l; b++) { const k = `${x + a},${y + b}`; const o = M.occ.get(k); if (!M.tiles.has(k) || (o && o.e !== e)) return false; }
  return true;
}
function planMove(e, x, y) { if ((e.x || 0) === x && (e.y || 0) === y) return; planSnap(); e.x = x; e.y = y; planChanged(); }
// klik nástrojem cesty: na cestě ji smaže, na volném poli položí
function planRoad(M, x, y, two) {
  const it = M.occ.get(`${x},${y}`);
  if (it?.isRoad) { planSnap(); mapPlan.list = mapPlan.list.filter((e) => e !== it.e); planChanged(); return true; }
  const id = two ? mapPlan.r2 : mapPlan.r1;
  if (it || !id) return false;
  const e = { cityentity_id: id, x, y, connected: false };
  if (!planFits(M, e, x, y)) return false;
  planSnap(); mapPlan.list.push(e); planChanged(); return true;
}
function planPark(it) {
  if (!it || it.isImp || it.m.type === 'main_building') return;
  planSnap();
  mapPlan.list = mapPlan.list.filter((e) => e !== it.e);
  if (!it.isRoad) mapPlan.parked.push(it.e);
  if (mapPlan.pick === it.e) mapPlan.pick = null;
  planChanged();
}
function planPlace(M, e, x, y) {
  if (!planFits(M, e, x, y)) return false;
  planSnap(); mapPlan.parked = mapPlan.parked.filter((p) => p !== e); e.x = x; e.y = y; mapPlan.list.push(e); mapPlan.pick = null; planChanged(); return true;
}
function planDropRemovable(M) {
  const rem = new Set(M.removable);
  const drop = M.items.filter((it) => it.isRoad && tilesOfItem(it).every((k) => rem.has(k)));
  if (!drop.length) return;
  planSnap(); const ds = new Set(drop.map((it) => it.e)); mapPlan.list = mapPlan.list.filter((e) => !ds.has(e)); planChanged();
}
function planSwap(a, b) { planSnap(); const ax = a.x, ay = a.y; a.x = b.x; a.y = b.y; b.x = ax; b.y = ay; planChanged(); }
// ---------- Postup přestavby: co udělat ve hře, aby město odpovídalo plánu ----------
// Porovnává plán s živou mapou ze hry, takže co ve hře uděláte, z postupu samo zmizí. Pořadí je proveditelné: nejdřív
// zbytečné cesty a odebrané budovy, pak přesuny na místa, která už jsou volná (když se dvě budovy blokují, jedna jde dočasně
// jinam nebo do inventáře), nakonec nové cesty.
function planSteps() {
  const G = mapModel(mapPlan.grid), P = planModel();
  if (!G || !P) return [];
  const isB = (it) => !it.isRoad && !it.isImp;
  const gById = new Map(G.items.filter((it) => it.e.id != null).map((it) => [it.e.id, it]));
  const pIds = new Set(P.items.map((it) => it.e.id).filter((x) => x != null).concat(mapPlan.parked.map((e) => e.id).filter((x) => x != null)));
  const at = (it) => `${it.e.cityentity_id}@${it.x0},${it.y0}`;
  // nové věci v plánu (cesty, budovy z inventáře), které už ve hře stojí na svém místě
  const gFree = new Map();
  for (const it of G.items) if (!pIds.has(it.e.id)) { const k = at(it); (gFree.get(k) || gFree.set(k, []).get(k)).push(it); }
  const matched = new Set(), adds = [];
  for (const it of P.items) if (it.e.id == null) { const l = gFree.get(at(it)); if (l?.length) matched.add(l.pop()); else adds.push(it); }
  const box = (it, x = it.x0, y = it.y0) => ({ x, y, w: it.m.w, l: it.m.l });
  const steps = [];
  // stav během provádění: pole -> klíč objektu
  const occ = new Map(), fill = (key, b, on) => { for (let a = 0; a < b.w; a++) for (let c = 0; c < b.l; c++) { const k = `${b.x + a},${b.y + c}`; if (on) occ.set(k, key); else if (occ.get(k) === key) occ.delete(k); } };
  for (const it of G.items) fill(it, box(it), true);
  // 1) cesty, které v plánu nejsou nebo jsou jinde
  const pById = new Map(P.items.filter((it) => it.e.id != null).map((it) => [it.e.id, it]));
  const roadGone = G.items.filter((it) => it.isRoad && !matched.has(it) && (!pById.has(it.e.id) || pById.get(it.e.id).x0 !== it.x0 || pById.get(it.e.id).y0 !== it.y0));
  if (roadGone.length) { steps.push({ k: 'rdel', text: `✂️ Smazat cesty: ${roadGone.reduce((a, it) => a + it.m.w * it.m.l, 0)} polí`, tiles: roadGone.flatMap(tilesOfItem) }); roadGone.forEach((it) => fill(it, box(it), false)); }
  // 2) budovy, které v plánu nejsou (nebo jsou ve skladu plánu)
  for (const it of G.items) if (isB(it) && !matched.has(it) && !pById.has(it.e.id)) { steps.push({ k: 'del', text: `📦 Odebrat: ${it.name} (uložit do inventáře nebo prodat)`, from: box(it) }); fill(it, box(it), false); }
  // 3) přesuny a stavby z inventáře
  const pend = [];
  for (const it of P.items) if (isB(it) && it.e.id != null) { const g = gById.get(it.e.id); if (g && (g.x0 !== it.x0 || g.y0 !== it.y0)) pend.push({ it, g, to: box(it), from: box(g) }); }
  for (const it of adds) if (isB(it)) pend.push({ it, g: null, to: box(it), from: null });
  const freeFor = (o, b) => { for (let a = 0; a < b.w; a++) for (let c = 0; c < b.l; c++) { const k = `${b.x + a},${b.y + c}`; if (!G.tiles.has(k)) return false; const v = occ.get(k); if (v && v !== o) return false; } return true; };
  const reserved = () => { const r = new Set(); for (const p of pend) for (let a = 0; a < p.to.w; a++) for (let c = 0; c < p.to.l; c++) r.add(`${p.to.x + a},${p.to.y + c}`); return r; };
  let guard = 0;
  while (pend.length && guard++ < 2000) {
    const i = pend.findIndex((p) => freeFor(p.g || p, p.to));
    if (i >= 0) {
      const p = pend.splice(i, 1)[0];
      if (p.g) { fill(p.g, p.from, false); steps.push({ k: 'move', text: `➜ Přesunout: ${p.it.name}`, from: p.from, to: p.to }); }
      else steps.push({ k: 'add', text: `🏗️ ${p.stored ? 'Vrátit z inventáře na nové místo' : 'Postavit z inventáře'}: ${p.it.name}`, to: p.to });
      fill(p.g || p, p.to, true);
      continue;
    }
    // zablokováno: první přesouvanou budovu dočasně jinam (mimo cílová místa ostatních), jinak do inventáře
    const p = pend.find((q) => q.g) || pend[0];
    if (!p.g) { steps.push({ k: 'add', text: `🏗️ Postavit z inventáře: ${p.it.name} (místo zatím není volné)`, to: p.to }); pend.splice(pend.indexOf(p), 1); continue; }
    const res = reserved(); let spot = null;
    for (let y = G.minY; y <= G.maxY && !spot; y++) for (let x = G.minX; x <= G.maxX && !spot; x++) {
      const b = { x, y, w: p.from.w, l: p.from.l };
      if (!freeFor(null, b)) continue;
      let ok = true; for (let a = 0; a < b.w && ok; a++) for (let c = 0; c < b.l && ok; c++) if (res.has(`${x + a},${y + c}`)) ok = false;
      if (ok) spot = b;
    }
    fill(p.g, p.from, false);
    if (spot) { steps.push({ k: 'tmp', text: `⇢ Dočasně přesunout jinam: ${p.it.name} (místo vyznačené na mapě)`, from: p.from, to: spot }); fill(p.g, spot, true); p.from = spot; }
    else { steps.push({ k: 'tmp', text: `📦 Dočasně uložit do inventáře: ${p.it.name} (blokuje jiný přesun)`, from: p.from }); p.g = null; p.from = null; p.stored = true; }
  }
  // 4) nové cesty
  const roadNew = P.items.filter((it) => it.isRoad && (it.e.id == null ? adds.includes(it) : (() => { const g = gById.get(it.e.id); return !g || g.x0 !== it.x0 || g.y0 !== it.y0; })()));
  if (roadNew.length) steps.push({ k: 'radd', text: `➕ Postavit cesty: ${roadNew.reduce((a, it) => a + it.m.w * it.m.l, 0)} polí`, tiles: roadNew.flatMap(tilesOfItem) });
  return steps;
}
function stepsHtml() {
  const st = planSteps();
  if (!mapPlan.show.steps) return `<br><button class="fbtn" data-pshow="steps">📋 Postup přestavby (${st.length} ${st.length === 1 ? 'krok' : st.length >= 2 && st.length <= 4 ? 'kroky' : 'kroků'})</button>`;
  return `<br><button class="fbtn on" data-pshow="steps">📋 Postup přestavby</button> <span class="muted">klik na krok = ukázat na mapě (modře odkud, růžově kam); co uděláte ve hře, samo zmizí</span>
    ${st.length ? `<ol class="steps">${st.map((x, i) => `<li><a href="#" class="${mapPlan.step === i ? 'on' : ''}" data-pstep="${i}">${esc(x.text)}</a></li>`).join('')}</ol>` : '<p class="muted">Město ve hře už odpovídá plánu ✓</p>'}`;
}
const tilesOfItem = (it) => { const o = []; for (let x = 0; x < it.m.w; x++) for (let y = 0; y < it.m.l; y++) o.push(`${it.x0 + x},${it.y0 + y}`); return o; };
function planStats(M) {
  const b = mapPlan.base, lf = largestFree(M), d = (v, good) => v === 0 ? '±0' : `<b style="color:${(v < 0) === good ? '#2e7d32' : '#b0410f'}">${v > 0 ? '+' : ''}${fmt(v)}</b>`;
  const tool = (k, l, tt) => `<button class="fbtn ${mapPlan.tool === k ? 'on' : ''}" data-ptool="${k}" title="${tt}">${l}</button>`;
  const v = planVal(), bv = b.v;
  let rate = '';
  if (v && bv && (v.val || bv.val)) {
    const W = rateW().filter((t) => t.on && t.per > 0);
    const diffs = W.map((t) => [t, Math.round((v.by[t.k] || 0) - (bv.by[t.k] || 0))]).filter(([, x]) => x !== 0);
    rate = `<span class="chip" title="Součet skóre × pole všech budov podle vah ze záložky Rating – vyšší = výkonnější město">Rating ${fmt(Math.round(v.val))} (${d(Math.round(v.val - bv.val), false)})</span>
      ${diffs.length ? `<br><span class="muted">Produkce za den oproti hře:</span> ${diffs.map(([t, x]) => `<span class="chip" title="${esc(t.l)}">${esc(rateShort(t.k))} ${d(x, false)}</span>`).join('')}` : ''}`;
  }
  const saved = Object.entries(plansOf(mapPlan.grid)).filter(([n]) => n !== PLAN_AUTO);
  return `<b>✏️ Plán</b> <span class="muted">${esc(mapPlan.name === PLAN_AUTO ? '' : mapPlan.name + ' · ')}(jen kopie – ve hře se nic nemění)</span>
    ${tool('move', '✋ Přesun', 'Táhněte budovu nebo cestu na nové místo')}${tool('road', '➕ Cesta', 'Klik na volné pole přidá cestu, klik na cestu ji smaže')}${mapPlan.r2 ? tool('road2', '➕ Dvouproudá', 'Klik na volné místo přidá dvouproudou cestu (levý horní roh), klik na cestu ji smaže') : ''}${tool('park', '📦 Do skladu', 'Klik na budovu ji uloží stranou, klik na cestu ji smaže')}
    <button class="fbtn ${mapPlan.show.inv ? 'on' : ''}" data-pshow="inv" title="Budovy z inventáře ve hře – klik je dá do skladu plánu a pak je položíte do mapy">🎁 Z inventáře</button>
    <button class="fbtn" data-pact="droprem" title="Smazat všechny oranžové cesty najednou">✂️ Odebrat odebratelné (${fmt(M.removable.length)})</button>
    <button class="fbtn" data-pact="undo" ${mapPlan.hist.length ? '' : 'disabled'}>↶ Zpět</button><button class="fbtn" data-pact="reset">⟲ Od začátku</button><button class="fbtn" data-pact="end">Konec plánu</button>
    <br><span class="muted">Oproti hře:</span> <span class="chip">cesty ${fmt(M.road.size)} (${d(M.road.size - b.roads, true)})</span><span class="chip">volno ${fmt(M.free)} (${d(M.free - b.free, false)})</span>
    <span class="chip">největší volné ${lf ? `${lf.w}×${lf.l}` : '–'} (bylo ${b.lf ? `${b.lf.w}×${b.lf.l}` : '–'})</span>
    ${M.notConnected.length ? `<span class="chip hi" title="Budovy, které v plánu nemají cestu k radnici (červený okraj)">nepřipojeno ${M.notConnected.length}</span>` : '<span class="chip" style="color:#2e7d32">vše připojeno ✓</span>'}
    ${rate}
    ${mapPlan.show.inv ? planInvHtml() : ''}
    ${mapPlan.parked.length ? `<br><span class="muted">Ve skladu (klik a pak klik do mapy = položit):</span> ${mapPlan.parked.map((e, i) => { const m = S.ent.get(e.cityentity_id);
      return `<button class="fbtn ${mapPlan.pick === e ? 'on' : ''}" data-ppick="${i}">${e._inv ? '🎁 ' : ''}${esc(S.names.get(e.cityentity_id) || e.cityentity_id)} ${m ? `${m.w}×${m.l}` : ''}</button>`; }).join('')}` : ''}
    <br><span class="muted">Uložit plán:</span> <input id="planname" class="pname" placeholder="název varianty" value="${esc(mapPlan.name === PLAN_AUTO ? '' : mapPlan.name)}"> <button class="fbtn" data-pact="save">💾 Uložit</button>
    ${saved.length ? `<span class="muted">Varianty:</span> ${saved.map(([n, x]) => planVariantBtn(n, x)).join('')}` : ''}
    ${stepsHtml()}`;
}
function planVariantBtn(n, x) {
  const st = x.st || {};
  return `<span class="pvar"><button class="fbtn ${planOn() && mapPlan.name === n ? 'on' : ''}" data-pload="${esc(n)}" title="${esc(`cesty ${st.roads ?? '?'} · volno ${st.free ?? '?'}${st.val != null ? ` · Rating ${st.val}` : ''}${st.nc ? ` · nepřipojeno ${st.nc}` : ''} · ${new Date(x.t).toLocaleString(LOC())}`)}">📂 ${esc(n)} <span class="muted">${st.roads ?? '?'} cest · ${st.free ?? '?'} volno${st.val != null ? ` · R ${fmt(st.val)}` : ''}</span></button><button class="fbtn" data-pdel="${esc(n)}" title="Smazat variantu">✕</button></span>`;
}
// Budovy z inventáře ve hře (kolik ještě zbývá po těch, které už v plánu jsou), seřazené podle skóre Ratingu.
function planInvHtml() {
  const used = new Map();
  for (const e of [...mapPlan.list, ...mapPlan.parked]) if (e._inv) used.set(e._inv, (used.get(e._inv) || 0) + 1);
  const W = typeof rateW === 'function' ? rateW().filter((t) => t.on && t.per > 0) : [], bs = typeof rateBs === 'function' ? rateBs() : null;
  const rows = [];
  for (const [invId, it] of S.inv?.entries?.() || []) {
    const cid = it.item?.__class__ === 'BuildingItemPayload' ? it.item.cityEntityId : null, sz = cid && S.ent.get(cid);
    if (!sz || sz.type === 'street' || !(it.stock > 0)) continue;
    const left = it.stock - (used.get(invId) || 0);
    if (left <= 0) continue;
    let sc = null; try { if (W.length && !rateSkip(sz.type)) sc = rateOne(planInvEntity(cid), sz, W, bs).score; } catch { /* bez hodnocení */ }
    rows.push({ invId, name: it.name || S.names.get(cid) || cid, sz, left, sc });
  }
  rows.sort((a, c) => (c.sc ?? -1) - (a.sc ?? -1) || a.name.localeCompare(c.name));
  if (!rows.length) return '<br><span class="muted">V inventáři nejsou žádné budovy (nebo ještě nebyl načten – otevřete ve hře inventář).</span>';
  return `<br><span class="muted">🎁 Inventář (klik = do skladu plánu, pak klik do mapy):</span> ${rows.slice(0, 40).map((r) =>
    `<button class="fbtn" data-pinv="${esc(String(r.invId))}" title="${esc(`${r.name} ${r.sz.w}×${r.sz.l}${r.sz.road ? ', cesta' : ', bez cesty'} · zbývá ${r.left}`)}">${esc(r.name)} ${r.sz.w}×${r.sz.l}${r.sc != null ? ` <span class="muted">${dec((Math.round(r.sc * 100) / 100).toFixed(2))}</span>` : ''}${r.left > 1 ? ` ×${r.left}` : ''}</button>`).join('')}`;
}
// Klíč budovy jako v Ratingu (ID + věk).
const rateKey = (e) => { const m = S.entProd.get(e.cityentity_id) || S.entBoost.get(e.cityentity_id); return `${e.cityentity_id}|${m ? entEra(e, m, S.player?.era) : ''}`; };
// ---------- Výměny za budovy z inventáře: slabá budova na mapě ⇄ lepší budova stejného půdorysu z inventáře ----------
// Zisk = rozdíl celkové hodnoty podle Ratingu (skóre × pole), stejně jako „Nahradí“ v záložce Rating. Každý kus z inventáře
// i každá budova na mapě jen jednou, přednost má největší zisk.
let mapInvTip = null;
function invSwapTips(M) {
  if (M._inv) return M._inv;
  let inv, city;
  try { inv = ratedInventory().list; city = ratedBuildings(); } catch { return (M._inv = []); }
  const byKey = new Map(city.map((c) => [`${c.id}|${c.era}`, c]));
  const cand = [];
  for (const b of inv) {
    if (!(b.score > 0)) continue;
    for (const it of M.items) {
      if (it.isRoad || it.isImp || it.m.type === 'main_building' || it.e._inv || it.m.w !== b.w || it.m.l !== b.l) continue;
      const c = byKey.get(rateKey(it.e));
      if (!c || c.score >= b.score) continue;
      cand.push({ b, it, c, gain: b.score * b.tiles - c.score * c.tiles });
    }
  }
  cand.sort((x, y) => y.gain - x.gain);
  const left = new Map(inv.map((b) => [b, b.n || 1])), used = new Set(), out = [];
  for (const t of cand) { if (used.has(t.it) || !(left.get(t.b) > 0)) continue; used.add(t.it); left.set(t.b, left.get(t.b) - 1); out.push(t); }
  return (M._inv = out);
}
function invTipsHtml(M) {
  const T = invSwapTips(M);
  if (!T.length) return '';
  return `<br><span class="muted">🎁 Výměna za budovu z inventáře (zisk podle Ratingu = skóre × pole):</span> ${T.slice(0, 12).map((t, i) =>
    `<button class="fbtn ${mapInvTip === i ? 'on' : ''}" data-mitip="${i}" title="${esc(`${t.c.name} (skóre ${(Math.round(t.c.score * 100) / 100).toLocaleString(LOC())}) → ${t.b.name} (skóre ${(Math.round(t.b.score * 100) / 100).toLocaleString(LOC())}) – klik = ukázat, druhý klik = vyzkoušet v plánu`)}">${esc(t.c.name)} → ${esc(t.b.name)} +${fmt(Math.round(t.gain))}</button>`).join('')}`;
}
function tipsHtml(M) {
  const T = swapTips(M);
  if (!T.length) return '';
  return `<br><span class="muted">💡 Prohození (budova bez potřeby cesty u cesty ⇄ stejně velká s cestou jinde; −N = o kolik polí cesty víc jde pak odebrat):</span> ${T.slice(0, 12).map((t, i) =>
    `<button class="fbtn ${mapTip === i ? 'on' : ''}" data-mtip="${i}" title="${esc(`${t.a.name} ⇄ ${t.b.name} – pak jde odebrat o ${t.gain} polí cesty víc (klik = ukázat, druhý klik = vyzkoušet v plánu)`)}">${esc(t.a.name)} ⇄ ${esc(t.b.name)} −${t.gain}</button>`).join('')}`;
}
let mapMode = 'type', mapFit = null; // obarvení mapy ('type' | 'rate'), zvýrazněná velikost volného místa ('w×l')
// Velikosti pro hledání místa: půdorysy budov z inventáře + pár běžných.
function fitSizes() {
  const s = new Set(['1×1', '2×2', '3×3', '4×4']);
  for (const it of S.inv?.values?.() || []) { const id = it.item?.__class__ === 'BuildingItemPayload' ? it.item.cityEntityId : null; const m = id && S.ent.get(id);
    if (m && it.stock > 0 && m.type !== 'street') s.add(`${Math.min(m.w, m.l)}×${Math.max(m.w, m.l)}`); }
  return [...s].sort((a, b) => { const [a1, a2] = a.split('×').map(Number), [b1, b2] = b.split('×').map(Number); return a1 * a2 - b1 * b2 || a1 - b1; });
}
// Skóre Ratingu podle budovy na mapě (stejné seskupení jako záložka Rating).
function mapRateScores() {
  const out = new Map();
  try { for (const b of ratedBuildings()) out.set(`${b.id}|${b.era}`, b.score); } catch { /* bez dat */ }
  return out;
}
// ---------- Hledání budovy ve městě: klik na název budovy (Produkce, Rating…) nebo hledání v okně mapy ----------
// Ve hře samotné zvýraznit nejde (rozšíření do hry nezasahuje) – budova se zvýrazní v okně mapy a mapa na ni najede.
let mapFind = null; // { q, exact, scroll }
const normTxt = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
function mapFindSet(M) {
  if (!mapFind?.q || !M) return null;
  const q = normTxt(mapFind.q);
  return new Set(M.items.filter((it) => !it.isRoad && !it.isImp && (it.e.cityentity_id === mapFind.q || (mapFind.exact ? normTxt(it.name) === q : normTxt(it.name).includes(q)))));
}
// Odkaz „najít ve městě“ kolem názvu budovy (id = cityentity_id, jinak se hledá podle názvu).
const findLink = (html, key) => `<span class="findb" data-find="${esc(key)}" title="Najít ve městě (okno mapy)">${html}</span>`;
function findInCity(q) {
  mapFind = { q, exact: true, scroll: true };
  mapGrid = 'main';
  if (!mapWin) openMapWin(); else renderMapWin();
  if (mapWin && winCollapsed('map')) winSetCollapsed(mapWin.host, 'map', mapWin.root.getElementById('head'), false, 240);
  render();
}
const GRID_NAMES = { main: 'Město', cultural_outpost: 'Osada', era_outpost: 'Kolonie', guild_raids: 'Kvantové invaze' };
function mapSvg(M, t) {
  const W = M.maxX - M.minX + 1, Hh = M.maxY - M.minY + 1;
  const X = (x) => (x - M.minX) * t, Y = (y) => (y - M.minY) * t;
  let svg = `<svg width="${W * t}" height="${Hh * t}" style="background:#3d3a33;display:block" data-t="${t}" data-x0="${M.minX}" data-y0="${M.minY}">`;
  for (const k of M.tiles) { const [x, y] = k.split(',').map(Number); svg += `<rect x="${X(x)}" y="${Y(y)}" width="${t}" height="${t}" fill="#efe6d2"/>`; }
  const dead = new Set(M.deadRoads), bad = new Set(M.noRoadAtRoad), nc = new Set(M.notConnected), rem = new Set(M.removable || []);
  const sw = Math.max(1, t / 6);
  // Rating: barva od červené (nejhorší) po zelenou (nejlepší) podle pořadí skóre budov na mapě
  let rateCol = null, rateOf = null;
  if (mapMode === 'rate') {
    const sc = mapRateScores();
    rateOf = (it) => sc.get(rateKey(it.e));
    const vals = [...new Set(M.items.map(rateOf).filter((v) => v != null))].sort((a, b) => a - b);
    rateCol = (v) => { if (v == null) return '#bdb5a6'; const q = vals.length > 1 ? vals.indexOf(v) / (vals.length - 1) : 1; return `hsl(${Math.round(q * 120)},65%,45%)`; };
  }
  for (const it of M.items) {
    const col = rateCol && !it.isRoad && !it.isImp && it.m.type !== 'main_building' ? rateCol(rateOf(it)) : it.isRoad ? '#8a8378' : it.isImp ? '#8b5a2b' : it.m.type === 'main_building' ? '#c0392b' : it.m.road > 1 ? '#2c5aa0' : it.m.road > 0 ? '#5b8fd6' : '#5aa05a';
    const stroke = nc.has(it) ? ` stroke="#e00" stroke-width="${sw * 1.5}"` : bad.has(it) ? ` stroke="#e8a317" stroke-width="${sw * 1.5}"` : ` stroke="#2b2116" stroke-width="${sw / 3}"`;
    if (it.isRoad) {
      for (let x = 0; x < it.m.w; x++) for (let y = 0; y < it.m.l; y++) { const k = `${it.x0 + x},${it.y0 + y}`;
        svg += `<rect x="${X(it.x0 + x)}" y="${Y(it.y0 + y)}" width="${t}" height="${t}" fill="${dead.has(k) ? '#d9534f' : rem.has(k) ? '#e8a317' : col}"/>`; }
      continue;
    }
    const rs = rateOf ? rateOf(it) : null;
    const tip = `${it.name} (${it.m.w}×${it.m.l}${it.m.road ? ', cesta ' + it.m.road : ', bez cesty'})${rs != null ? ` · skóre ${(Math.round(rs * 100) / 100).toLocaleString(LOC())}` : ''}`;
    svg += `<rect x="${X(it.x0) + 0.5}" y="${Y(it.y0) + 0.5}" width="${it.m.w * t - 1}" height="${it.m.l * t - 1}" fill="${col}"${stroke}><title>${esc(tip)}</title></rect>`;
    // název do větších budov, když je dost místa
    if (t >= 14 && it.m.w * t >= 40) {
      const fs = Math.min(11, t * 0.7);
      const maxCh = Math.floor((it.m.w * t - 4) / (fs * 0.55));
      const label = it.name.length > maxCh ? it.name.slice(0, Math.max(1, maxCh - 1)) + '…' : it.name;
      svg += `<text x="${X(it.x0) + it.m.w * t / 2}" y="${Y(it.y0) + it.m.l * t / 2 + fs / 3}" font-size="${fs}" text-anchor="middle" fill="#fff" pointer-events="none" style="font-family:system-ui,sans-serif">${esc(label)}</text>`;
    }
  }
  // nalezené budovy: zbytek mapy ztmavit, nalezené zvýraznit (pulzující rámeček)
  const found = mapFindSet(M);
  if (found) {
    svg += `<rect x="0" y="0" width="${W * t}" height="${Hh * t}" fill="rgba(20,16,10,.55)" pointer-events="none"/>`;
    for (const it of found) svg += `<rect x="${X(it.x0)}" y="${Y(it.y0)}" width="${it.m.w * t}" height="${it.m.l * t}" fill="#ffeb3b" fill-opacity=".85" stroke="#d50000" stroke-width="${Math.max(2, t / 8)}" pointer-events="none"><animate attributeName="stroke-width" values="${Math.max(2, t / 8)};${Math.max(3, t / 3.5)};${Math.max(2, t / 8)}" dur="1.2s" repeatCount="indefinite"/></rect>`
      + (t >= 10 ? `<text x="${X(it.x0) + it.m.w * t / 2}" y="${Y(it.y0) + it.m.l * t / 2 + 4}" font-size="${Math.min(11, t * 0.7)}" text-anchor="middle" fill="#2b2116" pointer-events="none" style="font-family:system-ui,sans-serif;font-weight:700">${esc(it.name.length > Math.floor(it.m.w * t / 6) ? it.name.slice(0, Math.max(1, Math.floor(it.m.w * t / 6) - 1)) + '…' : it.name)}</text>` : '');
  }
  // zvolený krok postupu přestavby: odkud (modře čárkovaně), kam (růžově), cesty (obrys)
  const step = planOn() && mapPlan.step != null ? planSteps()[mapPlan.step] : null;
  if (step) {
    const fr = (b, c, dash) => `<rect x="${X(b.x)}" y="${Y(b.y)}" width="${b.w * t}" height="${b.l * t}" fill="${c}33" stroke="${c}" stroke-width="${Math.max(2, t / 3)}"${dash ? ` stroke-dasharray="${t / 2}"` : ''} pointer-events="none"/>`;
    if (step.from) svg += fr(step.from, '#1565c0', true);
    if (step.to) svg += fr(step.to, '#c2185b', false);
    if (step.from && step.to) svg += `<line x1="${X(step.from.x) + step.from.w * t / 2}" y1="${Y(step.from.y) + step.from.l * t / 2}" x2="${X(step.to.x) + step.to.w * t / 2}" y2="${Y(step.to.y) + step.to.l * t / 2}" stroke="#c2185b" stroke-width="${Math.max(1.5, t / 5)}" pointer-events="none"/>`;
    for (const k of step.tiles || []) { const [x, y] = k.split(',').map(Number); svg += `<rect x="${X(x) + 1}" y="${Y(y) + 1}" width="${t - 2}" height="${t - 2}" fill="none" stroke="${step.k === 'rdel' ? '#d32f2f' : '#1565c0'}" stroke-width="${Math.max(1.5, t / 5)}" pointer-events="none"/>`; }
  }
  // zvýrazněná výměna za budovu z inventáře
  const itip = mapInvTip != null ? invSwapTips(M)[mapInvTip] : null;
  if (itip) { const it = itip.it; svg += `<rect x="${X(it.x0)}" y="${Y(it.y0)}" width="${it.m.w * t}" height="${it.m.l * t}" fill="rgba(255,193,7,.35)" stroke="#f9a825" stroke-width="${Math.max(2, t / 3)}" pointer-events="none"><title>${esc(itip.b.name)}</title></rect>`; }
  // zvýrazněný tip na prohození
  const tip = mapTip != null ? swapTips(M)[mapTip] : null;
  if (tip) {
    const c = (it) => [X(it.x0) + it.m.w * t / 2, Y(it.y0) + it.m.l * t / 2];
    for (const it of [tip.a, tip.b]) svg += `<rect x="${X(it.x0)}" y="${Y(it.y0)}" width="${it.m.w * t}" height="${it.m.l * t}" fill="none" stroke="#c2185b" stroke-width="${Math.max(2, t / 3)}"/>`;
    const [x1, y1] = c(tip.a), [x2, y2] = c(tip.b);
    svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#c2185b" stroke-width="${Math.max(1.5, t / 5)}" stroke-dasharray="${t / 2}"/>`;
  }
  // volné místo pro zvolenou velikost
  if (mapFit) {
    const [fw, fl] = mapFit.split('×').map(Number);
    for (const s of freeFits(M, fw, fl)) svg += `<rect x="${X(s.x) + 1}" y="${Y(s.y) + 1}" width="${s.w * t - 2}" height="${s.l * t - 2}" fill="rgba(46,125,50,.25)" stroke="#2e7d32" stroke-width="${Math.max(1.5, t / 5)}" stroke-dasharray="${t / 2}"><title>${s.w}×${s.l}</title></rect>`;
  }
  return svg + '</svg>';
}
function mapStats(M, win) {
  if (win && planOn()) return planStats(M) + tipsHtml(M) + invTipsHtml(M);
  const roadTiles = M.road.size, unl = M.tiles.size;
  const saved = Object.entries(plansOf(mapGrid));
  return `<button class="fbtn" data-pact="start" title="Kopie mapy, ve které můžete přesouvat budovy a cesty a hned vidíte úsporu – ve hře se nic nemění">✏️ Plánovat</button>${saved.length ? ` <span class="muted">nebo pokračovat:</span> ${saved.map(([n, x]) => planVariantBtn(n, x)).join('')}` : ''}
    <span class="chip">plocha ${fmt(unl)} polí</span><span class="chip">cesty ${fmt(roadTiles)} (${Math.round(roadTiles / unl * 100)} %)</span><span class="chip">volno ${fmt(M.free)}</span>
    ${M.removable?.length ? `<span class="chip hi" title="Tolik polí cesty jde odebrat, aniž by se odpojila některá budova (oranžově; červeně slepé konce)">odebratelné cesty ${M.removable.length}${M.deadRoads.length ? ` (slepé ${M.deadRoads.length})` : ''}</span>` : M.deadRoads.length ? `<span class="chip hi">zbytečné cesty ${M.deadRoads.length}</span>` : ''}
    ${(() => { const nr = M.items.filter((it) => !it.isRoad && !it.isImp && it.m.road > 0).length; return nr ? `<span class="chip" title="Polí cesty na jednu budovu, která cestu potřebuje">${dec((Math.round((M.road.size / nr) * 100) / 100).toFixed(2))} cesty / budovu</span>` : ''; })()}
    ${M.noRoadAtRoad.length ? `<span class="chip">bez potřeby cesty u cesty: ${M.noRoadAtRoad.length}</span>` : ''}
    ${M.notConnected.length ? `<span class="chip hi">nepřipojeno ${M.notConnected.length}</span>` : ''}
    <br><span class="muted">Obarvit:</span> ${[['type', 'podle druhu'], ['rate', 'podle Ratingu']].map(([k, l]) => `<button class="fbtn ${mapMode === k ? 'on' : ''}" data-mapmode="${k}">${l}</button>`).join('')}
    ${(() => { const lf = largestFree(M); return `<br><span class="muted">Volné místo${lf ? ` (největší ${lf.w}×${lf.l})` : ''}:</span> ${fitSizes().map((z) => { const [a, b] = z.split('×').map(Number); const n = freeFits(M, a, b).length;
      return `<button class="fbtn ${mapFit === z ? 'on' : ''}" data-mapfit="${z}" title="Kolik budov ${z} se vejde do volného místa (bez ohledu na cestu) – klik ukáže kam">${z}: ${n}×</button>`; }).join('')}`; })()}${tipsHtml(M)}${invTipsHtml(M)}`;
}
const MAP_LEGEND = '🟦 potřebuje cestu (tmavší = dvouproudou) · 🟩 cestu nepotřebuje · ⬛ cesta, <span style="color:#d9534f">červená</span> = slepá cesta k ničemu, <span style="color:#e8a317">oranžová</span> = cesta, kterou jde odebrat · zelený čárkovaný rámeček = kam se vejde zvolená velikost · v režimu Rating červená = nejhorší, zelená = nejlepší · 🟫 překážka · oranžový okraj = cestu nepotřebuje, a stojí u ní · červený okraj = nepřipojeno';
function gridPicker() {
  const grids = Object.keys(S.grids);
  if (!grids.includes(mapGrid)) mapGrid = grids[0];
  return grids.map((g) => `<button class="fbtn ${g === mapGrid ? 'on' : ''}" data-mapgrid="${g}">${GRID_NAMES[g] || g}</button>`).join('');
}
function viewMap() {
  if (!Object.keys(S.grids).length) return '<p class="muted">Načtěte hru (F5); pro osadu ji ve hře otevřete.</p>';
  const pick = gridPicker() + ' <button data-act="mapwin">Otevřít v okně ⤢</button>';
  const M = curModel();
  if (!M) return `<p>${pick}</p><p class="muted">Pro tuto mapu zatím nejsou data (budovy nebo rozměry z metadat) – obnovte hru a mapu otevřete.</p>`;
  const t = Math.max(3, Math.min(14, Math.floor(560 / (M.maxX - M.minX + 1))));
  return `<p>${pick}</p><p>${mapStats(M, true)}</p><div style="overflow:auto">${mapSvg(M, t)}</div>
    <p class="muted">${MAP_LEGEND}${M.missing ? ` · ${M.missing} budov bez rozměrů (chybí metadata)` : ''}</p>`;
}

// ---------- Okno kalkulačky VB (jedna pro vlastní i cizí budovy) ----------
const CALCWIN_KEY = 'foeReaderCalcWin';
let calcWin = null;
S.lastGb = null; // 'own' | 'foreign' – co bylo otevřeno naposledy
function gbOpened(kind) {
  S.lastGb = kind;
  if (cfg.gbCalcPopup && !calcWin) setTimeout(openCalcWin, 50); // počkat, až dorazí i budova (cizí VB)
  else if (calcWin) setTimeout(renderCalcWin, 50);
}
function calcWinHtml() {
  const html = S.lastGb === 'foreign' ? foreignCalcHtml() : ownCalcHtml();
  return html || '<p class="muted">Otevřete ve hře Velkou budovu (svou nebo jiného hráče).</p>';
}
function openCalcWin() {
  if (calcWin) { renderCalcWin(); return; }
  let st = { x: 120, y: 90 };
  try { st = { ...st, ...JSON.parse(localStorage.getItem(CALCWIN_KEY) || '{}') }; } catch { /* ignore */ }
  const h = document.createElement('div');
  h.id = 'foe-reader-calc';
  h.style.cssText = `position:fixed;z-index:2147483646;left:${Math.max(0, Math.min(st.x, innerWidth - 200))}px;top:${Math.max(0, Math.min(st.y, innerHeight - 80))}px;width:${st.w || 560}px;height:${st.h || 460}px;box-sizing:border-box;resize:both;overflow:hidden;min-width:360px;min-height:160px;background:#fbf6ec;border:1px solid #8a6a3a;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.45);display:flex;flex-direction:column`;
  const r = h.attachShadow({ mode: 'open' });
  const css = root.querySelector('style')?.textContent || '';
  r.innerHTML = L(`<style>${css}
    :host{all:initial}
    .whead{display:flex;align-items:center;gap:8px;background:#2b2116;color:#f3d9a4;padding:5px 8px;cursor:move;user-select:none}
    .whead b{flex:1}
    .whead label{font-size:11px;cursor:pointer}
    .whead button{background:#4a3a26;color:#f3d9a4;border:1px solid #8a6a3a;border-radius:4px;padding:0 7px;cursor:pointer}
    .wbody{overflow:auto;padding:8px 10px;height:calc(100% - 30px)}
  </style><div class="whead" id="whead"><b>Kalkulačka VB</b>
    <label title="Otevřít samo s otevřením Velké budovy ve hře"><input type="checkbox" id="auto" ${cfg.gbCalcPopup ? 'checked' : ''}> otevírat samo</label>
    ${minBtn('id="min"', 'calc')}<button id="close" title="Zavřít">✕</button></div><div class="wbody" id="wbody"></div>`);
  document.documentElement.appendChild(h);
  toFront(h); h.addEventListener('pointerdown', () => toFront(h), true);
  for (const t of ['keydown', 'keyup', 'keypress']) h.addEventListener(t, (e) => e.stopPropagation());
  calcWin = { host: h, root: r };
  // Po zavření okna hlásí ResizeObserver nulovou velikost – to neukládat (jinak se okno příště otevřelo vlevo nahoře).
  const save = (open = true) => { if (!h.isConnected) return; const b = h.getBoundingClientRect(); if (!b.width || !b.height) return; geoSave(CALCWIN_KEY, { x: b.left, y: b.top, w: b.width, h: winFullH(h, 'calc'), open }); };
  r.getElementById('whead').addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button,input,label')) return;
    const sx = ev.clientX, sy = ev.clientY, b = h.getBoundingClientRect();
    const mv = (e) => { h.style.left = Math.max(0, b.left + e.clientX - sx) + 'px'; h.style.top = Math.max(0, b.top + e.clientY - sy) + 'px'; };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); save(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  r.getElementById('close').addEventListener('click', () => { save(false); h.remove(); calcWin = null; });
  const chead = r.getElementById('whead'), ctoggle = () => winSetCollapsed(h, 'calc', chead, !winCollapsed('calc'), 160);
  r.getElementById('min').addEventListener('click', ctoggle);
  chead.addEventListener('dblclick', (ev) => { if (!ev.target.closest('button,input,label')) ctoggle(); });
  if (winCollapsed('calc')) winSetCollapsed(h, 'calc', chead, true, 160);
  r.getElementById('auto').addEventListener('change', (ev) => { cfg.gbCalcPopup = ev.target.checked; saveCfg(); render(); });
  r.addEventListener('click', (ev) => {
    const rb = ev.target.closest('[data-gbres]');
    if (rb) { const e = S.entities.get(+rb.dataset.ent); if (e) gbResToggle(e, +rb.dataset.gbres); renderCalcWin(); render(); return; }
    const fb = ev.target.closest('[data-factor]');
    if (fb) { cfg.arcFactor = fb.dataset.factor === 'arc' ? 'arc' : +fb.dataset.factor; saveCfg(); renderCalcWin(); render(); return; }
    const cp = ev.target.closest('[data-act="copy"]');
    if (cp) {
      const done = () => { cp.textContent = 'Zkopírováno ✓'; setTimeout(() => { cp.textContent = 'Kopírovat'; }, 1500); };
      (navigator.clipboard?.writeText(cp.dataset.text) || Promise.reject()).then(done).catch(() => {
        const inp = cp.parentElement.querySelector('.copytext'); inp.select(); document.execCommand('copy'); done();
      });
    }
  });
  r.addEventListener('change', (ev) => {
    const el = ev.target.closest('[data-cfg]');
    if (el) { cfg[el.dataset.cfg] = +el.value; saveCfg(); renderCalcWin(); render(); }
  });
  let roFirst = true; // první hlášení = otevření okna, neukládat
  new ResizeObserver(() => { if (roFirst) { roFirst = false; return; } save(); }).observe(h);
  if (localStorage.getItem(CALCWIN_KEY)) geoSave(CALCWIN_KEY, { ...st, open: true }); // jen příznak „otevřené“, uložené místo beze změny
  else save();
  renderCalcWin();
}
function renderCalcWin() {
  if (!calcWin) return;
  const r = calcWin.root;
  const act = r.activeElement;
  if (act && act.tagName === 'INPUT' && !act.readOnly && act.type !== 'checkbox') return; // nepřepisovat rozepsanou hodnotu
  const auto = r.getElementById('auto');
  if (auto) auto.checked = !!cfg.gbCalcPopup;
  const body = r.getElementById('wbody');
  const keep = body.scrollTop;
  body.innerHTML = L(calcWinHtml());
  body.scrollTop = keep;
}

// ---------- Samostatné okno mapy (přesun, změna velikosti, zoom kolečkem, posun tažením) ----------
const MAPWIN_KEY = 'foeReaderMapWin';
let mapWin = null;
function mapWinState() {
  try { return { x: 80, y: 60, w: 900, h: 650, zoom: 12, ...JSON.parse(localStorage.getItem(MAPWIN_KEY) || '{}') }; }
  catch { return { x: 80, y: 60, w: 900, h: 650, zoom: 12 }; }
}
function saveMapWin(open = true) {
  if (!mapWin || !mapWin.host.isConnected) return;
  const r = mapWin.host.getBoundingClientRect();
  if (!r.width || !r.height) return;
  geoSave(MAPWIN_KEY, { x: r.left, y: r.top, w: r.width, h: winFullH(mapWin.host, 'map'), zoom: mapWin.zoom, open });
}
function openMapWin() {
  if (mapWin) { renderMapWin(); return; }
  const st = mapWinState();
  const h = document.createElement('div');
  h.id = 'foe-reader-map';
  h.style.cssText = `position:fixed;z-index:2147483646;left:${Math.max(0, Math.min(st.x, innerWidth - 200))}px;top:${Math.max(0, Math.min(st.y, innerHeight - 80))}px;width:${st.w}px;height:${st.h}px;box-sizing:border-box;resize:both;overflow:hidden;min-width:320px;min-height:240px;background:#fbf6ec;border:1px solid #8a6a3a;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.45)`;
  const r = h.attachShadow({ mode: 'open' });
  r.innerHTML = `<style>
    *{box-sizing:border-box;font-family:system-ui,Segoe UI,sans-serif;font-size:12px}
    .wrap{display:flex;flex-direction:column;height:100%;color:#2b2116}
    .head{display:flex;align-items:center;gap:6px;background:#2b2116;color:#f3d9a4;padding:5px 8px;cursor:move;user-select:none;flex-wrap:wrap}
    .head b{margin-right:6px}
    .head button{background:#4a3a26;color:#f3d9a4;border:1px solid #8a6a3a;border-radius:4px;padding:1px 7px;cursor:pointer}
    .head button.on{background:#f3d9a4;color:#2b2116}
    .head .sp{flex:1}
    .stats{padding:4px 8px;background:#f3ead6}
    .chip{display:inline-block;background:#efe3c8;border-radius:10px;padding:1px 8px;margin:0 4px 2px 0}
    .chip.hi{color:#b0410f;font-weight:700}
    .view{flex:1;overflow:auto;cursor:grab;background:#3d3a33}
    .view.drag{cursor:grabbing}
    .leg{padding:3px 8px;color:#7a6a50;font-size:11px}
    .fbtn{background:#fff;border:1px solid #c9b48c;border-radius:4px;padding:1px 6px;margin:0 3px 2px 0;cursor:pointer}
    .fbtn.on{background:#2b2116;color:#f3d9a4;border-color:#2b2116;font-weight:700}
    .fbtn:disabled{opacity:.45;cursor:default}
    .muted{color:#7a6a50}
    .stats{max-height:45%;overflow:auto}
    .findbar{margin-bottom:3px} .findbar input{width:220px;padding:2px 6px;border:1px solid #c9b48c;border-radius:4px}
    .findbar button{background:#fff;border:1px solid #c9b48c;border-radius:4px;cursor:pointer;padding:0 6px}
    .pname{width:150px;padding:1px 4px;border:1px solid #c9b48c;border-radius:4px}
    .pvar{white-space:nowrap;margin-right:4px}
    ol.steps{margin:3px 0 3px 18px;padding:0}
    ol.steps a{color:#2b2116;text-decoration:none}
    ol.steps a.on{background:#c2185b;color:#fff;border-radius:3px;padding:0 3px}
  </style><div class="wrap"><div class="head" id="head"></div><div class="stats" id="stats"></div><div class="view" id="view"></div><div class="leg">${MAP_LEGEND} · kolečko = zoom, tažení = posun · ✏️ v plánu: tažení budovy = přesun, růžový rámeček = tip na prohození (2. klik na tip = vyzkoušet)</div></div>`;
  document.documentElement.appendChild(h);
  toFront(h); h.addEventListener('pointerdown', () => toFront(h), true);
  mapWin = { host: h, root: r, zoom: st.zoom };
  const view = r.getElementById('view');
  // přesun okna za hlavičku
  r.getElementById('head').addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button')) return;
    const sx = ev.clientX, sy = ev.clientY, rect = h.getBoundingClientRect();
    const mv = (e) => { h.style.left = Math.max(0, rect.left + e.clientX - sx) + 'px'; h.style.top = Math.max(0, rect.top + e.clientY - sy) + 'px'; };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); saveMapWin(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  // posun mapy tažením; v plánu nástroje (přesun budovy tažením, cesta, sklad, položení ze skladu)
  view.addEventListener('pointerdown', (ev) => {
    if (planOn() && planPointer(ev, view)) return;
    const sx = ev.clientX, sy = ev.clientY, l = view.scrollLeft, t = view.scrollTop;
    view.classList.add('drag');
    const mv = (e) => { view.scrollLeft = l - (e.clientX - sx); view.scrollTop = t - (e.clientY - sy); };
    const up = () => { view.classList.remove('drag'); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  // zoom kolečkem kolem kurzoru
  view.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const rect = view.getBoundingClientRect();
    const px = ev.clientX - rect.left + view.scrollLeft, py = ev.clientY - rect.top + view.scrollTop;
    const old = mapWin.zoom;
    mapWin.zoom = Math.max(3, Math.min(40, Math.round(old * (ev.deltaY < 0 ? 1.2 : 1 / 1.2))));
    if (mapWin.zoom === old) return;
    renderMapWin();
    const k = mapWin.zoom / old;
    view.scrollLeft = px * k - (ev.clientX - rect.left);
    view.scrollTop = py * k - (ev.clientY - rect.top);
    saveMapWin();
  }, { passive: false });
  r.addEventListener('input', (ev) => {
    if (ev.target.id !== 'mapq') return;
    const q = ev.target.value;
    mapFind = q.trim() ? { q, exact: false, scroll: true } : null;
    renderMapWin();
    // počet nalezených se v řádku s polem obnoví bez překreslení pole (aby se nepřerušilo psaní)
    const n = mapFindSet(curModel()), bar = r.querySelector('.findbar');
    bar.querySelectorAll('.chip,button').forEach((x) => x.remove());
    if (mapFind) bar.insertAdjacentHTML('beforeend', L(` <span class="chip ${n?.size ? '' : 'hi'}">nalezeno ${n ? n.size : 0}</span><button data-mfind="clear" title="Zrušit hledání">✕</button>`));
  });
  // psaní do pole (název plánu) nesmí jít do hry jako klávesové zkratky
  for (const t of ['keydown', 'keyup', 'keypress']) h.addEventListener(t, (e) => e.stopPropagation());
  r.addEventListener('click', (ev) => {
    const b = ev.target.closest('button,a[data-pstep]');
    if (!b) return;
    if (b.tagName === 'A') ev.preventDefault();
    if (mapClick(b)) return;
    if (b.dataset.mfind === 'clear') { mapFind = null; const q = r.getElementById('mapq'); if (q) q.value = ''; q?.blur(); renderMapWin(); render(); return; }
    if (b.dataset.mapgrid) { mapGrid = b.dataset.mapgrid; renderMapWin(true); render(); }
    else if (b.dataset.mapmode) { mapMode = b.dataset.mapmode; renderMapWin(); render(); }
    else if (b.dataset.mapfit) { mapFit = mapFit === b.dataset.mapfit ? null : b.dataset.mapfit; renderMapWin(); render(); }
    else if (b.dataset.z === 'in') { mapWin.zoom = Math.min(40, Math.round(mapWin.zoom * 1.25)); renderMapWin(); saveMapWin(); }
    else if (b.dataset.z === 'out') { mapWin.zoom = Math.max(3, Math.round(mapWin.zoom / 1.25)); renderMapWin(); saveMapWin(); }
    else if (b.dataset.z === 'fit') { renderMapWin(true); saveMapWin(); }
    else if (b.dataset.z === 'min') winSetCollapsed(h, 'map', r.getElementById('head'), !winCollapsed('map'), 240);
    else if (b.dataset.z === 'close') { saveMapWin(false); h.remove(); mapWin = null; }
  });
  let roFirst = true; // první hlášení = otevření okna, neukládat
  new ResizeObserver(() => { if (roFirst) { roFirst = false; return; } saveMapWin(); }).observe(h);
  const firstTime = !localStorage.getItem(MAPWIN_KEY);
  renderMapWin(firstTime);
  if (!firstTime) geoSave(MAPWIN_KEY, { ...st, zoom: mapWin.zoom, open: true }); // jen příznak „otevřené“
  else saveMapWin();
  r.getElementById('head').addEventListener('dblclick', (ev) => { if (!ev.target.closest('button,select')) winSetCollapsed(h, 'map', r.getElementById('head'), !winCollapsed('map'), 240); });
  if (winCollapsed('map')) winSetCollapsed(h, 'map', r.getElementById('head'), true, 240);
}
// Pole mapy pod kurzorem (podle vykresleného SVG).
function planTileAt(view, cx, cy) {
  const svg = view.querySelector('svg');
  if (!svg) return null;
  const b = svg.getBoundingClientRect(), t = +svg.dataset.t;
  return { x: Math.floor((cx - b.left) / t) + +svg.dataset.x0, y: Math.floor((cy - b.top) / t) + +svg.dataset.y0, t, svg };
}
function planPointer(ev, view) {
  const M = planModel(), p = planTileAt(view, ev.clientX, ev.clientY);
  if (!p) return false;
  const it = M.occ.get(`${p.x},${p.y}`), tool = mapPlan.tool;
  const done = () => { renderMapWin(); render(); };
  if (mapPlan.pick) { if (planPlace(M, mapPlan.pick, p.x, p.y)) done(); return true; }
  if (tool === 'road' || tool === 'road2') { if (planRoad(M, p.x, p.y, tool === 'road2')) done(); return true; }
  if (tool === 'park') { if (it && !it.isImp) { planPark(it); done(); } return true; }
  if (!it || it.isImp) return false; // prázdné pole = posun mapy
  // tažení budovy / cesty: průhledný obrys ukazuje, jestli se na nové místo vejde
  ev.preventDefault();
  const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'rect');
  g.setAttribute('width', it.m.w * p.t); g.setAttribute('height', it.m.l * p.t); g.setAttribute('pointer-events', 'none');
  p.svg.appendChild(g);
  const offX = p.x - it.x0, offY = p.y - it.y0;
  let nx = it.x0, ny = it.y0;
  const place = (e) => {
    const q = planTileAt(view, e.clientX, e.clientY);
    nx = q.x - offX; ny = q.y - offY;
    const ok = planFits(M, it.e, nx, ny);
    g.setAttribute('x', (nx - +p.svg.dataset.x0) * p.t); g.setAttribute('y', (ny - +p.svg.dataset.y0) * p.t);
    g.setAttribute('fill', ok ? 'rgba(46,125,50,.45)' : 'rgba(211,47,47,.45)'); g.setAttribute('stroke', ok ? '#2e7d32' : '#d32f2f'); g.setAttribute('stroke-width', 2);
  };
  place(ev);
  const up = () => {
    window.removeEventListener('pointermove', place); window.removeEventListener('pointerup', up);
    g.remove();
    if (planFits(M, it.e, nx, ny)) { planMove(it.e, nx, ny); done(); }
  };
  window.addEventListener('pointermove', place); window.addEventListener('pointerup', up);
  return true;
}
function renderMapWin(fit) {
  if (!mapWin) return;
  const r = mapWin.root;
  const M = Object.keys(S.grids).length ? curModel() : null;
  r.getElementById('head').innerHTML = L(`<b>FoE Reader – mapa</b>${Object.keys(S.grids).length ? gridPicker().replace(/class="fbtn /g, 'class="') : ''}
    <span class="sp"></span><button data-z="out" title="Oddálit">−</button><button data-z="fit" title="Přizpůsobit oknu">⤢</button><button data-z="in" title="Přiblížit">+</button>${minBtn('data-z="min"', 'map')}<button data-z="close" title="Zavřít">✕</button>`);
  const view = r.getElementById('view');
  if (!M) { r.getElementById('stats').innerHTML = ''; view.innerHTML = L('<p style="color:#efe6d2;padding:10px">Pro tuto mapu zatím nejsou data.</p>'); return; }
  if (fit) {
    const W = M.maxX - M.minX + 1, Hh = M.maxY - M.minY + 1;
    mapWin.zoom = Math.max(3, Math.min(40, Math.floor(Math.min((view.clientWidth || 800) / W, (view.clientHeight || 500) / Hh))));
  }
  const fs = mapFindSet(M);
  const findBar = `<div class="findbar"><input id="mapq" placeholder="🔍 hledat budovu ve městě" value="${esc(mapFind && !mapFind.exact ? mapFind.q : '')}">${mapFind?.q ? ` <span class="chip ${fs?.size ? '' : 'hi'}">${mapFind.exact ? esc(entName(mapFind.q) === mapFind.q ? mapFind.q : entName(mapFind.q)) + ': ' : ''}nalezeno ${fs ? fs.size : 0}</span><button data-mfind="clear" title="Zrušit hledání">✕</button>` : ''}</div>`;
  if (!['planname', 'mapq'].includes(r.activeElement?.id)) r.getElementById('stats').innerHTML = L(findBar + mapStats(M, true) + (M.missing ? `<span class="chip">${M.missing} budov bez rozměrů</span>` : ''));
  const sl = view.scrollLeft, stp = view.scrollTop;
  view.innerHTML = L(mapSvg(M, mapWin.zoom));
  view.scrollLeft = sl; view.scrollTop = stp;
  if (mapFind?.scroll && fs?.size) {
    mapFind.scroll = false;
    const it = [...fs][0], t = mapWin.zoom;
    view.scrollLeft = (it.x0 - M.minX + it.m.w / 2) * t - view.clientWidth / 2;
    view.scrollTop = (it.y0 - M.minY + it.m.l / 2) * t - view.clientHeight / 2;
  }
}

function viewResources() {
  const r = S.resources;
  if (!Object.keys(r).length) return '<p class="muted">Zatím žádná data.</p>';
  const packs = [...(S.fpPacks?.values() || [])].filter((x) => x.stock > 0).sort((a, b) => b.gain - a.gain)
    .map((x) => `${fmt(x.stock)}× ${x.gain} FP`).join(', ');
  const main = [['Forge body (FP) – v liště', 'strategy_points'], [`FP v balíčcích${packs ? ` <span class="muted">(${packs})</span>` : ''}`, '__packageFP'], ['<b>FP celkem</b>', '__totalFP'], ['Diamanty', 'premium'], ['Mince', 'money'],
    ['Zásoby', 'supplies'], ['Medaile', 'medals'], ['Pokusy expedice', 'guild_expedition_attempt']];
  const era = S.player?.era;
  const goods = [...S.goodsEra].filter(([, e]) => e === era).map(([id]) => id);
  return `${S.player ? `<p><b>${esc(S.player.user_name)}</b> · ${esc(era)} · ${esc(S.player.clan_name || '')}</p>` : ''}
    <table><tbody>${main.map(([l, k]) => `<tr><td>${l}</td><td class="num">${fmt(k === '__packageFP' ? S.packageFP : k === '__totalFP' ? (r.strategy_points || 0) + (S.packageFP || 0) : r[k])}</td></tr>`).join('')}</tbody></table>
    ${goods.length ? `<h4>Zboží aktuálního věku</h4><table><tbody>${goods.map((g) =>
      `<tr><td>${esc(S.goodsName.get(g) || g)}</td><td class="num">${fmt(r[g])}</td></tr>`).join('')}</tbody></table>` : ''}`;
}
