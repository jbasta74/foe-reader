// FoE Reader – panel-production.js
// Bonusy, snímky statistik, produkce, denní přehled výroby, rating efektivity.
// Soubory panel-*.js se načítají v pořadí z manifestu a sdílejí globální rozsah izolovaného světa content scriptu.
'use strict';
// ---------- Bonusy ----------
const BOOST_PARTS = {
  att_boost_attacker: ['aa'], def_boost_attacker: ['ad'], att_boost_defender: ['da'], def_boost_defender: ['dd'],
  att_def_boost_attacker: ['aa', 'ad'], att_def_boost_defender: ['da', 'dd'],
  att_def_boost_attacker_defender: ['aa', 'ad', 'da', 'dd'],
};
// Bonusy Velkých budov NEJSOU v BoostService.getAllBoosts – jsou jen v entity.bonuses
// (bonusCategory = passiveBonus). Mapování ověřeno proti radnici.
const GB_BOOST_PARTS = {
  military_boost: ['aa', 'ad'],            // Zeus, Saturn VI Gate CENTAURUS
  advanced_tactics: ['aa', 'ad', 'da', 'dd'], // Space Carrier, HYDRA, Himeji
  fierce_resistance: ['da', 'dd'],         // Observatory, PEGASUS
  attacker_defense_boost: ['ad'],          // Château (Exp.), Himeji (GBG)
  defender_attack_boost: ['da'],           // Archa (GBG), Blue Galaxy (Exp.)
  defense_boost: ['dd'],                   // Observatory (GBG), Zeus (Exp.)
  attacker_attack_boost: ['aa'], defender_defense_boost: ['dd'],
  attack_boost: ['aa'],                    // Zeus – násobitel útoku v expedici
};
const FEATURE = { all: 'Všude', battleground: 'GBG', guild_expedition: 'Expedice', guild_raids: 'Kvantové invaze' };
const BOOST_NAME = {
  forge_points_production: 'Produkce FP', coin_production: 'Produkce mincí', supply_production: 'Produkce zásob',
  goods_production: 'Produkce zboží', guild_raids_action_points_collection: 'QI akce – sběr',
  guild_raids_action_points_capacity: 'QI akce – kapacita', guild_raids_supplies_production: 'QI zásoby – produkce',
  guild_raids_supplies_start: 'QI zásoby – start', guild_raids_coins_production: 'QI mince – produkce',
  guild_raids_coins_start: 'QI mince – start', guild_raids_goods_start: 'QI zboží – start', guild_raids_units_start: 'QI jednotky – start',
  antiques_dealer_slot: 'Antikvář – sloty', army_scout_time: 'Čas průzkumu', construction_time: 'Čas stavby',
  cop_playthrough_reward: 'Odměna za průchod CoP', item_exchange_gemstone_value: 'Výměna předmětů – drahokamy',
  item_exchange_tradecoin_value: 'Výměna předmětů – obch. mince', outpost_cooldown_time: 'Základna – cooldown',
  pvp_arena_attempt_refill_interval: 'PvP aréna – doplnění pokusů', recruitment_time: 'Čas rekrutace',
  tavern_shop_price: 'Hospoda – sleva v obchodě', tavern_silver_collect_bonus: 'Hospoda – bonus stříbra',
  tavern_visit_fp_drop: 'Hospoda – FP při návštěvě', tavern_visit_silver_drop: 'Hospoda – stříbro při návštěvě',
};

// Sečte vojenské bonusy ze seznamu Boostů a pasivní bonusy Velkých budov.
// per[oblast] = {aa, ad, da, dd}, other['typ|oblast'] = hodnota.
function armyFrom(list, ents) {
  const per = {}, other = {}, gbSum = { aa: 0, ad: 0, da: 0, dd: 0 }, mult = {};
  Object.defineProperty(per, 'mult', { value: mult, enumerable: false });
  for (const b of list) {
    const parts = BOOST_PARTS[b.type];
    if (parts) {
      const f = (per[b.targetedFeature || 'all'] ||= { aa: 0, ad: 0, da: 0, dd: 0 });
      for (const p of parts) f[p] += b.value || 0;
    } else if (b.type) {
      const k = `${b.type}|${b.targetedFeature || 'all'}`;
      other[k] = (other[k] || 0) + (b.value || 0);
    }
  }
  for (const e of ents) {
    if (e.type !== 'greatbuilding') continue;
    for (const bo of entBonuses(e)) {
      const parts = GB_BOOST_PARTS[bo.type];
      if (!parts || bo.bonusCategory?.value !== 'passiveBonus') continue;
      const feat = bo.targetedFeature || 'all';
      // Násobitel (isBonusMultiplier): navýší celkový bonus v oblasti o value % – ověřeno proti radnici 20. 10.
      // (expedice: Zeus 2 + Virtual Future 1 → útok útočníka ×1,03: 33 222 → 34,2K jako ve hře)
      if (bo.isBonusMultiplier) { const m = (mult[feat] ||= { aa: 0, ad: 0, da: 0, dd: 0 }); for (const p of parts) m[p] += bo.value || 0; continue; }
      const f = (per[feat] ||= { aa: 0, ad: 0, da: 0, dd: 0 });
      for (const p of parts) { f[p] += bo.value || 0; if (feat === 'all') gbSum[p] += bo.value || 0; }
    }
  }
  return { per, other, gbSum };
}
// Výsledná síla v oblasti = „Všude“ + bonus pro oblast (v Kvantových invazích jen vlastní bonusy).
const ARMY_AREAS = ['all', 'battleground', 'guild_expedition', 'guild_raids'];
function areaValues(per, f) {
  const base = per.all || { aa: 0, ad: 0, da: 0, dd: 0 };
  const m = per.mult || {};
  const factor = (k) => 1 + ((m.all?.[k] || 0) + (f !== 'all' ? m[f]?.[k] || 0 : 0)) / 100;
  if (f === 'all') return Object.fromEntries(['aa', 'ad', 'da', 'dd'].map((k) => [k, Math.round(base[k] * factor(k))]));
  return Object.fromEntries(['aa', 'ad', 'da', 'dd'].map((k) => [k, Math.round(((f === 'guild_raids' ? 0 : base[k]) + (per[f]?.[k] || 0)) * factor(k))]));
}

function viewBoosts() {
  if (!S.boosts.length) return '<p class="muted">Zatím žádná data – načtěte hru (F5).</p>';
  const { per, other, gbSum } = armyFrom(S.boosts, S.entities.values());
  const feats = ['all', ...new Set([...Object.keys(per), ...Object.keys(per.mult)].filter((f) => f !== 'all'))];
  const row = (f) => {
    const v = areaValues(per, f), m = per.mult[f] || {};
    return `<tr><td>${esc(FEATURE[f] || f)}</td>${['aa', 'ad', 'da', 'dd'].map((k) => `<td class="num">${fmt(v[k])} %${m[k] ? ` <span class="muted" title="násobitel z Velkých budov">×${dec((1 + m[k] / 100).toFixed(2))}</span>` : ''}</td>`).join('')}</tr>`;
  };
  const others = Object.entries(other).sort((a, b) => a[0].localeCompare(b[0]));
  return `<h4>Armáda (oblast = „Všude“ + bonus pro oblast, × násobitel z VB; QI jen vlastní)</h4>
    <table><thead><tr><th>Oblast</th><th>Útok útočníka</th><th>Obrana útočníka</th><th>Útok obránce</th><th>Obrana obránce</th></tr></thead>
    <tbody>${feats.map(row).join('')}</tbody></table>
    <h4>Ostatní bonusy</h4>
    <table><tbody>${others.map(([k, v]) => { const [t, f] = k.split('|');
      return `<tr><td>${esc(BOOST_NAME[t] || t)}${f !== 'all' ? ` <span class="muted">(${esc(FEATURE[f] || f)})</span>` : ''}</td><td class="num">${fmt(v)}</td></tr>`; }).join('')}</tbody></table>
    <p class="muted">${S.boosts.length} bonusů ze seznamu + Velké budovy (útočník ${fmt(gbSum.aa)} / ${fmt(gbSum.ad)}, obránce ${fmt(gbSum.da)} / ${fmt(gbSum.dd)} „Všude“).</p>`;
}

// ---------- Statistiky: snímky vlastního města a navštívených měst ----------
const ERAS = ['StoneAge', 'BronzeAge', 'IronAge', 'EarlyMiddleAge', 'HighMiddleAge', 'LateMiddleAge', 'ColonialAge',
  'IndustrialAge', 'ProgressiveEra', 'ModernEra', 'PostModernEra', 'ContemporaryEra', 'TomorrowEra', 'FutureEra',
  'ArcticFuture', 'OceanicFuture', 'VirtualFuture', 'SpaceAgeMars', 'SpaceAgeAsteroidBelt', 'SpaceAgeVenus',
  'SpaceAgeJupiterMoon', 'SpaceAgeTitan', 'SpaceAgeSpaceHub'];
// Bonusy budovy z metadat po věcích: nový formát components[Věk].boosts.boosts, starý abilities[BoostAbility].boostHints.
function boostMeta(o) {
  let out = null;
  for (const [era, c] of Object.entries(o.components || {})) {
    const b = c?.boosts?.boosts;
    if (Array.isArray(b) && b.length) (out ||= {})[era] = b.map((x) => ({ type: x.type, value: x.value || 0, targetedFeature: x.targetedFeature || 'all' }));
  }
  for (const ab of o.abilities || []) {
    if (ab?.__class__ !== 'BoostAbility') continue;
    for (const h of ab.boostHints || []) for (const [era, x] of Object.entries(h.boostHintEraMap || {})) {
      if (x?.type && x.value) ((out ||= {})[era] ||= []).push({ type: x.type, value: x.value, targetedFeature: x.targetedFeature || 'all' });
    }
  }
  return out;
}
// Bonusy jedné budovy ve městě. Víceérové budovy: entity.level = index věku; jinak věk z metadat nebo věk hráče.
// Ověřeno na vlastním městě proti BoostService.getAllBoosts (475 z 476 budov přesně).
function entityBoosts(e, era) {
  const m = S.entBoost.get(e.cityentity_id);
  if (!m) return [];
  let ek = /MultiAge/.test(e.cityentity_id) && Number.isInteger(e.level) ? ERAS[e.level] : null;
  if (!ek) { const ks = Object.keys(m).filter((k) => k !== 'AllAge'); ek = ks.length === 1 ? ks[0] : era; }
  return [...(m[ek] || []), ...(ek !== 'AllAge' ? m.AllAge || [] : [])];
}
const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const AREA_SHORT = { all: 'all', battleground: 'gbg', guild_expedition: 'ge', guild_raids: 'qi' };
const packArmy = (per) => Object.fromEntries(ARMY_AREAS.map((f) => { const v = areaValues(per, f); return [AREA_SHORT[f], [v.aa, v.ad, v.da, v.dd]]; }));
function gbListOf(ents) {
  const out = [];
  for (const e of ents) {
    if (e.type !== 'greatbuilding') continue;
    out.push({ id: e.cityentity_id, n: S.gbInfo.get(e.cityentity_id)?.name || S.names.get(e.cityentity_id) || e.cityentity_id,
      l: e.level || 0, m: e.max_level || null, inv: e.state?.invested_forge_points ?? null });
  }
  return out.sort((a, b) => b.l - a.l);
}
const arcOf = (ents) => { let c = 0, g = 0; for (const e of ents) for (const b of entBonuses(e)) { if (b.type === 'contribution_boost') c += b.value || 0; if (b.type === 'contribution_boost_gold') g += b.value || 0; } return { c, g }; };
const otherNum = (other, type) => other[`${type}|all`] || 0;

function ownSnapshot() {
  const ents = [...S.entities.values()];
  const { per, other } = armyFrom(S.boosts, ents);
  const me = S.players.get(myId());
  return { t: Date.now(), name: S.player.user_name, guild: S.player.clan_name || null, era: S.player.era || null,
    score: me?.score ?? null, army: packArmy(per), fp: otherNum(other, 'forge_points_production'),
    goods: otherNum(other, 'goods_production'), arc: arcOf(ents), gb: gbListOf(ents), buildings: ents.length,
    fpStock: (S.resources.strategy_points || 0) + (S.packageFP || 0), day: ownDaily() };
}
// Denní produkce města (jako Přehled výroby) pro graf vývoje; bez metadat null.
function ownDaily() {
  try {
    const t = dailyOverview().tot, r = (x) => Math.round(x || 0);
    const g = ['g_prev', 'g_cur', 'g_next', 'g_spec', 'g_other'].reduce((a, k) => a + (t[k] || 0), 0);
    return { fp: r(t.strategy_points), goods: r(g), guild: r(t.guild), medals: r(t.medals), units: r(t.units) };
  } catch { return null; }
}
function visitSnapshot(v) {
  const d = v.data, op = d.other_player || d.otherPlayer || {};
  const era = typeof op.era === 'string' ? op.era : op.era?.era || null;
  const ents = d.city_map.entities;
  const list = [];
  let known = 0, unknown = 0;
  for (const e of ents) {
    if (e.type === 'greatbuilding' || e.type === 'street' || /^S_/.test(e.cityentity_id || '')) continue;
    if (S.metaSeen.has(e.cityentity_id)) known++; else unknown++;
    list.push(...entityBoosts(e, era));
  }
  const { per, other } = armyFrom(list, ents);
  return { t: v.t, name: op.name || null, guild: op.clan_name || op.clan?.name || null, era,
    score: op.score ?? op.points ?? null, army: packArmy(per), fp: otherNum(other, 'forge_points_production'),
    goods: otherNum(other, 'goods_production'), arc: arcOf(ents), gb: gbListOf(ents), buildings: ents.length,
    known, unknown, gbBonus: ents.some((e) => e.type === 'greatbuilding' && entBonuses(e).length) };
}
// Volá se z překreslování: snímek návštěvy se přepočítá, dokud přicházejí metadata (do 2 min),
// vlastní snímek nejvýš jednou za 10 minut (jeden záznam na den, platí poslední).
function guildPut(rows) {
  rows = rows.filter((r) => r.pid != null);
  if (rows.length && globalThis.FOE_STATS?.ready()) FOE_STATS.putGuild(dayKey(), rows);
}
let lastOwnSnap = 0;
function statsTick() {
  const st = globalThis.FOE_STATS;
  if (!st?.ready()) return;
  const v = S.visit;
  if (v && v.rev !== S.metaRev && Date.now() - v.t < 120000) {
    v.rev = S.metaRev;
    v.snap = visitSnapshot(v);
    st.putVisit(v.pid, dayKey(v.t), v.snap);
  }
  if (S.player && S.boosts.length && S.entities.size && Date.now() - lastOwnSnap > 600000) {
    lastOwnSnap = Date.now();
    st.putOwn(dayKey(), ownSnapshot());
  }
}

// ---------- Produkce ----------
// Vrátí produkty budovy: [{res:{id:n}, guild:bool, motivated:bool, random:bool, label}]
function entityProducts(e) {
  const st = e.state || {}, out = [];
  const po = st.productionOption;
  if (po?.products) {
    for (const p of po.products) {
      const motivated = !!p.onlyWhenMotivated;
      if (p.playerResources?.resources) out.push({ res: p.playerResources.resources, motivated });
      else if (p.guildResources?.resources) out.push({ res: p.guildResources.resources, guild: true, motivated });
      else if (p.reward) out.push({ label: p.reward.name, motivated, random: !!p.isRandom });
    }
  }
  const cp = st.current_product;
  if (cp) {
    const list = cp.products || [cp];
    for (const p of list) {
      if (p.product?.resources) out.push({ res: p.product.resources });
      else if (p.resources?.resources) out.push({ res: p.resources.resources });
      else if (p.goods) out.push({ res: Object.fromEntries(p.goods.map((g) => [g.good_id, g.value])), guild: true });
      else if (p.amount && p.name) out.push({ label: `${p.amount}× ${p.name}` });
    }
  }
  return out;
}

const resLabel = (id) => S.resName?.get(id) || S.goodsName.get(id) || id;
function sumProducts(ents) {
  const sum = {};
  for (const e of ents) for (const p of entityProducts(e)) if (p.res) for (const [k, v] of Object.entries(p.res)) sum[k] = (sum[k] || 0) + v;
  return sum;
}
const resList = (o) => Object.entries(o).map(([k, v]) => `${fmt(v)}× ${resLabel(k)}`).join(', ') || '–';

function viewOutpost(now) {
  const timers = S.timers.filter((t) => t.type === 'outpostProduction');
  const tline = (grid) => { const t = timers.find((x) => x.gridId === grid); return t ? (t.at > now ? 'za ' + dur(t.at - now) : '<span class="hi">hotová</span>') : null; };
  let html = '';
  const qi = tline('guild_raids');
  if (qi) html += `<p><b>Kvantové invaze:</b> další produkce ${qi}</p>`;
  const op = S.gridMap?.cultural_outpost;
  const info = (S.outposts || []).find((o) => o.gridId === 'cultural_outpost' && o.startedAt && !o.finishedAt);
  if (!op) {
    const t = tline('cultural_outpost');
    return html + (t ? `<p><b>Osada${info ? ' – ' + esc(info.name) : ''}:</b> další produkce ${t} <span class="muted">(pro přehled budov osadu ve hře otevřete)</span></p>` : '');
  }
  const ents = [...op.entities.values()];
  const prod = ents.filter((e) => e.state?.__class__ === 'ProducingState' && e.state.next_state_transition_at);
  const ready = prod.filter((e) => e.state.next_state_transition_at <= now);
  const idle = ents.filter((e) => e.state?.__class__ === 'IdleState' && ['cultural_goods_production', 'residential'].includes(e.type));
  const unconn = ents.filter((e) => e.state?.__class__ === 'UnconnectedState');
  html += `<h4>Osada${info ? ' – ' + esc(info.name) : ''}</h4><p>
    ${ready.length ? `<span class="chip hi">k vybrání: ${ready.length}</span>` : ''}<span class="chip">vyrábí: ${prod.length - ready.length}</span>
    ${idle.length ? `<span class="chip hi">stojí: ${idle.length}</span>` : ''}${unconn.length ? `<span class="chip hi">nepřipojeno: ${unconn.length}</span>` : ''}</p>`;
  // Suroviny osady
  if (info) {
    const ids = [info.primaryResourceId, 'diplomacy', ...(info.goodsResourceIds || [])];
    html += `<p>${ids.map((id) => `<span class="good">${esc(resLabel(id))} <b>${fmt(S.resources[id] || 0)}</b></span>`).join('')}</p>`;
  }
  // Další odemčení
  const next = (S.advancements || []).find((a) => !a.isUnlocked);
  if (next) {
    const req = Object.entries(next.requirements?.resources || {}).filter(([k]) => k !== '__class__');
    html += `<p><b>Další odemčení: ${esc(next.name)}</b><br>${req.map(([k, v]) => {
      const have = S.resources[k] || 0;
      return `<span class="good ${have >= v ? '' : 'hi'}">${esc(resLabel(k))} ${fmt(have)} / ${fmt(v)}${have >= v ? ' ✓' : ''}</span>`; }).join('')}</p>`;
  }
  // Kdy bude hotovo
  const groups = new Map();
  for (const e of prod) { const k = Math.ceil(e.state.next_state_transition_at / 60) * 60; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const rows = [...groups.entries()].sort((a, b) => a[0] - b[0]);
  if (rows.length) html += `<table><thead><tr><th>Hotovo</th><th>Budov</th><th>Co</th></tr></thead><tbody>${
    rows.map(([t, es]) => `<tr><td>${t > now ? 'za ' + dur(t - now) : '<span class="hi">teď</span>'}</td><td class="num">${es.length}</td><td>${esc(resList(sumProducts(es)))}</td></tr>`).join('')}</tbody></table>`;
  return html + '<p class="muted">Stav osady se obnoví při jejím otevření ve hře a při výběru nebo spuštění produkce.</p>';
}

// ---------- Denní produkce budov (z metadat podle věku budovy) – podklad pro Přehled výroby a Rating ----------
function prodMeta(o) {
  let out = null;
  for (const [era, c] of Object.entries(o.components || {})) {
    const opts = c?.production?.options;
    if (Array.isArray(opts) && opts.length) (out ||= {})[era] = opts.map((op) => ({ time: op.time || 86400, products: op.products || [] }));
  }
  return out;
}
// Věk budovy: víceérové budovy mají v entity.level index věku, jinak jediný věk v metadatech, jinak věk hráče.
function entEra(e, m, era) {
  if (/MultiAge/.test(e.cityentity_id) && Number.isInteger(e.level) && ERAS[e.level]) return ERAS[e.level];
  const ks = Object.keys(m || {}).filter((k) => k !== 'AllAge');
  return ks.length === 1 ? ks[0] : ks.includes(era) ? era : ks[ks.length - 1];
}
const GOOD_KEY = {
  random_good_of_age: 'g_cur', all_goods_of_age: 'g_cur', random_good_of_previous_age: 'g_prev', all_goods_of_previous_age: 'g_prev',
  random_good_of_next_age: 'g_next', all_goods_of_next_age: 'g_next', random_special_good_up_to_age: 'g_spec',
};
// Konkrétní zboží (živá data) podle věku vůči věku hráče.
function goodKey(id) {
  if (GOOD_KEY[id]) return GOOD_KEY[id];
  const ge = S.goodsEra.get(id);
  if (!ge) return id;
  const d = ERAS.indexOf(ge) - ERAS.indexOf(S.player?.era);
  return d === 0 ? 'g_cur' : d === -1 ? 'g_prev' : d === 1 ? 'g_next' : 'g_other';
}
// Věk zboží: konkrétní zboží podle metadat, „zboží věku / předchozího / dalšího“ podle věku hráče.
function goodEra(id, key) {
  const e = S.goodsEra.get(id);
  if (e) return e;
  const pe = ERAS.indexOf(S.player?.era), d = { g_prev: -1, g_cur: 0, g_next: 1 }[key];
  return d == null || pe < 0 ? null : ERAS[pe + d] || null;
}
// Přičte zboží do bag.res (relativní věk) i do bag.ge (zboží podle skutečného věku).
function addGood(bag, id, v) {
  const key = goodKey(id);
  bag.res[key] = (bag.res[key] || 0) + v;
  if (/^g_(prev|cur|next|other)$/.test(key)) { const e = goodEra(id, key); if (e) (bag.ge ||= {})[e] = (bag.ge[e] || 0) + v; }
}
// Zboží do cechovní pokladny: res.guild a bag.gge (pokladna podle věku zboží).
function addGuild(bag, id, v) {
  bag.res.guild = (bag.res.guild || 0) + v;
  const e = goodEra(id, GOOD_KEY[id]);
  if (e) (bag.gge ||= {})[e] = (bag.gge[e] || 0) + v;
}
// Přičte jeden produkt (formát metadat i živého stavu) do denního souhrnu bag s násobkem k.
function addProduct(bag, p, k) {
  if (!p) return;
  if (p.type === 'random' && Array.isArray(p.products)) { for (const x of p.products) addProduct(bag, x.product, k * (x.dropChance || 0)); return; }
  const pr = p.playerResources?.resources;
  if (pr) for (const [id, v] of Object.entries(pr)) addGood(bag, id, v * k);
  const gr = p.guildResources?.resources;
  if (gr) for (const [id, v] of Object.entries(gr)) addGuild(bag, id, v * k);
  if (p.type === 'unit') bag.res.units = (bag.res.units || 0) + (p.amount || 0) * k;
  const rid = p.reward?.id;
  if (rid) {
    const parts = String(rid).split('#');
    const n = +parts[parts.length - 1] || 1;
    // FSP (okamžité dokončení speciální produkce): jako FoE Helper ve fragmentech, celý předmět = 30 fragmentů
    if (String(rid).includes('rush_event_buildings_instant')) bag.res.fsp = (bag.res.fsp || 0) + (parts[0] === 'fragment' ? n : 30 * n) * k;
    if (parts[0] === 'fragment') { const it = parts.slice(1, -1).join('#') || parts[1]; bag.frags[it] = (bag.frags[it] || 0) + n * k; bag.res.frags = (bag.res.frags || 0) + n * k; }
    else if (parts[0] === 'era_unit' || /unit_chest(\d+)$/.test(parts[0])) bag.res.units = (bag.res.units || 0) + (parts[0] === 'era_unit' ? n : +parts[0].match(/(\d+)$/)[1]) * k;
    else if (parts[0] === 'blueprint') bag.res.blueprints = (bag.res.blueprints || 0) + n * k;
    else { const nm = p.reward.name || parts[0]; bag.other[nm] = (bag.other[nm] || 0) + k; }
  }
}
// Denní produkce budovy (vše za 24 h, s motivací – jako FoE Helper). Velké budovy a budovy s volbou výroby (zboží, zásoby)
// podle živého stavu, ostatní z metadat podle věku budovy; bez metadat ze živého stavu.
// Bonusy k produkci ze seznamu bonusů serveru (v %), platí pro budovy kromě VB a radnice (jako FoE Helper).
function prodBoostSums() {
  const out = {};
  for (const b of S.boosts || []) if ((b.targetedFeature || 'all') === 'all') out[b.type] = (out[b.type] || 0) + (b.value || 0);
  return out;
}
const NOT_BOOSTABLE = /CastleSystem|L_AllAge_EasterBonus1|L_AllAge_Expedition16|L_AllAge_ShahBonus17/;
function applyProdBoosts(bag, e, bs) {
  if (!bs || e.type === 'greatbuilding' || e.type === 'main_building' || NOT_BOOSTABLE.test(e.cityentity_id)) return;
  const r = bag.res, mul = (k, pct) => { if (r[k] && pct) r[k] = Math.round(r[k] * (1 + pct / 100)); };
  mul('strategy_points', bs.forge_points_production); mul('money', bs.coin_production); mul('supplies', bs.supply_production);
  for (const k of ['g_prev', 'g_cur', 'g_next', 'g_other']) mul(k, bs.goods_production);
  if (bag.ge && bs.goods_production) for (const k of Object.keys(bag.ge)) bag.ge[k] = Math.round(bag.ge[k] * (1 + bs.goods_production / 100));
  mul('guild', bs.guild_goods_production);
  if (bag.gge && bs.guild_goods_production) for (const k of Object.keys(bag.gge)) bag.gge[k] = Math.round(bag.gge[k] * (1 + bs.guild_goods_production / 100));
}
// Denní produkce budovy (vše za 24 h, s motivací – jako FoE Helper). Metadata podle věku budovy se slučují se živým stavem
// (vyšší hodnota vyhrává): živý stav obsahuje bonusy sad a řetězů a u motivovaných budov dvojnásobné mince.
// Velké budovy a budovy s volbou výroby (zboží, zásoby) podle toho, co právě vyrábějí. bs = bonusy k produkci (null = bez).
function buildingDaily(e, era = S.player?.era, bs = null) {
  const bag = { res: {}, frags: {}, other: {}, ge: {}, gge: {}, src: '' };
  const st = e.state || {};
  const m = S.entProd.get(e.cityentity_id);
  const opts = m ? m[entEra(e, m, era)] || m.AllAge : null;
  const live = { res: {}, frags: {}, other: {}, ge: {}, gge: {} };
  if (st.productionOption?.products) for (const p of st.productionOption.products) addProduct(live, p, 86400 / (st.productionOption.time || 86400));
  if (e.type !== 'greatbuilding' && opts?.length === 1) {
    for (const p of opts[0].products) addProduct(bag, p, 86400 / (opts[0].time || 86400));
    bag.src = 'meta';
    for (const part of ['res', 'frags', 'other', 'ge', 'gge']) for (const [k, v] of Object.entries(live[part])) if (v > (bag[part][k] || 0)) bag[part][k] = v;
  } else if (st.productionOption?.products) {
    Object.assign(bag, live); bag.src = 'live';
  } else if (st.current_product) {
    const cp = st.current_product, k = 86400 / (cp.production_time || 86400);
    for (const p of cp.products || [cp]) {
      if (p.goods) for (const g of p.goods) addGuild(bag, g.good_id, (g.value || 0) * k);
      const r = p.product?.resources || p.resources?.resources;
      if (r) for (const [id, v] of Object.entries(r)) addGood(bag, id, v * k);
    }
    bag.src = 'live';
  }
  if (bag.src) applyProdBoosts(bag, e, bs);
  return bag;
}
const PROD_CATS = [
  ['strategy_points', 'FP'], ['g_prev', 'Zboží – předchozí věk'], ['g_cur', 'Zboží – aktuální věk'], ['g_next', 'Zboží – další věk'],
  ['g_spec', 'Speciální zboží'], ['g_other', 'Zboží – jiné věky'], ['guild', 'Cechovní pokladna'], ['money', 'Mince'], ['supplies', 'Zásoby'],
  ['medals', 'Medaile'], ['units', 'Jednotky'], ['frags', 'Fragmenty'], ['blueprints', 'Plánky'],
];
let prodView = 'types', prodCat = 'strategy_points';
function dailyOverview() {
  const tot = {}, per = {}; // per[kat] = Map(název -> {n, v})
  let noData = 0;
  const frags = {}, other = {};
  const bs = cfg.prodBoosted !== false ? prodBoostSums() : null;
  for (const e of S.entities.values()) {
    if (['street', 'off_grid', 'hub_part', 'hub_main', 'decoration'].includes(e.type)) continue;
    const b = buildingDaily(e, S.player?.era, bs);
    if (!b.src) { if (S.ent.has(e.cityentity_id) && !S.metaSeen.has(e.cityentity_id)) noData++; continue; }
    const name = S.names.get(e.cityentity_id) || entName(e.cityentity_id);
    for (const [k, v] of Object.entries(b.res)) {
      if (!v) continue;
      tot[k] = (tot[k] || 0) + v;
      const mp = (per[k] ||= new Map()), x = mp.get(name) || { n: 0, v: 0 };
      x.n++; x.v += v; mp.set(name, x);
    }
    for (const [era, v] of [...Object.entries(b.ge || {}).map(([a, x]) => ['ge:' + a, x]), ...Object.entries(b.gge || {}).map(([a, x]) => ['gge:' + a, x])]) {
      if (!v) continue;
      const k = era;
      tot[k] = (tot[k] || 0) + v;
      const mp = (per[k] ||= new Map()), x = mp.get(name) || { n: 0, v: 0 };
      x.n++; x.v += v; mp.set(name, x);
    }
    for (const [k, v] of Object.entries(b.frags)) frags[k] = (frags[k] || 0) + v;
    for (const [k, v] of Object.entries(b.other)) other[k] = (other[k] || 0) + v;
  }
  return { tot, per, frags, other, noData };
}
const fragName = (id) => [...(S.frags?.values() || [])].find((f) => f.rid && (f.rid === id || f.rid.startsWith(id)))?.name || id.replace(/_/g, ' ');
function viewDaily() {
  const o = dailyOverview();
  const r1 = (v) => fmt(Math.round(v * 10) / 10);
  // zboží podle skutečného věku (od nejnovějšího) místo předchozí / aktuální / další / jiné věky
  const geCats = Object.keys(o.tot).filter((k) => k.startsWith('ge:')).sort((a, b) => ERAS.indexOf(b.slice(3)) - ERAS.indexOf(a.slice(3)))
    .map((k) => [k, `Zboží – ${esc(ERA[k.slice(3)] || k.slice(3))}${k.slice(3) === S.player?.era ? ' <span class="muted">(váš věk)</span>' : ''}`]);
  const ggeCats = Object.keys(o.tot).filter((k) => k.startsWith('gge:')).sort((a, b) => ERAS.indexOf(b.slice(4)) - ERAS.indexOf(a.slice(4)))
    .map((k) => [k, `<span class="muted">↳</span> ${esc(ERA[k.slice(4)] || k.slice(4))}`]);
  const cats = PROD_CATS.flatMap((c) => (c[0] === 'g_prev' ? geCats : /^g_(cur|next|other)$/.test(c[0]) ? [] : c[0] === 'guild' ? [c, ...ggeCats] : [c]));
  let h = `<table class="log"><thead><tr><th>Druh</th><th class="num">Za den</th><th class="num">Budov</th></tr></thead><tbody>${
    cats.filter(([k]) => o.tot[k]).map(([k, l]) => `<tr data-prodcat="${k}" class="${k === prodCat ? 'sel' : ''}"><td>${l}</td><td class="num"><b>${r1(o.tot[k])}</b></td>
      <td class="num">${[...o.per[k].values()].reduce((a, x) => a + x.n, 0)}</td></tr>`).join('')}</tbody></table>`;
  const list = o.per[prodCat];
  if (list) {
    const lab = (prodCat.startsWith('ge:') ? `Zboží – ${ERA[prodCat.slice(3)] || prodCat.slice(3)}` : prodCat.startsWith('gge:') ? `Cechovní pokladna – ${ERA[prodCat.slice(4)] || prodCat.slice(4)}` : PROD_CATS.find(([k]) => k === prodCat)?.[1]) || prodCat;
    h += `<h4>${esc(lab)} – podle budov</h4><table><thead><tr><th>Budova</th><th class="num">Počet</th><th class="num">1 budova</th><th class="num">Celkem</th></tr></thead><tbody>${
      [...list.entries()].sort((a, b) => b[1].v - a[1].v).map(([n, x]) => `<tr><td>${findLink(esc(n), n)}</td><td class="num">${x.n}</td><td class="num">${r1(x.v / x.n)}</td><td class="num">${r1(x.v)}</td></tr>`).join('')}</tbody></table>`;
    if (prodCat === 'frags' && Object.keys(o.frags).length) h += `<p class="muted">${Object.entries(o.frags).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(fragName(k))}: ${r1(v)}`).join(' · ')}</p>`;
  }
  if (Object.keys(o.other).length) h += `<h4>Ostatní odměny (průměr za den)</h4><p>${Object.entries(o.other).map(([k, v]) => `${esc(k)}: ${r1(v)}`).join(' · ')}</p>`;
  const bs = prodBoostSums();
  h += `<p><label><input type="checkbox" data-cfg="prodBoosted" ${cfg.prodBoosted !== false ? 'checked' : ''}> včetně bonusů k produkci</label>
    <span class="muted">(FP +${fmt(bs.forge_points_production || 0)} %, zboží +${fmt(bs.goods_production || 0)} %, mince +${fmt(bs.coin_production || 0)} %, zásoby +${fmt(bs.supply_production || 0)} %${bs.guild_goods_production ? `, pokladna +${fmt(bs.guild_goods_production)} %` : ''})</span></p>
    <p class="muted">Za 24 h s motivací (jako FoE Helper), náhodné odměny jako průměr. Bonusy sad a řetězů jsou v číslech u budov, které právě vyrábějí (podle hry).
    Velké budovy a budovy s volbou výroby podle toho, co právě vyrábějí.${o.noData ? ` Chybí metadata u ${o.noData} budov.` : ''}</p>`;
  return h;
}

// ---------- Rating efektivity budov (postup jako FoE Helper: hodnota na pole / očekávaná hodnota na pole) ----------
// Výchozí očekávané hodnoty na pole převzaty z FoE Helperu (AGPL). Klíč: druh produkce nebo bonusu.
const RATE_TYPES = [
  ['strategy_points', 'FP', 8, true], ['forge_points_production', 'Bonus produkce FP', 0.25, true],
  ['g_prev', 'Zboží – předchozí věk', 7, true], ['g_cur', 'Zboží – aktuální věk', 6, true], ['g_next', 'Zboží – další věk', 5, true],
  ['goods_production', 'Bonus produkce zboží', 0.25, true], ['guild', 'Cechovní pokladna', 10, true], ['units', 'Jednotky', 4, true],
  ['fsp', 'Fragmenty FSP (okamžité dokončení)', 0.8, true], ['frags', 'Fragmenty (všechny)', 0.8, false], ['money', 'Mince', 0, false], ['supplies', 'Zásoby', 0, false], ['medals', 'Medaile', 0, false],
  ['aa-all', 'Útok útočníka – všude', 8, true], ['ad-all', 'Obrana útočníka – všude', 8, true],
  ['da-all', 'Útok obránce – všude', 8, true], ['dd-all', 'Obrana obránce – všude', 8, true],
  ['aa-battleground', 'Útok útočníka – GBG', 10, true], ['ad-battleground', 'Obrana útočníka – GBG', 10, true],
  ['da-battleground', 'Útok obránce – GBG', 10, true], ['dd-battleground', 'Obrana obránce – GBG', 10, true],
  ['aa-guild_expedition', 'Útok útočníka – expedice', 11, true], ['ad-guild_expedition', 'Obrana útočníka – expedice', 11, true],
  ['da-guild_expedition', 'Útok obránce – expedice', 11, true], ['dd-guild_expedition', 'Obrana obránce – expedice', 11, true],
  ['guild_raids_action_points_collection', 'QI akce – sběr', 8, true], ['guild_raids_coins_start', 'QI mince – start', 5000, true],
  ['guild_raids_supplies_start', 'QI zásoby – start', 5000, true],
  ['aa-guild_raids', 'Útok útočníka – QI', 0, false], ['ad-guild_raids', 'Obrana útočníka – QI', 0, false],
];
// Stáří budovy podle ID (W_MultiAge_HAL22B3 = Halloween 2022): rok a událost, odkud budova je. Jen u budov z událostí a odměn.
const EV_NAMES = { WIN: 'Zimní událost', SUM: 'Letní událost', HAL: 'Halloween', FALL: 'Podzimní událost', PAT: 'Sv. Patrik', ANNI: 'Výročí', HIS: 'Historické hrdiny',
  GBG: 'Bojiště cechů (GBG)', GR: 'Kvantové invaze (QI)', Expedition: 'Cechovní expedice', ARTHUR: 'Artušovská událost', BOWL: 'Forge Bowl', ARCH: 'Archeologie', FELL: 'Společenství',
  CARE: 'Péče o zvířata', COP: 'Pohár', SPR: 'Jarní událost', EAS: 'Velikonoce', WILD: 'Divočina', SOCCER: 'Fotbal', LTE: 'Časově omezená událost' };
const yearsOf = (list) => [...new Set(list.map((b) => entYear(b.id)?.y).filter(Boolean))].sort((a, b) => a - b);
function entYear(cid) {
  const m = /^[A-Z]_(?:MultiAge|AllAge)_([A-Za-z]+?)(20\d{2}(?=[A-Za-z]|$)|\d{2})/.exec(cid || '');
  if (!m) return null;
  const y = m[2].length === 4 ? +m[2] : 2000 + +m[2];
  // QI odměny nesou označení sezóny o rok napřed
  return y >= 2012 && y <= new Date().getFullYear() + 1 ? { y, ev: m[1], evName: EV_NAMES[m[1]] || m[1] } : null;
}
// Ikony druhů v hlavičce Ratingu (sprite z FoE Helperu, AGPL – img/rating). Klíč → pozice v spritu (px při výšce 26 px).
const imgUrl = (p) => (globalThis.chrome?.runtime?.getURL ? chrome.runtime.getURL(p) : p);
const RATE_ICON = { strategy_points: 0, money: 26, supplies: 51, medals: 78, g_cur: 104, guild: 262, units: 287, aa: 312, da: 339, ad: 366, dd: 390,
  g_prev: 524, g_next: 550, guild_raids_action_points_collection: 498, guild_raids_coins_start: 630, guild_raids_supplies_start: 680 };
const RATE_CTX = { battleground: 'gbg', guild_expedition: 'ge', guild_raids: 'guild_raids' };
function rateIcon(k, size = 20) {
  const z = size / 26, sp = (x) => `<span class="ri" style="width:${Math.round(25 * z)}px;height:${size}px;background-image:url('${imgUrl('img/rating/icons.png')}');background-size:${Math.round(866 * z)}px ${size}px;background-position:-${Math.round(x * z)}px 0"></span>`;
  const [a, f] = k.split('-');
  let base = null;
  if (k === 'forge_points_production') base = sp(0) + `<span class="ri ov" style="width:${Math.round(25 * z)}px;height:${size}px;background-image:url('${imgUrl('img/rating/icons.png')}');background-size:${Math.round(866 * z)}px ${size}px;background-position:-${Math.round(812 * z)}px 0"></span>`;
  else if (k === 'goods_production') base = sp(104) + `<span class="ri ov" style="width:${Math.round(25 * z)}px;height:${size}px;background-image:url('${imgUrl('img/rating/icons.png')}');background-size:${Math.round(866 * z)}px ${size}px;background-position:-${Math.round(812 * z)}px 0"></span>`;
  else if (k === 'fsp' || k === 'frags') base = `<img class="ri" src="${imgUrl('img/rating/fragment.png')}" style="height:${size}px" alt="">${k === 'fsp' ? '<b class="ritx">FSP</b>' : ''}`;
  else if (RATE_ICON[k] != null) base = sp(RATE_ICON[k]);
  else if (f && RATE_ICON[a] != null) base = sp(RATE_ICON[a]);
  if (!base) return null;
  const ctx = f && RATE_CTX[f] ? `<img class="rictx" src="${imgUrl('img/rating/' + RATE_CTX[f] + '.png')}" alt="">` : '';
  return `<span class="riw">${base}${ctx}</span>`;
}
const rateW = () => { const w = cfg.ratingW || {}; return RATE_TYPES.map(([k, l, d, on]) => ({ k, l, per: w[k]?.per ?? d, on: w[k]?.on ?? on })); };
const RATE_SKIP = ['street', 'off_grid', 'hub_part', 'hub_main', 'main_building', 'greatbuilding', 'military', 'friends_tavern', 'outpost_ship'];
let rateSel = { size: 0, q: '', asc: true, settings: false, inv: false, sort: 'score', desc: true, tile: false, withInv: false };
// Krátké názvy druhů pro hlavičky sloupců Ratingu.
const RATE_SHORT = { strategy_points: 'FP', forge_points_production: 'FP %', g_prev: 'Zb −1', g_cur: 'Zboží', g_next: 'Zb +1', goods_production: 'Zb %', guild: 'Pokl.', units: 'Jedn.',
  fsp: 'FSP', frags: 'Frag.', money: 'Mince', supplies: 'Zás.', medals: 'Med.', guild_raids_action_points_collection: 'QI akce', guild_raids_coins_start: 'QI min.', guild_raids_supplies_start: 'QI zás.' };
const rateShort = (k) => RATE_SHORT[k] || (() => { const [a, f] = k.split('-'); return ({ aa: 'ÚÚ', ad: 'OÚ', da: 'ÚO', dd: 'OO' }[a] || a) + ({ all: '', battleground: ' GBG', guild_expedition: ' Exp', guild_raids: ' QI' }[f] ?? ' ' + f); })();
// Hodnoty budovy podle druhů ratingu (produkce za den + bonusy).
function rateValues(e, bs) {
  const b = buildingDaily(e, S.player?.era, bs), v = { ...b.res };
  // Bonusy budovy: přesně ze seznamu serveru (včetně sad a řetězů), jinak z metadat.
  const srv = (S.boosts || []).filter((x) => x.entityId === e.id && x.origin !== 'ally');
  for (const x of srv.length ? srv : entityBoosts(e, S.player?.era)) {
    const parts = BOOST_PARTS[x.type];
    if (parts) for (const p of parts) { const k = `${p}-${x.targetedFeature || 'all'}`; v[k] = (v[k] || 0) + (x.value || 0); }
    else v[x.type] = (v[x.type] || 0) + (x.value || 0);
  }
  return { v, src: b.src || (S.entBoost.has(e.cityentity_id) ? 'meta' : '') };
}
// Režim „jako FoE Helper“: základní produkce bez městských bonusů k produkci a včetně Velkých budov.
const rateBs = () => (cfg.rateFH ? null : cfg.prodBoosted !== false ? prodBoostSums() : null);
const rateSkip = (type) => RATE_SKIP.includes(type) && !(cfg.rateFH && type === 'greatbuilding');
function ratedBuildings() {
  const W = rateW().filter((t) => t.on && t.per > 0);
  const groups = new Map();
  const bs = rateBs();
  for (const e of S.entities.values()) {
    if (rateSkip(e.type)) continue;
    const sz = S.ent.get(e.cityentity_id);
    if (!sz) continue;
    const m = S.entProd.get(e.cityentity_id) || S.entBoost.get(e.cityentity_id);
    const era = m ? entEra(e, m, S.player?.era) : '';
    const key = `${e.cityentity_id}|${era}`;
    const g = groups.get(key);
    if (g) { g.n++; continue; }
    const { v, src } = rateValues(e, bs);
    // pole: plocha + podíl cesty (polovina u budov širokých 1 pole), jako FoE Helper
    const road = sz.road ? (sz.w === 1 || sz.l === 1 ? 0.5 : 1) * sz.road : 0;
    const tiles = sz.w * sz.l + road;
    const parts = W.map((t) => [t, (v[t.k] || 0) / tiles / t.per]).filter(([, x]) => x > 0);
    groups.set(key, { id: e.cityentity_id, era, name: S.names.get(e.cityentity_id) || entName(e.cityentity_id), n: 1, w: sz.w, l: sz.l, road, tiles, v, src,
      score: parts.reduce((a, [, x]) => a + x, 0), parts: parts.sort((a, b) => b[1] - a[1]) });
  }
  const out = [...groups.values()];
  // stejná budova v různých věcích: do názvu přidat věk
  const cnt = {};
  for (const b of out) cnt[b.name] = (cnt[b.name] || 0) + 1;
  for (const b of out) if (cnt[b.name] > 1 && b.era) b.name += ` (${ERA[b.era] || b.era})`;
  return out;
}
// Ohodnocení jedné budovy (sz = rozměry z metadat).
function rateOne(e, sz, W, bs) {
  const { v, src } = rateValues(e, bs);
  const road = sz.road ? (sz.w === 1 || sz.l === 1 ? 0.5 : 1) * sz.road : 0;
  const tiles = sz.w * sz.l + road;
  const parts = W.map((t) => [t, (v[t.k] || 0) / tiles / t.per]).filter(([, x]) => x > 0);
  return { v, src, road, tiles, w: sz.w, l: sz.l, score: parts.reduce((a, [, x]) => a + x, 0), parts: parts.sort((a, b) => b[1] - a[1]) };
}
// Budovy v inventáři: hodnotí se ve vašem věku (víceérové budovy se postaví ve věku hráče).
function ratedInventory() {
  const W = rateW().filter((t) => t.on && t.per > 0), bs = rateBs();
  const out = [], seen = new Set();
  let noMeta = 0;
  for (const it of S.inv.values()) {
    const id = it.item?.__class__ === 'BuildingItemPayload' ? it.item.cityEntityId : null;
    if (!id || seen.has(id) || !(it.stock > 0)) continue;
    seen.add(id);
    const sz = S.ent.get(id);
    if (!sz || rateSkip(sz.type)) { if (!sz) noMeta++; continue; }
    const e = { cityentity_id: id, type: sz.type, level: ERAS.indexOf(S.player?.era), state: {} };
    out.push({ id, name: it.name || S.names.get(id) || id, n: it.stock, ...rateOne(e, sz, W, bs) });
  }
  return { list: out, noMeta };
}
// Návrhy výměny: horší budovy ve městě se stejným půdorysem (jedna, nebo dvě vedle sebe), přínos = rozdíl celkové hodnoty (skóre × pole).
function swapSuggestions(b, city) {
  const fits = (x, w, l) => (x.w === w && x.l === l) || (x.w === l && x.l === w);
  const val = (x) => x.score * x.tiles, mine = val(b), res = [];
  const pool = city.filter((x) => x.score < b.score);
  for (const x of pool) if (fits(x, b.w, b.l)) res.push({ parts: [x], gain: mine - val(x) });
  for (const [W, Lt] of [[b.w, b.l], [b.l, b.w]]) {
    for (let i = 0; i < pool.length; i++) for (let j = i; j < pool.length; j++) {
      const x = pool[i], y = pool[j];
      if (i === j && x.n < 2) continue;
      for (const [xw, xl] of [[x.w, x.l], [x.l, x.w]]) for (const [yw, yl] of [[y.w, y.l], [y.l, y.w]]) {
        if (xw === W && yw === W && xl + yl === Lt) res.push({ parts: [x, y], gain: mine - val(x) - val(y) });
      }
    }
  }
  const uniq = new Map();
  for (const r of res) { const k = r.parts.map((x) => x.name).sort().join('+'); if (!uniq.has(k) || uniq.get(k).gain < r.gain) uniq.set(k, r); }
  return [...uniq.values()].filter((r) => r.gain > 0).sort((a, c) => c.gain - a.gain).slice(0, 3);
}
// ---------- Rating Velkých budov na vyšších úrovních ----------
// Hodnoty VB na úrovni L podle bonusů z metadat (valuesMap). Produkce se přepočítá poměrem bonusu na úrovni L k současnému
// (jako FoE Helper); pasivní bonusy armády se přičtou. Násobitele (isBonusMultiplier) se nepočítají – závisí na ostatních bonusech.
const gbLvlVal = (b, L) => { const x = b.valuesMap?.[L]; return x == null ? null : typeof x === 'object' ? x.value : x; };
function gbValuesAt(e, L) {
  const list = S.gbLvlBonus?.get(e.cityentity_id) || [];
  const live = entBonuses(e);
  const valOf = (b) => (L == null ? live.find((x) => x.type === b.type && (x.targetedFeature || 'all') === (b.targetedFeature || 'all'))?.value ?? null : gbLvlVal(b, L));
  const bag = { res: {}, frags: {}, other: {}, ge: {}, gge: {} };
  let unknown = 0;
  const cp = e.state?.current_product;
  const prodB = list.filter((b) => b.bonusCategory?.value === 'productionBonus');
  if (cp) {
    const k = 86400 / (cp.production_time || 86400);
    for (const p of cp.products || [cp]) {
      let f = 1;
      const b = prodB.find((x) => x.type === p.name);
      if (b && L != null) {
        const now = live.find((x) => x.type === b.type && x.bonusCategory?.value === 'productionBonus')?.value, lv = gbLvlVal(b, L);
        if (lv == null) continue;
        if (now > 0) f = lv / now; else { unknown++; continue; }
      }
      if (p.goods) for (const g of p.goods) addGuild(bag, g.good_id, (g.value || 0) * k * f);
      const r = p.product?.resources || p.resources?.resources;
      if (r) for (const [id, v] of Object.entries(r)) if (id !== '__class__') addGood(bag, id, v * k * f);
    }
  } else if (prodB.some((b) => (L == null ? 0 : gbLvlVal(b, L) || 0) > 0)) unknown++;
  const v = { ...bag.res };
  const pas = L == null ? live.filter((b) => b.bonusCategory?.value === 'passiveBonus') : list.filter((b) => b.bonusCategory?.value !== 'productionBonus');
  for (const b of pas) {
    if (b.isBonusMultiplier) continue;
    const val = L == null ? b.value : valOf(b);
    if (!(val > 0)) continue;
    const parts = GB_BOOST_PARTS[b.type] || BOOST_PARTS[b.type], feat = b.targetedFeature || 'all';
    if (parts) for (const p of parts) { const k2 = `${p}-${feat}`; v[k2] = (v[k2] || 0) + val; }
    else v[b.type] = (v[b.type] || 0) + val;
  }
  return { v, unknown };
}
function gbLevelRating() {
  const W = rateW().filter((t) => t.on && t.per > 0);
  const city = (() => { try { return ratedBuildings(); } catch { return []; } })().filter((b) => b.score > 0);
  const avg = city.length ? city.reduce((a, b) => a + b.score * b.n, 0) / city.reduce((a, b) => a + b.n, 0) : 0;
  const rows = [];
  for (const e of S.entities.values()) {
    if (e.type !== 'greatbuilding' || (e.player_id != null && e.player_id !== myId())) continue;
    const sz = S.ent.get(e.cityentity_id);
    if (!sz) continue;
    const road = sz.road ? (sz.w === 1 || sz.l === 1 ? 0.5 : 1) * sz.road : 0, tiles = sz.w * sz.l + road;
    const score = (v) => { const parts = W.map((t) => [t, (v[t.k] || 0) / tiles / t.per]).filter(([, x]) => x > 0); return { s: parts.reduce((a, [, x]) => a + x, 0), parts: parts.sort((a, b) => b[1] - a[1]) }; };
    const list = S.gbLvlBonus?.get(e.cityentity_id) || [];
    const bps = [...new Set(list.flatMap((b) => Object.keys(b.valuesMap || {}).map(Number)))].filter((L) => L > 1).sort((a, b) => a - b);
    const lv = {};
    for (const L of bps) { const x = gbValuesAt(e, L); lv[L] = { ...score(x.v), unknown: x.unknown }; }
    rows.push({ e, name: entName(e.cityentity_id), level: e.level || 0, tiles, now: score(gbValuesAt(e, null).v), bps, lv });
  }
  return { rows: rows.sort((a, b) => b.now.s - a.now.s), avg };
}
function viewGbLevelRating() {
  const { rows, avg } = gbLevelRating();
  if (!rows.length) return '<p class="muted">Žádné Velké budovy s rozměry z metadat – načtěte hru (F5).</p>';
  const cols = [...new Set(rows.flatMap((r) => r.bps))].sort((a, b) => a - b);
  const r2 = (x) => (Math.round(x * 100) / 100).toLocaleString(LOC());
  const cls = (s) => (!avg ? '' : s >= avg * 1.2 ? 'ok' : s < avg * 0.8 ? 'hi' : '');
  const tip = (x) => esc(x.parts.slice(0, 6).map(([t, v]) => `${t.l}: ${r2(v)}`).join('<br>'));
  return `<p class="muted">Skóre Velkých budov teď a na úrovních, kde se podle dat hry mění bonusy – se stejnými hodnotami jako Rating (na pole). Zeleně nad průměrem vašeho města, červeně pod ním. Násobitele bonusů se nepočítají. Průměr vašeho města: ${r2(avg)}.</p>
    ${cols.length ? '' : '<p class="muted">Bonusy po úrovních přijdou s metadaty hry (obnovte hru) – zatím jen současné skóre.</p>'}
    <table><thead><tr><th>Velká budova</th><th class="num">Teď</th>${cols.map((L) => `<th class="num">úr. ${L}</th>`).join('')}</tr></thead><tbody>${rows.map((r) =>
      `<tr><td>${findLink(esc(r.name), r.e.cityentity_id)} <span class="muted">(${r.level})</span></td><td class="num ${cls(r.now.s)}" data-tip="${tip(r.now)}"><b>${r2(r.now.s)}</b></td>${cols.map((L) => {
        const x = r.lv[L];
        if (!x) return '<td class="num muted">–</td>';
        return `<td class="num ${cls(x.s)}${L <= r.level ? ' muted' : ''}" data-tip="${tip(x)}${x.unknown ? esc('<br>část produkce neznámá – budova teď nic nevyrábí') : ''}">${r2(x.s)}${x.unknown ? '*' : ''}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table>`;
}
function viewRating() {
  if (!S.entities.size) return '<p class="muted">Zatím žádná data – načtěte hru (F5).</p>';
  const all = ratedBuildings();
  const sizes = [...new Set(all.map((b) => b.w * b.l))].sort((a, b) => a - b);
  const q = normTxt(rateSel.q); // bez ohledu na velikost písmen a diakritiku
  const list = all.filter((b) => (!rateSel.size || b.w * b.l === rateSel.size) && (!q || normTxt(b.name).includes(q)))
    ;
  const r2 = (x) => (Math.round(x * 100) / 100).toLocaleString(LOC());
  const goods = (v) => (v.g_prev || 0) + (v.g_cur || 0) + (v.g_next || 0);
  let h = `<div style="margin-bottom:4px"><button class="fbtn ${!rateSel.settings && !rateSel.inv && !rateSel.gbl ? 'on' : ''}" data-rate="list">Výsledky</button><button class="fbtn ${rateSel.inv ? 'on' : ''}" data-rate="inv">Z inventáře</button><button class="fbtn ${rateSel.gbl ? 'on' : ''}" data-rate="gbl">Úrovně VB</button><button class="fbtn" data-act="stratecsv" title="Výsledky Ratingu jako CSV pro Excel (s ID budovy)">⬇ CSV</button><button class="fbtn ${rateSel.settings ? 'on' : ''}" data-rate="settings">Nastavení hodnot</button>
    <label style="margin-left:8px" title="Základní produkce bez vašich bonusů k produkci FP a zboží a včetně Velkých budov – výsledky srovnatelné s FoE Helperem."><input type="checkbox" data-cfg="rateFH" ${cfg.rateFH ? 'checked' : ''}> jako FoE Helper</label></div>`;
  if (rateSel.settings) {
    return h + `<p class="muted">Kolik dané věci má budova vyrobit na jedno pole (včetně podílu cesty), aby za ni dostala 1 bod. Skóre = součet bodů.</p>
      <table><thead><tr><th>Započítat</th><th>Druh</th><th class="num">Na pole</th></tr></thead><tbody>${rateW().map((t) =>
        `<tr><td><input type="checkbox" data-ratew="${t.k}" data-f="on" ${t.on ? 'checked' : ''}></td><td>${rateIcon(t.k, 18) || ''} ${esc(t.l)}</td>
         <td class="num"><input type="number" step="0.05" min="0" style="width:80px" data-ratew="${t.k}" data-f="per" value="${Number.isFinite(+t.per) ? +t.per : 0}"></td></tr>`).join('')}</tbody></table>
      <p><button data-act="ratereset">Obnovit výchozí hodnoty</button></p>`;
  }
  if (rateSel.gbl) return h + viewGbLevelRating();
  if (rateSel.inv) {
    if (!S.invLoaded) return h + '<p class="muted">Inventář ještě nebyl načten – otevřete ho ve hře.</p>';
    const { list: inv, noMeta } = ratedInventory();
    const city = all.filter((b) => !b.limited);
    const r2i = (x) => (Math.round(x * 100) / 100).toLocaleString(LOC());
    return h + `<p class="muted">Budovy z inventáře ohodnocené ve vašem věku a návrhy, které horší budovy ve městě by mohly nahradit (stejný půdorys, jedna budova nebo dvě vedle sebe; přínos = rozdíl skóre × počet polí).</p>
      <table><thead><tr><th>Budova v inventáři</th><th class="num">Polí</th><th class="num">Skóre</th><th>Místo čeho</th></tr></thead><tbody>${
      inv.sort((a, b) => b.score - a.score).map((b) => { const sw = swapSuggestions(b, city);
        const ey = entYear(b.id);
        return `<tr><td>${findLink(esc(b.name), b.id)}${b.n > 1 ? ` <span class="muted">×${b.n}</span>` : ''}${ey ? ` <span class="muted" title="${esc(ey.evName)}">${ey.y}</span>` : ''}${b.src ? '' : ' <span class="muted">(bez dat)</span>'}</td><td class="num">${b.w}×${b.l}${b.road ? `+${r2i(b.road)}` : ''}</td>
          <td class="num"><b>${r2i(b.score)}</b></td><td style="font-size:11px">${sw.length ? sw.map((r) => `${r.parts.map((x) => esc(x.name) + (entYear(x.id) ? ` <span class="muted">${entYear(x.id).y}</span>` : '')).join(' + ')} <span class="up">+${r2i(r.gain)}</span>`).join('<br>') : '<span class="muted">–</span>'}</td></tr>`; }).join('')}</tbody></table>
      ${noMeta ? `<p class="muted">U ${noMeta} budov z inventáře hra ještě nenačetla popis (rozměry, produkci) – načte ho třeba při otevření inventáře nebo při stavbě.</p>` : ''}`;
  }
  // Tabulka jako ve FoE Helperu: sloupec za každý započítaný druh, řazení klikem na hlavičku, volitelně hodnoty na pole a budovy z inventáře.
  const yr = (b) => entYear(b.id)?.y ?? null;
  let rows = list.map((b) => ({ ...b, inv: false, year: yr(b) })).filter((b) => !rateSel.maxYear || (b.year && b.year <= rateSel.maxYear));
  if (rateSel.withInv && S.invLoaded) {
    const city = all.filter((b) => !b.limited);
    for (const b of ratedInventory().list) {
      if ((rateSel.size && b.w * b.l !== rateSel.size) || (q && !b.name.toLowerCase().includes(q))) continue;
      rows.push({ ...b, inv: true, year: yr(b), swap: swapSuggestions(b, city)[0] || null });
    }
  }
  const W = rateW().filter((t) => t.on && t.per > 0);
  const cols = W.filter((t) => rows.some((b) => (b.v[t.k] || 0) > 0));
  const val = (b, k) => (rateSel.tile ? (b.v[k] || 0) / b.tiles : b.v[k] || 0);
  const sk = rateSel.sort || 'score', dir = rateSel.desc === false ? 1 : -1;
  const keyOf = (b) => (sk === 'name' ? b.name : sk === 'tiles' ? b.tiles : sk === 'score' ? b.score : sk === 'year' ? b.year ?? (dir < 0 ? -1 : 9999) : val(b, sk));
  rows.sort((a, b) => (sk === 'name' ? a.name.localeCompare(b.name) * -dir : (keyOf(a) - keyOf(b)) * dir) || a.name.localeCompare(b.name));
  const th = (key, label, title = '') => `<th class="${key === 'name' ? '' : 'num '}sortable" data-rsort="${key}"${title ? ` title="${esc(title)}"` : ''}>${label}${sk === key ? (dir < 0 ? ' ▼' : ' ▲') : ''}</th>`;
  const cell = (b, k) => { const x = val(b, k); if (!x) return '<td class="num muted">·</td>'; const pts = (b.v[k] || 0) / b.tiles / (W.find((t) => t.k === k)?.per || 1);
    return `<td class="num" title="${esc(r2(pts))} b.">${rateSel.tile ? r2(x) : fmt(Math.round(x))}${/^(a|d)[ad]-|_production$/.test(k) ? ' %' : ''}</td>`; };
  h += `<div class="copyrow" style="margin-bottom:4px;flex-wrap:wrap;align-items:center;gap:6px">
      <input class="pname" data-input="rateQ" placeholder="Hledat budovu" value="${esc(rateSel.q)}">
      <span><button class="fbtn ${!rateSel.size ? 'on' : ''}" data-ratesize="0">vše</button>${sizes.map((z) => `<button class="fbtn ${rateSel.size === z ? 'on' : ''}" data-ratesize="${z}">${z}</button>`).join('')}</span>
      <label><input type="checkbox" data-rateopt="tile" ${rateSel.tile ? 'checked' : ''}> na pole</label>
      <label><input type="checkbox" data-rateopt="withInv" ${rateSel.withInv ? 'checked' : ''}> 📦 z inventáře</label>
      <label title="Jen budovy z událostí do zvoleného roku (stáří podle ID budovy) – kandidáti na výměnu">rok <select data-rateyear><option value="0">všechny</option>${yearsOf(all).map((y) => `<option value="${y}" ${rateSel.maxYear === y ? 'selected' : ''}>≤ ${y}</option>`).join('')}</select></label></div>
    <div style="overflow-x:auto"><table class="pt rt"><thead><tr>${th('name', 'Budova')}${th('year', 'Rok', 'Rok události, ze které budova je (podle ID budovy)')}${th('tiles', 'Polí')}${th('score', 'Skóre')}${cols.map((t) => th(t.k, rateIcon(t.k) || rateShort(t.k), t.l)).join('')}${rateSel.withInv ? '<th>Nahradí</th>' : ''}</tr></thead><tbody>${
    rows.map((b) => `<tr class="${b.inv ? 'inv' : ''}" title="${esc(b.id)}"><td>${b.inv ? '📦 ' + esc(b.name) : findLink(esc(b.name), b.id)}${b.n > 1 ? ` <span class="muted">×${b.n}</span>` : ''}${b.src ? '' : ' <span class="muted">(bez dat)</span>'}</td>
      <td class="num muted" title="${esc(entYear(b.id)?.evName || '')}">${b.year || ''}</td><td class="num">${b.w}×${b.l}${b.road ? `+${r2(b.road)}` : ''}</td><td class="num"><b>${r2(b.score)}</b></td>${cols.map((t) => cell(b, t.k)).join('')}
      ${rateSel.withInv ? `<td style="font-size:11px">${b.swap ? `${b.swap.parts.map((x) => esc(x.name) + (entYear(x.id) ? ` <span class="muted">${entYear(x.id).y}</span>` : '')).join(' + ')} <span class="up">+${r2(b.swap.gain)}</span>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div>
    ${rateSel.withInv && !S.invLoaded ? '<p class="muted">Inventář ještě nebyl načten – otevřete ho ve hře.</p>' : ''}
    <p class="muted">Klik na hlavičku řadí (znovu = obráceně); najetí myší na hodnotu ukáže body za ni. Postup jako FoE Helper: hodnota na pole (plocha + podíl cesty) / očekávaná hodnota na pole, sečteno přes zapnuté druhy. Produkce za 24 h s motivací
      ${cfg.rateFH ? '<b>bez bonusů k produkci (jako FoE Helper), včetně Velkých budov</b>' : cfg.prodBoosted !== false ? 'a s vašimi bonusy k produkci FP a zboží (vypnete volbou „jako FoE Helper“)' : 'bez bonusů k produkci'}; bonusy armády přesně podle hry (včetně sad a řetězů). Stejné budovy stejného věku jsou v jednom řádku. Hodnoty si upravíte v „Nastavení hodnot“.</p>`;
  return h;
}

// ---------- Výroba po druzích (jako FoE Helper): záložky druhů, tabulka budov, řazení klikem na hlavičku, skupiny, filtr ----------
const PT_TYPES = [['strategy_points', 'FP'], ['goods', 'Zboží'], ['guild', 'Pokladna'], ['money', 'Mince'], ['supplies', 'Zásoby'], ['medals', 'Medaile'], ['units', 'Jednotky'], ['fsp', 'FSP'], ['frags', 'Fragmenty'], ['army', 'Armáda']];
const PT_GOODS = [['g_prev', 'Předch. věk'], ['g_cur', 'Aktuální věk'], ['g_next', 'Další věk'], ['g_other', 'Jiné věky']];
const PT_FEAT = [['all', 'Všude'], ['battleground', 'GBG'], ['guild_expedition', 'Expedice'], ['guild_raids', 'QI']];
const PT_ARMY = [['aa', 'Útok útočníka'], ['ad', 'Obrana útočníka'], ['da', 'Útok obránce'], ['dd', 'Obrana obránce']];
let ptSel = { type: 'strategy_points', group: true, q: '', sort: 'day', desc: true, army: 'aa' };
// Výnos právě běžící výroby (jeden cyklus, s bonusy k produkci).
function buildingCurrent(e, bs) {
  const st = e.state || {}, bag = { res: {}, frags: {}, other: {}, ge: {} };
  if (st.productionOption?.products) for (const p of st.productionOption.products) addProduct(bag, p, 1);
  else if (st.current_product) {
    for (const p of st.current_product.products || [st.current_product]) {
      if (p.goods) for (const g of p.goods) addGuild(bag, g.good_id, g.value || 0);
      const r = p.product?.resources || p.resources?.resources;
      if (r) for (const [id, v] of Object.entries(r)) addGood(bag, id, v);
    }
  }
  applyProdBoosts(bag, e, bs);
  return bag.res;
}
function ptRows() {
  const bs = cfg.prodBoosted !== false ? prodBoostSums() : null, era = S.player?.era, out = [];
  const goodsSum = (r) => PT_GOODS.reduce((a, [k]) => a + (r[k] || 0), 0);
  for (const e of S.entities.values()) {
    if (['street', 'off_grid', 'hub_part', 'hub_main', 'decoration'].includes(e.type)) continue;
    const st = e.state || {};
    const m = S.entProd.get(e.cityentity_id) || S.entBoost.get(e.cityentity_id);
    const r = { id: e.cityentity_id, name: S.names.get(e.cityentity_id) || entName(e.cityentity_id), era: m ? entEra(e, m, era) : '', n: 1,
      done: /Finished/.test(st.__class__ || '') ? 0 : st.__class__ === 'ProducingState' ? st.next_state_transition_at || null : null };
    if (ptSel.type === 'army') {
      const v = rateValues(e, bs).v;
      for (const [f] of PT_FEAT) r[f] = v[`${ptSel.army}-${f}`] || 0;
      if (!PT_FEAT.some(([f]) => r[f])) continue;
    } else {
      const dd = buildingDaily(e, era, bs), d = dd.res, c = buildingCurrent(e, bs);
      if (ptSel.type === 'goods') { for (const [g, v] of Object.entries(dd.ge || {})) if (v) r['ge:' + g] = v; r.day = goodsSum(d); r.cur = goodsSum(c); }
      else if (ptSel.type === 'guild') { for (const [g, v] of Object.entries(dd.gge || {})) if (v) r['ge:' + g] = v; r.day = d.guild || 0; r.cur = c.guild || 0; }
      else { r.day = d[ptSel.type] || 0; r.cur = c[ptSel.type] || 0; }
      if (!r.day && !r.cur) continue;
      // Server u řady budov obsah běžící výroby neposílá (prázdný seznam) – odhad podle denní produkce a délky cyklu.
      const po = st.productionOption;
      if (!r.cur && st.__class__ === 'ProducingState' && po && !(po.products || []).length && r.day) { r.cur = (r.day * (po.time || 86400)) / 86400; r.est = true; }
    }
    out.push(r);
  }
  return out;
}
function viewProdTypes() {
  const now = nowServer(), all = ptRows();
  let rows = all;
  if (ptSel.group) {
    const g = new Map();
    for (const r of all) {
      const k = `${r.name}|${r.era}`, x = g.get(k);
      if (!x) { g.set(k, { ...r }); continue; }
      x.n++; x.est = x.est || r.est;
      for (const f of ['day', 'cur', ...Object.keys(r).filter((f) => f.startsWith('ge:')), ...PT_FEAT.map(([k]) => k)]) if (r[f] != null) x[f] = (x[f] || 0) + r[f];
      if (r.done != null && (x.done == null || r.done < x.done)) x.done = r.done;
    }
    rows = [...g.values()];
  }
  const q = normTxt(ptSel.q);
  if (q) rows = rows.filter((r) => normTxt(r.name).includes(q));
  const k = ptSel.sort, dir = ptSel.desc ? -1 : 1;
  rows.sort((a, b) => (k === 'name' || k === 'era' ? String(a[k]).localeCompare(String(b[k])) : (a[k] ?? 9e15) - (b[k] ?? 9e15)) * dir || a.name.localeCompare(b.name));
  const th = (key, label, cls = 'num') => `<th class="${cls} sortable" data-psort="${key}">${label}${ptSel.sort === key ? (ptSel.desc ? ' ▼' : ' ▲') : ''}</th>`;
  const when = (t) => { if (t === 0) return '<span class="ok">hotovo</span>'; if (t == null) return '<span class="muted">–</span>';
    const d = new Date((t - S.serverOffset) * 1000); return t - now < 86400 ? d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString(LOC(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }); };
  const n1 = (v) => (v ? fmt(Math.round(v)) : '<span class="muted">–</span>');
  // součty za všechny budovy (bez filtru)
  const sum = (f) => all.reduce((a, r) => a + (r[f] || 0), 0);
  const bs = prodBoostSums(), boostPct = { strategy_points: bs.forge_points_production, goods: bs.goods_production, guild: bs.guild_goods_production, money: bs.coin_production, supplies: bs.supply_production }[ptSel.type];
  const tabs = PT_TYPES.map(([t, l]) => `<button class="fbtn ${ptSel.type === t ? 'on' : ''}" data-pttype="${t}">${esc(l)}</button>`).join('');
  let head, body;
  if (ptSel.type === 'army') {
    head = `<tr>${th('name', 'Budova', '')}${ptSel.group ? th('n', 'Počet') : ''}${PT_FEAT.map(([f, l]) => th(f, `${l}<br><small>${fmt(sum(f))} %</small>`)).join('')}</tr>`;
    body = rows.map((r) => `<tr><td>${findLink(esc(r.name), r.id || r.name)}</td>${ptSel.group ? `<td class="num">${r.n}</td>` : ''}${PT_FEAT.map(([f]) => `<td class="num">${r[f] ? fmt(r[f]) + ' %' : '<span class="muted">–</span>'}</td>`).join('')}</tr>`).join('');
  } else if (ptSel.type === 'goods' || ptSel.type === 'guild') {
    // sloupec pro každý věk, ve kterém město zboží vyrábí (od nejnovějšího); váš věk zvýrazněný
    const eras = [...new Set(all.flatMap((r) => Object.keys(r).filter((f) => f.startsWith('ge:'))))].sort((a, b) => ERAS.indexOf(b.slice(3)) - ERAS.indexOf(a.slice(3)));
    const eraLab = (g) => { const e = g.slice(3), n = ERA[e] || e; return `<span title="${esc(n)}"${e === S.player?.era ? ' style="color:#2e7d32"' : ''}>${esc(n.length > 18 ? n.replace(/^Doba |^Era /, '').slice(0, 16) + '…' : n)}</span>`; };
    head = `<tr>${th('name', 'Budova', '')}${ptSel.group ? th('n', 'Počet') : ''}${eras.map((g) => th(g, `${eraLab(g)}<br><small>${fmt(Math.round(sum(g)))}</small>`)).join('')}${th('day', `Celkem<br><small>${fmt(Math.round(sum('day')))}</small>`)}${th('done', 'Hotovo')}</tr>`;
    body = rows.map((r) => `<tr><td>${findLink(esc(r.name), r.id || r.name)}</td>${ptSel.group ? `<td class="num">${r.n}</td>` : ''}${eras.map((g) => `<td class="num">${n1(r[g])}</td>`).join('')}<td class="num"><b>${n1(r.day)}</b></td><td class="num">${when(r.done)}</td></tr>`).join('');
  } else {
    head = `<tr>${th('name', 'Budova', '')}${ptSel.group ? th('n', 'Počet') : ''}${th('cur', `Teď<br><small>${fmt(Math.round(sum('cur')))}</small>`)}${th('day', `Za den<br><small>${fmt(Math.round(sum('day')))}</small>`)}${th('era', 'Věk', '')}${th('done', 'Hotovo')}</tr>`;
    body = rows.map((r) => `<tr><td>${findLink(esc(r.name), r.id || r.name)}</td>${ptSel.group ? `<td class="num">${r.n}</td>` : ''}<td class="num${r.est ? ' muted' : ''}"${r.est ? ' title="odhad – hra obsah výroby neposlala"' : ''}>${r.est ? '≈' : ''}${n1(r.cur)}</td><td class="num"><b>${n1(r.day)}</b></td><td class="muted" style="font-size:11px">${esc(ERA[r.era] || r.era || '')}</td><td class="num">${when(r.done)}</td></tr>`).join('');
  }
  return `<p style="display:flex;flex-wrap:wrap;gap:2px">${tabs}</p>
    <div class="copyrow" style="margin-bottom:4px;flex-wrap:wrap;align-items:center;gap:6px">
      <input class="pname" data-input="ptQ" placeholder="Hledat budovu" value="${esc(ptSel.q)}">
      <button class="fbtn ${ptSel.group ? 'on' : ''}" data-ptgroup="1">skupiny</button>
      ${ptSel.type === 'army' ? PT_ARMY.map(([a, l]) => `<button class="fbtn ${ptSel.army === a ? 'on' : ''}" data-ptarmy="${a}">${esc(l)}</button>`).join('') : ''}
      ${ptSel.type !== 'army' ? `<label><input type="checkbox" data-cfg="prodBoosted" ${cfg.prodBoosted !== false ? 'checked' : ''}> s bonusy</label>${boostPct ? `<span class="muted">bonus +${fmt(boostPct)} %</span>` : ''}` : ''}
    </div>
    ${rows.length ? `<table class="pt"><thead>${head}</thead><tbody>${body}</tbody></table>` : '<p class="muted">Žádná budova tohoto druhu.</p>'}
    <p class="muted">Klik na hlavičku sloupce řadí (znovu = obráceně). „Teď“ = právě běžící výroba (≈ odhad, když hra obsah neposlala), „Za den“ = za 24 h s motivací, náhodné odměny jako průměr. Čísla pod hlavičkou = součet všech budov.</p>`;
}
function viewProduction() {
  const sw = `<p>${[['types', 'Podle druhu'], ['cycle', 'Aktuální cyklus'], ['daily', 'Denní přehled']].map(([k, l]) => `<button class="fbtn ${prodView === k ? 'on' : ''}" data-prodview="${k}">${l}</button>`).join('')}</p>`;
  if (prodView === 'daily') return sw + (S.entities.size ? viewDaily() : '<p class="muted">Zatím žádná data – načtěte hru (F5).</p>');
  if (prodView === 'types') return sw + (S.entities.size ? viewProdTypes() : '<p class="muted">Zatím žádná data – načtěte hru (F5).</p>');
  return sw + viewCycle();
}
function viewCycle() {
  const ents = [...S.entities.values()];
  if (!ents.length) return '<p class="muted">Zatím žádná data – načtěte hru (F5).</p>';
  const now = nowServer();
  const sure = {}, extra = {}, guild = {};
  const groups = new Map(); // čas dokončení (min) -> {count, fp}
  let ready = 0;
  for (const e of ents) {
    const st = e.state || {};
    if (/Finished/i.test(st.__class__ || '')) ready++;
    if (st.__class__ !== 'ProducingState') continue;
    const motivatedNow = st.socialInteractionId === 'motivate';
    let fp = 0;
    for (const p of entityProducts(e)) {
      if (!p.res) continue;
      const target = p.guild ? guild : (p.motivated && !motivatedNow ? extra : sure);
      for (const [k, v] of Object.entries(p.res)) target[k] = (target[k] || 0) + v;
      if (!p.guild && (!p.motivated || motivatedNow)) fp += p.res.strategy_points || 0;
    }
    const at = st.next_state_transition_at;
    if (at) {
      const key = Math.ceil(at / 60) * 60;
      const g = groups.get(key) || { count: 0, fp: 0 };
      g.count++; g.fp += fp; groups.set(key, g);
    }
  }
  const goodsSum = (o) => Object.entries(o).filter(([k]) => S.goodsEra.has(k)).reduce((a, [, v]) => a + v, 0);
  const line = (label, o) => `<tr><td>${label}</td>
    <td class="num">${fmt(o.strategy_points || 0)}</td><td class="num">${fmt(o.money || 0)}</td>
    <td class="num">${fmt(o.supplies || 0)}</td><td class="num">${fmt(o.medals || 0)}</td><td class="num">${fmt(goodsSum(o))}</td></tr>`;
  const times = [...groups.entries()].sort((a, b) => a[0] - b[0]);
  return `<p>${ready ? `<span class="chip">k vybrání: ${ready}</span>` : ''}<span class="chip">vyrábí: ${[...groups.values()].reduce((a, g) => a + g.count, 0)}</span></p>
    <h4>Aktuální cyklus (většinou 24 h) – hlavní město</h4>
    <table><thead><tr><th></th><th>FP</th><th>Mince</th><th>Zásoby</th><th>Medaile</th><th>Zboží</th></tr></thead><tbody>
    ${line('Jisté', sure)}${line('+ po motivaci', extra)}</tbody></table>
    <p class="muted">Cechovní pokladna: ${fmt(goodsSum(guild) + Object.entries(guild).filter(([k]) => !S.goodsEra.has(k)).reduce((a, [, v]) => a + v, 0))} ks zboží/surovin.</p>
    <h4>Kdy bude hotovo</h4>
    <table><thead><tr><th>Čas</th><th>Za</th><th>Budov</th><th>FP</th></tr></thead><tbody>${
    times.slice(0, 20).map(([t, g]) => `<tr><td>${new Date((t - S.serverOffset) * 1000).toLocaleString(LOC(), { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</td>
      <td>${dur(t - now)}</td><td class="num">${g.count}</td><td class="num">${g.fp ? fmt(g.fp) : ''}</td></tr>`).join('')
  }</tbody></table>${viewLimited(now)}${viewOutpost(now)}`;
}

function viewLimited(now) {
  const lims = limitedList();
  if (!lims.length) return '';
  const row = (l) => `<tr><td>${esc(l.name)}${l.decayed ? `<br><span class="muted">→ ${esc(l.ascName)}</span>` : ''}</td>
    <td>${l.decayed ? '<span class="hi">vypršela</span>' : `${l.at > now ? 'za ' + durLong(l.at - now) : 'právě teď'}<br><span class="muted">${new Date((l.at - S.serverOffset) * 1000).toLocaleString(LOC(), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>`}</td>
    <td>${limSupply(l) ? (l.decayed && limCan(l) ? '✅ ' : '') + esc(limSupply(l)) : '<span class="muted">nic</span>'}</td></tr>`;
  return `<h4>Limitované budovy</h4>
    <table><thead><tr><th>Budova</th><th>Stav</th><th>Ve skladu na obnovu</th></tr></thead><tbody>${lims.map(row).join('')}</tbody></table>
    ${S.invLoaded ? '' : '<p class="muted">Inventář ještě nebyl načten.</p>'}`;
}
