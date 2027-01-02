// FoE Reader – panel-tabs.js
// Upozornění, sklad, o rozšíření, statistiky, expedice, QI.
// Soubory panel-*.js se načítají v pořadí z manifestu a sdílejí globální rozsah izolovaného světa content scriptu.
'use strict';
// ---------- Upozornění ----------
let alertCfgOpen = false; // nastavení upozornění je ve výchozím stavu sbalené
function viewAlerts() {
  const chk = (k, label) => `<label><input type="checkbox" data-cfg="${k}" ${cfg[k] ? 'checked' : ''}> ${label}</label>`;
  const num = (k, label, w = 50) => `<label>${label} <input type="number" data-cfg="${k}" value="${Number.isFinite(+cfg[k]) ? +cfg[k] : CFG_DEFAULT[k] ?? 0}" min="0" style="width:${w}px"></label>`;
  const ICON = { gbg: '⚔️', tav: '🍺', prod: '🏭', trade: '🤝', gb: '🏛️', lim: '⏳', msg: '✉️', ev: '⏰' };
  const cfgHtml = `<div class="cfg">
      <div>${chk('sound', 'Zvuk')} <button data-act="testsound">Vyzkoušet zvuk</button></div>
      <div><b>GBG:</b> ${chk('gbgAttack', 'útok na naše provincie / ztráta')} ${chk('gbgWatch', 'sledované provincie (★ moje')} ${chk('gbgFocusAlert', 'i cíle cechu 🎯)')} ${num('gbgWatchLead', 'min předem')}</div>
      <div><b>Hospody:</b> ${chk('tavFree', 'uvolněná židle')} ${chk('tavAgain', 'znovu k návštěvě')} ${chk('tavOwnFull', 'moje hospoda plná')}</div>
      <div><b>Obchod:</b> ${chk('tradeOn', 'někdo vzal moji nabídku')} ${chk('tradeSound', 'se zvukem')} ${chk('tradeExpired', 'vypršené nabídky')}</div>
      <div><b>Oznámení Chromu:</b> ${chk('sysWatch', 'sledované provincie ☆')} ${chk('sysUrgent', 'útok na naše provincie')} ${chk('sysMsg', 'zprávy')} ${chk('sysProd', 'hotová produkce')} ${chk('sysLim', 'limitované budovy')} ${chk('sysTav', 'hospody')} ${chk('sysTrade', 'obchod')} ${chk('sysEv', 'konec expedice / QI')} <button data-act="systest">Vyzkoušet</button></div>
      <div class="muted">Systémové oznámení Chromu se ukáže i mimo hru (když je okno na pozadí nebo minimalizované); klik na něj přepne na hru. Musí být povolená oznámení Chromu v systému (Windows / macOS).</div>
      <div><b>GBG okno:</b> ${chk('gbgPopup', 'otevřít okno GBG při vstupu do GBG')}</div>
      <div><b>Moje VB:</b> ${chk('gbContribOn', 'někdo přispěl (tiše)')} ${chk('gbCalcPopup', 'otevřít kalkulačku VB v okně s otevřením budovy')}</div>
      <div><b>Osada:</b> ${chk('mgPopup', 'otevřít okno 🧩 Minihra se zahájením minihry obchodníka')}</div>
      <div><b>Vyjednávání:</b> ${chk('negoPopup', 'otevřít okno vyjednávání při zahájení')} ${chk('negoGbg', 'pomocník i v GBG')}</div>
      <div><b>Zprávy:</b> ${chk('msgSocial', 'soukromé')} ${chk('msgGuild', 'cechovní')} ${chk('msgSound', 'se zvukem')}</div>
      <div><b>Limitované budovy:</b> ${chk('limOn', 'vypršení')} ${num('limLead', 'hodin předem')} ${chk('limInv', 'po načtení: co lze pozvednout (tiše)')}</div>
      <div><b>Zásoby:</b> ${chk('lowOn', 'dochází zboží (předchozí, váš a další věk) pod')} ${num('lowGoods', '', 70)} ks</div>
      <div><b>Expedice, QI, aréna a minivýzva:</b> ${chk('endOn', 'konec s nevyužitými pokusy / akcemi / odměnami')} ${num('endLead', 'hodin předem')} · ${chk('fullOn', 'plné akce / pokusy (i aréna)')} ${num('fullLead', 'hodin předem', 40)}</div>
      <div><b>Produkce:</b> ${chk('prodOn', 'město hotovo')} ${num('prodMin', 'od počtu budov')} ${chk('prodOutpost', 'osada a QI')} ${chk('buildOn', 'dokončené stavby')}</div>
    </div>`;
  return `<p><button class="fbtn ${alertCfgOpen ? 'on' : ''}" data-act="alertcfg">⚙ Nastavení upozornění ${alertCfgOpen ? '▾' : '▸'}</button></p>
    ${alertCfgOpen ? cfgHtml : ''}
    <h4>Poslední upozornění</h4>
    ${S.alerts.length ? `<table><tbody>${S.alerts.map((a) => `<tr><td class="muted" style="white-space:nowrap">${new Date(a.t).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' })}</td>
      <td>${ICON[a.kind] || ''}</td><td class="${a.urgent ? 'hi' : ''}">${esc(a.text)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Zatím nic.</p>'}
    <p class="muted">Zvuk prohlížeč povolí až po prvním kliknutí do stránky. Upozornění fungují, jen když je hra otevřená (stačí i na pozadí).</p>`;
}

// ---------- Sklad: zboží všech věků a části ----------
const ERA = {
  BronzeAge: 'Doba bronzová', IronAge: 'Doba železná', EarlyMiddleAge: 'Raný středověk', HighMiddleAge: 'Vrcholný středověk',
  LateMiddleAge: 'Pozdní středověk', ColonialAge: 'Kolonizace', IndustrialAge: 'Průmyslový věk', ProgressiveEra: 'Pokrokové období',
  ModernEra: 'Moderna', PostModernEra: 'Postmoderna', ContemporaryEra: 'Současnost', TomorrowEra: 'Zítřek', FutureEra: 'Budoucnost',
  ArcticFuture: 'Arktická budoucnost', OceanicFuture: 'Oceánská budoucnost', VirtualFuture: 'Virtuální budoucnost',
  SpaceAgeMars: 'Mars', SpaceAgeAsteroidBelt: 'Pás asteroidů', SpaceAgeVenus: 'Venuše', SpaceAgeJupiterMoon: 'Jupiterův měsíc',
  SpaceAgeTitan: 'Titan', SpaceAgeSpaceHub: 'Vesmírný uzel', StellarAgeDiscovery: 'Hvězdný věk',
};
let fragFilter = 'ready';
// Ikona zboží z atlasu hry (zmenšená na size px); bez atlasu nebo ikony vrátí název.
function goodIcon(id, size = 30) {
  const sp = S.goodsSprite, f = sp?.frames?.[id];
  if (!f) return esc(resLabel(id));
  const [x, y, w, h, rot] = f;
  const k = size / Math.max(w, h);
  return `<span class="gicon" title="${esc(resLabel(id))}" style="width:${Math.round(w * k)}px;height:${Math.round(h * k)}px;background-image:url('${sp.png}');background-size:${sp.w * k}px ${sp.h * k}px;background-position:${-x * k}px ${-y * k}px${rot ? ';transform:rotate(-90deg)' : ''}"></span>`;
}

function viewIncidents() {
  const now = nowServer();
  const list = (S.incidents?.list || []).filter((h) => /^incident_/.test(h.type)); // relikvie expedice sem nepatří
  const act = list.filter((h) => h.startTime <= now && now < h.expireTime).sort((a, b) => a.expireTime - b.expireTime);
  const fut = list.filter((h) => h.startTime > now).sort((a, b) => a.startTime - b.startTime);
  const place = (h) => esc(INC_PLACES[h.position?.context] || h.position?.context || '');
  const rare = (h) => (h.rarity === 'rare' ? ' <span class="hi">vzácná</span>' : h.rarity === 'uncommon' ? ' <span class="muted">neobvyklá</span>' : '');
  const at = (t) => new Date((t - S.serverOffset) * 1000).toLocaleString(LOC(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const byPlace = {};
  for (const h of act) { const p = INC_PLACES[h.position?.context] || h.position?.context; byPlace[p] = (byPlace[p] || 0) + 1; }
  let html = !S.incidents ? '<p class="muted">Zatím žádná data – načtěte hru (F5).</p>'
    : `<p><span class="chip">čeká: <b>${act.length}</b></span>${Object.entries(byPlace).map(([p, n]) => `<span class="chip">${esc(p)} ${n}</span>`).join('')}${fut.length ? `<span class="chip">další: ${fut.length}</span>` : ''}</p>
    <h4>Ve městě teď</h4>${act.length ? `<div class="incgrid">${act.map((h) =>
      `<div class="inccard ${h.rarity || ''}" title="${esc(incName(h.type))} · ${place(h)}">${incImg(h.type) || '<div class="noimg">?</div>'}
        <div class="incname">${esc(incName(h.type))}</div><div class="muted">${place(h)}</div>
        <div class="${h.expireTime - now < 3600 ? 'hi' : ''}">⏳ ${dur(h.expireTime - now)}</div></div>`).join('')}</div>` : '<p class="muted">Nic.</p>'}
    ${fut.length ? `<h4>Objeví se</h4><table><thead><tr><th>Kdy</th><th>Příhoda</th><th>Místo</th></tr></thead><tbody>${fut.map((h) =>
      `<tr><td>${at(h.startTime)} <span class="muted">(za ${dur(h.startTime - now)})</span></td><td>${incImg(h.type, 26)} ${esc(incName(h.type))}${rare(h)}</td><td>${place(h)}</td></tr>`).join('')}</tbody></table>` : ''}`;
  // deník vybraných odměn
  const log = loadIncLog();
  const day0 = new Date(); day0.setHours(0, 0, 0, 0);
  const today = log.filter((x) => x.t >= day0.getTime());
  const sum = new Map();
  for (const x of today) for (const r of x.r) { const k = r.id || r.name; const v = sum.get(k) || { name: r.name, n: 0 }; v.n += r.n; sum.set(k, v); }
  html += `<h4>Vybrané odměny dnes (${today.length})</h4>${sum.size ? `<p>${[...sum.values()].map((v) => `<span class="chip">${esc(v.name.replace(/^\d[\d\s.,]*\s*/, ''))} <b>${fmt(v.n)}</b></span>`).join('')}</p>` : '<p class="muted">Zatím nic.</p>'}
    ${log.length ? `<details><summary class="muted">Posledních ${Math.min(20, log.length)} odměn</summary><table><tbody>${log.slice(-20).reverse().map((x) =>
      `<tr><td class="muted" style="white-space:nowrap">${new Date(x.t).toLocaleString(LOC(), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</td><td>${x.r.map((r) => esc(r.name)).join(', ')}</td></tr>`).join('')}</tbody></table></details>` : ''}
    <p class="muted">Obsah odměny server prozradí až po vybrání příhody. Deník se ukládá v prohlížeči.</p>`;
  return html;
}

function viewNego() {
  const n = S.nego;
  if (!n) return '<p class="muted">Začněte ve hře vyjednávání (expedice) – tady se ukáže návrh dalšího tahu.</p>';
  if (n.gbg) return '<p class="muted">Vyjednávání v GBG: pomocník je vypnutý – zapnete ho v 🔔 → ⚙ Nastavení upozornění → Vyjednávání.</p>';
  const name = (gi) => goodIcon(n.goods[gi]);
  const CLS = { correct: 'ok', wrong_person: 'wp', not_needed: 'nn' };
  const TXT = { correct: '✓', wrong_person: '↔', not_needed: '✗' };
  const left = S.resources.negotiation_game_turn;
  const head = `<tr><th></th>${[...Array(NEGO_SLOTS).keys()].map((i) => `<th>Postava ${i + 1}</th>`).join('')}</tr>`;
  const rows = n.turns.map((t, i) => `<tr><td>Tah ${i + 1}</td>${[...Array(NEGO_SLOTS).keys()].map((sl) => t.guess.has(sl)
    ? `<td class="ng ${CLS[t.result.get(sl)] || ''}">${TXT[t.result.get(sl)] || ''} ${name(t.guess.get(sl))}</td>` : '<td class="muted">–</td>').join('')}</tr>`).join('');
  let sug = '';
  const c = n.calc;
  if (n.state === 'won') sug = `<p class="hi">Vyjednávání vyhráno 🎉${n.bought ? ` (dokoupeno tahů: ${n.bought}${n.paid ? `, ${fmt(n.paid)} 💎` : ''})` : ''}</p>`;
  else if (n.state !== 'ongoing' && n.state !== 'out_of_turns') sug = `<p class="muted">Konec vyjednávání (${esc(n.state)}).</p>`;
  else if (!c) sug = '<p class="muted">Počítám…</p>';
  else if (c.error) sug = `<p class="hi">Chyba výpočtu: ${esc(c.error)}</p>`;
  else if (!c.suggestion) sug = '<p class="hi">Žádná kombinace neodpovídá výsledkům – pošlete mi prosím log.</p>';
  let sugRow = '';
  if (c && c.suggestion && ['ongoing', 'out_of_turns'].includes(n.state)) sugRow = `<tr class="sel"><td><b>${n.state === 'out_of_turns' ? 'Návrh po koupi' : 'Návrh'}</b></td>${[...Array(NEGO_SLOTS).keys()].map((sl) => c.fixed.has(sl)
    ? `<td class="ng ok">✓ ${name(c.fixed.get(sl))}</td>` : `<td><b>${name(c.suggestion.get(sl))}</b></td>`).join('')}</tr>`;
  if (sugRow) sug = `<p class="muted">Možných kombinací: ${fmt(c.cands)}${c.sure ? ' – <b>jisté řešení</b>' : ''}${c.winP != null ? ` · šance na výhru se zbývajícími tahy: <b>${Math.round(c.winP * 100)} %</b>` : ''}.</p>`;
  const cost = n.goods.map((g) => `${goodIcon(g, 22)} ${fmt(n.costs[g])}${S.resources[g] != null ? ` <span class="muted">(máte ${fmt(S.resources[g])})</span>` : ''}`).join(' · ');
  // Tahy zdarma = zdroj negotiation_game_turn (3 + bonus z hospody); pak hra nabízí další tah za diamanty (cenu server předem neposílá).
  const turnsInfo = n.state === 'out_of_turns'
    ? `<div class="turns out">💎 Tahy došly – další tah ${n.offer != null ? `za <b>${fmt(n.offer)}</b> diamantů` : 'za diamanty'}</div>`
    : left == null ? '' : n.state === 'ongoing' && left === 0
    ? '<div class="turns out">💎 Tahy zdarma došly – další tah už je za diamanty</div>'
    : `<div class="turns${n.state === 'ongoing' && left === 1 ? ' last' : ''}">Tahy zdarma: <b>${left}</b>${n.turns.length ? ` z ${left + n.turns.length}` : ''}${n.state === 'ongoing' && left === 1 ? ' – poslední zdarma!' : ''}</div>`;
  const gbgWarn = n.inGbg ? '<p class="hi">⚠ GBG je soutěžní režim – pomocník je zapnutý na vaše riziko (pravidla InnoGames).</p>' : '';
  return `${gbgWarn}${turnsInfo}<p>Zboží: ${cost}</p>
    <table class="neg"><thead>${head}</thead><tbody>${rows}${sugRow}</tbody></table>${sug}
    <p class="muted">✓ správně · ↔ chce jiná postava · ✗ nikdo další nechce. Návrh jen radí – tah zadáváte ve hře sami.</p>`;
}

// Vylepšovací sady v inventáři: na které budovy ve městě (nebo v inventáři) je jde hned použít a kolik kroků zbývá.
// Kroky vylepšení z metadat hry (building_upgrades): sada posune budovu z kroku i na krok i+1.
function kitUses() {
  const out = [], idle = [];
  for (const v of S.inv.values()) {
    const kid = v.item?.upgradeItemId;
    if (!kid || !(v.stock > 0)) continue;
    const meta = S.kitSteps?.get(kid);
    if (!meta) { idle.push({ name: v.name, stock: v.stock, unknown: true }); continue; }
    const stepOf = (cid) => meta.steps.findIndex((ids) => ids.includes(cid));
    const last = meta.steps.length - 1;
    const city = [], inv = [];
    for (const e of S.entities.values()) { const i = stepOf(e.cityentity_id); if (i >= 0 && i < last) city.push({ e, i }); }
    for (const b of S.inv.values()) { const cid = b.item?.cityEntityId; const i = cid ? stepOf(cid) : -1; if (i >= 0 && i < last) inv.push({ b, i }); }
    if (!city.length && !inv.length) { idle.push({ name: v.name, stock: v.stock }); continue; }
    out.push({ name: v.name, stock: v.stock, last, meta, city: city.sort((a, b) => b.i - a.i), inv });
  }
  return { out: out.sort((a, b) => b.city.length - a.city.length || a.name.localeCompare(b.name)), idle };
}
function kitsHtml() {
  if (!S.inv.size) return '';
  const { out, idle } = kitUses();
  if (!out.length && !idle.length) return '';
  const stepName = (meta, i) => entName(meta.steps[i]?.[0] || '');
  let h = '<h4>🎁 Vylepšovací sady – co jde hned použít</h4>';
  if (out.length) h += `<table><thead><tr><th>Sada</th><th class="num">Máte</th><th>Budova ve městě</th><th>Po použití</th></tr></thead><tbody>${out.map((k) => {
    const rows = [...k.city.map((x) => ({ where: `${findLink(esc(entName(x.e.cityentity_id)), x.e.cityentity_id)}`, i: x.i })), ...k.inv.map((x) => ({ where: `<span class="muted">📦 v inventáři${x.b.stock > 1 ? ` (${x.b.stock}×)` : ''}:</span> ${esc(entName(x.b.item.cityEntityId))}`, i: x.i }))];
    return rows.map((r, j) => `<tr>${j ? '<td></td><td></td>' : `<td><b>${esc(k.name)}</b></td><td class="num">${fmt(k.stock)}</td>`}<td>${r.where} <span class="muted">(krok ${r.i + 1}/${k.last + 1})</span></td>
      <td>${esc(stepName(k.meta, r.i + 1))}${k.last - r.i > 1 ? ` <span class="muted">· do konce ještě ${k.last - r.i} sad</span>` : ' <span class="ok">✓ konečná verze</span>'}</td></tr>`).join('');
  }).join('')}</tbody></table>`;
  else h += '<p class="muted">Žádná sada teď nepasuje na budovu ve městě ani v inventáři.</p>';
  if (idle.length) h += `<p class="muted">Bez budovy, na kterou by šly použít${idle.some((x) => x.unknown) ? ' (nebo zatím bez metadat hry)' : ''}: ${idle.map((x) => `${esc(x.name)} ${x.stock > 1 ? `(${x.stock}×)` : ''}`).join(', ')}</p>`;
  return h;
}
function viewStock() {
  const r = S.resources;
  let html = '';
  // Zboží podle věků (pořadí věků podle goodsList).
  const eras = new Map();
  for (const [id, era] of S.goodsEra) { if (!eras.has(era)) eras.set(era, []); eras.get(era).push(id); }
  if (eras.size) {
    const rows = [...eras.entries()].reverse().map(([era, ids]) => {
      const sum = ids.reduce((a, id) => a + (r[id] || 0), 0);
      const min = Math.min(...ids.map((id) => r[id] || 0));
      return `<tr class="${era === S.player?.era ? 'sel' : ''}"><td><b>${esc(ERA[era] || era)}</b></td>
        <td>${ids.map((id) => `<span class="good ${(r[id] || 0) === min && sum ? 'low' : ''}" title="${esc(S.goodsName.get(id) || id)}">${esc(S.goodsName.get(id) || id)} <b>${fmt(r[id] || 0)}</b></span>`).join('')}</td>
        <td class="num">${fmt(sum)}</td></tr>`;
    }).join('');
    html += `<h4>Zboží podle věků</h4><table class="stock"><thead><tr><th>Věk</th><th>Zboží</th><th>Celkem</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="muted">Zvýrazněný řádek = váš věk. Podtržené je zboží, kterého máte v daném věku nejméně.</p>`;
  }
  html += kitsHtml();
  // Části
  const fr = [...(S.frags?.values() || [])].map((f) => ({ ...f, can: Math.floor(f.stock / f.need), pct: f.stock / f.need }));
  if (fr.length) {
    const ready = fr.filter((f) => f.can > 0).sort((a, b) => b.can - a.can || a.name.localeCompare(b.name));
    const rest = fr.filter((f) => f.can === 0).sort((a, b) => b.pct - a.pct);
    const list = fragFilter === 'ready' ? ready : fragFilter === 'near' ? rest.filter((f) => f.pct >= 0.5) : [...ready, ...rest];
    const btn = (k, label) => `<button class="fbtn ${fragFilter === k ? 'on' : ''}" data-frag="${k}">${label}</button>`;
    html += `<h4>Části (fragmenty)</h4>
      <p>${btn('ready', `Lze sestavit (${ready.length})`)}${btn('near', `Přes polovinu (${rest.filter((f) => f.pct >= 0.5).length})`)}${btn('all', `Vše (${fr.length})`)}</p>
      ${list.length ? `<table><thead><tr><th>Co vznikne</th><th>Mám / potřeba</th><th>Sestavím</th><th>Chybí</th></tr></thead><tbody>${
        list.map((f) => `<tr><td>${esc(f.name)}</td><td class="num">${fmt(f.stock)} / ${fmt(f.need)}</td>
          <td class="num ${f.can ? 'hi' : 'muted'}">${f.can ? f.can + '×' : Math.floor(f.pct * 100) + ' %'}</td>
          <td class="num">${f.can ? `<span class="muted">zbyde ${fmt(f.stock % f.need)}</span>` : fmt(f.need - f.stock)}</td></tr>`).join('')}</tbody></table>`
        : '<p class="muted">Nic.</p>'}`;
  } else {
    html += '<p class="muted">Části se načtou s inventářem (po načtení hry).</p>';
  }
  return html || '<p class="muted">Zatím žádná data – načtěte hru (F5).</p>';
}

// ---------- Výzkum: kolik surovin a FP chybí k dokončení věku ----------
// Strom technologií z metadat hry („research“) + postup hráče (ResearchService.getProgress).
// Postup jako FoE Helper: u každé nevyzkoumané technologie požadavky (requirements) + zbývající FP;
// z rozhodovacích bodů Hvězdného věku se bere zvolená větev (jinak první – ceny jsou stejné).
let techEra = null;
function techList() {
  const out = [];
  for (const t of S.research.meta || []) {
    if (t.id === 'root') continue;
    out.push(t);
    const br = t.branches;
    if (Array.isArray(br) && br.length) {
      const b = br.find((x) => S.research.chosen.has(x.id)) || br[0];
      for (const n of b.nodes || []) out.push({ ...n, era: n.era || t.era, branchOf: t.id });
    }
  }
  return out;
}
const techResearch = (t) => { const [id, amount] = Object.entries(t.researchCost?.resources || {})[0] || []; return { id, amount: amount || 0 }; };
// Kolik surovin zbývá na výzkum do konce věku tEra (cum) a v něm samotném (sel). Sdílí Výzkum a Trh.
function researchDemand(tEra) {
  const R = S.research;
  if (!R.meta) return null;
  const list = techList().filter((t) => t.era && !t.isTeaser);
  const prog = R.progress || {};
  const done = new Set(prog.unlockedNodes?.length ? prog.unlockedNodes : prog.unlockedTechnologies || []);
  const paid = new Map((prog.inProgressTechnologies || []).map((x) => [x.tech_id, x.currentSP ?? Object.values(x.researchCostPaid?.resources || {})[0] ?? 0]));
  const eras = [...new Set(list.map((t) => t.era))];
  const cur = Math.max(0, eras.indexOf(S.player?.era));
  if (tEra == null || !eras.includes(tEra)) tEra = eras[Math.min(cur + 1, eras.length - 1)];
  const tgt = eras.indexOf(tEra);
  const sel = {}, cum = {};
  let nSel = 0, nCum = 0, nOpt = 0;
  for (const t of list) {
    const ei = eras.indexOf(t.era);
    if (ei > tgt || done.has(t.id)) continue;
    if (!t.branchOf && !(t.children || []).length && ei >= cur && cfg.techOpt) { nOpt++; continue; }
    const dem = { ...((t.requirements || t.cost)?.resources || {}) };
    delete dem.__class__;
    const rc = techResearch(t);
    if (rc.id && rc.amount > 0) dem[rc.id] = (dem[rc.id] || 0) + Math.max(0, rc.amount - (paid.get(t.id) || 0));
    for (const [k, v] of Object.entries(dem)) { if (!v) continue; cum[k] = (cum[k] || 0) + v; if (ei === tgt) sel[k] = (sel[k] || 0) + v; }
    nCum++; if (ei === tgt) nSel++;
  }
  return { tEra, eras, cur, tgt, sel, cum, nSel, nCum, nOpt };
}
// Chybějící zboží na výzkum do konce následujícího věku (zboží -> kolik chybí).
function researchMissingGoods() {
  const d = researchDemand(null);
  const out = new Map();
  if (!d) return out;
  for (const [id, v] of Object.entries(d.cum)) if (S.goodsEra.has(id)) { const m = v - (S.resources[id] || 0); if (m > 0) out.set(id, m); }
  return out;
}
function viewResearch() {
  const R = S.research;
  if (!R.meta) return '<p class="muted">Strom výzkumu hra posílá při načtení – obnovte hru (F5).</p>';
  const D = researchDemand(techEra);
  techEra = D.tEra;
  const { eras, cur, tgt, sel, cum, nSel, nCum, nOpt } = D;
  const stock = (id) => (id === 'strategy_points' ? (S.resources.strategy_points || 0) + (S.packageFP || 0) : S.resources[id] || 0);
  const base = ['strategy_points', 'money', 'supplies'];
  const order = [...base, ...[...S.goodsEra.keys()].filter((id) => cum[id] || sel[id]), ...Object.keys(cum).filter((id) => !base.includes(id) && !S.goodsEra.has(id))];
  const ids = [...new Set(order)].filter((id) => cum[id]);
  const LBL = { strategy_points: 'FP', money: 'Mince', supplies: 'Zásoby' };
  // Zboží, na které máte ve městě výrobnu (metadata výroben nebo právě běžící výroba).
  const prodGoods = new Set();
  for (const e of S.entities.values()) {
    for (const g of S.entGoods.get(e.cityentity_id) || []) prodGoods.add(g);
    for (const g of Object.keys(e.state?.current_product?.product?.resources || {})) prodGoods.add(g);
  }
  // Denní produkce FP (jako Přehled výroby) → odhad, za kolik dní FP nasbíráte.
  let fpDay = 0;
  try { fpDay = dailyOverview().tot.strategy_points || 0; } catch { /* bez metadat */ }
  const fpMiss = Math.max(0, (cum.strategy_points || 0) - stock('strategy_points'));
  const rows = ids.map((id) => {
    const miss = Math.max(0, cum[id] - stock(id)), ge = S.goodsEra.get(id);
    const pg = ge && prodGoods.has(id) ? ' <span title="Máte ve městě výrobnu tohoto zboží.">🏭</span>' : ge && miss ? ' <span class="muted" title="Výrobnu nemáte – zboží je potřeba sehnat (obchod, cech, události).">⇄</span>' : '';
    return `<tr class="${miss ? '' : 'muted'}"><td>${esc(LBL[id] || resLabel(id))}${pg}${ge && ge !== techEra ? ` <span class="muted">· ${esc(ERA[ge] || ge)}</span>` : ''}</td>
      <td class="num">${sel[id] ? fmt(sel[id]) : ''}</td><td class="num">${fmt(cum[id])}</td><td class="num">${fmt(stock(id))}</td>
      <td class="num ${miss ? 'hi' : ''}">${miss ? fmt(miss) : '✓'}</td></tr>`;
  }).join('');
  const nav = (i, txt) => (i >= 0 && i < eras.length ? `<button class="fbtn" data-techera="${esc(eras[i])}">${txt}</button>` : '');
  return `<div class="cfg"><div>${nav(tgt - 1, '◀')} <b>${esc(ERA[techEra] || techEra)}</b> ${nav(tgt + 1, '▶')}
      <span class="muted">· váš věk ${esc(ERA[S.player?.era] || S.player?.era || '?')}</span></div>
    <div><label><input type="checkbox" data-cfg="techOpt" ${cfg.techOpt ? 'checked' : ''}> vynechat volitelné technologie (slepé větve) od vašeho věku</label>${nOpt ? ` <span class="muted">(vynecháno ${nOpt})</span>` : ''}</div></div>
    ${R.progress ? '' : '<p class="hi">Postup výzkumu ještě nepřišel – počítá se celý strom. Otevřete ve hře výzkum nebo obnovte hru.</p>'}
    <p><span class="chip">zbývá technologií ve věku: <b>${nSel}</b></span><span class="chip">celkem do konce věku: <b>${nCum}</b></span>${fpMiss && fpDay > 0 ? `<span class="chip" title="Chybějící FP / denní produkce FP ve městě (Přehled výroby, bez balíčků a jiných zdrojů).">FP při ${fmt(Math.round(fpDay))} FP/den: ~<b>${fmt(Math.ceil(fpMiss / fpDay))}</b> dní</span>` : ''}</p>
    ${ids.length ? `<table><thead><tr><th>Surovina</th><th>Věk</th><th>Celkem</th><th>Máte</th><th>Chybí</th></tr></thead><tbody>${rows}</tbody></table>`
      : '<p class="muted">Vše vyzkoumáno 🎉</p>'}
    <p class="muted">„Věk“ = zbývající technologie vybraného věku, „Celkem“ = vše nevyzkoumané až do konce vybraného věku (včetně starších věků). FP včetně balíčků; u rozpracované technologie se odečte už vložené. 🏭 = zboží vyrábíte ve městě, ⇄ = výrobnu nemáte, je potřeba ho sehnat.</p>`;
}

// ---------- O rozšíření ----------
const REPO = 'https://github.com/jbasta74/foe-reader';
const VERSION = (() => { try { return chrome.runtime.getManifest().version; } catch { return '?'; } })();
// ---------- Záložka Statistiky ----------
let bonusMsg = '', bonusCode = '';
let statSel = null, statMetric = 'gbg:0', statFilter = '', statMsg = '';
const OWN_METRICS = {
  'all:0': 'Útok útočníka – Všude', 'all:1': 'Obrana útočníka – Všude', 'gbg:0': 'Útok útočníka – GBG', 'gbg:1': 'Obrana útočníka – GBG',
  'ge:0': 'Útok útočníka – Expedice', 'ge:1': 'Obrana útočníka – Expedice', 'all:3': 'Obrana obránce – Všude',
  gbl: 'Součet úrovní VB', fp: 'Bonus produkce FP',
};
const gbLevels = (sn) => (sn.gb || []).reduce((a, g) => a + (g.l || 0), 0);
function metricVal(sn, m) {
  if (m === 'gbl') return gbLevels(sn);
  if (m === 'fp') return sn.fp || 0;
  const [a, i] = m.split(':');
  return sn.army?.[a]?.[+i] ?? null;
}
const shortDate = (d) => { const [y, mo, da] = d.split('-'); return `${+da}. ${+mo}.${y !== String(new Date().getFullYear()) ? ' ' + y : ''}`; };
const pair = (arr, i = 0) => (arr ? `${fmt(arr[i])} / ${fmt(arr[i + 1])}` : '–');
const diff = (a, b) => { if (a == null || b == null || a === b) return ''; const d = a - b; return ` <span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${fmt(d)}</span>`; };

// Jednoduchý spojnicový graf (SVG) – body = dny.
function lineChart(points) {
  if (points.length < 2) return '<p class="muted">Graf bude, až budou data aspoň ze dvou dnů.</p>';
  const W = 520, H = 120, P = 6;
  const vals = points.map((p) => p[1]);
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const xy = points.map((p, i) => [P + (i * (W - 2 * P)) / (points.length - 1), H - P - ((p[1] - lo) * (H - 2 * P)) / span]);
  return `<svg viewBox="0 0 ${W} ${H + 16}" style="width:100%;max-width:${W}px;display:block;background:#f3ead6;border-radius:6px">
    <polyline fill="none" stroke="#b0410f" stroke-width="2" points="${xy.map((q) => q.map((n) => n.toFixed(1)).join(',')).join(' ')}"/>
    ${xy.map((q, i) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.5" fill="#2b2116"><title>${esc(shortDate(points[i][0]))}: ${fmt(points[i][1])}</title></circle>`).join('')}
    <text x="${P}" y="12" font-size="10" fill="#7a6a50">${fmt(hi)}</text><text x="${P}" y="${H - 8}" font-size="10" fill="#7a6a50">${fmt(lo)}</text>
    <text x="${P}" y="${H + 12}" font-size="10" fill="#7a6a50">${esc(shortDate(points[0][0]))}</text>
    <text x="${W - P}" y="${H + 12}" font-size="10" fill="#7a6a50" text-anchor="end">${esc(shortDate(points[points.length - 1][0]))}</text></svg>`;
}
// ---------- Expedice ----------
// Postup: id místa = 2 × setkání (sudé = boj/vyjednávání, liché = truhla), 32 míst na úroveň, úrovně 0–4 (log 23. 10.: id 159 = konec 5. úrovně).
const loadGeLog = () => { try { return JSON.parse(localStorage.getItem('foeReaderGeChests') || '[]'); } catch { return []; } };
function viewGE() {
  const g = S.ge;
  if (!g?.prog && !g?.ov) return '<p class="muted">Otevřete ve hře expedici – ukáže se postup, odměny a body cechu.</p>';
  const ov = g.ov || {}, p = g.prog || {}, id = p.currentEntityId ?? 0, now = nowServer();
  const lvl = Math.floor(id / 32), inLvl = Math.floor((id % 32) / 2), done = Math.floor(id / 2), chest = id % 2 === 1;
  const bar = (v, max, col = '#b5651d') => `<div style="background:#efe3c8;border-radius:4px;height:8px;margin:3px 0"><div style="width:${Math.min(100, (v / max) * 100).toFixed(1)}%;height:8px;border-radius:4px;background:${col}"></div></div>`;
  let h = '';
  if (ov.state) h += `<p>${ov.state === 'active' ? `Expedice běží · konec za <b>${dur(ov.nextStateTime - now)}</b>` : `Expedice není aktivní · začne za ${dur(ov.nextStateTime - now)}`}${ov.currentTrial ? ` · zkouška <b>${ov.currentTrial}</b>` : ''}${ov.championship?.rank ? ` · pořadí v šampionátu <b>${ov.championship.rank}.</b>` : ''}</p>`;
  h += `<div class="tiles">
    ${tile('Úroveň', `${Math.min(lvl + 1, 5)} / 5`, '')}
    ${tile('Setkání v úrovni', `${Math.min(16, inLvl + (chest ? 1 : 0))} / 16`, chest ? 'teď truhla' : '')}
    ${tile('Celkem setkání', `${Math.min(80, done + (chest ? 1 : 0))} / 80`, '')}
    ${S.resources.guild_expedition_attempt != null ? tile('Pokusy', fmt(S.resources.guild_expedition_attempt), '') : ''}
  </div>${bar(done + (chest ? 1 : 0), 80)}`;
  const c = g.contrib, up = c?.upcomingReward || ov.upcomingReward, pts = c?.currentExpeditionPoints ?? ov.expeditionPoints;
  if (up && pts != null) h += `<h4>Body cechu</h4><p>${fmt(pts)} / ${fmt(up.requiredPoints)} do další odměny cechu (${fmt(up.amount)}, stupeň ${up.index + 1})${c?.expeditionPoints != null ? ` · váš příspěvek <b>${fmt(c.expeditionPoints)}</b>` : ''}</p>${bar(pts, up.requiredPoints, '#2e6db4')}`;
  const enc = ov.section?.encounters || [], rew = ov.section?.rewards || [];
  if (enc.length || rew.length) {
    const items = [...enc.map((e) => ({ id: e.id, txt: `⚔ boj${e.battleType ? ` (${esc({ attack: 'útok', defense: 'obrana' }[e.battleType] || e.battleType)})` : ''}` })),
      ...rew.map((r) => ({ id: r.id, txt: `🎁 ${esc(r.reward?.name || '')}` }))].sort((a, b) => a.id - b.id);
    h += `<h4>Aktuální úsek</h4><table><tbody>${items.map((x) => `<tr class="${x.id === id ? 'sel' : x.id < id ? 'muted' : ''}"><td>${Math.floor(x.id / 2) + 1}.</td><td>${x.txt}</td></tr>`).join('')}</tbody></table>`;
  }
  const log = loadGeLog().slice(-30).reverse();
  if (log.length) h += `<h4>Poslední truhly</h4><table><tbody>${log.map((x) => `<tr><td class="muted" style="white-space:nowrap">${new Date(x.t).toLocaleString(LOC(), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(x.name)}</td></tr>`).join('')}</tbody></table>`;
  h += '<p class="muted">Postup se aktualizuje s každým setkáním; úsek a body cechu po otevření mapy expedice. Vyjednávání radí okno 🤝.</p>';
  return h;
}

// ---------- Kvantové invaze ----------
// Quantum Pass: body, stupeň, postup k další odměně, nevyzvednuté odměny.
// Stupeň má práh v bodech (po 250); náhled (s každou akcí v QI) nese další odměnu a body v rozpracovaném stupni,
// přehled (otevření okna passu) všechny stupně a co je vyzvednuté.
function qiPassHtml(now) {
  const P = S.qiPass;
  if (!P?.teaser && !P?.ov) return '<p class="muted">Quantum Pass: ukáže se po otevření QI ve hře (celý přehled po otevření okna passu).</p>';
  const gp = P.ov?.prizes?.grandPrizes || [];
  const thr = new Map(gp.map((p) => [p.prizeId || 0, p.totalNeedPoints || 0]));
  const t0 = P.teaser?.[0], step = t0?.totalNeedPoints || 250;
  const thrOf = (id) => (thr.has(id) ? thr.get(id) : Math.floor((id || 0) / 3) * step);
  let total = P.total;
  if (t0 && (P.total == null || (P.teaserT || 0) > (P.totalT || 0))) total = Math.max(0, thrOf(t0.prizeId || 0) - step + (t0.currentPoints || 0));
  const levelsAll = gp.length ? [...new Set(gp.map((p) => p.totalNeedPoints || 0))].sort((a, b) => a - b) : null;
  const reached = levelsAll ? levelsAll.filter((x) => x <= total).length : null;
  const owned = new Set((P.types || []).filter((x) => x.unlocked).map((x) => x.type));
  const TYPE = { grand_prize: 'zdarma', event_pass: 'Quantum Pass', golden_event_pass: 'zlatý pass' };
  const cur = t0 ? t0.currentPoints || 0 : null;
  const unclaimed = gp.filter((p) => (p.totalNeedPoints || 0) <= total && !p.claimed && owned.has(p.type));
  const maxThr = levelsAll ? levelsAll[levelsAll.length - 1] : null;
  const bar = (v, max) => `<div style="background:#efe3c8;border-radius:4px;height:8px;margin:3px 0"><div style="width:${Math.min(100, (v / max) * 100).toFixed(1)}%;height:8px;border-radius:4px;background:#7b4fb5"></div></div>`;
  let h = `<h4>${esc(P.ov?.name || 'Quantum Pass')}</h4><div class="tiles">
    ${tile('Body passu', total != null ? fmt(total) : '–', maxThr ? `z ${fmt(maxThr)}` : '')}
    ${reached != null ? tile('Stupeň', `${reached} / ${levelsAll.length}`, '') : ''}
    ${cur != null ? tile('Do další odměny', `${fmt(cur)} / ${fmt(step)}`, `chybí ${fmt(step - cur)}`) : ''}
    ${P.endsAt ? tile('Pass končí', P.endsAt > now ? 'za ' + durLong(P.endsAt - now) : 'skončil', '') : ''}
  </div>${cur != null ? bar(cur, step) : ''}`;
  // Tempo: průměr od začátku sezóny passu → kam při něm dojdete do konce (a kolik bodů za den by bylo potřeba na poslední stupeň).
  const m = /^(\d+)\/(\d+)\/(\d+)$/.exec(P.startsAt || '');
  const start = m ? Date.UTC(2000 + +m[3], +m[1] - 1, +m[2]) / 1000 : null;
  if (start && P.endsAt && total != null && levelsAll && now > start + 3600) {
    const perDay = total / ((now - start) / 86400), daysLeft = Math.max(0, (P.endsAt - now) / 86400);
    const proj = total + perDay * daysLeft, projLv = levelsAll.filter((x) => x <= proj).length;
    const needDay = daysLeft > 0 ? Math.max(0, (maxThr - total) / daysLeft) : 0;
    h += `<p>Tempo <b>${fmt(Math.round(perDay))}</b> bodů/den (od začátku sezóny) → do konce asi <b>${fmt(Math.round(Math.min(proj, maxThr)))}</b> bodů, stupeň <b>${projLv} / ${levelsAll.length}</b>${projLv >= levelsAll.length ? ' ✓' : ` · na poslední stupeň by bylo potřeba ${fmt(Math.ceil(needDay))} bodů/den`}.</p>`;
  }
  if (P.teaser?.length) h += `<p><b>Další odměny:</b> ${P.teaser.map((p) => `<span class="chip${owned.has(p.type) ? '' : ' muted'}" title="${esc(TYPE[p.type] || p.type)}${owned.has(p.type) ? '' : ' – nemáte'}">${owned.has(p.type) ? '' : '🔒 '}${esc(p.reward?.name || '?')}</span>`).join('')}</p>`;
  if (P.ov) h += `<p>${unclaimed.length ? `<span class="hi">Nevyzvednuté odměny: <b>${unclaimed.length}</b></span> – ${unclaimed.slice(0, 6).map((p) => esc(p.reward?.name || '?')).join(', ')}${unclaimed.length > 6 ? ' …' : ''}` : '<span class="ok">Všechny dosažené odměny jsou vyzvednuté.</span>'}
    ${maxThr && total < maxThr ? ` · do posledního stupně chybí <b>${fmt(maxThr - total)}</b> bodů` : ''}</p>`;
  return h + '<p class="muted">Body se obnovují s každou akcí v QI; stupně a vyzvednuté odměny podle posledního otevření okna passu. 🔒 = odměna placeného passu, který nemáte.</p>';
}
// Výroba budov v QI: co a kdy bude hotové, součet běžící výroby a průměr za hodinu (podle mapy QI, po jejím otevření ve hře).
function qiProdHtml(now) {
  const m = S.gridMap?.guild_raids;
  if (!m) return '<p class="muted">Výroba budov QI se ukáže po otevření mapy QI ve hře.</p>';
  const lbl = (k) => { const n = resLabel(k); return n === k ? k.replace(/^guild_raids_/, '').replace(/_/g, ' ') : n; };
  const list = (o) => Object.entries(o).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="chip">${esc(lbl(k))} <b>${fmt(Math.round(v))}</b></span>`).join('') || '–';
  const ents = [...m.entities.values()];
  // Skutečný výnos jako ve hře (a FoE Helperu): základ × (bonus z euforie + bonus k produkci mincí / zásob); radnice bez bonusů.
  // Euforie: poměr euforie / obyvatelé → 0,2 … 1,5 (od poměru 2 výš 150 %).
  const R = S.resources, ratio = (R.guild_raids_happiness || 0) / (R.guild_raids_total_population || 1);
  const eu = !R.guild_raids_total_population ? 1 : ratio <= 0.2 ? 0.2 : ratio <= 0.6 ? 0.6 : ratio <= 0.8 ? 0.8 : ratio <= 1.2 ? 1 : ratio <= 1.4 ? 1.1 : ratio < 2 ? 1.2 : 1.5;
  const bsum = (t) => (S.boosts || []).filter((b) => b.type === t).reduce((a, b) => a + (b.value || 0), 0);
  const bc = bsum('guild_raids_coins_production'), bsup = bsum('guild_raids_supplies_production');
  const mult = (e, k) => (e.type === 'main_building' ? 1 : eu + (/money/.test(k) ? bc : /suppl/.test(k) ? bsup : 0) / 100);
  const entProd = (e) => { const o = {}; for (const p of entityProducts(e)) if (p.res) for (const [k, v] of Object.entries(p.res)) o[k] = (o[k] || 0) + Math.round(v * mult(e, k)); return o; };
  const sumP = (es) => { const o = {}; for (const e of es) for (const [k, v] of Object.entries(entProd(e))) o[k] = (o[k] || 0) + v; return o; };
  const prod = ents.filter((e) => e.state?.__class__ === 'ProducingState' && e.state.next_state_transition_at);
  const ready = ents.filter((e) => e.state?.__class__ === 'ProductionFinishedState' || (e.state?.__class__ === 'ProducingState' && e.state.next_state_transition_at <= now));
  const idle = ents.filter((e) => e.state?.__class__ === 'IdleState' && entityProducts(e).length === 0 && ['production', 'goods', 'residential'].includes(e.type));
  const total = sumP(prod), perH = {};
  for (const e of prod) {
    const t = e.state.current_product?.production_time || e.state.productionOption?.time;
    if (!t) continue;
    for (const [k, v] of Object.entries(entProd(e))) perH[k] = (perH[k] || 0) + (v * 3600) / t;
  }
  const groups = new Map();
  for (const e of prod) { const k = Math.ceil(e.state.next_state_transition_at / 60) * 60; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const rows = [...groups.entries()].sort((a, b) => a[0] - b[0]);
  return `<h4>Výroba v QI</h4><p>${ready.length ? `<span class="chip hi">k vybrání: ${ready.length}</span>` : ''}<span class="chip">vyrábí: ${prod.length - ready.filter((e) => e.state?.__class__ === 'ProducingState').length}</span>${idle.length ? `<span class="chip hi">stojí: ${idle.length}</span>` : ''}</p>
    <p><b>Celkem v běžící výrobě:</b> ${list(total)}</p>
    ${Object.keys(perH).length ? `<p><b>Průměr za hodinu:</b> ${list(perH)}</p>` : ''}
    ${rows.length ? `<table><thead><tr><th>Hotovo</th><th class="num">Budov</th><th>Co</th></tr></thead><tbody>${rows.map(([t, es]) =>
      `<tr><td>${t > now ? 'za ' + dur(t - now) : '<span class="hi">teď</span>'}</td><td class="num">${es.length}</td><td>${Object.entries(sumP(es)).map(([k, v]) => `${fmt(v)}× ${esc(lbl(k))}`).join(', ')}</td></tr>`).join('')}</tbody></table>` : ''}
    <p class="muted">Výnos včetně euforie ${fmt(Math.round(eu * 100))} % a bonusů k produkci (mince +${fmt(bc)} %, zásoby +${fmt(bsup)} %); radnice bez bonusů. Podle mapy QI z posledního otevření ve hře (obnoví se i při výběru nebo spuštění výroby).</p>`;
}
// Situace na mapě QI: otevřené uzly s postupem, cestou od vás a odhadem, co stihnete s akcemi, které máte.
const QI_FIGHT = { regular: 'boj', garrison: 'posádka', 'mini-boss': 'minibos', 'final-boss': 'hlavní bos', stronghold: 'pevnost' };
function qiNodeType(n) {
  const t = n.type || {};
  if (/Fight/.test(t.__class__ || '')) return `${t.armyType === 'defending' ? '🛡' : '⚔'} ${QI_FIGHT[t.fightType] || t.fightType || 'boj'}${t.armyType ? ` <span class="muted">(${t.armyType === 'defending' ? 'obrana' : 'útok'})</span>` : ''}`;
  if (/Donation/.test(t.__class__ || '')) return t.type === 'goods' ? '📦 zboží' : '💰 suroviny';
  return esc(t.type || (t.__class__ || '').replace('GuildRaidsMapNode', '') || '?');
}
// Nejlevnější cesty z uzlu, kde stojíte (Dijkstra přes neblokované uzly; cena = akce za přesun).
function qiPaths(M) {
  const dist = new Map([[M.cur, 0]]), steps = new Map([[M.cur, 0]]), todo = new Set([M.cur]);
  while (todo.size) {
    let u = null;
    for (const x of todo) if (u == null || dist.get(x) < dist.get(u)) u = x;
    todo.delete(u);
    const nu = M.nodes.get(u);
    // přes otevřený (nedokončený) uzel se dál nejde – jen do něj
    if (!nu || (u !== M.cur && nu.state?.state === 'open')) continue;
    for (const c of nu.connectedNodes || []) {
      const v = M.nodes.get(c.targetNodeId);
      if (!v || v.state?.state === 'blocked') continue;
      const nd = dist.get(u) + (c.movementCost?.resources?.guild_raids_action_points || 0);
      if (!dist.has(v.id) || nd < dist.get(v.id)) { dist.set(v.id, nd); steps.set(v.id, steps.get(u) + 1); todo.add(v.id); }
    }
  }
  return { dist, steps };
}
function qiMapHtml() {
  const M = S.qiMap;
  if (!M) return '<p class="muted">Situace na mapě QI se ukáže po otevření mapy QI ve hře.</p>';
  const ap = S.resources.guild_raids_action_points || 0;
  const { dist, steps } = qiPaths(M);
  const open = [...M.nodes.values()].filter((n) => n.state?.state === 'open').map((n) => {
    const cur = n.state.currentProgress || 0, req = n.type?.requiredProgress || 0, ext = S.qiExt?.get(n.id);
    const left = Math.max(0, req - cur), move = n.id === M.cur ? 0 : dist.get(n.id);
    const per = ext?.prog || null, cost = ext?.cost || null;
    const can = cost && move != null ? Math.max(0, Math.floor((ap - move) / cost)) : null;
    return { n, cur, req, left, move, steps: steps.get(n.id), per, cost, can, need: per ? Math.ceil(left / per) : null, star: n.state?.indicator?.value && n.state.indicator.value !== 'none' };
  }).sort((a, b) => b.star - a.star || (a.move ?? 1e9) - (b.move ?? 1e9) || a.left - b.left);
  let h = `<h4>Situace na mapě QI <span class="muted">(${M.live ? 'živě' : 'otevřeno'} ${new Date(M.live || M.t).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' })})</span></h4>`;
  if (!open.length) return h + '<p class="muted">Žádný otevřený uzel.</p>';
  h += `<table><thead><tr><th>Uzel</th><th>Typ</th><th>Postup</th><th class="num">Hráčů</th><th class="num" title="Kolik akcí stojí cesta z uzlu, kde stojíte">Cesta</th><th class="num" title="Akce na jeden boj / dar a kolik postupu přinese (po otevření uzlu ve hře)">Za akci</th><th title="Kolik bojů stihnete s akcemi, které máte (po cestě)">S vašimi akcemi</th></tr></thead><tbody>${open.map((x) =>
    `<tr class="${x.n.id === M.cur ? 'me' : ''}"><td>${x.star ? '⭐ ' : ''}${x.n.id === M.cur ? '👤 ' : ''}<b>${esc(x.n.id)}</b></td><td>${qiNodeType(x.n)}</td>
      <td><b>${fmt(x.cur)}</b>/${fmt(x.req)} <span class="muted">(chybí ${fmt(x.left)}${x.need != null ? `, ~${fmt(x.need)}×` : ''})</span></td><td class="num">${fmt(x.n.state.playersCount || 0)}</td>
      <td class="num">${x.n.id === M.cur ? 'tady' : x.move != null ? `${fmt(x.move)} <span class="muted">(${x.steps}×)</span>` : '–'}</td>
      <td class="num">${x.cost ? `${fmt(x.cost)} → +${fmt(x.per)}` : '<span class="muted" title="Otevřete uzel ve hře">?</span>'}</td>
      <td>${x.move != null && ap < x.move ? 'nedojdete' : x.can != null ? (x.can > 0 ? `<b>${fmt(Math.min(x.can, x.need ?? x.can))}×</b>${x.need != null ? ` <span class="muted">(potřeba ${fmt(x.need)}×)</span>` : ''}` : 'na boj nestačí') : ''}</td></tr>`).join('')}</tbody></table>
    <p class="muted">Vaše akce: ${fmt(ap)}. ⭐ = cíl označený vedením cechu, 👤 = tady stojíte. Cenu boje a postup za něj hra pošle po otevření uzlu (klik na uzel ve hře). Postup se aktualizuje živě.</p>`;
  return h;
}
function viewQI() {
  const r = S.resources, now = nowServer();
  let h = '';
  const qs = qiStatus(now);
  h += `<p class="${qs.run ? '' : 'hi'}">QI: <b>${esc(qs.txt)}</b>${qs.run === false ? ' <span class="muted">– akce a produkce níže platí až pro další QI</span>' : ''}</p>`;
  const next = S.timers.find((t) => t.type === 'outpostProduction' && t.gridId === 'guild_raids');
  const { per, other } = armyFrom(S.boosts, S.entities.values());
  const qa = areaValues(per, 'guild_raids');
  h += `<div class="tiles">
    ${tile('Akce', r.guild_raids_action_points != null ? fmt(r.guild_raids_action_points) : '–', other['guild_raids_action_points_collection|all'] ? `sběr +${fmt(other['guild_raids_action_points_collection|all'])}` : '')}
    ${tile('Měna QI', r.guild_raids_currency != null ? fmt(r.guild_raids_currency) : '–', '')}
    ${tile('Produkce v QI', next ? (next.at > now ? 'za ' + dur(next.at - now) : 'hotová') : '–', '')}
  </div>`;
  h += (S.qiMap ? '<p><button class="fbtn" data-openwin="w_qi" title="Malé samostatné okno se situací na mapě">⚛️ Situace v okně</button></p>' : '') + qiMapHtml();
  h += qiProdHtml(now);
  h += qiPassHtml(now);
  h += `<h4>Armáda v QI</h4><table><thead><tr><th>Útok útočníka</th><th>Obrana útočníka</th><th>Útok obránce</th><th>Obrana obránce</th></tr></thead>
    <tbody><tr>${['aa', 'ad', 'da', 'dd'].map((k) => `<td class="num">${fmt(qa[k])} %</td>`).join('')}</tr></tbody></table>`;
  const qb = Object.entries(other).filter(([k]) => k.startsWith('guild_raids_'));
  if (qb.length) h += `<h4>Bonusy pro QI</h4><table><tbody>${qb.map(([k, v]) => `<tr><td>${esc(BOOST_NAME[k.split('|')[0]] || k.split('|')[0])}</td><td class="num">${fmt(v)}</td></tr>`).join('')}</tbody></table>`;
  const goods = Object.entries(r).filter(([k, v]) => k.startsWith('guild_raids_') && !['guild_raids_action_points', 'guild_raids_currency'].includes(k) && v > 0);
  if (goods.length) h += `<h4>Suroviny QI</h4><p>${goods.map(([k, v]) => `<span class="chip">${esc(resLabel(k).replace(/^guild_raids_/, ''))} <b>${fmt(v)}</b></span>`).join('')}</p>`;
  const qr = S.qiRows?.rows;
  if (qr?.length) {
    h += `<h4>Aktivita cechu v QI</h4><table><thead><tr><th>Člen</th><th class="num">Akce</th><th class="num">Postup</th></tr></thead><tbody>${
      qr.slice().sort((a, b) => (b.progressContribution || 0) - (a.progressContribution || 0)).map((x) => `<tr class="${x.player?.player_id === myId() ? 'me' : ''}"><td>${x.player?.player_id === myId() ? '👤 ' : ''}${esc(x.player?.name || '?')}</td>
        <td class="num">${fmt(x.actionPoints || 0)}</td><td class="num">${fmt(x.progressContribution || 0)}</td></tr>`).join('')}</tbody></table>`;
  } else h += '<p class="muted">Aktivita členů se ukáže po otevření přehledu aktivity v QI ve hře (ukládá se i do Statistiky → Cech).</p>';
  return h;
}

// ---------- Trh: nabídky z TradeService.getTradeOffers (jen čtení – obchod přijímáte ve hře) ----------
// Poměr jako FoE Helper: nabízené / požadované × 2^(rozdíl věků); 1 = férový obchod, > 1 výhodný pro vás.
S.market = null;
Object.assign(H, {
  'TradeService.getTradeOffers'(d) { if (Array.isArray(d)) S.market = { list: d, t: Date.now() }; },
  'TradeService.acceptOfferById'(d) { if (Array.isArray(d)) S.market = { list: d, t: Date.now() }; },
});
let mkGood = ''; // filtr: zboží (nabízené nebo požadované)
function marketRate(o) {
  const ea = ERAS.indexOf(S.goodsEra.get(o.offer?.good_id)), eb = ERAS.indexOf(S.goodsEra.get(o.need?.good_id));
  if (!(o.need?.value > 0)) return null;
  return (o.offer.value / o.need.value) * Math.pow(2, ea >= 0 && eb >= 0 ? ea - eb : 0);
}
function viewMarket() {
  const M = S.market;
  if (!M?.list?.length) return '<p class="muted">Otevřete ve hře trh (nabídky se načtou s otevřením) – rozšíření nabídky jen čte, obchod přijímáte ve hře.</p>';
  const need = researchMissingGoods();
  const stock = (id) => S.resources[id] || 0;
  const goods = [...new Set(M.list.flatMap((o) => [o.offer?.good_id, o.need?.good_id]).filter(Boolean))].sort((a, b) => ERAS.indexOf(S.goodsEra.get(a)) - ERAS.indexOf(S.goodsEra.get(b)) || resLabel(a).localeCompare(resLabel(b)));
  const rows = [];
  for (const o of M.list) {
    const m = o.merchant || {}, self = !!m.is_self;
    if (self ? !cfg.mkOwn : !((cfg.mkNb && m.is_neighbor) || (cfg.mkGuild && m.is_guild_member) || (cfg.mkFriend && m.is_friend))) continue;
    if (mkGood && o.offer?.good_id !== mkGood && o.need?.good_id !== mkGood) continue;
    const r = marketRate(o);
    if (r == null) continue;
    const fair = Math.abs(r - 1) < 1e-9;
    if (!self && ((r > 1 && !cfg.mkAdv) || (fair && !cfg.mkFair) || (r < 1 && !fair && !cfg.mkDis))) continue;
    const afford = stock(o.need.good_id) >= o.need.value;
    if (!self && cfg.mkAfford && !afford) continue;
    const res = need.get(o.offer.good_id) || 0;
    if (!self && cfg.mkResearch && !res) continue;
    rows.push({ o, m, self, r, fair, afford, res });
  }
  rows.sort((a, b) => (b.res > 0) - (a.res > 0) || b.r - a.r || b.o.offer.value - a.o.offer.value);
  const g = (x) => { const e = S.goodsEra.get(x.good_id); return `${goodIcon(x.good_id, 18)} <b>${fmt(x.value)}</b> ${esc(resLabel(x.good_id))}${e ? ` <span class="muted">· ${esc(ERA[e] || e)}</span>` : ''}`; };
  const who = (m) => m.is_self ? 'vy' : [m.is_guild_member && 'cech', m.is_friend && 'přítel', m.is_neighbor && 'soused'].filter(Boolean).join(', ');
  const cb = (k, l, t) => `<label title="${t || ''}"><input type="checkbox" data-cfg="${k}" ${cfg[k] ? 'checked' : ''}> ${l}</label>`;
  const ago = Math.round((Date.now() - M.t) / 60000);
  return `<div class="cfg"><div>Partner: ${cb('mkGuild', 'cech')} ${cb('mkFriend', 'přátelé')} ${cb('mkNb', 'sousedé')} ${cb('mkOwn', 'moje nabídky')}</div>
      <div>Poměr: ${cb('mkAdv', '<span class="ok">výhodné</span>', 'Dostanete víc, než dáte (po přepočtu věků)')} ${cb('mkFair', 'férové 1:1')} ${cb('mkDis', '<span class="hi">nevýhodné</span>')}</div>
      <div>${cb('mkAfford', 'jen na co mám')} ${cb('mkResearch', 'jen zboží, které chybí do výzkumu 🔬', 'Nabízené zboží chybí na výzkum do konce dalšího věku (záložka Výzkum)')}</div>
      <div>Zboží: <select data-mkgood><option value="">všechno</option>${goods.map((x) => `<option value="${esc(x)}" ${x === mkGood ? 'selected' : ''}>${esc(resLabel(x))}${need.has(x) ? ' 🔬' : ''}</option>`).join('')}</select></div></div>
    <p class="muted">${fmt(rows.length)} z ${fmt(M.list.length)} nabídek · načteno před ${ago < 1 ? 'chvílí' : `${ago} min`} (aktualizuje se při otevření trhu ve hře)</p>
    ${rows.length ? `<table class="pt"><thead><tr><th>Hráč</th><th>Dostanete</th><th>Dáte</th><th class="num">Poměr</th><th class="num" title="Kolik požadovaného zboží máte">Máte</th></tr></thead><tbody>${rows.slice(0, 200).map(({ o, m, self, r, fair, afford, res }) =>
      `<tr class="${self ? 'me' : afford ? '' : 'muted'}"><td>${esc(m.name || '?')} <span class="muted">${esc(who(m))}</span></td>
        <td>${g(o.offer)}${res ? ` <span title="Na výzkum chybí ${fmt(res)}">🔬</span>` : ''}</td><td>${g(o.need)}</td>
        <td class="num ${fair ? '' : r > 1 ? 'ok' : 'hi'}">${dec((Math.round(r * 100) / 100).toFixed(2))}</td>
        <td class="num ${afford ? '' : 'hi'}">${fmt(stock(o.need.good_id))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Žádná nabídka neodpovídá filtru.</p>'}
    <p class="muted">Poměr = dostanete / dáte × 2<sup>rozdíl věků</sup> (zboží o věk vyšší má dvojnásobnou hodnotu) – 1 = férový obchod, víc = výhodný pro vás. 🔬 = zboží chybí na výzkum do konce dalšího věku. Šedě = nemáte dost zboží.</p>`;
}

// ---------- Přehled dne: co je hotové, co brzy vyprší a co zbývá – vše z dat, která už rozšíření má ----------
let dayShown = false;
// Odhad zásoby s doplňováním (QI akce, pokusy expedice) – stejný výpočet jako upozornění na plnou zásobu.
function refillNow(id) {
  const rf = S.resRefill?.get(id), v = S.resources[id];
  if (v == null) return null;
  if (!rf) return { v, max: null };
  const st = fullSeen[id], boost = rf.boost ? (S.boosts || []).filter((b) => b.type === rf.boost).reduce((a, b) => a + (b.value || 0), 0) : 0;
  const perSec = (rf.amount + boost) / rf.interval, t = st && st.v === v ? st.t : Date.now();
  return { v: Math.min(rf.max, Math.floor(v + perSec * (Date.now() - t) / 1000)), max: rf.max };
}
function viewDay() {
  if (!S.entities.size) return '<p class="muted">Načtěte hru (F5) – přehled se poskládá z dat, která hra pošle při načtení.</p>';
  const now = nowServer(), rows = [];
  const go = (t) => (tabVisible(t) ? ` <button class="fbtn" data-goto="${t}">→</button>` : '');
  const row = (ico, label, val, cls, t, tip) => rows.push(`<tr class="${cls || ''}"><td>${ico}</td><td${tip ? ` title="${esc(tip)}"` : ''}>${label}</td><td>${val}${t ? go(t) : ''}</td></tr>`);
  // Produkce ve městě
  let ready = 0, next = null, nextN = 0;
  for (const e of S.entities.values()) {
    const at = e.state?.__class__ === 'ProducingState' ? e.state.next_state_transition_at : null;
    if (e.state?.__class__ === 'ProductionFinishedState' || (at && at <= now)) ready++;
    else if (at) { if (next == null || at < next - 60) { next = at; nextN = 1; } else if (Math.abs(at - next) <= 60) nextN++; }
  }
  row('🏭', 'Produkce ve městě', `${ready ? `<b class="ok">${fmt(ready)} hotovo k vybrání</b>` : 'nic hotového'}${next ? ` · další za ${dur(next - now)}${nextN > 1 ? ` (${fmt(nextN)} budov)` : ''}` : ''}`, ready ? '' : 'muted', 'prod');
  // Rozestavěné budovy
  for (const x of constructions().filter((c) => c.at > now - 3600)) row('🏗️', `Stavba – ${esc(x.name)}${x.grid ? ` (${esc(x.grid)})` : ''}`, x.at <= now ? '<b class="ok">hotovo</b>' : `za ${dur(x.at - now)}`, x.at <= now ? '' : 'muted');
  // Osada / QI – časovače produkce
  for (const t of S.timers || []) if (t.type === 'outpostProduction') row('🏝️', `${GRID[t.gridId] || t.gridId} – produkce`, t.at <= now ? '<b class="ok">hotovo</b>' : `za ${dur(t.at - now)}`, t.at <= now ? '' : 'muted', t.gridId === 'cultural_outpost' ? 'osada' : null);
  // Hospody
  if (S.taverns.length) {
    const free = S.taverns.filter((t) => !['alreadyVisited', 'noChair', 'isSitting'].includes(t.state) || (t.state === 'alreadyVisited' && t.nextVisitTime && t.nextVisitTime <= now)).length;
    const mine = S.myTavern ? ` · vaše ${S.myTavern.sitting}/${S.myTavern.unlocked}${S.myTavern.sitting >= S.myTavern.unlocked ? ' <b class="hi">plná – vyberte</b>' : ''}` : '';
    row('🍺', 'Hospody přátel', `${free ? `<b class="ok">${fmt(free)} k návštěvě</b>` : 'nic volného'}${mine}`, free || /plná/.test(mine) ? '' : 'muted', 'tav');
  }
  // Příhody
  const inc = typeof activeIncidents === 'function' ? activeIncidents() : 0;
  if (S.incidents) row('🎁', 'Příhody ve městě', inc ? `<b class="ok">${fmt(inc)} aktivních</b>` : 'žádné', inc ? '' : 'muted', 'inc');
  // Expedice a QI: zbývající pokusy / akce a konec
  const E = loadEnds();
  const ge = refillNow('guild_expedition_attempt');
  if (ge) row('🧭', 'Expedice – pokusy', `<b>${fmt(ge.v)}</b>${ge.max ? ` / ${fmt(ge.max)}${ge.v >= ge.max ? ' <b class="hi">plné – přírůstek propadá</b>' : ''}` : ''}${E.ge?.end > now ? ` · konec za ${durLong(E.ge.end - now)}` : ''}`, ge.v ? '' : 'muted', 'ge');
  const qi = refillNow('guild_raids_action_points'), qs = qiStatus(now);
  if (qs.run) row('🌀', 'QI – akce', qi ? `<b>${fmt(qi.v)}</b>${qi.max ? ` / ${fmt(qi.max)}${qi.v >= qi.max ? ' <b class="hi">plné – přírůstek propadá</b>' : ''}` : ''} · ${esc(qs.txt)}` : esc(qs.txt), qi?.v ? '' : 'muted', 'qi');
  else row('🌀', 'QI', esc(qs.txt), 'muted', 'qi');
  // GBG
  if (S.gbg) {
    const end = S.gbg.endsAt || S.gbg.endTime;
    row('⚔️', 'GBG', `${end && end > now ? `probíhá, konec za ${durLong(end - now)}` : 'probíhá'}${S.attrition?.level != null ? ` · opotřebení ${fmt(S.attrition.level)}` : ''}`, '', 'gbg');
  }
  // Limitované budovy
  if (S.invLoaded) {
    const lims = limitedList(), soon = lims.filter((l) => !l.decayed && l.at && l.at > now && l.at - now < 86400), can = lims.filter((l) => l.decayed && limCan(l));
    if (soon.length || can.length) row('⏳', 'Limitované budovy', [soon.length && `<b class="hi">${fmt(soon.length)} vyprší do 24 h</b> (${esc(soon.slice(0, 3).map((l) => l.name).join(', '))}${soon.length > 3 ? '…' : ''})`, can.length && `${fmt(can.length)} vypršelých lze pozvednout`].filter(Boolean).join(' · '), '', 'prod');
  }
  // Událost: hlavní cena a lístky / zvonky
  for (const [ctx, pv] of Object.entries(S.evPrev || {})) {
    const gp = pv.teaserPrizes?.grandPrizes?.[0];
    if (!gp) continue;
    const res = ctx === 'halloween_event' ? 'halloween_ticket' : S.presents?.context === ctx ? S.presents.presentOpenResource : null;
    row('🎪', 'Událost – hlavní cena', `<b>${fmt(gp.currentPoints || 0)} / ${fmt(gp.totalNeedPoints || 0)}</b>${res && S.resources[res] != null ? ` · ${esc(resLabel(res))} ${fmt(S.resources[res])}` : ''}`, '', 'ev');
  }
  // FP
  const fp = (S.resources.strategy_points || 0), pk = S.packageFP || 0;
  row('🔷', 'Forge body', `<b>${fmt(fp)}</b> v liště${pk ? ` + ${fmt(pk)} v balíčcích` : ''}`, '', 'res');
  // Upozornění
  if (S.unread) row('🔔', 'Nepřečtená upozornění', `<b>${fmt(S.unread)}</b>`, '', 'alerts');
  return `<table class="day"><tbody>${rows.join('')}</tbody></table>
    <p><label><input type="checkbox" data-cfg="dayPopup" ${cfg.dayPopup ? 'checked' : ''}> otevřít přehled samo po načtení hry</label></p>
    <p class="muted">Vše z dat, která hra posílá při načtení a hraní – hospody, příhody nebo GBG se objeví, až je hra pošle (třeba po otevření). → otevře podrobnou záložku.</p>`;
}
// Po načtení hry jednou otevřít okno přehledu (když je zapnuté).
function dayWatch() {
  if (dayShown || !cfg.dayPopup || !S.entities.size) return;
  dayShown = true;
  // chvíli počkat, ať stihnou dorazit další data (hospody, příhody, časovače)
  setTimeout(() => { if (cfg.uiBar) openTabWin('den'); else { tab = 'den'; open = true; render(); } }, 3000);
}

// ===================== Obchod (předměty) =====================
// Pomocník k obchodu, který máte ve hře otevřený: co si můžete dovolit, kolik kusů, co je zamčené a čím se odemkne.
// U obchodu GBG se k měně připočte odměna za současné umístění cechu (z žebříčku GBG). Nic se nekupuje – jen čte.
let shopSel = { q: '', afford: false };
function storeNeeds(slot) {
  const out = [];
  for (const c of slot.unlockConditions || []) {
    if (c.type === 'resource_spend') for (const [r, a] of Object.entries(c.resourcesVO?.resources || {})) { if (r !== '__class__') out.push({ have: S.store.prog[`${c.type}#${r}`] || 0, need: a, label: `utratit ${resLabel(r)}` }); }
    else if (c.type === 'grand_prize_progress') out.push({ have: S.store.prog[`${c.type}#${c.context}`] || 0, need: c.amount || 0, label: 'postup hlavní ceny' });
    else if (c.type === 'rarity') { const r = c.rarityPurchase?.rarity?.value; out.push({ have: S.store.prog[`${c.type}#${r}`] || 0, need: c.rarityPurchase?.amount || 0, label: `koupit předměty (${r})` }); }
  }
  return out;
}
function gbgShopBonus() {
  const g = S.gbg;
  if (!g || !S.store || g.storeId == null || g.storeId !== S.store.id) return null;
  const parts = (g.battlegroundParticipants || []).slice().sort((a, b) => (b.victoryPoints || 0) - (a.victoryPoints || 0));
  const me = gbgMe(), rank = parts.findIndex((p) => p.participantId === me) + 1;
  const e = rank ? (S.gbgLb || []).find((x) => x.rank === rank) : null;
  const bonus = {};
  for (const r of e?.reward?.playerRewards || []) if (r.type === 'resource' && r.subType) bonus[r.subType] = (bonus[r.subType] || 0) + (r.amount || 0);
  return { rank, bonus, known: !!e };
}
// Hodnota budovy z obchodu podle Ratingu (budova nebo fragment budovy): skóre na pole, FP a zboží za den.
function shopValue(rw) {
  const r = rw?.subType === 'fragment' ? rw.assembledReward : rw;
  if (!r || r.type !== 'building') return null;
  const cid = [r.subType, String(r.id || '').split('#')[0]].find((x) => x && S.ent.has(x));
  if (!cid) return null;
  const sz = S.ent.get(cid);
  try {
    const x = rateOne({ cityentity_id: cid, type: sz.type, level: ERAS.indexOf(S.player?.era), state: {} }, sz, rateW().filter((t) => t.on && t.per > 0), rateBs());
    return { score: x.score, fp: x.v?.strategy_points || 0, goods: (x.v?.g_prev || 0) + (x.v?.g_cur || 0) + (x.v?.g_next || 0), frag: rw.subType === 'fragment' ? rw.requiredAmount : null, w: sz.w, l: sz.l };
  } catch { return null; }
}
function viewShop() {
  const st = S.store;
  if (!st) return '<p class="muted">Otevřete ve hře obchod (události, GBG, antikvář…) – pomocník ukáže, co si můžete dovolit a co je zamčené. Nic nekupuje.</p>';
  const meta = S.storeMeta?.get(st.id);
  const disc = st.refreshAt && st.refreshAt - nowServer() < 86400;
  const gb = gbgShopBonus();
  const stock = (r) => (S.resources[r] || 0);
  const cost = (sl, a) => Math.ceil(a * (1 - (disc ? sl.discount || 0 : 0)));
  const cur = [...new Set(st.slots.flatMap((sl) => Object.keys(sl.baseCost?.resources || {}).filter((k) => k !== '__class__')))];
  const q = normTxt(shopSel.q);
  const rows = st.slots.map((sl) => {
    const rw = sl.reward || {};
    const costs = Object.entries(sl.baseCost?.resources || {}).filter(([k]) => k !== '__class__').map(([k, a]) => [k, cost(sl, a)]);
    const left = sl.purchaseLimit ? sl.purchaseLimit.remainingPurchases || 0 : Infinity;
    const needs = storeNeeds(sl), locked = needs.some((n) => n.have < n.need), sold = !!(sl.purchaseLimit?.maxPurchases && !left);
    const can = costs.length ? Math.min(left, ...costs.map(([k, a]) => (a > 0 ? Math.floor(stock(k) / a) : Infinity))) : 0;
    const canB = gb?.known ? Math.min(left, ...costs.map(([k, a]) => (a > 0 ? Math.floor((stock(k) + (gb.bonus[k] || 0)) / a) : Infinity))) : can;
    return { sl, rw, val: shopValue(rw), costs, left, needs, locked, sold, can, canB, name: `${rw.amount > 1 ? fmt(rw.amount) + '× ' : ''}${rw.name || rw.id || '?'}` };
  }).filter((r) => (!q || normTxt(r.name).includes(q)) && (!shopSel.afford || (!r.locked && !r.sold && r.canB > 0)));
  let h = `<p><b>${esc(meta?.name || meta?.title || st.id || 'Obchod')}</b>${st.refreshAt ? ` · obnoví se za ${durLong(st.refreshAt - nowServer())}` : ''}${disc ? ' · <span class="ok">slevy platí</span>' : ''}</p>
    <p>${cur.map((k) => `${esc(resLabel(k))}: <b>${fmt(stock(k))}</b>${gb?.known && gb.bonus[k] ? ` <span class="ok" title="Odměna za umístění cechu v GBG: ${gb.rank}.">+${fmt(gb.bonus[k])}</span>` : ''}`).join(' · ')}</p>
    ${gb && !gb.known ? '<p class="muted">Obchod GBG: otevřete ve hře žebříček GBG – připočte se odměna za současné umístění cechu.</p>' : ''}
    <div class="cfg"><input type="text" data-input="shopQ" value="${esc(shopSel.q)}" placeholder="Hledat předmět" style="width:180px"> <label><input type="checkbox" data-shopopt="afford" ${shopSel.afford ? 'checked' : ''}> jen co si můžu dovolit</label></div>
    <table><thead><tr><th>Předmět</th><th>Cena</th><th class="num" title="Kolik kusů si můžete koupit z toho, co máte">Lze koupit</th><th class="num">Zbývá nákupů</th><th title="Skóre z Ratingu na pole a FP / zboží za den (budovy a fragmenty budov)">Hodnota</th><th>Stav</th></tr></thead><tbody>${rows.map((r) =>
      `<tr class="${r.sold ? 'muted' : r.locked ? '' : r.can > 0 ? 'safe' : r.canB > 0 ? 'short' : ''}"><td>${esc(r.name)}</td><td>${r.costs.map(([k, a]) => `${fmt(a)} ${esc(resLabel(k))}`).join(' + ')}${disc && r.sl.discount ? ` <span class="ok">−${Math.round(r.sl.discount * 100)} %</span>` : ''}</td>
        <td class="num">${r.sold || r.locked ? '' : r.can === Infinity ? '∞' : `<b>${fmt(r.can)}</b>${r.canB > r.can ? ` <span class="ok" title="s odměnou za umístění v GBG">(${r.canB === Infinity ? '∞' : fmt(r.canB)})</span>` : ''}`}</td>
        <td class="num">${r.left === Infinity ? '' : fmt(r.left)}</td>
        <td>${r.val ? `<b>${dec(r.val.score.toFixed(2))}</b> <span class="muted">${r.val.w}×${r.val.l}${r.val.fp ? ` · ${fmt(Math.round(r.val.fp))} FP` : ''}${r.val.goods ? ` · ${fmt(Math.round(r.val.goods))} zb.` : ''}${r.val.frag ? ` · ${r.val.frag} frag. na kus` : ''}</span>` : ''}</td>
        <td>${r.sold ? 'vyprodáno' : r.locked ? `🔒 ${r.needs.filter((n) => n.have < n.need).map((n) => `${esc(n.label)} ${fmt(n.have)}/${fmt(n.need)}`).join(', ')}` : r.can > 0 ? '✓' : r.canB > 0 ? 'jen s odměnou GBG' : 'málo měny'}</td></tr>`).join('')}</tbody></table>
    <p class="muted">Zeleně si můžete koupit hned, oranžově až s odměnou za umístění v GBG. Ceny se slevou, jen když se obchod obnoví do 24 h (jako ve hře).</p>`;
  return h;
}

// ===================== Vztahy: kdo vám oplácí pomoc =====================
// Z historie radnice (kdo vás motivoval, kdo seděl ve vaší hospodě), z vašich vlastních akcí (motivace, návštěva hospody,
// vklady do cizích VB) a z pořadí vašich VB (kdo vkládal k vám). Vše jen čtené, uložené v prohlížeči pro každý svět.
const SOC_KEY = 'foeReaderSocial', SOC_DAYS = 60;
let socCache = null, socSel = { days: 30, who: 'friends' };
function socLoad() {
  if (socCache) return socCache;
  try { socCache = JSON.parse(localStorage.getItem(SOC_KEY) || '{}'); } catch { socCache = {}; }
  socCache.p ||= {}; socCache.ev ||= []; socCache.tv ||= [];
  return socCache;
}
let socSaveT = null;
function socSave() {
  clearTimeout(socSaveT);
  socSaveT = setTimeout(() => {
    const v = socLoad(), cut = Date.now() - SOC_DAYS * 86400e3;
    for (const p of Object.values(v.p)) for (const k of ['mIn', 'mOut', 'tIn', 'tOut']) if (p[k]) p[k] = p[k].filter((t) => t > cut);
    v.ev = v.ev.slice(-3000); v.tv = v.tv.slice(-1000);
    try { localStorage.setItem(SOC_KEY, JSON.stringify(v)); } catch { /* ignore */ }
  }, 500);
}
function socP(pid, name, op) {
  const v = socLoad();
  const p = (v.p[pid] ||= {});
  if (name) p.n = name;
  if (op) { if (op.is_friend != null) p.fr = !!op.is_friend; if (op.is_guild_member != null) p.gu = !!op.is_guild_member; if (op.is_neighbor != null) p.nb = !!op.is_neighbor; }
  return p;
}
// „today at 9:58 pm“, „dnes v 18:57 hod“, „včera v …“ → přibližný čas události
function socWhen(e, live) {
  if (live) return Date.now();
  const d = String(e.date || '').toLowerCase();
  if (/today|dnes|dziś|heute|aujourd/.test(d)) return Date.now();
  if (/yesterday|včera|wczoraj|gestern|hier/.test(d)) return Date.now() - 86400e3;
  return Date.now() - 2 * 86400e3;
}
function socEvent(e, live) {
  const op = e.other_player, pid = op?.player_id;
  if (pid == null || e.id == null) return;
  const v = socLoad();
  socP(pid, op.name, op); // jméno a vztah (přítel / cech / soused) i z ostatních událostí
  if (v.ev.includes(e.id)) return;
  let k = null;
  if (e.type === 'social_interaction' && /motivate|polish|polivate/.test(e.interaction_type || '') && !/failed/.test(e.interaction_type || '')) k = 'mIn';
  else if (e.type === 'friend_tavern_sat_down') k = 'tIn';
  if (!k) return;
  v.ev.push(e.id);
  (socP(pid, op.name, op)[k] ||= []).push(socWhen(e, live));
  socSave();
}
// moje motivace (requestData = [hráč, …])
function socMyMotivate(pid) {
  if (typeof pid !== 'number') return;
  (socP(pid, S.players.get(pid)?.name)).mOut ||= [];
  socP(pid).mOut.push(Date.now());
  socSave();
}
// moje návštěvy hospod: hospoda přešla do stavu „navštíveno“ s novým časem další návštěvy
function socTaverns(list) {
  const v = socLoad();
  for (const t of list || []) {
    if (t.state !== 'alreadyVisited' || t.ownerId == null || !t.nextVisitTime) continue;
    const key = `${t.ownerId}:${t.nextVisitTime}`;
    if (v.tv.includes(key)) continue;
    v.tv.push(key);
    (socP(t.ownerId, S.players.get(t.ownerId)?.name).tOut ||= []).push(Date.now());
  }
  socSave();
}
// FP: cizí vklady do mých VB (z pořadí) a moje vklady do cizích (z požadavku na vklad)
function socGbIn(rows, entityId) {
  const e = S.entities.get(entityId);
  if (!e) return;
  for (const r of rows || []) {
    const pid = r.player?.player_id;
    if (pid == null || pid === myId() || !(r.forge_points > 0)) continue;
    const p = socP(pid, r.player.name);
    (p.gIn ||= {})[`${entityId}:${e.level}`] = r.forge_points;
  }
  socSave();
}
function socGbOut(ownerId, entityId, level, fp) {
  if (typeof ownerId !== 'number' || !(fp > 0)) return;
  const p = socP(ownerId, S.players.get(ownerId)?.name);
  const k = `${entityId}:${level}`;
  (p.gOut ||= {})[k] = (p.gOut[k] || 0) + fp;
  socSave();
}
function viewSocial() {
  const v = socLoad(), cut = Date.now() - socSel.days * 86400e3;
  const cnt = (a) => (a || []).filter((t) => t > cut).length;
  const sum = (o) => Object.values(o || {}).reduce((a, x) => a + x, 0);
  const rel = (pid, p) => {
    const sp = S.players.get(+pid) || {};
    return { fr: sp.friends || p.fr, gu: sp.guildMembers || p.gu, nb: sp.neighbours || p.nb };
  };
  const rows = Object.entries(v.p).map(([pid, p]) => {
    const r = rel(pid, p);
    return { pid: +pid, name: p.n || S.players.get(+pid)?.name || `#${pid}`, ...r, mIn: cnt(p.mIn), mOut: cnt(p.mOut), tIn: cnt(p.tIn), tOut: cnt(p.tOut), gIn: sum(p.gIn), gOut: sum(p.gOut) };
  });
  // přátelé ze seznamu, se kterými se nic neděje
  for (const [pid, sp] of S.players) if (sp.friends && !v.p[pid]) rows.push({ pid, name: sp.name || `#${pid}`, fr: true, gu: sp.guildMembers, nb: sp.neighbours, mIn: 0, mOut: 0, tIn: 0, tOut: 0, gIn: 0, gOut: 0 });
  const sel = rows.filter((r) => (socSel.who === 'all' || (socSel.who === 'friends' && r.fr) || (socSel.who === 'guild' && r.gu)) && r.pid !== myId()
    && (r.fr || r.mIn || r.mOut || r.tIn || r.tOut || r.gIn || r.gOut));
  for (const r of sel) { r.give = r.mIn + r.tIn; r.take = r.mOut + r.tOut; r.bal = r.give - r.take; }
  sel.sort((a, b) => a.bal - b.bal || a.give - b.give || a.name.localeCompare(b.name));
  const btn = (k, val, l) => `<button class="fbtn ${socSel[k] === val ? 'on' : ''}" data-soc="${k}:${val}">${l}</button>`;
  let h = `<p class="muted">Kdo vám pomáhá a komu pomáháte vy: motivace, posezení v hospodě a FP do Velkých budov. Sbírá se z historie radnice (otevřete ji ve hře), z vašich akcí a z pořadí vašich VB – od instalace této verze, v tomto prohlížeči.</p>
    <div class="cfg">${btn('who', 'friends', 'Přátelé')}${btn('who', 'guild', 'Cech')}${btn('who', 'all', 'Všichni')} · ${btn('days', 7, '7 dní')}${btn('days', 30, '30 dní')}${btn('days', 60, '60 dní')}</div>`;
  if (!sel.length) return h + '<p class="muted">Zatím žádná data – otevřete ve hře historii událostí na radnici a seznam přátel.</p>';
  const none = sel.filter((r) => r.fr && !r.give && !r.take && !r.gIn && !r.gOut);
  const act = sel.filter((r) => !none.includes(r));
  h += `<table><thead><tr><th>Hráč</th><th class="num" title="Kolikrát vás motivoval">Motivoval vás</th><th class="num" title="Kolikrát jste ho motivovali vy">Vy jeho</th><th class="num" title="Kolikrát seděl ve vaší hospodě">V hospodě u vás</th><th class="num" title="Kolikrát jste seděli v jeho hospodě">Vy u něj</th><th class="num" title="FP do vašich VB (podle pořadí, které jste viděli)">FP k vám</th><th class="num" title="Vaše FP do jeho VB">FP od vás</th><th>Bilance</th></tr></thead><tbody>${act.map((r) => {
    const st = r.take && !r.give ? ['loss', 'neoplácí'] : r.give > r.take * 2 && r.give >= 3 ? ['safe', 'pomáhá víc'] : ['', ''];
    return `<tr class="${st[0]}"><td>${esc(r.name)} <span class="muted">${[r.gu && 'cech', r.fr && 'přítel', r.nb && 'soused'].filter(Boolean).join(', ')}</span></td>
      <td class="num">${r.mIn || ''}</td><td class="num">${r.mOut || ''}</td><td class="num">${r.tIn || ''}</td><td class="num">${r.tOut || ''}</td>
      <td class="num">${r.gIn ? fmt(r.gIn) : ''}</td><td class="num">${r.gOut ? fmt(r.gOut) : ''}</td><td>${st[1] ? `<b>${st[1]}</b> ` : ''}<span class="muted">${r.bal > 0 ? '+' : ''}${r.bal}</span></td></tr>`;
  }).join('')}</tbody></table>`;
  if (none.length) h += `<p><b>Přátelé bez jakékoli interakce</b> (${none.length}): <span class="muted">${none.slice(0, 60).map((r) => esc(r.name)).join(', ')}${none.length > 60 ? ' …' : ''}</span></p>`;
  h += '<p class="muted">Bilance = (motivace + hospoda od něj) − (od vás). Červeně hráči, kterým pomáháte, ale nic nevrací. Historie radnice ukazuje jen posledních pár dní – čím častěji ji otevřete, tím přesnější čísla.</p>';
  return h;
}

// ===================== Historičtí spojenci =====================
// Úroveň, rarita a maximum, budova, bonusy; kolik úrovní koupí svitky (výcvikové příručky), které máte,
// a doporučení, do koho je dát, aby přinesly nejvíc bonusů (váhy z Ratingu). Ceny a bonusy z metadat hry (allies).
const ALLY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const ALLY_RAR_CS = { common: 'běžný', uncommon: 'neobvyklý', rare: 'vzácný', epic: 'epický', legendary: 'legendární' };
const allyRarity = (a) => a.rarity?.value ?? a.rarity;
const allyMax = (a) => S.allyRar?.get(allyRarity(a))?.maxLevel ?? Infinity;
const allyCost = (a, level) => Object.entries(S.allyMeta?.get(a.allyId)?.levelUpCosts?.[level]?.resources || {}).filter(([k]) => k !== '__class__');
function allyBoostsAt(a, level) {
  if (level === a.level && a.currentLevel?.boosts?.length) return a.currentLevel.boosts;
  if (level === a.level + 1 && a.nextLevel?.boosts?.length) return a.nextLevel.boosts;
  const rank = ALLY_ORDER.indexOf(allyRarity(a));
  const info = (S.allyMeta?.get(a.allyId)?.rarityInfo || []).filter((r) => { const k = ALLY_ORDER.indexOf(r.rarity?.value ?? r.rarity); return k >= 0 && k <= rank; });
  return info.flatMap((r) => (r.rarityBoosts || []).map((b) => b.boost?.[level]).filter(Boolean));
}
// hodnota bonusů v bodech Ratingu (útok/obrana útočníka i obránce podle vah)
function allyScore(boosts) {
  const W = new Map(rateW().filter((t) => t.on && t.per > 0).map((t) => [t.k, t.per]));
  let sc = 0;
  for (const b of boosts || []) {
    const parts = BOOST_PARTS[b.type] || GB_BOOST_PARTS[b.type], f = b.targetedFeature || 'all';
    for (const p of parts || [b.type]) { const per = W.get(`${p}-${f}`) ?? W.get(p); if (per) sc += (b.value || 0) / per; }
  }
  return sc;
}
function allyPlan(a, stock) {
  const left = { ...stock };
  let level = a.level || 1, cost = 0;
  const max = allyMax(a);
  for (; level < max; level++) {
    const price = allyCost(a, level + 1);
    if (!price.length || price.some(([id, n]) => (left[id] || 0) < n)) break;
    for (const [id, n] of price) { left[id] -= n; cost += n; }
  }
  const next = level < max ? allyCost(a, level + 1) : [];
  return { to: level, cost, missing: next.length ? next.reduce((x, [id, n]) => x + Math.max(0, n - (left[id] || 0)), 0) : null, res: next[0]?.[0] || allyCost(a, (a.level || 1) + 1)[0]?.[0] || null };
}
// doporučení: svitky postupně do úrovně, která přinese nejvíc bodů bonusu na svitek
function allyAdvice(list, stock) {
  const left = { ...stock }, lv = new Map(list.map((a) => [a.id, a.level || 1])), plus = new Map();
  for (let guard = 0; guard < 5000; guard++) {
    let best = null;
    for (const a of list) {
      const L = lv.get(a.id);
      if (L >= allyMax(a)) continue;
      const price = allyCost(a, L + 1);
      if (!price.length || price.some(([id, n]) => (left[id] || 0) < n)) continue;
      const c = price.reduce((x, [, n]) => x + n, 0), gain = allyScore(allyBoostsAt(a, L + 1)) - allyScore(allyBoostsAt(a, L));
      const r = gain / Math.max(1, c);
      if (gain > 0 && (!best || r > best.r)) best = { a, price, r };
    }
    if (!best) break;
    for (const [id, n] of best.price) left[id] -= n;
    lv.set(best.a.id, lv.get(best.a.id) + 1);
    plus.set(best.a.id, (plus.get(best.a.id) || 0) + 1);
  }
  return plus;
}
function viewAllies() {
  const list = [...(S.allies?.values() || [])];
  if (!list.length) return '<p class="muted">Spojenci se načtou s hrou (ubytovaní) a po otevření okna spojenců ve hře (všichni).</p>';
  const resIds = new Set(list.flatMap((a) => allyCost(a, (a.level || 1) + 1).map(([id]) => id)));
  const stock = Object.fromEntries([...resIds].map((id) => [id, S.resources[id] || 0]));
  const adv = S.allyMeta ? allyAdvice(list, stock) : new Map();
  const bl = (bs) => (bs || []).map((b) => { const parts = BOOST_PARTS[b.type] || GB_BOOST_PARTS[b.type], f = b.targetedFeature || 'all';
    return `${parts ? parts.map((x) => rateShort(`${x}-${f}`)).join('/') : esc(resLabel(b.type))} +${fmt(b.value)}${parts ? ' %' : ''}`; }).join(', ');
  const rows = list.map((a) => ({ a, p: S.allyMeta ? allyPlan(a, stock) : null, ent: a.mapEntityId != null ? S.entities.get(a.mapEntityId) : null }))
    .sort((x, y) => (adv.get(y.a.id) || 0) - (adv.get(x.a.id) || 0) || ALLY_ORDER.indexOf(allyRarity(y.a)) - ALLY_ORDER.indexOf(allyRarity(x.a)) || (y.a.level || 0) - (x.a.level || 0));
  let h = `<p>${[...resIds].map((id) => `${esc(resLabel(id))}: <b>${fmt(stock[id])}</b>`).join(' · ') || ''}</p>`;
  if (!S.allyMeta) h += '<p class="muted">Ceny úrovní přijdou s metadaty hry (obnovte hru) – zatím jen seznam.</p>';
  if (adv.size) h += `<p>💡 Nejvíc bonusů za svitky: ${[...adv].sort((a, b) => b[1] - a[1]).map(([id, n]) => `<b>${esc(S.names.get(S.allies.get(id).allyId) || S.allies.get(id).allyId)}</b> +${n}`).join(' · ')} <span class="muted">(podle vah Ratingu, postupně úroveň s nejvyšším přínosem na svitek)</span></p>`;
  h += `<table><thead><tr><th>Spojenec</th><th>Rarita</th><th class="num">Úroveň</th><th>Budova</th><th>Bonusy teď</th><th title="Kolik úrovní koupí svitky, které máte (každý spojenec zvlášť)">Se svitky</th><th class="num">Cena</th><th class="num" title="Kolik svitků chybí do další úrovně po nákupu">Chybí do další</th></tr></thead><tbody>${rows.map(({ a, p, ent }) => {
    const max = allyMax(a), name = S.names.get(a.allyId) || a.allyId;
    return `<tr class="${adv.get(a.id) ? 'safe' : ''}"><td><b>${esc(name)}</b></td><td>${esc(ALLY_RAR_CS[allyRarity(a)] || allyRarity(a) || '')}</td><td class="num">${fmt(a.level || 1)}${max !== Infinity ? `<span class="muted">/${fmt(max)}</span>` : ''}</td>
      <td>${ent ? findLink(esc(entName(ent.cityentity_id)), ent.cityentity_id) : '<span class="muted">neubytovaný</span>'}</td><td class="muted">${bl(allyBoostsAt(a, a.level || 1))}</td>
      <td>${!p ? '?' : p.to > (a.level || 1) ? `<b>→ ${fmt(p.to)}</b> <span class="muted">(+${p.to - (a.level || 1)})</span>` : (a.level || 1) >= max ? '<span class="ok">max</span>' : '–'}</td>
      <td class="num">${p?.cost ? fmt(p.cost) : ''}</td><td class="num">${p?.missing != null ? fmt(p.missing) : ''}</td></tr>`;
  }).join('')}</tbody></table>
    <p class="muted">„Se svitky“ = kam se spojenec dostane, když mu dáte všechny svitky, které máte (každý řádek zvlášť). 💡 rozdělí svitky mezi spojence tak, aby přinesly nejvíc bodů bonusů podle vah z Ratingu. Zeleně spojenci z doporučení.</p>`;
  return h;
}
