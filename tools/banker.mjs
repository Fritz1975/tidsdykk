// Bygger store svarbanker fra Wikidata. Kjør: node tools/banker.mjs [bank …]
// Hver bank er én SPARQL-spørring der spørsmålets kriterier står i selve spørringen (f.eks. «slag før 1900»).
// Hvert svar lagres med Wikidata-ID som kilde, navnevarianter, årstall, verdensdel og en kort begrunnelse.
// Navnevarianter som peker på flere forskjellige svar i samme bank fjernes og lagres som «uklare».
import fs from 'node:fs';
import { T, EKTE } from './tillegg.mjs';
const ROOT = new URL('..', import.meta.url).pathname;
const html = fs.readFileSync(ROOT + 'index.html', 'utf8');
// Samme normalisering som i spillet, hentet fra index.html så de aldri kan skille lag
const norm = eval(html.match(/const norm=(s=>[^\n]+\n[^\n]+;)/)[1].replace(/;$/, ''));

const UA = 'TidsdykkBankBuilder/1.0 (educational history quiz)';
const CONT = { Q15: 'af', Q48: 'as', Q46: 'eu', Q49: 'am', Q18: 'am', Q538: 'oc', Q3960: 'oc', Q55643: 'oc' };
// Verdensdel fra land/jurisdiksjon: ?c er kontinentet
const contOf = v => `OPTIONAL{ ${v} wdt:P30 ?c0 } OPTIONAL{ ${v} wdt:P17/wdt:P30 ?c1 }`;
const B = {
  hersker: { cap: 4000, min: 6, y: 'død',
    def: 'Monarker og andre statsoverhoder (konger, dronninger, keisere, sultaner, faraoer, khaner, diktatorer, presidenter o.l.) som døde før 1900.',
    where: `VALUES ?hum {wd:Q5 wd:Q21070568} ?i wdt:P31 ?hum; wdt:P570 ?d. { ?i wdt:P39 ?pos. ?pos wdt:P279* wd:Q116 } UNION { ?i wdt:P39 ?pos. ?pos wdt:P279* wd:Q48352 } UNION { ?i wdt:P106 ?pos. VALUES ?pos { wd:Q116 wd:Q1097498 wd:Q2304859 } }
      BIND(YEAR(?d) AS ?y) ${EKTE} FILTER(?y<1900)
      OPTIONAL{ ?pos wdt:P1001 ?j. ${contOf('?j')} } OPTIONAL{ ?i wdt:P27/wdt:P30 ?c2 }` },
  slag: { cap: 4000, min: 3, y: 'år',
    def: 'Slag (væpnede kamper) med kjent dato før 1900.',
    // Slag over flere dager har startdato (P580) i stedet for tidspunkt (P585)
    where: `?i wdt:P31/wdt:P279* wd:Q178561. OPTIONAL{?i wdt:P585 ?d1} OPTIONAL{?i wdt:P580 ?d2} BIND(YEAR(COALESCE(?d1,?d2)) AS ?y) FILTER(BOUND(?y) && ?y<1900)
      OPTIONAL{ ?i wdt:P17/wdt:P30 ?c0 } OPTIONAL{ ?i wdt:P276/wdt:P17/wdt:P30 ?c1 } OPTIONAL{ ?i wdt:P30 ?c2 }` },
  forfatter: { cap: 3600, min: 18, y: 'født',
    def: 'Forfattere, poeter og dramatikere født før 1900.',
    where: `?i wdt:P31 ?hum. VALUES ?hum {wd:Q5 wd:Q21070568}. VALUES ?o { wd:Q36180 wd:Q49757 wd:Q6625963 wd:Q214917 } ?i wdt:P106 ?o. OPTIONAL{ ?i wdt:P569 ?d0 } OPTIONAL{ ?i wdt:P570 ?d1 } OPTIONAL{ ?i wdt:P1317 ?d2 } BIND(COALESCE(?d0, ?d1, ?d2) AS ?d) FILTER(BOUND(?d))
      BIND(YEAR(?d) AS ?y) FILTER(?y<1900) OPTIONAL{ ?i wdt:P27/wdt:P30 ?c0 }` },
  // Konkrete vitenskapsyrker, ikke alt under «vitenskapsperson» (Q901): det treet fanget Jesus, Gandhi og Stalin
  vitenskap: { cap: 3600, min: 15, y: 'født',
    def: 'Vitenskapspersoner (naturvitere, matematikere, leger som forsket o.l.) født før 1900, altså aktive før 1950.',
    where: `VALUES ?hum {wd:Q5 wd:Q21070568} ?i wdt:P31 ?hum; wdt:P569 ?d; wdt:P106 ?o. ?o wdt:P279* ?vr. VALUES ?vr { wd:Q169470 wd:Q593644 wd:Q864503 wd:Q170790 wd:Q11063 wd:Q18805 wd:Q2374149 wd:Q350979 wd:Q520549 wd:Q39631 wd:Q205375 wd:Q901402 wd:Q2055046 wd:Q10872101 wd:Q2310145 wd:Q1225716 wd:Q3055126 }
      BIND(YEAR(?d) AS ?y) FILTER(?y<1900) OPTIONAL{ ?i wdt:P27/wdt:P30 ?c0 }` },
  kunstner: { cap: 3600, min: 15, y: 'født',
    def: 'Malere og billedhuggere født før 1900.',
    where: `VALUES ?hum {wd:Q5 wd:Q21070568} ?i wdt:P31 ?hum; wdt:P569 ?d. VALUES ?o { wd:Q1028181 wd:Q1281618 } ?i wdt:P106 ?o.
      BIND(YEAR(?d) AS ?y) FILTER(?y<1900) OPTIONAL{ ?i wdt:P27/wdt:P30 ?c0 }` },
  traktat: { cap: 3000, min: 3, y: 'år',
    def: 'Traktater og fredsavtaler inngått før 1950.',
    where: `?i wdt:P31/wdt:P279* wd:Q131569. OPTIONAL{?i wdt:P585 ?d1} OPTIONAL{?i wdt:P571 ?d2} BIND(YEAR(COALESCE(?d1,?d2)) AS ?y)
      FILTER(BOUND(?y) && ?y<1950) OPTIONAL{ ?i wdt:P17/wdt:P30 ?c0 } OPTIONAL{ ?i wdt:P276/wdt:P17/wdt:P30 ?c1 }` },
  rike: { cap: 3600, min: 6, y: 'opphørte',
    def: 'Historiske stater, riker og imperier som opphørte før 1950.',
    where: `?i wdt:P31/wdt:P279* wd:Q3024240; wdt:P576 ?d. BIND(YEAR(?d) AS ?y) FILTER(?y<1950)
      OPTIONAL{ ?i wdt:P30 ?c0 } OPTIONAL{ ?i wdt:P36/wdt:P17/wdt:P30 ?c1 }` },
  filosof: { cap: 2400, min: 15, y: 'født',
    def: 'Filosofer født før 1900.',
    where: `VALUES ?hum {wd:Q5 wd:Q21070568} ?i wdt:P31 ?hum; wdt:P106 wd:Q4964182; wdt:P569 ?d. BIND(YEAR(?d) AS ?y) FILTER(?y<1900) OPTIONAL{ ?i wdt:P27/wdt:P30 ?c0 }` },
  komponist: { cap: 3000, min: 12, y: 'født',
    def: 'Komponister født før 1900.',
    where: `VALUES ?hum {wd:Q5 wd:Q21070568} ?i wdt:P31 ?hum; wdt:P106 wd:Q36834; wdt:P569 ?d. BIND(YEAR(?d) AS ?y) FILTER(?y<1900) OPTIONAL{ ?i wdt:P27/wdt:P30 ?c0 }` },
  person: { cap: 4000, min: 30, y: 'død',
    def: 'Virkelige personer som døde før 1800. Nålevende og nyere personer teller ikke.',
    where: `VALUES ?hum {wd:Q5 wd:Q21070568} ?i wdt:P31 ?hum; wdt:P570 ?d. BIND(YEAR(?d) AS ?y) FILTER(?y<1800) OPTIONAL{ ?i wdt:P27/wdt:P30 ?c0 } OPTIONAL{ ?i wdt:P19/wdt:P17/wdt:P30 ?c1 }` },
  by: { cap: 3000, min: 20, y: 'grunnlagt',
    def: 'Byer som er dokumentert grunnlagt før 1500 (kan også være byer som ikke finnes lenger).',
    where: `?i wdt:P31/wdt:P279* wd:Q515; wdt:P571 ?d. BIND(YEAR(?d) AS ?y) FILTER(?y<1500) OPTIONAL{ ?i wdt:P17/wdt:P30 ?c0 }` },
  kultur: { cap: 3000, min: 4, y: '',
    def: 'Arkeologiske kulturer og historiske sivilisasjoner.',
    where: `VALUES ?t { wd:Q465299 wd:Q8432 wd:Q28171280 } ?i wdt:P31 ?t. OPTIONAL{ ?i wdt:P571 ?d } BIND(YEAR(?d) AS ?y)
      OPTIONAL{ ?i wdt:P30 ?c0 } OPTIONAL{ ?i wdt:P17/wdt:P30 ?c1 }` },
};

const LBL = { hersker: 'Hersker', slag: 'Slag', forfatter: 'Forfatter', vitenskap: 'Vitenskapsperson', kunstner: 'Kunstner', traktat: 'Traktat', rike: 'Historisk stat', filosof: 'Filosof', komponist: 'Komponist', person: 'Historisk person', by: 'By', kultur: 'Kultur eller sivilisasjon' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, opt = {}) {
  for (let k = 0; k < 5; k++) {
    try { const r = await fetch(url, { ...opt, headers: { 'User-Agent': UA, ...(opt.headers || {}) } }); if (r.ok) return await r.json(); console.warn(r.status, url.slice(0, 80));
      // QLever har en tidskvote per time og sier hvor lenge vi må vente
      if (r.status === 429) { const m = (await r.text()).match(/retry in (\d+)s/); if (m) { await sleep((+m[1] + 5) * 1000); k-- ; continue } } }
    catch (e) { console.warn(e.message) }
    await sleep(3000 * (k + 1));
  }
  throw new Error('Wikidata svarte ikke: ' + url.slice(0, 120));
}
// QLever (Universitetet i Freiburg) har samme Wikidata-data som query.wikidata.org, men klarer de store spørringene uten tidsavbrudd
const PFX = `PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX skos: <http://www.w3.org/2004/02/skos/core#> PREFIX schema: <http://schema.org/>\n`;
// Navneoppslag er lette og går mot Wikidatas egen tjeneste, så QLever-kvoten bare brukes på utvalget
const wdqs = q => get('https://query.wikidata.org/sparql', { method: 'POST', body: new URLSearchParams({ query: q }), headers: { Accept: 'application/sparql-results+json' } });
const sparql = q => get('https://qlever.dev/api/wikidata', { method: 'POST', body: new URLSearchParams({ query: PFX + q }), headers: { Accept: 'application/sparql-results+json' } });

const LANGS = ['nb', 'nn', 'da', 'sv', 'en', 'de', 'fr', 'es', 'it', 'pt', 'la'], ALANGS = ['nb', 'nn', 'en', 'da', 'sv'];
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16, xvii: 17, xviii: 18, xix: 19, xx: 20 };
// Navnevarianter for ett svar: label uten parentes, uten «av Frankrike»/«of England», og nummer skrevet med sifre
function variants(s, person, surname) {
  const out = new Set(), add = x => { const n = norm(x); if (n.length >= 3 && !/^\d+$/.test(n)) out.add(n) };
  const base = s.replace(/\s*\(.*?\)\s*/g, ' ').trim(); add(base);
  if (person) { const m = base.match(/^(.+?)\s+(av|of|de|von|van|di|du|der|fra|i)\s+.+$/i); if (m && /\s(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi|xvii|xviii|xix|\d+)$/i.test(m[1])) add(m[1]) }
  for (const v of [...out]) { const t = v.split(' '), r = ROMAN[t.at(-1)]; if (r && t.length > 1) out.add([...t.slice(0, -1), r].join(' ')) }
  // Etternavn alene («Shakespeare»), bare for vanlige personnavn uten nummer eller «av …»; deles det av flere, blir det uklart
  if (person && surname) { const t = norm(base).split(' '); if (t.length >= 2 && t.at(-1).length >= 5 && !ROMAN[t.at(-1)] && !/\s(av|of|de|von|van|di|du)\s/i.test(base)) out.add(t.at(-1)) }
  return [...out];
}

const save = (id, o) => fs.writeFileSync(ROOT + `banks/${id}.json`, JSON.stringify(o));
// Wikidatas tjeneste får tidsavbrudd når underkategorier og svar slås opp i samme spørring. Hentes kategoriene først, går det fort
async function flat(w) {
  for (const [re, v, p] of [[/VALUES \?t \{([^}]*)\} \?i wdt:P31\/wdt:P279\* \?t\./, '?t', 'P31'], [/VALUES \?o0 \{([^}]*)\} \?i wdt:P106 \?o\. \?o wdt:P279\* \?o0\./, '?o', 'P106']]) {
    const m = w.match(re); if (!m) continue;
    const k = (await wdqs(`SELECT DISTINCT ?k WHERE { VALUES ?t {${m[1]}} ?k wdt:P279* ?t }`)).results.bindings.map(x => 'wd:' + x.k.value.split('/').pop());
    w = w.replace(re, () => `VALUES ${v} { ${k.join(' ')} } ?i wdt:${p} ${v}.`);
  }
  return w;
}
async function build(id) {
  const til = id.startsWith('t-') && T[id.slice(2)], b = til || B[id], hum = !til && b.where.includes('?hum');
  if (til?.fra) { const d = JSON.parse(fs.readFileSync(ROOT + `banks/${til.fra}.json`, 'utf8')), a = d.a.filter(til.f);
    save(id, { id, def: '', made: d.made, kilde: d.kilde, query: 'utvalg fra ' + til.fra, n: a.length, amb: d.amb, a }); return console.log(id, a.length, 'fra', til.fra) }
  if (til) { b.cap = 1500; b.def = ''; if (!process.env.QLEVER) b.where = await flat(b.where) }
  const q = til ? `SELECT ?i (MAX(?sl) AS ?s) (MIN(?y) AS ?yy) WHERE { ${b.where} ?i wikibase:sitelinks ?sl. FILTER(?sl>=${b.min}) } GROUP BY ?i ORDER BY DESC(?s) LIMIT ${b.cap}` : `SELECT ?i (MAX(?sl) AS ?s) (MIN(?y) AS ?yy) (GROUP_CONCAT(DISTINCT STRAFTER(STR(COALESCE(?c0,?c1,?c2)),'entity/');separator=' ') AS ?cs)${hum ? ' (MAX(?n0) AS ?no)' : ''} WHERE {
    ${b.where}${hum ? ' OPTIONAL{ ?i wdt:P27|wdt:P19/wdt:P17 wd:Q20. BIND(1 AS ?n0) }' : ''} ?i wikibase:sitelinks ?sl. FILTER(?sl>=${Math.max(3, Math.ceil(b.min / 3))}) } GROUP BY ?i ORDER BY DESC(?s) LIMIT ${b.cap * 4}`;
  // Tilleggene er små nok for Wikidatas egen tjeneste. Får den tidsavbrudd, tar QLever over (ikke med RASK=1, da hoppes settet over; QLEVER=1 går rett dit)
  const res = til && !process.env.QLEVER ? await fetch('https://query.wikidata.org/sparql', { method: 'POST', body: new URLSearchParams({ query: q }), headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA } }).then(r => { if (!r.ok) throw new Error(r.status); return r.json() }).catch(e => { if (process.env.RASK) throw e; return sparql(q) }) : await sparql(q);
  let rows = res.results.bindings.map(r => ({ q: r.i.value.split('/').pop(), s: +r.s.value, y: r.yy ? +r.yy.value : null, c: [...new Set((r.cs?.value || '').split(' ').map(x => CONT[x]).filter(Boolean))], no: !!r.no }));
  // Verdensbalanse: Europa og resten konkurrerer ikke om de samme plassene. Europeiske svar må nå bankens vanlige
  // kjenthetsgrense; for Afrika, Asia, Amerika og Oseania holder en tredjedel, ellers ville europeiske navn dominert.
  const EUCAP = Math.round(b.cap * .6), OTHER = 1400, n = {};
  const keep = til ? [...rows] : rows.filter(r => { const out = r.c.filter(c => c !== 'eu');
    if (!out.length) { // Spillet er norsk: personer med tilknytning til Norge trenger bare en tredjedel av kjenthetsgrensen (f.eks. Olav den hellige)
    if ((r.s < b.min && !(r.no && r.s >= b.min / 3)) || (n.eu = (n.eu || 0) + 1) > EUCAP) return false; return true }
    return out.some(c => (n[c] = (n[c] || 0) + 1) <= OTHER) });
  rows.length = 0; rows.push(...keep);
  console.log(id, rows.length, 'treff', JSON.stringify(n));
  // Navn, varianter og beskrivelser i bolker gjennom spørretjenesten
  const ent = {};
  for (let k = 0; k < rows.length; k += 250) {
    const vals = rows.slice(k, k + 250).map(r => 'wd:' + r.q).join(' ');
    const j = await wdqs(`SELECT ?i ?p ?v WHERE { VALUES ?i { ${vals} } VALUES ?p { rdfs:label skos:altLabel schema:description }
      ?i ?p ?v. FILTER(LANG(?v) IN (${LANGS.map(l => `'${l}'`).join(',')})) }`);
    for (const r of j.results.bindings) {
      const q = r.i.value.split('/').pop(), l = r.v['xml:lang'], v = r.v.value, p = r.p.value.split(/[#/]/).pop();
      const e = ent[q] ||= { labels: {}, aliases: {}, descriptions: {} };
      if (p === 'label') e.labels[l] = { value: v }; else if (p === 'altLabel') (e.aliases[l] ||= []).push({ value: v }); else e.descriptions[l] = { value: v };
    }
    await sleep(200);
  }
  const person = til ? !!til.p : ['hersker', 'forfatter', 'vitenskap', 'kunstner', 'person'].includes(id);
  const A = [];
  for (const r of rows) {
    const e = ent[r.q]; if (!e || !e.labels) continue;
    const L = l => e.labels[l]?.value, name = L('nb') || L('nn') || L('en') || L('da') || L('sv'); if (!name || /^Q\d+$/.test(name) || /^list[ea]? (of|over)/i.test(name) || (b.tall && /\d/.test(name.replace(/^\(?\d+\)? /, ''))) || b.no?.test(name)) continue;
    const keys = new Set();
    for (const l of LANGS) if (L(l)) variants(L(l), person, ['nb', 'en'].includes(l)).forEach(k => keys.add(k));
    for (const l of ALANGS) for (const a of e.aliases?.[l] || []) variants(a.value, person).forEach(k => keys.add(k));
    if (b.tall) for (const k of [...keys]) { const u = k.replace(/^\d+ /, ''); if (u.length > 2) keys.add(u) }   // «433 Eros» → «Eros»
    // Begrunnelsen skal være norsk: bokmåls- eller nynorskbeskrivelse fra Wikidata, ellers bankens egen betegnelse
    const desc = e.descriptions?.nb?.value || e.descriptions?.nn?.value || (til ? til.l : LBL[id]);
    // Wikidata bruker astronomisk årstall: 0 = 1 f.Kr., -479 = 480 f.Kr.
    const yr = r.y == null ? '' : r.y <= 0 ? `${1 - r.y} f.Kr.` : String(r.y);
    const cap = s => s[0].toUpperCase() + s.slice(1);
    A.push({ q: r.q, name: cap(name.replace(/\s*\(.*?\)\s*$/, '')), keys: [...keys], why: cap([desc, yr && b.y ? `${b.y} ${yr}` : yr].filter(Boolean).join(', ')), s: r.s, y: r.y, c: r.c });
  }
  // Én nøkkel som peker på flere svar er uklar: den fjernes fra alle og lagres, så spillet kan be om mer presist svar
  // Unntak: er ett av svarene minst 2,5 ganger så kjent (målt i antall Wikipedia-språk), er det den betydningen spillere mener
  const owners = new Map();
  for (const a of A) for (const k of a.keys) (owners.get(k) || owners.set(k, []).get(k)).push(a);
  const amb = {};
  for (const [k, os] of owners) { if (os.length < 2) continue; os.sort((x, y) => y.s - x.s);
    const keep = os[0].s >= 2.5 * os[1].s ? os[0] : null;
    for (const a of os) if (a !== keep) a.keys = a.keys.filter(x => x !== k);
    if (!keep) amb[k] = os.map(a => a.name) }
  const ok = A.filter(a => a.keys.length);
  const out = { id, def: b.def, made: new Date().toISOString().slice(0, 10), kilde: 'Wikidata (CC0)', query: q.replace(/\s+/g, ' ').slice(0, 3000),
    n: ok.length, dropped: A.length - ok.length, amb: Object.fromEntries(Object.entries(amb).slice(0, 4000)),
    a: ok.map(a => [a.q, a.name, a.keys.join(';'), a.why, a.s, a.y, a.c.join(' ')]) };
  fs.mkdirSync(ROOT + 'banks', { recursive: true });
  save(id, out);
  console.log(id, 'lagret', ok.length, 'svar,', Object.keys(amb).length, 'uklare nøkler,', A.length - ok.length, 'uten entydig navn');
}
const which = process.argv.slice(2).length ? process.argv.slice(2) : [...Object.keys(B), ...Object.keys(T).map(x => 't-' + x)];
for (const id of which) { try { await build(id) } catch (e) { console.error(id, 'feilet:', e.message) } }
