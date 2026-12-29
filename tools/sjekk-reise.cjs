const fs=require('fs'),vm=require('vm'),ok=require('assert/strict')
const read=f=>fs.readFileSync(f,'utf8'),h=read('index.html')
for(const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1])
const c={applyEd(){},console,location:{search:''},S:{view:''},matchMedia:()=>({matches:false}),fetch:async f=>({ok:true,json:()=>JSON.parse(read(f.split('?')[0]))})}
vm.runInNewContext(read('reise.js')+h.slice(h.indexOf('const Q={};'),h.indexOf('/* selvtest av vurderingen */'))+';this.test={Q,DAILY,REISE,REISEDAGER,pub,judge,needQs,tierOf,norm,THEME}',c)
const {Q,DAILY,REISE,REISEDAGER,pub,judge,needQs,tierOf,norm,THEME}=c.test
async function check(){
ok.equal(REISEDAGER.length,367)
ok.equal(DAILY[367].d,'2026-12-29')
let combos=new Set(),names=new Set(),total=0
for(const [i,d] of REISEDAGER.entries()){
 ok.equal(d.d,new Date(Date.UTC(2027,11,31-i)).toISOString().slice(0,10))
 ok.equal(new Set(pub(d.qs)).size,5,d.qs.join())
 ok(!d.qs.some(id=>REISEDAGER.slice(i+1,i+10).some(r=>r.qs.includes(id))))
 combos.add([...d.qs].sort().join())
}
ok.equal(combos.size,367)
await needQs([...REISE.map(x=>x.id),'b-by'])
for(const {id,n} of REISE){
 const q=Q[id];ok.equal(q.a.length,n);ok.equal(q.a.filter(a=>tierOf(q,a)==='gull').length,1)
 for(const a of q.a){names.add(norm(a.name));total++;ok.equal(judge(q,a.name)?.a,a,id+' '+a.name)}
}
const active=pub(Object.keys(Q))
for(const id of active)await needQs([id])
const all=new Set(),old=new Set()
for(const id of active){
 ok(Q[id].a.length,id)
 for(const a of Q[id].a){const k=norm(a.name);if(k){all.add(k);if(!Q[id].retro)old.add(k)}}
}
console.log('all normalized names',all.size,'net retro',all.size-old.size)
console.log('questions',pub(Object.keys(Q)).length,'new entries',total,'distinct names',names.size)
for(const [id,list] of Object.entries({'tid-spill':['Super Mario Bros','Angry Birds','The Sims'],'tid-film':['Løvenes konge','Alene hjemme','Titanic'],'tid-serie':['Friends','Venner for livet'],'tid-klubb':['LSK','Lillestrøm','RBK'],'tid-retro':['GTA 5','Fortnite'],'tid-band':['a-ha','Metallica','Metalllica'],'b-by':['Stavanger','Tønsberg','Hamburg'],'by-vare':['Fisk','Lær','Ost']}))for(const word of list)ok(judge(Q[id],word),id+' '+word)
for(const [id,w] of [['tid-film','Frozen II'],['tid-retro','Super Mario Bros.'],['tid-retro','GTA San Andreas'],['tid-spill','Fortnite'],['tid-spill','FIFA 18'],['tid-serie','Squid Game']])ok(!judge(Q[id],w),id+' '+w)
}
check().catch(e=>{console.error(e.message);process.exitCode=1})
function part(a,b){return h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)))}
Object.assign(c,{today:DAILY[0],tabCats:()=>[{id:"nostalgi"}],UTAB:"tema",URLSearchParams,document:{documentElement:{style:{setProperty(){}}}},setInterval(){},esc:String,fmt:String,st:{get:(k,d)=>d}})
for(const NYP of [false,true]){
 const src=part('const LAYERS=','const ro=new ResizeObserver')+part('function heroSVG(','function xdust(')+part('function mapSVG(','function ensureMap(')
 vm.runInContext('{const NYP='+NYP+';'+src+';this.svgs=[pitSVG(),...([true,false].flatMap(m=>[heroSVG(m,DAILY[0],null),mapSVG(m)]))]}',c)
 for(const svg of c.svgs)ok(!/NaN|undefined/.test(svg),svg.match(/.{0,25}(NaN|undefined).{0,25}/)?.[0])
}
