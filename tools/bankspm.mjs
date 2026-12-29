// Lager spørsmålene for de store svarbankene ut fra banks/*.json og skriver dem inn i index.html
// mellom /* BANKSPØRSMÅL-START */ og /* BANKSPØRSMÅL-SLUTT */. Kjør etter tools/banker.mjs.
// Et spørsmål for én verdensdel lages bare når banken har minst MINREG svar derfra.
import fs from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, MINREG = 60;
const R = { af: ['Afrika', 'i Afrika', 'fra Afrika'], as: ['Asia', 'i Asia', 'fra Asia'], am: ['Amerika', 'i Amerika', 'fra Amerika'], oc: ['Oseania', 'i Oseania', 'fra Oseania'] };
// [bank, emne, svarform, periode, spørsmål for hele verden, spørsmål for én verdensdel (i = «i X», f = «fra X»)]
const D = [
  ['hersker', 'Herskere', 'Navn, gjerne med nummer eller land', 'før 1900', 'Nevn en historisk hersker', (i, f) => `Nevn en historisk hersker ${f}`],
  ['slag', 'Slag', 'Slagets navn eller sted', 'før 1900', 'Nevn et slag som fant sted før 1900', (i, f) => `Nevn et slag ${i} før 1900`],
  ['forfatter', 'Forfattere', 'Personnavn', 'født før 1900', 'Nevn en forfatter født før 1900', (i, f) => `Nevn en forfatter ${f} født før 1900`],
  ['vitenskap', 'Vitenskap', 'Personnavn', 'født før 1900', 'Nevn en vitenskapsperson født før 1900', (i, f) => `Nevn en vitenskapsperson ${f} født før 1900`],
  ['kunstner', 'Kunstnere', 'Personnavn', 'født før 1900', 'Nevn en maler eller billedhugger født før 1900', (i, f) => `Nevn en maler eller billedhugger ${f} født før 1900`],
  ['filosof', 'Filosofer', 'Personnavn', 'født før 1900', 'Nevn en filosof født før 1900', (i, f) => `Nevn en filosof ${f} født før 1900`],
  ['komponist', 'Komponister', 'Personnavn', 'født før 1900', 'Nevn en komponist født før 1900', (i, f) => `Nevn en komponist ${f} født før 1900`],
  ['traktat', 'Traktater', 'Navnet på avtalen', 'før 1950', 'Nevn en traktat eller fredsavtale fra før 1950', (i, f) => `Nevn en traktat eller fredsavtale ${i} fra før 1950`],
  ['rike', 'Riker', 'Rike, stat eller imperium', 'opphørt før 1950', 'Nevn et historisk rike eller en stat som ikke finnes lenger', (i, f) => `Nevn et historisk rike ${i}`],
  ['person', 'Historiske personer', 'Personnavn', 'død før 1800', 'Nevn en historisk person som døde før 1800', (i, f) => `Nevn en historisk person ${f} som døde før 1800`],
  ['by', 'Byer', 'Bynavn', 'grunnlagt før 1500', 'Nevn en by som ble grunnlagt før 1500', (i, f) => `Nevn en by ${i} som ble grunnlagt før 1500`],
  ['kultur', 'Kulturer', 'Kultur eller sivilisasjon', 'oldtid og forhistorie', 'Nevn en arkeologisk kultur eller sivilisasjon', (i, f) => `Nevn en arkeologisk kultur eller sivilisasjon ${i}`],
];
const lines = [], ids = {};
for (const [bank, tag, type, era, qAll, qReg] of D) {
  const f = ROOT + `banks/${bank}.json`; if (!fs.existsSync(f)) continue;
  const b = JSON.parse(fs.readFileSync(f, 'utf8')), cnt = {};
  for (const x of b.a) for (const c of (x[6] || '').split(' ').filter(Boolean)) cnt[c] = (cnt[c] || 0) + 1;
  const wrong = `${b.def} Vi bruker Wikidata til å avgjøre om svaret oppfyller kravet.`;
  const mk = (id, cont, q, n, region) => { lines.push(`qb(${JSON.stringify(id)},${JSON.stringify(bank)},${JSON.stringify(cont)},${n},{q:${JSON.stringify(q)},tag:${JSON.stringify(tag)},era:${JSON.stringify(era)},region:${JSON.stringify(region)},type:${JSON.stringify(type)},src:${JSON.stringify(tag.toLowerCase())},wrong:${JSON.stringify(wrong + (cont ? ' Verdensdel avgjøres ut fra landet personen, stedet eller hendelsen er knyttet til i Wikidata.' : ''))}});`); (ids[bank] ||= []).push(id) };
  mk('b-' + bank, '', qAll, b.n, 'Hele verden');
  for (const [c, [nm, i, fr]] of Object.entries(R)) if ((cnt[c] || 0) >= MINREG) mk(`b-${bank}-${c}`, c, qReg(i, fr), cnt[c], nm);
}
const block = `/* BANKSPØRSMÅL-START (generert av tools/bankspm.mjs) */\n${lines.join('\n')}\n/* BANKSPØRSMÅL-SLUTT */`;
const p = ROOT + 'index.html'; let h = fs.readFileSync(p, 'utf8');
h = /\/\* BANKSPØRSMÅL-START[\s\S]*?BANKSPØRSMÅL-SLUTT \*\//.test(h) ? h.replace(/\/\* BANKSPØRSMÅL-START[\s\S]*?BANKSPØRSMÅL-SLUTT \*\//, block) : h.replace('/* SVARBANK-SLUTT */', '/* SVARBANK-SLUTT */\n' + block);
// Spørsmål som har et tillegg med minst 10 svar
const til = fs.readdirSync(ROOT + 'banks').filter(f => f.startsWith('t-') && JSON.parse(fs.readFileSync(ROOT + 'banks/' + f, 'utf8')).a.length >= 10).map(f => f.slice(2, -5));
h = h.replace(/(\/\* TILLEGG-START.*\n)[\s\S]*?(\n\/\* TILLEGG-SLUTT)/, (_, a, b) => a + `const TIL=new Set(${JSON.stringify(til)});` + b);
fs.writeFileSync(p, h);
console.log(lines.length, 'bankspørsmål'); console.log(JSON.stringify(ids));
