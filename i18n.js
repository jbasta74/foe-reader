// FoE Reader – i18n.js
// Jádro překladů: seznam jazyků a funkce tr(). Slovníky jsou v i18n-<jazyk>.js (i18n-en.js je základ,
// ostatní jazyky: tools/i18n-export.mjs → přeložit CSV → tools/i18n-import.mjs). Texty v kódu jsou česky;
// při jiném jazyce se hotové HTML přeloží podle slovníku (nejdelší fráze první, jen celá slova).
// Jména hráčů, cechů a budov přicházejí ze hry a zůstávají, jak jsou.
globalThis.FOE_I18N = globalThis.FOE_I18N || {};
// [kód, název v přepínači, locale pro čísla a data]
globalThis.FOE_LANGS = [['cs', 'Čeština', 'cs-CZ'], ['en', 'English', 'en-GB'], ['pl', 'Polski', 'pl-PL'], ['de', 'Deutsch', 'de-DE'], ['es', 'Español', 'es-ES'], ['ru', 'Русский', 'ru-RU']];

// Překlad HTML řetězce (text i atributy title / placeholder) do jazyka lang ('en', 'pl', …).
// Fráze se nahrazují jako celá slova, nejdelší první. Chybí-li fráze v daném jazyce (i18n-<jazyk>.js), použije se angličtina.
(() => {
  'use strict';
  const st = new Map();
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function build(lang) {
    const map = new Map(globalThis.FOE_I18N.en);
    if (lang !== 'en') for (const [k, v] of globalThis.FOE_I18N[lang] || []) if (v) map.set(k, v);
    const w = /[\p{L}\p{N}]/u;
    const keys = [...map.keys()].sort((a, b) => b.length - a.length)
      .map((k) => (w.test(k[0]) ? '(?<![\\p{L}\\p{N}])' : '') + esc(k) + (w.test(k.at(-1)) ? '(?![\\p{L}\\p{N}])' : ''));
    const s = { map, re: new RegExp(keys.join('|'), 'gu'), cache: new Map() };
    st.set(lang, s);
    return s;
  }
  globalThis.FOE_I18N.tr = (html, lang = 'en') => {
    if (!html || typeof html !== 'string') return html;
    const s = st.get(lang) || build(lang);
    const hit = s.cache.get(html);
    if (hit !== undefined) return hit;
    const out = html.replace(s.re, (m) => s.map.get(m) ?? m);
    if (s.cache.size > 300) s.cache.clear();
    s.cache.set(html, out);
    return out;
  };
})();
