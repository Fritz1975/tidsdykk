// node tools/tidsreise.cjs uttrekk dypdykk/banks
// Lag egne svarbanker med norske navn, uten kobling til søsterspillet ved kjøring.
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto')
const [raw,dyp]=process.argv.slice(2),read=f=>JSON.parse(fs.readFileSync(f))
let html=fs.readFileSync('index.html','utf8')
const norm=vm.runInNewContext(html.slice(html.indexOf('const norm='),html.indexOf('function q(id,'))+';norm')
const meta=[],prior={spill:new Set(),film:new Set()}
function build(id,title,tag,type,era,links,external=[],manual='',lo=0,hi=3000){
 const rows=new Map(),byKey=new Map()
 function add(q,name,score,y,alias=[],note=''){
  if((id==='retro'&&prior.spill.has(q))||(id==='historiefilm'&&prior.film.has(q)))return
  if(/^Q[0-9]+$/.test(q))prior[id]?.add(q)
  if(!name||name.length>84||/[<>\x00-\x1f]|https?:|^(?:Q\d+|unknown|untitled|list of .*|history of .*|various artists)$/i.test(name))return
  const n=norm(name)
  if(!n||n.length<2||/^\d{1,4}$/.test(n))return
  const k=rows.has(q)?q:byKey.get(n)||q
  if(rows.has(k)&&rows.get(k)[0].startsWith('local')&&/^Q[0-9]+$/.test(q))rows.get(k)[0]=q
  if(!rows.has(k))rows.set(k,[q,name,new Set(),note,score,y])
  const r=rows.get(k)
  r[4]=Math.max(r[4],score)
  if(y&&(!r[5]||y<r[5]))r[5]=y
  for(let key of [name,...alias].map(norm))if(key.length>=2&&!/^\d{1,4}$/.test(key)&&!byKey.has(key)){
   byKey.set(key,k);r[2].add(key)
  }
 }
 for(const [i,line] of manual.split(';').filter(Boolean).entries()){
  let [name,...aka]=line.split('|')
  add('local'+i,name,Math.max(6,90-3*i),null,aka)
 }
 const local=new Map()
 for(const file of links.split(' ').filter(Boolean)){
  const include=file.startsWith('+'),f=file.replace(/^\+/,'')
  const b=read(path.join(dyp,f+'.json'))
  for(const [q,name,keys,why,s] of b.a){
   if(!/^Q\d+$/.test(q)&&!include)continue
   const other=keys.split(';').filter(x=>x.length>=3&&x.length<=80)
   local.set(q,[name,other])
   if(include)add(q,name,Number(s)||4,null,other)
  }
 }
 for(const f of external){
  if(!fs.existsSync(path.join(raw,f+'.json')))continue
  for(const [q,n,s,y] of read(path.join(raw,f+'.json'))){
   if(y<lo||y>=hi||!Number.isInteger(y))continue
   const [name,keys]=local.get(q)||[n,[]]
   add(q,name,s,y,[n,...keys])
  }
 }
 let a=[...rows.values()].filter(r=>r[2].size).sort((a,b)=>b[4]-a[4])
 if(a.length<40)return
 a=a.map(([q,name,keys,note,s,y])=>[q,name,[...keys].join(';'),y?tag+' · '+y:note,s,y])
 const def=title.replace(/^Nevn /,'Godtar ').replace(/^Godtar /,'Svar med ')+'.'
 const body=JSON.stringify({def,a,amb:{}})
 const key='tid-'+id
 fs.writeFileSync('banks/'+key+'.json',body)
 meta.push({id:key,n:a.length,hash:crypto.createHash('sha256').update(body).digest('hex').slice(0,10),q:title,tag,type,era,region:'',wrong:def})
}
build('spill','Nevn et dataspill eller konsollspill fra før 2010','Spill','Spilltittel','Til og med 2009','dataspill +spill90 +spill00',['spill','spillklassiker'],'Super Mario Bros.|Super Mario Brothers;The Sims;The Sims 2|Sims 2;The Sims 3|Sims 3;Pokémon Red|Pokemon Rød;Pokémon Blue;Pokémon Yellow;Pokémon Silver;Pokémon Gold;Pokémon Diamond;Pokémon Pearl;Pokémon Ruby;Pokémon Sapphire;Pokémon Emerald;Roblox;World of Warcraft|WoW;Counter-Strike|CS 1.6|Counter Strike 1.6;Counter-Strike: Source|CS Source;RuneScape;Habbo Hotel|Habbo;Club Penguin;Guitar Hero;Guitar Hero II|Guitar Hero 2;Guitar Hero III: Legends of Rock|Guitar Hero 3;Grand Theft Auto: San Andreas|GTA San Andreas|GTA SA;Grand Theft Auto: Vice City|GTA Vice City;Grand Theft Auto IV|GTA 4|GTA IV;Crash Bandicoot;Spyro the Dragon;Wii Sports;Wii Sports Resort;Mario Kart Wii;Mario Kart 64;Super Mario 64;New Super Mario Bros.;Super Mario Galaxy;Super Smash Bros. Brawl;The Legend of Zelda: Ocarina of Time|Ocarina of Time;Tetris;Donkey Kong;Pac-Man;Halo: Combat Evolved|Halo;Halo 2;Halo 3;Call of Duty 4: Modern Warfare|COD 4;Call of Duty: Modern Warfare 2|MW2;FIFA 10;FIFA 09|FIFA 9;FIFA 08;FIFA 07;FIFA 06;FIFA 05|FIFA 2005;FIFA 2004;FIFA 2003;Flåklypa Grand Prix;Josefine;Putt-Putt Saves the Zoo;Age of Empires II: The Age of Kings|Age of Empires 2|AoE2;RollerCoaster Tycoon;Need for Speed: Most Wanted|NFS Most Wanted;Need for Speed: Underground 2|NFS Underground 2;Tony Hawk’s Pro Skater 2|THPS2;SSX Tricky;Deluxe Ski Jump 2|DSJ 2;Deluxe Ski Jump 3|DSJ 3;Burnout 3: Takedown;TrackMania Nations Forever;LittleBigPlanet;Uncharted: Drake’s Fortune;Doodle Jump;Angry Birds;Plants vs. Zombies;FarmVille;Happy Aquarium',1950,2010)
build('film','Nevn en film fra før år 2000','Film','Filmtittel','Til og med 1999','film +film80 +film90',['film'],'Titanic;Løvenes konge|The Lion King;Alene hjemme|Home Alone;Flåklypa Grand Prix;Reisen til julestjernen;Tre nøtter til Askepott;Askepott|Cinderella;Bambi;Dumbo;Snøhvit og de syv dvergene|Snøhvit;Pinocchio;Jungelboken|The Jungle Book;Den lille havfruen;Herkules|Hercules;Toy Story;Toy Story 2;Tarzan;Mulan;Aladdin;Grease;Dirty Dancing;Pretty Woman;Pulp Fiction;Jurassic Park;Star Wars|Stjernekrigen;Tilbake til fremtiden|Back to the Future;Gudfaren|The Godfather;Olsenbanden;Jakten på nyresteinen;Gummitarzan;Ronja Røverdatter;Mio min Mio;Brødrene Løvehjerte',1890,2000)
build('serie','Nevn en TV-serie som startet før 2010','TV-serier','Serietittel','Premiere før 2010','tvserie norskserie',['serie'],'Friends|Venner for livet;The Simpsons|Simpsons;South Park;Family Guy;Lost;Prison Break;Breaking Bad;The Office;Gossip Girl;Hannah Montana;iCarly;SpongeBob SquarePants|SvampeBob Firkant|Svampebob;Postmann Pat;Brannmann Sam;Byggmester Bob;Pingu;Mummitrollet;Teletubbies;Tom og Jerry;Scooby-Doo;Pokémon;Kim Possible;Phineas og Ferb;Hotel Cæsar;Mot i brøstet;Karl & Co;Lilyhammer;Himmelblå;Jul i Blåfjell;Jul på Månetoppen;Jul i Skomakergata;Jul i Svingen;Linus i Svingen;Olsenbandens første kupp;The Julekalender;Nissene på låven;Blåfjell;Brødrene Dal og professor Drøvels hemmelighet;Uti vår hage|Ut i vår hage;Team Antonsen;Lille lørdag;Fleksnes fataliteter|Fleksnes;Borettslaget;Olsenbanden jr. på rocker’n;Sesam stasjon;Portveien 2;Pelle Politibil;Den blå sandens hemmelighet;Johnny og Johanna;AF1;Kometkameratene;Asylet;Fox Grønland;Seks som oss;Huset med det rare i;Kykelikokos;Barne-TV;Skippy;MacGyver;Seinfeld;Frasier;Full House;One Tree Hill;How I Met Your Mother|HIMYM;Grey’s Anatomy;NCIS;CSI: Crime Scene Investigation|CSI;Dexter;Scrubs;The Sopranos|Sopranos'.replace(';Lilyhammer','').replace(';Olsenbanden jr. på rocker’n','').replace(';Barne-TV','').replace(';Blåfjell;',';'),1930,2010)
build('band','Nevn et band som ble startet før år 2000','Band','Bandnavn','Dannet før 2000','bandverden',['band'],'a-ha;The Beatles;Queen;ABBA;Metallica;AC/DC;Nirvana;Oasis;Backstreet Boys;Spice Girls;The Rolling Stones;U2;Coldplay;Linkin Park;Green Day;Red Hot Chili Peppers|RHCP;Guns N’ Roses;Radiohead;Pink Floyd;Kiss;DeLillos;D.D.E.|DDE;DumDum Boys;Raga Rockers;Jokke & Valentinerne;Postgirobygget;Vazelina Bilopphøggers;Hellbillies;Dance With a Stranger;Return;TNT;Bobbysocks;Aqua;Röyksopp;Turbonegro|Turboneger;Motorpsycho;Madrugada;Seigmen;Bigbang;Bjølsen Valsemølle;A1;Westlife;Destiny’s Child;Bon Jovi;Iron Maiden;Black Sabbath;The Clash;The Cure;The Smiths;Fleetwood Mac;Eagles;Dire Straits;Led Zeppelin;The Doors;Bee Gees;Blur;Blink-182;Foo Fighters;Korn;Slipknot;Rammstein;Daft Punk;Ace of Base;Europe;Duran Duran;Depeche Mode;Toto;Van Halen')
build('bil','Nevn en bilmodell som fantes før år 2000','Biler','Bilmodell','Lansert før 2000','bilmodell',['biler'],'Volkswagen Golf|VW Golf|Golf;Volkswagen Boble|Bobla|Boble|VW Beetle;Volkswagen Passat|Passat;VW Polo|Volkswagen Polo;Volkswagen Transporter|VW Transporter;Audi A3;Audi A4;Audi A6;Audi A8;Audi TT;Audi 80;Audi 100;Audi Quattro;BMW 3-serie|BMW 3 serie;BMW 5-serie;BMW 7-serie;BMW 8-serie;BMW M3;BMW M5;BMW Z3;BMW X5;Mercedes-Benz C-klasse|Mercedes C klasse;Mercedes-Benz E-klasse|Mercedes E klasse;Mercedes-Benz S-klasse|Mercedes S klasse;Mercedes-Benz G-klasse|G-Wagen;Volvo 240;Volvo 740;Volvo 940;Volvo 850;Volvo V70;Volvo Amazon;Volvo 142;Volvo 245;Volvo PV444;Saab 900;Saab 9000;Saab 9-3;Saab 9-5;Toyota Corolla|Corolla;Toyota Supra|Supra;Toyota Land Cruiser|Land Cruiser;Toyota Celica;Toyota Camry;Toyota Hilux;Toyota Yaris;Toyota RAV4;Toyota Prius;Toyota MR2;Honda Civic|Civic;Honda Accord;Honda NSX;Nissan Skyline|Skyline;Nissan Micra;Nissan Silvia;Nissan Patrol;Nissan Primera;Nissan 200SX;Mazda MX-5|Miata;Mazda RX-7;Mitsubishi Lancer;Mitsubishi Pajero;Mitsubishi 3000GT;Subaru Impreza;Subaru Legacy;Ford Mustang|Mustang;Ford Sierra;Ford Escort;Ford Fiesta;Ford Mondeo;Ford Focus;Ford Capri;Ford Taunus;Ford Model T|T Ford;Ford F-150;Peugeot 205;Peugeot 206;Peugeot 306;Peugeot 406;Peugeot 504;Citroën 2CV;Citroën DS;Citroën Xantia;Renault 4;Renault 5;Renault Clio;Renault Mégane;Fiat 500;Fiat Punto;Fiat Uno;Opel Astra;Opel Kadett;Opel Corsa;Opel Manta;Opel Vectra;Opel Omega;Skoda Octavia;Skoda Felicia;Seat Ibiza;Porsche 911;Porsche 944;Porsche 928;Porsche 356;Porsche Boxster;Ferrari F40;Ferrari F50;Ferrari Testarossa;Ferrari 355|Ferrari F355;Lamborghini Diablo;Lamborghini Countach;Lamborghini Miura;McLaren F1;Jaguar E-Type;Land Rover Defender;Range Rover;Mini Cooper;Jeep Wrangler;Chevrolet Corvette|Corvette;Chevrolet Camaro|Camaro;Dodge Viper;Dodge Charger;Dodge Challenger;Cadillac Eldorado;Lada Niva;Datsun 240Z;Trabant 601;DeLorean DMC-12|DeLorean')
for(const [id,t,tag,links,manual] of [
['klubb','en fotballklubb stiftet før 1950','Fotball','fotballklubb klubbnorge','Rosenborg BK|RBK|Rosenborg;Lillestrøm SK|Lillestrøm|LSK;SK Brann|Brann;Vålerenga|VIF;Viking FK|Viking;Bodø/Glimt|Glimt|FK Bodø Glimt;Molde FK|Molde;Liverpool FC|Liverpool;Manchester United|Man Utd|Man United;Real Madrid;FC Barcelona|Barcelona|Barça;Arsenal;Chelsea;Leeds United|Leeds;Strømsgodset;Lyn;Odd;Fredrikstad FK|FFK;HamKam;Tromsø IL|TIL;Stabæk;Skeid;Bayern München|Bayern Munich;Juventus;AC Milan;Inter Milan|Inter;Ajax;Manchester City|Man City;Tottenham Hotspur|Tottenham|Spurs'],
['park','en nasjonalpark opprettet før 2000','Natur','nasjonalpark','Rondane;Jotunheimen;Hardangervidda;Yellowstone;Yosemite;Grand Canyon;Banff;Femundsmarka;Dovrefjell;Børgefjell;Ormtjernkampen;Rago;Jostedalsbreen'],
['album','et musikkalbum fra før år 2000','Album','album','Thriller;Nevermind;Abbey Road;Bad;Hunting High and Low;Scoundrel Days;The Dark Side of the Moon|Dark Side of the Moon;Back in Black;Slippery When Wet;Appetite for Destruction;OK Computer;The Wall;Purple Rain;Dangerous;Superunknown;Spice;Hotel California;Californication;Ten'],
['avis','en avis startet før 1950','Aviser','avis','Aftenposten;Verdens Gang|VG;Dagbladet;Bergens Tidende|BT;Adresseavisen|Adressa;Stavanger Aftenblad;Drammens Tidende;The New York Times|NY Times;Akershus Arbeiderblad;The Times;The Guardian;The Washington Post'],
['fly','et flyselskap som fantes før 2000','Luftfart','flyselskap','SAS|Scandinavian Airlines;Norwegian|Norwegian Air Shuttle;Widerøe;Braathens SAFE|Braathens;KLM;British Airways;Lufthansa;Air France;Finnair;Ryanair;easyJet;Emirates;Qatar Airways;Pan Am;Swissair;Color Air;Busy Bee;Air Canada;Icelandair'],
['arena','et stadion som åpnet før 2000','Stadioner','stadion','Ullevaal stadion|Ullevaal;Åråsen stadion|Åråsen;Lerkendal stadion|Lerkendal;Bislett stadion|Bislett;Brann stadion;Old Trafford;Anfield;Camp Nou;Wembley Stadium|Wembley;Santiago Bernabéu;San Siro;Maracanã'],
['museer','et museum grunnlagt før 2000','Museer','museum museumno','Louvre|Louvre-museet;British Museum;Munchmuseet;Norsk Folkemuseum;Frammuseet;Kon-Tiki Museet;Vikingskipshuset;Norsk Teknisk Museum|Teknisk Museum;Prado;Metropolitan Museum of Art|The Met'],
['slott','et slott eller en borg fra før 1900','Slott','slott','Det kongelige slott|Slottet;Windsor Castle|Windsor;Versailles;Neuschwanstein;Edinburgh Castle;Rosenborg slott;Akershus slott;Oscarshall'],
['bygg','en kirke eller katedral fra før 1900','Kirker','','Nidarosdomen;Borgund stavkirke;Urnes stavkirke;Heddal stavkirke;Oslo domkirke;Peterskirken;Notre-Dame de Paris|Notre Dame;Kölnerdomen;Westminster Abbey'],
['selskap','et selskap grunnlagt før 1950','Bedrifter','','Norsk Hydro|Hydro;Freia;Orkla;Bergans;Tiedemanns;Coca-Cola|The Coca Cola Company;Pepsi-Cola;Ford;BMW;Toyota;Volkswagen;Nintendo;Adidas;Puma;IKEA;Lego;Disney|Walt Disney;Sony;IBM;Samsung;Nokia;McDonald’s;Nestlé;Siemens;Yamaha;Honda'],
['historiefilm','en film fra 2000 til 2009','Film','film +film00','Shrek;Oppdrag Nemo|Finding Nemo;Istid|Ice Age;Biler|Cars;Ratatouille;Avatar;Gladiator;Fritt vilt;Max Manus'],
['retro','et videospill fra 2010 til 2019','Spill','dataspill +spill10','Fortnite;Minecraft;Grand Theft Auto V|GTA V|GTA 5;Rocket League;Overwatch;FIFA 18;Pokémon Go;Clash of Clans;Clash Royale;Among Us;Hay Day;Subway Surfers;Candy Crush Saga;Temple Run;Flappy Bird;Red Dead Redemption 2|RDR2;Brawl Stars;The Sims 4|Sims 4;Counter-Strike Global Offensive|CSGO|CS GO'],
['animasjon','en animasjonsfilm fra før 2010','Animasjon','film','Toy Story;Shrek;Løvenes konge|The Lion King;Oppdrag Nemo|Finding Nemo;Biler|Cars;Istid|Ice Age;Aladdin;Flåklypa Grand Prix|Flåklypa;Pocahontas;Herkules|Hercules;Mulan;Tarzan;Snøhvit og de syv dvergene|Snøhvit;Pinocchio;Dumbo;Bambi;Askepott;Peter Pan;Jungelboken;Den lille havfruen;Skjønnheten og udyret;Ratatouille;Wall-E;Se opp|Up;Madagaskar|Madagascar;Kung Fu Panda;De utrolige|The Incredibles;Monsters Inc|Monsterbedriften'],
['nett','et nettsted lansert før 2010','Nettsteder','','Facebook;YouTube;Google;Wikipedia;Twitter;Finn.no|Finn;Nettby;Blink;MySpace;Yahoo;Reddit;Amazon;Ebay;Bing;Nettavisen;VG.no;Dagbladet.no;NRK.no;Gmail;Hotmail;Habbo|Habbo Hotel;Miniclip;123spill;Start.no;Sol.no;Blogg.no;Tumblr;Flickr;LinkedIn;Skype.com;Netflix;Spotify;Gule sider;Kvasir;AltaVista;Blogger;WordPress.com;Newgrounds;DeviantArt;4chan;Digg;Vimeo']
])build(id,'Nevn '+t,tag,'Navn',t.slice(t.search(/før |fra \d/)),links,[id],manual)
const groups=[
 'tid-spill tid-serie tid-film tid-band tid-bil tid-retro tid-historiefilm tid-animasjon tid-album tid-nett et-tv tid-selskap',
 'v-gud v-person b-rike he-gud r-keiser v-sted he-myte oldtidsrike eg-gud b-by r-gud byggverk',
 'hv-plagg by-yrke hv-inne hv-norskmat oppfinnelse hv-redskap g-trans hv-utlandsrett hv-yrke as-vare sv-vekst eg-mat ku-instrument by-vare',
 'et-idrett sp-olby tid-klubb sp-ol-idrett ast-himmel sp-vmland tid-fly na-vulkan tid-park na-istdyr sp-spiller tid-arena na-ressurs',
 'nk-konge b-person et-kultur b-forfatter n-pers oppdager g-person b-kunstner et-politiker ku-verk b-komponist tid-avis tid-museer ku-slott'
].map(g=>g.split(' '))
let seed=82206
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const days=[],last=new Map([['by-vare',-1],['b-by',-1]])
for(let i=0;i<367;i++){
 const qs=groups.map(g=>{
 const pool=g.filter(id=>i-(last.get(id)??-999)>=10)
 const id=shuffle(pool).sort((a,b)=>Math.floor((last.get(a)??-999)/5)-Math.floor((last.get(b)??-999)/5))[0]
 last.set(id,i);return id})
 days.unshift({d:new Date(Date.UTC(2026,11,30+i)).toISOString().slice(0,10),n:16+i,theme:'På tvers av tid',qs:shuffle(qs)})
}
fs.writeFileSync('reise.js','const REISE='+JSON.stringify(meta)+', REISEDAGER='+JSON.stringify(days)+';\n')
console.log(meta.map(x=>x.id+':'+x.n).join(' '))
