// FoE Reader – panel-gb.js
// Kalkulačka náhozů a kalkulačka cizích VB.
// Soubory panel-*.js se načítají v pořadí z manifestu a sdílejí globální rozsah izolovaného světa content scriptu.
'use strict';
// ---------- Kalkulačka náhozů (P1–P5 × koeficient, text do vlákna) ----------
const GB_RES_KEY = 'foeReaderGbRes';
const gbResAll = () => { try { return JSON.parse(localStorage.getItem(GB_RES_KEY) || '{}'); } catch { return {}; } };
function gbResGet(entity) {
  const r = gbResAll()[entity.id];
  return r && r.level === entity.level ? r.ranks || [] : [];
}
function gbResToggle(entity, rank, on) {
  const all = gbResAll();
  let ranks = gbResGet(entity).filter((x) => x !== rank);
  if (on ?? !gbResGet(entity).includes(rank)) ranks.push(rank);
  if (ranks.length) all[entity.id] = { level: entity.level, ranks }; else delete all[entity.id];
  try { localStorage.setItem(GB_RES_KEY, JSON.stringify(all)); } catch { /* ignore */ }
}
function nahozCalc(rows, entity, ownerName) {
  if (!rows || !entity) return null;
  const gold = isGoldLevel(entity, rows);
  const arcMode = cfg.arcFactor === 'arc';
  const f1000 = Math.round(factorNow(gold) * 1000); // celočíselně kvůli zaokrouhlení (285 × 1,9 = 541,5 → 542)
  const total = entity.state?.forge_points_for_level_up;
  const ownerRow = rows.find((r) => r.rank == null && r.player?.player_id != null);
  const ownerFp = ownerRow?.forge_points || 0;
  // Počet odměňovaných míst není pevný (zlatý stupeň VB má 7 míst) – bereme všechna, která server pošle.
  const places = rows.filter((r) => r.rank && r.reward?.strategy_point_amount > 0).sort((a, b) => a.rank - b.rank).map((r) => {
    const base = r.reward.strategy_point_amount || 0;
    // Hra odměnu s bonusem Archy zaokrouhluje na pětky (175 × 1,99 = 348,25 → 350). Pevné koeficienty cechu na celá čísla.
    const val = arcMode ? roundReward((base * f1000) / 1000) : Math.round((base * f1000) / 1000);
    const holder = r.player?.player_id != null ? { name: r.player.name, fp: r.forge_points || 0 } : null;
    return { rank: r.rank, base, val, holder };
  });
  const invested = Math.max(entity.state?.invested_forge_points || 0, rows.reduce((a, r) => a + (r.forge_points || 0), 0));
  const remaining = total != null ? Math.max(0, total - invested) : Infinity;
  // Místo, na které už někdo vložil, je obsazené – i když vložil méně, než je nához („málo“); do textu do vlákna už nepatří.
  // Výjimka: vložil tak málo, že ho přeplatí už nához na další místo (nebo ho přeplatí, kdo dorovná zbytek budovy) –
  // takové místo nedrží (např. 1 FP na P1), počítá se jako volné a jeho vklad jen jako soupeř, kterého náhozy odsunou níž.
  places.forEach((x, i) => {
    const h = x.holder;
    if (!h || h.fp <= 0) { x.holder = null; return; }
    if (h.fp >= x.val) { x.filled = true; return; }
    const nextVal = places[i + 1]?.val || 0;
    if (h.fp >= Math.min(nextVal, remaining)) { x.filled = true; x.short = true; return; }
    x.weak = h; x.holder = null;
  });
  const weakMax = Math.max(0, ...places.filter((x) => x.weak).map((x) => x.weak.fp));
  // Zajištění míst: místo je jisté, když po vložení náhozů (v pořadí P1, P2, …) zbývá v budově tak málo FP,
  // že ho nikdo nepředběhne – ani nejsilnější dosavadní přispěvatel na nižších místech (remíza zůstává tomu, kdo vložil dřív).
  // Majitel zajišťuje vlastním vkladem: needOwner = kolik FP ještě musí vložit, aby místo zezelenalo.
  if (total != null) {
    let left = total - invested;
    for (const x of places) {
      const rival = Math.max(weakMax, ...rows.filter((r) => r.player?.player_id != null && r.rank != null && r.rank > x.rank
        && r.player.player_id !== ownerRow?.player?.player_id && !places.some((p) => p.rank === r.rank && p.weak)).map((r) => r.forge_points || 0));
      if (x.filled && !x.short) { x.safe = true; x.needOwner = 0; continue; }
      // obsazené s menším vkladem: počítá se s tím, co hráč opravdu vložil (už je v „invested“)
      const mine = x.short ? x.holder.fp : x.val;
      if (!x.short) left -= x.val;
      x.fits = left >= 0;
      x.needOwner = Math.max(0, rival + left - mine);
      x.safe = x.fits && x.needOwner === 0;
    }
  }
  const sumP = places.reduce((a, x) => a + x.val, 0);
  // vklady hráčů, kteří místo nedrží (odsunou je náhozy), v budově zůstávají a majiteli ubírají z vlastního podílu
  const weakSum = places.reduce((a, x) => a + (x.weak?.fp || 0), 0);
  const ownShare = total != null ? Math.max(0, total - sumP - weakSum) : null;
  // Rezervace (vlastní VB): místo slíbené v chatu se klikem na zámek bere jako obsazené a vypadne z textu do vlákna.
  // Uvolní se samo, jakmile na místo dorazí vklad, a s novou úrovní budovy.
  const own = entity.player_id == null || entity.player_id === myId();
  const res = own ? gbResGet(entity) : [];
  for (const x of places) {
    if (!res.includes(x.rank)) continue;
    if (x.filled) gbResToggle(entity, x.rank, false); else x.reserved = true;
  }
  // Vklady, které ještě nejsou v pořadí (budova přišla novější než pořadí) – pořadí je potřeba znovu načíst otevřením budovy.
  const rowsSum = rows.reduce((a, r) => a + (r.forge_points || 0), 0);
  const stale = Math.max(0, (entity.state?.invested_forge_points || 0) - rowsSum);
  const free = places.filter((x) => !x.filled && !x.reserved && x.val > 0);
  const text = `${ownerName} ${entName(entity.cityentity_id)} ${entity.level}→${entity.level + 1} ` + free.map((x) => `P${x.rank}(${x.val})`).join(' ');
  return { own, entId: entity.id, stale, gold, total, ownerFp, places, sumP, ownShare, remaining: total != null ? remaining : null, ownLeft: ownShare != null ? Math.max(0, ownShare - ownerFp) : null, text: text.trim() };
}

// Volba koeficientu: rychlé předvolby + vlastní hodnota (pamatuje se).
const FACTORS = [1.8, 1.85, 1.9, 1.92, 1.95, 2.0];
function arcFactorNow(gold) {
  const arc = arcBonus(gold);
  return Math.round((1 + arc / 100) * 1000) / 1000;
}
function factorNow(gold) {
  if (cfg.arcFactor === 'arc') return arcFactorNow(gold) || 1;
  return +cfg.arcFactor || 1.9;
}
function factorPicker(gold) {
  // Tlačítko „Arc“ = skutečný bonus vaší Archy pro stupeň dané úrovně (měď / zlato); přepíná se samo.
  const arcF = arcFactorNow(gold);
  const auto = cfg.arcFactor === 'arc';
  const arcBtn = arcF ? `<button class="fbtn arc ${auto ? 'on' : ''}" data-factor="arc" title="${gold ? 'Zlatý' : 'Měděný'} bonus příspěvků vaší Archy ${fmt(arcBonus(gold))} % (${gold ? 'úrovně nad 100' : 'úrovně do 100'}) – mění se samo">Arc ${gold ? '🥇' : '🥉'} ${dec(arcF)}</button>` : '';
  return arcBtn + FACTORS.map((f) => `<button class="fbtn ${!auto && +cfg.arcFactor === f ? 'on' : ''}" data-factor="${f}">${dec(f.toFixed(2).replace(/0$/, ''))}</button>`).join('')
    + ` <input type="number" data-cfg="arcFactor" value="${factorNow(gold)}" step="0.01" min="1" max="3" style="width:60px" title="Vlastní koeficient">`;
}

function viewNahoz(c, title) {
  if (!c) return '';
  return `<div class="cfg"><div><b>${esc(title)}</b> · koeficient ${factorPicker(c.gold)}</div>
    <div class="copyrow"><input type="text" class="copytext" readonly value="${esc(c.text)}"><button data-act="copy" data-text="${esc(c.text)}">Kopírovat</button></div></div>
    <table><thead><tr><th>Místo</th><th>Odměna</th><th>Nához</th><th>Stav</th><th>Zajištění</th></tr></thead><tbody>${
      c.places.map((x) => `<tr class="${x.filled && !x.short ? 'muted' : x.short ? 'short' : x.reserved ? 'resv' : x.safe ? 'safe' : ''}"><td>${c.own && !x.filled && x.val > 0 ? `<button class="resb${x.reserved ? ' on' : ''}" data-gbres="${x.rank}" data-ent="${c.entId}" title="${x.reserved ? 'Rezervováno – klik zruší rezervaci' : 'Rezervovat místo slíbené v chatu (vypadne z textu do vlákna; uvolní se samo, až vklad dorazí)'}">${x.reserved ? '🔒' : '🔓'}</button> ` : ''}P${x.rank}</td><td class="num">${fmt(x.base)}</td><td class="num"><b>${fmt(x.val)}</b></td>
        <td>${x.holder ? `${esc(x.holder.name)} ${fmt(x.holder.fp)}${x.short ? ` <span class="hi" title="Obsazeno, ale vloženo méně než nához">(o ${fmt(x.val - x.holder.fp)} méně)</span>` : ' ✓'}` : x.reserved ? '<b>rezervováno</b>' : x.weak ? `volné <span class="muted" title="Vložil tak málo, že ho nához přeplatí a posune níž – místo nedrží">(${esc(x.weak.name)} ${fmt(x.weak.fp)} – nához ho přeplatí)</span>` : 'volné'}</td>
        <td>${x.filled && !x.short ? '' : x.safe ? '🔒 zajištěno' : x.fits === false ? '<span class="muted">nevejde se</span>' : x.needOwner != null ? `vložte ještě <b>${fmt(x.needOwner)}</b>` : ''}</td></tr>`).join('')}
      <tr><td colspan="2">Vlastní podíl (celkem ${fmt(c.total)} − náhozy ${fmt(c.sumP)})</td><td class="num"><b>${fmt(c.ownShare)}</b></td>
        <td colspan="2">vloženo ${fmt(c.ownerFp)}, zbývá <b>${fmt(c.ownLeft)}</b>${c.remaining ? ` · do dokončení chybí <b>${fmt(c.remaining)}</b> FP` : ''}</td></tr>
    </tbody></table>${c.stale ? `<p class="hi">Do budovy přibylo ${fmt(c.stale)} FP, které v pořadí ještě nejsou – otevřete budovu ve hře znovu, ať se načte nové pořadí.</p>` : ''}${c.own ? '<p class="muted">🔓 u volného místa = rezervace pro hráče, který místo slíbil v chatu (vypadne z textu do vlákna, uvolní se samo, až vklad dorazí).</p>' : ''}`;
}

// ---------- VB přátel (kalkulátor) ----------
// Bonus příspěvků: měděný (contribution_boost) platí pro stavbu úrovní do 100, zlatý
// (contribution_boost_gold) pro úrovně nad 100. Sčítá se ze všech budov (Archa, Shattered Horizon Siphon …).
function arcBonus(gold) {
  const type = gold ? 'contribution_boost_gold' : 'contribution_boost';
  let sum = 0;
  for (const e of S.entities.values()) for (const b of entBonuses(e)) if (b.type === type) sum += b.value || 0;
  return sum;
}
// Zaokrouhlení na násobky 5 jako ve hře (i základní odměny ze serveru jsou po 5).
const round5 = (x) => Math.round(Math.round(x * 1000) / 5000) * 5;
// Zlatý stupeň: rozhodují plánky v odměnách (věkové VB, např. Saturn VI Gate, zůstávají měděné i nad úr. 100).
// Bez pořadí odhad podle úrovně (cílová úroveň nad 100).
function isGoldLevel(gb, rows) {
  const t = rankingTier(rows, gb?.level);
  if (t) return t === 'gold';
  return gbNewRules() && gb?.level != null && gb.level > 100; // zlatá od úrovně 101; staré servery zlatý bonus nemají
}

// Kalkulátor pro naposledy otevřenou cizí VB (null = není).
function foreignCalcHtml() {
  let html = '';
  const gb = S.foreignGB;
  const rk = S.gbRanking?.rankings;
  if (gb || rk) {
    const gold = isGoldLevel(gb, rk);
    const arc = arcBonus(gold);
    const owner = gb ? (S.players.get(gb.player_id)?.name || `#${gb.player_id}`) : '?';
    const inv = gb?.state?.invested_forge_points || 0;
    const need = gb?.state?.forge_points_for_level_up;
    const remaining = need != null ? need - inv : null;
    const others = (rk || []).filter((r) => r.player?.player_id !== myId() && r.player?.player_id !== gb?.player_id);
    const mine = (rk || []).find((r) => r.player?.player_id === myId())?.forge_points || 0;
    const places = (rk || []).filter((r) => r.rank && r.reward?.strategy_point_amount > 0) // místa jen s plánky (P7 u zlaté) vynechat
      .sort((a, b) => a.rank - b.rank);
    html += `<p><b>${esc(gb ? entName(gb.cityentity_id) : 'Otevřená VB')}</b> · ${esc(owner)}${gb ? ` · úr. ${gb.level}` : ''}<br>
      Chybí: <b>${remaining != null ? fmt(remaining) : '?'}</b> FP · bonus Archy ${fmt(arc)} % (${gold ? 'zlatý' : 'měděný'}) · váš vklad ${fmt(mine)}${S.packageFP != null ? ` · máte ${fmt((S.resources.strategy_points || 0) + S.packageFP)} FP` : ''}</p>`;
    // Nához podle zvoleného koeficientu (Arc / 1,9 / vlastní) – přepočítá se hned po přepnutí.
    const nc = gb && rk ? nahozCalc(rk, gb, S.players.get(gb.player_id)?.name || S.gbRanking?.ownerName || '') : null;
    const nahozOf = new Map((nc?.places || []).map((x) => [x.rank, x.val]));
    if (nc) html += `<div class="cfg"><div>Nához – koeficient ${factorPicker(nc.gold)}</div></div>`;
    if (places.length) {
      // Po vlastním náhozu: nejlepší místo, které už máte jisté (nikdo vás nepředběhne), je zelené „✓ vaše“;
      // horší místa jsou přeškrtnutá (dvě místa mít nejde), lepší místa ukazují, kolik přidat na posun výš.
      const costOf = (i) => (remaining != null ? Math.max(0, Math.ceil((remaining + (others[i]?.forge_points || 0) - mine) / 2)) : null);
      const doneIdx = mine > 0 ? places.findIndex((p, i) => costOf(i) === 0) : -1;
      const myRank = (rk || []).find((r) => r.player?.player_id === myId())?.rank;
      html += `<table><thead><tr><th>Místo</th><th title="Kdo místo drží (bez vás) a kolik vložil">Drží</th><th>Odměna FP</th><th>Medaile</th><th title="Kolik na místo vložit při náhozu podle zvoleného koeficientu">Nához ×${dec(factorNow(gold))}</th><th>Zajistit za</th><th>Zisk</th></tr></thead><tbody>${
        places.map((p, i) => {
          const holder = others[i]?.forge_points || 0, holderName = others[i]?.player?.name || '';
          const base = p.reward.strategy_point_amount || 0;
          const withArc = roundReward(base * (1 + arc / 100)); // stejně jako hra (prasátko)
          const medBase = p.reward.resources?.medals || 0;
          const medArc = Math.round(medBase * (1 + arc / 100)); // bonus Archy platí i na medaile
          const cost = costOf(i);
          const possible = cost != null && cost <= remaining;
          const profit = possible ? withArc - cost - mine : null; // celý vklad vč. již vloženého
          const done = i === doneIdx, gone = doneIdx >= 0 && i > doneIdx;
          // Obsazené místo (drží ho jiný hráč): zajištěné = už ho nikdo nepředběhne; jinak by šlo převzít jen přeplacením.
          const taken = !done && !gone && holder > 0, locked = taken && cost != null && cost + mine <= holder;
          const cls = done ? 'done' : gone ? 'gone' : taken ? 'taken' : !possible ? 'muted' : profit >= 0 ? 'safe' : 'loss';
          const costTxt = done ? '✓ vaše' : locked ? '🔒 obsazeno' : taken ? `<span class="muted" title="Místo drží ${esc(holderName)}; převzít ho jde jen přeplacením">obsazeno (+${fmt(cost)})</span>`
            : !possible ? 'nelze' : mine > 0 && !gone ? `+${fmt(cost)}` : fmt(cost);
          return `<tr class="${cls}"${done ? ' title="Místo máte jisté – nikdo vás už nepředběhne."' : gone ? ' title="Horší než místo, které už máte."' : locked ? ` title="Místo má jisté ${esc(holderName)} – nikdo ho už nepředběhne."` : mine > 0 && possible ? ` title="Přidat k vašim ${fmt(mine)} FP"` : ''}><td>${p.rank}.${p.rank === myRank ? ' 👤' : ''}</td><td>${holder ? `${esc(holderName)} <b>${fmt(holder)}</b>` : '<span class="muted">volné</span>'}</td>
            <td class="num">${fmt(base)} → <b>${fmt(withArc)}</b></td>
            <td class="num" title="${medBase ? `${fmt(medBase)} bez bonusu Archy` : ''}">${medBase ? fmt(medArc) : ''}</td>
            <td class="num"${nahozOf.has(p.rank) ? ` title="Při náhozu dostanete ${fmt(withArc)} FP: ${withArc - nahozOf.get(p.rank) >= 0 ? '+' : ''}${fmt(withArc - nahozOf.get(p.rank))}"` : ''}><b>${nahozOf.has(p.rank) ? fmt(nahozOf.get(p.rank)) : ''}</b></td>
            <td class="num">${costTxt}</td>
            <td class="num ${profit > 0 ? 'ok' : profit < 0 ? 'hi' : ''}">${profit != null && !taken ? (profit > 0 ? '+' : '') + fmt(profit) : ''}</td></tr>`;
        }).join('')}</tbody></table>
        <p class="muted">„Zajistit za“ = kolik FP ještě vložit, aby vás na daném místě už nikdo nepředběhl. Zisk počítá s celým vaším vkladem. Zeleně volné místo se ziskem, červeně se ztrátou; šedě obsazené jiným hráčem (🔒 = má ho jisté, jinak by šlo převzít jen přeplacením).${mine > 0 ? ' 👤 = vaše současné místo; ✓ místo, které máte jisté; přeškrtnutá místa jsou horší než to vaše.' : ''}</p>`;
    } else if (rk) {
      html += '<p class="muted">Pořadí přišlo, ale bez odměn – pošlete mi log, upravím čtení.</p>';
    }
  } else {
    return null;
  }
  if (gb && rk) {
    const c = nahozCalc(rk, gb, S.players.get(gb.player_id)?.name || S.gbRanking.ownerName || '');
    if (c && c.text) html += `<div class="cfg"><div><b>Text do vlákna</b> <span class="muted">(koeficient ${dec(factorNow(c.gold))})</span></div>
      <div class="copyrow"><input type="text" class="copytext" readonly value="${esc(c.text)}"><button data-act="copy" data-text="${esc(c.text)}">Kopírovat</button></div></div>`;
  }
  return html;
}
function otherGBsHtml() {
  let html = '';
  {
    const list = S.otherGBs.list.map((g) => ({
      name: g.name || entName(g.city_entity_id || g.cityentity_id),
      level: g.level, max: g.maxLevel ?? g.max_level,
      left: g.max_progress != null && g.current_progress != null ? g.max_progress - g.current_progress : null,
      owner: g.player?.name, myRank: g.rank, myFp: g.forge_points,
    })).sort((a, b) => (a.left ?? 1e15) - (b.left ?? 1e15));
    html += `<h4>VB hráče ${esc(list[0].owner || '')}</h4><table><thead><tr><th>Budova</th><th>Úr.</th><th>Chybí FP</th><th>Vy</th></tr></thead><tbody>${
      list.map((g) => `<tr><td>${esc(g.name)}</td><td>${g.level ?? ''}${g.max ? ' / ' + g.max : ''}</td><td class="num">${fmt(g.left)}</td>
        <td class="num">${g.myRank ? `${g.myRank}. místo · ${fmt(g.myFp)} FP` : ''}</td></tr>`).join('')}</tbody></table>`;
  }
  return html;
}

// ---------- Moje investice (cizí VB, do kterých jsem vložil FP) ----------
// Zdroje: přehled příspěvků ze hry (GreatBuildingsService.getContributions – záložka investic u VB),
// každý vlastní vklad (pořadí v odpovědi) a událost „VB dosáhla úrovně“ (great_building_contribution) → dokončené úrovně.
// Vše jen čtené a uložené v prohlížeči (localStorage je pro každý svět zvlášť).
const INV_KEY = 'foeReaderInvest';
let invCache = null;
function invLoad() {
  if (invCache) return invCache;
  try { invCache = JSON.parse(localStorage.getItem(INV_KEY) || '{}'); } catch { invCache = {}; }
  invCache.open ||= {}; invCache.done ||= [];
  return invCache;
}
function invSave() {
  const v = invLoad();
  const cut = Date.now() - 60 * 86400e3;
  v.done = v.done.filter((x) => x.t > cut).slice(-300);
  for (const [k, o] of Object.entries(v.open)) if ((o.t || 0) < cut) delete v.open[k];
  try { localStorage.setItem(INV_KEY, JSON.stringify(v)); } catch { /* ignore */ }
}
const rankRewards = (rows) => {
  const fp = [], med = [];
  for (const r of rows || []) if (r?.rank && r.reward) { fp[r.rank - 1] = r.reward.strategy_point_amount || 0; med[r.rank - 1] = r.reward.resources?.medals || 0; }
  return { fp, med };
};
// Přehled příspěvků ze hry: úplný seznam otevřených investic.
function invFromContributions(rows) {
  const v = invLoad(), seen = new Set();
  for (const r of rows) {
    const ownerId = r?.player?.player_id;
    if (ownerId == null || ownerId === myId() || r.forge_points == null || r.entity_id == null) continue;
    const prev = v.open[r.entity_id];
    const same = prev && prev.level === r.level;
    seen.add(String(r.entity_id));
    v.open[r.entity_id] = {
      ...(same ? prev : {}), ownerId, owner: r.player.name, cid: r.city_entity_id, name: r.name || entName(r.city_entity_id), level: r.level,
      fp: r.forge_points, rank: r.rank, rank0: same && prev.rank0 ? Math.min(prev.rank0, r.rank || 99) : r.rank, cur: r.current_progress, max: r.max_progress,
      gold: r.currentTier?.value === 'gold', reward: r.reward?.strategy_point_amount, medals: r.reward?.resources?.medals, t: Date.now(),
    };
  }
  // co v seznamu ze hry chybí, je dokončené (nebo vás odsunuli z odměněných míst) – nechat chvíli kvůli spárování s událostí
  for (const [k, o] of Object.entries(v.open)) if (!seen.has(k)) { o.gone = true; }
  v.syncAt = Date.now();
  invSave();
}
// Pořadí cizí VB (otevření nebo vlastní vklad): aktualizovat vlastní místo a vklad.
function invFromRanking(rows, building) {
  const gb = S.foreignGB;
  const me = rows.find((r) => r.player?.is_self || r.player?.player_id === myId());
  if (!gb || !me?.forge_points || (building && building !== gb.cityentity_id)) return;
  const v = invLoad();
  const prev = v.open[gb.id];
  const same = prev && prev.level === gb.level;
  const rw = rankRewards(rows);
  v.open[gb.id] = {
    ...(same ? prev : {}), ownerId: gb.player_id, owner: S.players.get(gb.player_id)?.name || S.gbRanking?.ownerName || prev?.owner || '', cid: gb.cityentity_id,
    name: entName(gb.cityentity_id), level: gb.level, fp: me.forge_points, rank: me.rank,
    rank0: same && prev.rank0 ? Math.min(prev.rank0, me.rank || 99) : me.rank,
    cur: gb.state?.invested_forge_points, max: gb.state?.forge_points_for_level_up, gold: isGoldLevel(gb, rows),
    reward: rw.fp[(me.rank || 0) - 1], medals: rw.med[(me.rank || 0) - 1], rewards: rw.fp, t: Date.now(), gone: false,
  };
  invSave();
}
// Nový stav cizí VB (po vkladu přijde budova až po pořadí) – postup investice.
function invTouch(gb) {
  const o = invLoad().open[gb.id];
  if (!o || o.level !== gb.level || gb.state?.invested_forge_points == null) return;
  o.cur = gb.state.invested_forge_points; o.max = gb.state.forge_points_for_level_up ?? o.max;
  invSave();
}
// Událost: VB, do které jsem vložil, dosáhla další úrovně → dokončená investice.
function invLevelUp(e, live) {
  const ownerId = e.other_player?.player_id;
  if (ownerId == null || !e.great_building_name || !(e.level > 0)) return;
  const v = invLoad();
  if (e.id != null && v.done.some((x) => x.id === e.id)) return;
  const key = Object.keys(v.open).find((k) => { const o = v.open[k]; return o.ownerId === ownerId && o.level === e.level - 1 && (o.name === e.great_building_name || entName(o.cid) === e.great_building_name); });
  const o = key ? v.open[key] : null;
  let reward = null;
  if (o && e.rank) {
    const base = o.rewards?.[e.rank - 1] ?? (e.rank === o.rank ? o.reward : null);
    if (base != null) reward = roundReward(base * (1 + arcBonus(o.gold) / 100));
  }
  v.done.push({ id: e.id ?? null, t: Date.now(), date: live ? null : e.date || null, ownerId, owner: e.other_player.name, name: e.great_building_name, level: e.level,
    rank: e.rank || null, invested: o?.fp ?? null, lastRank: o?.rank0 ?? o?.rank ?? null, reward });
  if (key) delete v.open[key];
  invSave();
}

function viewInvest() {
  const v = invLoad();
  const open = Object.entries(v.open).filter(([, o]) => !o.gone).map(([id, o]) => {
    const arc = 1 + arcBonus(o.gold) / 100;
    const reward = o.reward != null ? roundReward(o.reward * arc) : null;
    const left = o.max != null && o.cur != null ? o.max - o.cur : null;
    return { id, ...o, rewardArc: reward, medArc: o.medals ? Math.round(o.medals * arc) : null, profit: reward != null ? reward - o.fp : null, left,
      safe: left != null && o.fp >= left, lost: o.rank0 && o.rank && o.rank > o.rank0 };
  }).sort((a, b) => (b.lost - a.lost) || (a.left ?? 1e15) - (b.left ?? 1e15));
  const sum = (k) => open.reduce((a, x) => a + (x[k] || 0), 0);
  let h = `<p class="muted">Cizí VB, do kterých jste vložil FP. Úplný seznam se načte, když ve hře otevřete přehled svých příspěvků (u Velkých budov záložka investic); doplňuje se i každým vaším vkladem a otevřením cizí VB.${v.syncAt ? ` Seznam ze hry: ${new Date(v.syncAt).toLocaleString(LOC(), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}.` : ''}</p>`;
  if (open.length) {
    h += `<p>Investováno <b>${fmt(sum('fp'))}</b> FP · odměny <b>${fmt(sum('rewardArc'))}</b> FP · zisk <b class="${sum('profit') >= 0 ? 'ok' : 'hi'}">${sum('profit') >= 0 ? '+' : ''}${fmt(sum('profit'))}</b> · medaile ${fmt(sum('medArc'))}</p>
      <table><thead><tr><th>Hráč</th><th>Budova</th><th>Chybí FP</th><th>Místo</th><th>Vklad</th><th>Odměna</th><th>Zisk</th><th>Stav</th></tr></thead><tbody>${
      open.map((x) => `<tr class="${x.lost ? 'loss' : x.safe ? 'safe' : ''}"><td>${esc(x.owner || '')}</td><td>${esc(x.name || '')} <span class="muted">${x.level}→${x.level + 1}</span></td>
        <td class="num">${x.left != null ? fmt(x.left) : '?'}</td><td class="num">${x.lost ? `<b title="Místo po vašem vkladu: ${x.rank0}.">${x.rank0}. ➜</b> ` : ''}${x.rank ? x.rank + '.' : '–'}</td>
        <td class="num">${fmt(x.fp)}</td><td class="num">${x.rewardArc != null ? fmt(x.rewardArc) : '–'}</td>
        <td class="num ${x.profit > 0 ? 'ok' : x.profit < 0 ? 'hi' : ''}">${x.profit != null ? (x.profit > 0 ? '+' : '') + fmt(x.profit) : ''}</td>
        <td>${x.lost ? 'přeplaceno' : x.safe ? '🔒 jisté' : '<span class="muted" title="Do dokončení chybí víc FP, než jste vložil – někdo vás ještě může předběhnout">nejisté</span>'}</td></tr>`).join('')}</tbody></table>`;
  } else h += '<p class="muted">Zatím žádné otevřené investice.</p>';
  const done = v.done.slice().reverse();
  h += '<h4>Dokončené úrovně</h4>';
  if (done.length) {
    const prof = done.reduce((a, x) => a + (x.reward != null && x.invested != null ? x.reward - x.invested : 0), 0);
    h += `<p>Zisk z dokončených úrovní (kde je známý vklad): <b class="${prof >= 0 ? 'ok' : 'hi'}">${prof >= 0 ? '+' : ''}${fmt(prof)}</b> FP</p>
      <table><thead><tr><th>Kdy</th><th>Hráč</th><th>Budova</th><th>Místo</th><th>Vklad</th><th>Odměna</th><th>Zisk</th></tr></thead><tbody>${
      done.map((x) => {
        const lost = x.lastRank && x.rank && x.rank > x.lastRank;
        const profit = x.reward != null && x.invested != null ? x.reward - x.invested : null;
        return `<tr class="${lost ? 'loss' : ''}"><td>${x.date ? esc(x.date) : new Date(x.t).toLocaleString(LOC(), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
          <td>${esc(x.owner || '')}</td><td>${esc(x.name || '')} <span class="muted">(${x.level})</span></td>
          <td class="num">${lost ? `<b title="Místo po vašem vkladu: ${x.lastRank}., nakonec: ${x.rank}.">${x.lastRank}. ➜</b> ` : ''}${x.rank ? x.rank + '.' : '?'}</td>
          <td class="num">${x.invested != null ? fmt(x.invested) : '?'}</td><td class="num">${x.reward != null ? fmt(x.reward) : '?'}</td>
          <td class="num ${profit > 0 ? 'ok' : profit < 0 ? 'hi' : ''}">${profit != null ? (profit > 0 ? '+' : '') + fmt(profit) : '?'}</td></tr>`;
      }).join('')}</tbody></table><p class="muted">Červeně úrovně, kde vás po vašem vkladu někdo přeplatil. ? = vklad nebo odměnu rozšíření nezná (vklad byl před instalací nebo z jiného počítače).</p>`;
  } else h += '<p class="muted">Zatím žádné – objeví se, až VB, do které jste vložil, dosáhne další úrovně.</p>';
  return h;
}
