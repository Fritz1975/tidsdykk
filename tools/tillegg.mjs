// Tillegg til de redaksjonelle spørsmålene: flere gyldige svar fra Wikidata, ett sett per spørsmål.
// Hvert sett har spørsmålets krav i selve spørringen, slik de store bankene har. Kjør tools/banker.mjs t-<spørsmål>.
// Feltene: where = SPARQL som binder ?i og helst ?y, min = minste antall Wikipedia-språk, p = 1 for personer,
// fra/f = utvalg fra en stor bank i stedet for egen spørring, no = navn som ikke skal med
const t = (...q) => `VALUES ?t { ${q.map(x => 'wd:' + x).join(' ')} } ?i wdt:P31/wdt:P279* ?t.`;
const occ = (...q) => `?i wdt:P31 wd:Q5. VALUES ?o { ${q.map(x => 'wd:' + x).join(' ')} } ?i wdt:P106 ?o.`;
const occT = (...q) => `?i wdt:P31 wd:Q5. VALUES ?o0 { ${q.map(x => 'wd:' + x).join(' ')} } ?i wdt:P106 ?o. ?o wdt:P279* ?o0.`;
// Konkrete fag, ikke alt under «vitenskapsperson» (Q901), som også fanger journalister og politikere
const FAG = ['Q169470', 'Q593644', 'Q864503', 'Q170790', 'Q11063', 'Q18805', 'Q2374149', 'Q350979', 'Q520549', 'Q205375', 'Q1650915'];
// Wikidata regner lærere som en undergruppe av «forsker» (Q1650915). Derfor undergrupper bare for de rene fagene.
const forsker = `?i wdt:P31 wd:Q5. { VALUES ?o0 { ${FAG.slice(0, -1).map(x => 'wd:' + x).join(' ')} } ?i wdt:P106 ?o. ?o wdt:P279* ?o0. } UNION { VALUES ?o { wd:Q1650915 wd:Q901 wd:Q3621491 wd:Q4773904 wd:Q212980 wd:Q188094 wd:Q2306091 } ?i wdt:P106 ?o. }`;
const born = (a, b) => `?i wdt:P569 ?d. BIND(YEAR(?d) AS ?y) FILTER(?y>=${a} && ?y<${b})`;
const died = (a, b) => `?i wdt:P570 ?d. BIND(YEAR(?d) AS ?y) FILTER(?y>=${a} && ?y<${b})`;
const made = (a, b) => `OPTIONAL{?i wdt:P571 ?d1} OPTIONAL{?i wdt:P580 ?d2} OPTIONAL{?i wdt:P1619 ?d3} BIND(YEAR(COALESCE(?d1,?d3,?d2)) AS ?y) FILTER(BOUND(?y) && ?y>=${a} && ?y<${b})`;
const time = (a, b) => `OPTIONAL{?i wdt:P585 ?d1} OPTIONAL{?i wdt:P580 ?d2} BIND(YEAR(COALESCE(?d1,?d2)) AS ?y) FILTER(BOUND(?y) && ?y>=${a} && ?y<${b})`;
const post = (...q) => `?i wdt:P31 wd:Q5. VALUES ?pos { ${q.map(x => 'wd:' + x).join(' ')} } ?i wdt:P39 ?pos.`;
const dY = 'OPTIONAL{ ?i wdt:P570 ?d. BIND(YEAR(?d) AS ?y) }', NOR = '?i wdt:P27 wd:Q20.', after45 = 'OPTIONAL{?i wdt:P570 ?dd} FILTER(!BOUND(?dd) || YEAR(?dd)>=1955)';
// Antikkens grekere har sjelden statsborgerskap i Wikidata; språket gammelgresk skiller bedre. Romerske borgere utelates
const GRESK = '{ ?i wdt:P27 wd:Q11772 } UNION { ?i wdt:P1412 wd:Q35497 } FILTER NOT EXISTS{ ?i wdt:P27 wd:Q1747689 }';
const cont = q => `{ ?i wdt:P30 wd:${q} } UNION { ?i wdt:P17/wdt:P30 wd:${q} }`;
const war = q => `?i wdt:P361*/wdt:P361 wd:${q}.`;
// Titler som bare betyr «gift med en monark», er ikke herskere
export const EKTE = 'FILTER NOT EXISTS{ VALUES ?ekte { wd:Q719039 wd:Q7723211 wd:Q3273157 wd:Q81299243 wd:Q4342422 wd:Q74236034 wd:Q125345036 wd:Q114496016 wd:Q7409248 wd:Q22976614 } ?pos wdt:P279* ?ekte }';
export const T = {
  // --- utvalg fra de store bankene ---
  'k-antikk': { fra: 'slag', f: x => x[5] < 476 }, 'k-mid': { fra: 'slag', f: x => x[5] >= 500 && x[5] < 1500 }, slag: { fra: 'slag', f: () => 1 },
  traktat: { fra: 'traktat', f: () => 1 }, imperium: { fra: 'rike', f: x => x[5] >= 600 && x[5] <= 1800 }, oldtidsrike: { fra: 'rike', f: x => x[5] < 500 },
  'h-asia': { fra: 'hersker', f: x => x[5] < 1800 && /as/.test(x[6]) && !/eu/.test(x[6]) }, 'h-afr': { fra: 'hersker', f: x => /af/.test(x[6]) && !/eu/.test(x[6]) },
  // Språket avgjør, ikke landet: ellers kommer kinesiske og bysantinske lærde med
  'g-islam': { min: 4, p: 1, y: 'født', l: 'Lærd i den islamske verden', where: `${occ(...FAG, 'Q4964182', 'Q39631', 'Q901', 'Q1734662')} VALUES ?sp { wd:Q13955 wd:Q9168 } ?i wdt:P1412 ?sp. ${born(700, 1215)}` },
  'g-person': { fra: 'vitenskap', f: () => 1 }, 'ku-utlforf': { fra: 'forfatter', f: x => !/norsk|norwegian/i.test(x[3]) }, 'ku-kunstner': { fra: 'kunstner', f: () => 1 }, 'ku-komponist': { fra: 'komponist', f: () => 1 },
  // --- krig ---
  'k-sjo': { min: 3, y: 'år', l: 'Sjøslag', where: `${t('Q1261499')} ${time(-3000, 2027)}` },
  'k-ww1': { min: 3, y: 'år', l: 'Slag i første verdenskrig', where: `${t('Q178561')} ${war('Q361')} ${time(1914, 1919)}` },
  'k-ww2': { min: 3, y: 'år', l: 'Slag i andre verdenskrig', where: `${t('Q178561')} ${war('Q362')} ${time(1937, 1946)}` },
  'k-napo': { min: 3, y: 'år', l: 'Slag i Napoleonskrigene', where: `${t('Q178561')} ${war('Q78994')} ${time(1803, 1816)}` },
  'k-usa': { min: 3, y: 'år', l: 'Slag i den amerikanske borgerkrigen', where: `${t('Q178561')} ${war('Q8676')} ${time(1861, 1866)}` },
  'k-norge': { min: 2, y: 'år', l: 'Slag i Norge', where: `${t('Q178561')} ?i wdt:P17 wd:Q20. ${time(-100, 2027)}` },
  'ks-slag': { min: 3, y: 'år', l: 'Slag i korstogene', where: `${t('Q178561', 'Q188055')} ${war('Q12546')} ${time(1095, 1500)}` },
  'mo-opprør': { min: 5, y: 'år', l: 'Opprør', where: `${t('Q124734')} FILTER NOT EXISTS{ ?i wdt:P31/wdt:P279* wd:Q45382 } ${time(-3000, 2027)}` },
  'le-general': { min: 15, p: 1, y: 'død', l: 'Hærfører', where: `${occ('Q1402561', 'Q273108')} ${died(-3000, 2027)}` },
  'le-antikk': { min: 5, p: 1, y: 'død', l: 'Hærfører', where: `${occ('Q1402561')} ${died(-3000, 500)}` },
  'le-middel': { min: 5, p: 1, y: 'død', l: 'Hærfører', where: `${occ('Q1402561', 'Q273108')} ${died(520, 1500)}` },
  'le-asia': { min: 5, p: 1, y: 'død', l: 'Hærfører', where: `${occ('Q1402561')} ?i wdt:P27/wdt:P30 wd:Q48. ${died(-3000, 1950)} FILTER NOT EXISTS{ ?i wdt:P27/wdt:P30 wd:Q46 }` },
  'le-admiral': { min: 5, p: 1, y: 'død', l: 'Admiral', where: `?i wdt:P31 wd:Q5. ?i wdt:P410 ?r. ?r wdt:P279* wd:Q132851. ${died(1000, 2027)}` },
  'le-ww2': { min: 6, p: 1, y: 'død', l: 'Militær leder i andre verdenskrig', where: `?i wdt:P31 wd:Q5; wdt:P607 wd:Q362; wdt:P410 ?r. VALUES ?g { wd:Q83460 wd:Q7821620 wd:Q132851 } ?r wdt:P279* ?g. ?i wdt:P569 ?b. FILTER(YEAR(?b)<1900) FILTER(?i != wd:Q855) ${died(1939, 2027)}` },
  'le-ww1': { min: 6, p: 1, y: 'død', l: 'Militær leder i første verdenskrig', where: `?i wdt:P31 wd:Q5; wdt:P607 wd:Q361; wdt:P410 ?r. VALUES ?g { wd:Q83460 wd:Q7821620 wd:Q132851 } ?r wdt:P279* ?g. ?i wdt:P569 ?b. FILTER(YEAR(?b)<1870) ${died(1914, 1990)}` },
  'mo-redder': { min: 3, p: 1, y: 'født', l: 'Hedret som rettferdig blant folkene', where: `?i wdt:P31 wd:Q5; wdt:P166 wd:Q112197. ${born(1840, 1945)}` },
  'mo-dissident': { min: 4, p: 1, y: 'født', l: 'Dissident', where: `${occ('Q181043')} VALUES ?l { wd:Q15180 wd:Q159 wd:Q36 wd:Q213 wd:Q33946 wd:Q28 wd:Q218 wd:Q219 wd:Q16957 wd:Q212 wd:Q184 wd:Q211 wd:Q37 wd:Q191 } ?i wdt:P27 ?l. ${born(1850, 2010)}` },
  // --- herskere ---
  'eg-farao': { min: 4, p: 1, y: '', l: 'Farao', where: `VALUES ?hum { wd:Q5 wd:Q21070568 } ?i wdt:P31 ?hum; wdt:P39 wd:Q37110.` },
  'eg-dronning': { min: 4, p: 1, y: '', l: 'Egyptisk dronning', where: `?i wdt:P31 wd:Q5; wdt:P39 wd:Q1073256.` },
  'r-keiser': { min: 5, p: 1, y: 'død', l: 'Romersk keiser', where: `${post('Q842606')} ${died(0, 482)}` },
  'r-sen': { min: 5, p: 1, y: 'død', l: 'Romersk keiser', where: `${post('Q842606')} ${died(236, 482)}` },
  'oe-keiser': { min: 5, p: 1, y: 'død', l: 'Bysantinsk keiser', where: `${post('Q18577504')} ${died(330, 1500)}` },
  'ad-keiser': { min: 3, p: 1, y: 'død', l: 'Kinesisk keiser', where: `${post('Q268218')} ${dY}` },
  'ad-japan': { min: 3, p: 1, y: 'død', l: 'Japansk hersker', where: `${post('Q208233', 'Q131767')} ${dY}` },
  'ad-osman': { min: 3, p: 1, y: 'død', l: 'Osmansk sultan', where: `${post('Q15315411')} ${dY}` },
  'h-hrr': { min: 5, p: 1, y: 'død', l: 'Tysk-romersk keiser', where: `${post('Q181765')} ${died(800, 1840)}` },
  'ks-stat': { min: 3, p: 1, y: 'død', l: 'Konge av Jerusalem', where: `${post('Q693614')} ${died(1099, 1300)}` },
  'h-dyn': { min: 5, y: '', l: 'Dynasti', where: t('Q164950', 'Q1156073') },
  'ad-dyn': { min: 3, y: '', l: 'Dynasti i Asia', where: `${t('Q164950')} ${cont('Q48')}` },
  // --- antikken, tro og myter ---
  'r-person': { min: 12, p: 1, y: 'død', l: 'Romer', where: `?i wdt:P31 wd:Q5; wdt:P27 wd:Q1747689. FILTER NOT EXISTS{ ?i wdt:P39 wd:Q842606 } ${died(-600, 480)}` },
  'he-person': { min: 12, p: 1, y: 'død', l: 'Person fra antikkens Hellas', where: `?i wdt:P31 wd:Q5. ${GRESK} ${died(-900, 400)}` },
  'he-filosof': { min: 5, p: 1, y: 'død', l: 'Gresk tenker', where: `${occ('Q4964182', 'Q170790', 'Q39631', 'Q11063')} ${GRESK} FILTER NOT EXISTS{ ?i wdt:P1412 wd:Q397 } ${died(-900, 600)}` },
  'he-dikter': { min: 5, p: 1, y: 'død', l: 'Gresk forfatter', where: `${occ('Q36180', 'Q49757', 'Q214917', 'Q201788')} ${GRESK} FILTER NOT EXISTS{ ?i wdt:P1412 wd:Q397 } ${died(-900, 600)}` },
  'he-sted': { min: 4, y: '', l: 'Gresk bystat', where: t('Q148837') },
  'he-bygg': { min: 3, y: '', l: 'Gresk tempel', where: t('Q267596') },
  'he-gud': { min: 5, y: '', l: 'Gresk guddom', where: t('Q22989102') },
  'he-myte': { min: 6, y: '', l: 'Skikkelse fra gresk mytologi', where: `${t('Q22988604')} FILTER NOT EXISTS{ ?i wdt:P31/wdt:P279* wd:Q22989102 }` },
  'eg-gud': { min: 4, y: '', l: 'Egyptisk guddom', where: t('Q146083') },
  'r-gud': { min: 4, y: '', l: 'Romersk guddom', where: t('Q11688446') },
  'v-gud': { min: 4, y: '', l: 'Norrøn guddom', where: t('Q16513881') },
  'eg-sted': { min: 5, y: '', l: 'Oldtidssted i Egypt', where: `${t('Q839954', 'Q855747')} ?i wdt:P17 wd:Q79.` },
  'eg-forsker': { min: 3, p: 1, y: 'født', l: 'Egyptolog', where: `${occ('Q1350189')} ${born(1500, 1990)}` },
  'r-provins': { min: 4, y: '', l: 'Romersk provins', where: t('Q182547') },
  'r-vei': { min: 2, y: '', l: 'Romersk vei', where: t('Q194029') },
  'r-bygg': { min: 3, y: '', l: 'Romersk byggverk', where: t('Q7362268', 'Q13218676') },
  funn: { min: 15, y: '', l: 'Arkeologisk sted', where: t('Q839954') },
  // --- norrønt og Norge ---
  'v-rune': { min: 2, y: '', l: 'Runestein', where: t('Q815241') },
  'g-norsk': { min: 3, p: 1, y: 'født', l: 'Norsk vitenskapsperson', where: `${forsker} ${NOR} ${born(1500, 1930)}` },
  'ku-norskforf': { min: 3, p: 1, y: 'født', l: 'Norsk forfatter', where: `${occ('Q36180', 'Q49757', 'Q6625963', 'Q214917')} ${NOR} ${born(1500, 1900)}` },
  'n-pers': { min: 4, p: 1, y: 'født', l: 'Nordmann fra 1800-tallet', where: `?i wdt:P31 wd:Q5. ${NOR} ${born(1780, 1866)} ` },
  'et-politiker': { min: 2, p: 1, y: 'født', l: 'Norsk politiker', where: `?i wdt:P31 wd:Q5; wdt:P39 ?pos. { ?pos wdt:P279* wd:Q83307 } UNION { VALUES ?pos { wd:Q9045502 } } ${NOR} ${born(1890, 2010)} ${after45}` },
  'et-idrett': { no: /^(Éric Perrot|Brek Shea|Deniz Öncü|Sophia Laukli|Elías Már Ómarsson)$/, min: 4, p: 1, y: 'født', l: 'Norsk idrettsutøver', where: `${occT('Q2066131')} ${NOR} ${born(1922, 2015)}` },
  'et-kultur': { min: 3, p: 1, y: 'født', l: 'Norsk kunstner', where: `${occT('Q36180', 'Q639669', 'Q33999', 'Q1028181', 'Q1281618')} ${NOR} ${born(1890, 2010)} ${after45}` },
  'et-tv': { min: 1, y: '', l: 'Norsk TV-program', where: `${t('Q15416')} ?i wdt:P495 wd:Q20.` },
  'et-olje': { min: 1, y: '', l: 'Felt på norsk sokkel', where: `${t('Q211748', 'Q1349255')} ?i wdt:P17 wd:Q20.` },
  'et-bygg': { min: 2, y: 'bygd', l: 'Byggverk i Norge', where: `${t('Q41176', 'Q12280', 'Q44377', 'Q12323', 'Q12518')} ?i wdt:P17 wd:Q20. ${made(1946, 2027)}` },
  'p-person': { min: 2, p: 1, y: 'født', l: 'Norsk polfarer', where: `${occ('Q11900058')} ${NOR} ${born(1700, 2000)}` },
  // --- oppdagere og steder ---
  oppdager: { min: 6, p: 1, y: 'født', l: 'Oppdagelsesreisende', where: `${occ('Q11900058')} ${born(900, 1920)}` },
  'sv-person': { min: 4, p: 1, y: 'født', l: 'Oppdagelsesreisende', where: `${occ('Q11900058')} ${born(1380, 1620)}` },
  'sv-kart': { min: 4, p: 1, y: 'født', l: 'Kartograf', where: `${occ('Q1734662')} ${born(1380, 1620)}` },
  'f-antarktis': { min: 5, y: '', l: 'Sted i Antarktis', where: `${t('Q271669', 'Q23442', 'Q35666', 'Q165', 'Q15324')} ?i wdt:P30 wd:Q51.` },
  'f-arktis': { min: 4, y: '', l: 'Sted i Arktis', where: `${t('Q271669', 'Q23442', 'Q486972')} { ?i wdt:P131* wd:Q25231 } UNION { ?i wdt:P206 wd:Q788 } UNION { ?i wdt:P361 wd:Q185018 }` },
  'as-afrikageo': { min: 10, y: '', l: 'Naturområde i Afrika', where: `${t('Q23397', 'Q4022', 'Q34038', 'Q8502', 'Q46831', 'Q8514')} ${cont('Q15')}` },
  'na-vulkan': { min: 5, y: '', l: 'Vulkan', where: `${t('Q8072')} ?i wdt:P17|wdt:P30 ?land.` },
  'na-katastrofe': { min: 6, y: 'år', l: 'Naturkatastrofe', where: `${t('Q7944', 'Q7692360', 'Q167903', 'Q8070', 'Q7935')} ${time(-3000, 2027)}` },
  // --- kultur ---
  'ku-maleri': { min: 6, y: 'malt', l: 'Maleri', where: `${t('Q3305213')} ${made(-1000, 1950)}` },
  'ku-verk': { min: 12, y: 'utgitt', l: 'Litterært verk', where: `${t('Q7725634')} OPTIONAL{?i wdt:P577 ?d1} OPTIONAL{?i wdt:P571 ?d2} BIND(YEAR(COALESCE(?d1,?d2)) AS ?y) FILTER(BOUND(?y) && ?y<1950) FILTER NOT EXISTS{ ?i wdt:P31/wdt:P279* wd:Q180494 }` },
  'ku-dramatiker': { min: 12, p: 1, y: 'født', l: 'Dramatiker', where: `${occ('Q214917')} ${born(-3000, 1950)}` },
  'ku-slott': { min: 8, y: '', l: 'Slott eller festning', where: t('Q23413', 'Q16560', 'Q57831') },
  'ku-kirke': { min: 10, y: 'bygd', l: 'Kirke eller moské', where: `${t('Q16970', 'Q2977', 'Q32815')} ${made(0, 1950)}` },
  'ku-teaterhus': { min: 5, y: '', l: 'Teater eller operahus', where: t('Q24354', 'Q153562') },
  'ku-ingenior': { min: 8, y: 'bygd', l: 'Byggverk', where: `${t('Q12280', 'Q12518', 'Q12284', 'Q12323', 'Q44377')} ${made(-3000, 1950)}` },
  'hv-arkitekt': { min: 8, p: 1, y: 'født', l: 'Arkitekt', where: `${occ('Q42973')} ${born(-3000, 1905)}` },
  'hv-design': { min: 4, p: 1, y: 'født', l: 'Motedesigner', where: `${occ('Q3501317')} ${born(1700, 1950)}` },
  // --- medisin, vitenskap og verdensrom ---
  'me-nobel': { min: 5, p: 1, y: 'født', l: 'Nobelprisvinner i medisin', where: `?i wdt:P31 wd:Q5; wdt:P166 wd:Q80061. ${born(1800, 2010)}` },
  'me-person': { min: 12, p: 1, y: 'født', l: 'Lege', where: `${occ('Q39631')} ?i wdt:P106 ?o2. VALUES ?o2 { wd:Q864503 wd:Q593644 wd:Q774306 wd:Q1650915 wd:Q10872101 } ${born(-3000, 1930)}` },
  'me-epidemi': { min: 4, y: 'år', l: 'Epidemi', where: `${t('Q44512', 'Q12184')} ${time(-1000, 2027)}` },
  epidemi: { min: 4, y: 'år', l: 'Epidemi', where: `${t('Q44512', 'Q12184')} ${time(-1000, 2000)}` },
  'g-kvinne': { min: 8, p: 1, y: 'født', l: 'Kvinnelig forsker', where: `${forsker} ?i wdt:P21 wd:Q6581072. ${born(-3000, 1920)}` },
  'ast-person': { min: 6, p: 1, y: 'født', l: 'Astronom eller romfarer', where: `${occ('Q11063', 'Q11631')} ${born(-3000, 2010)}` },
  'ast-maane': { min: 5, y: '', l: 'Måne', tall: 1, where: t('Q2537') },
  'ast-komet': { min: 12, y: '', l: 'Komet eller småplanet', tall: 1, where: t('Q3559', 'Q3863', 'Q2199') },
  'ast-stjerne': { min: 6, y: '', l: 'Stjerne', tall: 1, where: t('Q523') },
  'ast-bilde': { min: 20, y: '', l: 'Stjernebilde', where: t('Q8928') },
  'ast-ferd': { no: /conspiracy/i, min: 8, y: '', l: 'Romferd eller romfartøy', where: t('Q40218', 'Q25956', 'Q752783') },
  'ast-obs': { min: 3, y: '', l: 'Observatorium eller teleskop', where: t('Q62832', 'Q4213') },
  // --- idrett ---
  'sp-spiller': { no: /^O\.? ?J\.? Simpson/, min: 15, p: 1, y: 'født', l: 'Fotballspiller', where: `${occ('Q937857')} ${born(1850, 1976)}` },
  'sp-utover': { min: 15, p: 1, y: 'født', l: 'Idrettsutøver', where: `${occT('Q2066131')} ${born(1840, 1938)}` },
  'sp-arena': { min: 8, y: 'åpnet', l: 'Idrettsanlegg', where: `${t('Q483110')} ${made(1800, 1990)}` },
  'sp-forbund': { min: 8, y: '', l: 'Idrettsforbund eller liga', where: t('Q2485448', 'Q623109') },
  // --- tro ---
  're-kloster': { min: 5, y: '', l: 'Kloster eller klosterorden', where: t('Q44613', 'Q2061186') },
  're-asiatempel': { min: 4, y: 'bygd', l: 'Tempel i Asia', where: `${t('Q5393308', 'Q842402', 'Q845945', 'Q199451')} ${cont('Q48')} ${made(-1000, 1900)}` },
  're-kirkesamf': { min: 4, y: '', l: 'Kirkesamfunn', where: t('Q879146') },
  're-tro': { no: /^Tidebønn/, min: 12, y: '', l: 'Religion', where: t('Q9174') },
  're-person': { min: 4, p: 1, y: 'født', l: 'Reformator', where: `${occ('Q763779')} ${born(1300, 1580)}` },
  're-misjonar': { min: 6, p: 1, y: 'født', l: 'Misjonær', where: `${occ('Q219477')} ${born(-600, 1930)}` },
  // --- handel, sjø og middelalder ---
  'by-uni': { min: 4, y: 'grunnlagt', l: 'Universitet', where: `${t('Q3918')} ${made(850, 1500)}` },
  'by-hansa': { min: 3, y: '', l: 'Hansaby', where: `{ ?i wdt:P463 wd:Q42908 } UNION { ?i wdt:P31 wd:Q707813 }` },
  'ks-orden': { min: 4, y: '', l: 'Ridderorden', where: t('Q2003221', 'Q355813') },
  'hs-bank': { min: 4, y: 'grunnlagt', l: 'Bank eller børs', where: `${t('Q22687', 'Q11691')} ${made(1000, 1900)}` },
  'hs-rederi': { min: 4, y: '', l: 'Rederi eller verft', where: t('Q1807108', 'Q190928') },
  'hs-kompani': { no: /manufact|factory|f[áa]brica|metalurgia/i, min: 3, y: '', l: 'Handelskompani', where: t('Q162157') },
  'hs-skip': { no: /^«?(RRS )?«?(Fram|Gjøa|Maud|Discovery|Endurance|Terra Nova|Belgica|Nimrod|Quest|Southern Cross|Gauss|Pourquoi)\b/i, min: 10, y: '', l: 'Skip', where: `${t('Q11446')} FILTER NOT EXISTS{ ?i wdt:P31/wdt:P279* wd:Q2235308 }` },
  'hs-skipstype': { min: 10, y: '', l: 'Skipstype', where: `?i wdt:P31 wd:Q2235308.` },
};
