// Kart over omtrent hvor besøkene kommer fra. Samme fil i Dypdykk og Tidsdykk. rows: svaret fra visit_map() for ett spill.
// Omrisset er grovt og tegnet for hånd (lengde, bredde), ikke en karttjeneste.
const NORGE=[11,59,11.45,58.99,11.65,58.9,11.82,59.1,11.75,59.3,11.7,59.6,11.95,59.88,12.5,60.1,12.62,60.4,12.3,61,12.87,61.36,12.15,61.7,12.3,62.25,12.05,62.6,12.1,62.9,12,63.27,12.2,63.6,12.7,63.97,13.2,64.1,13.98,64.02,14.15,64.18,14.1,64.47,13.65,64.58,14.5,65.3,14.6,66.13,15.5,66.28,15.4,66.5,16.4,67.05,16.1,67.43,16.7,67.9,17.3,68.1,17.9,67.97,18.15,68.2,18.1,68.53,19.95,68.35,20.2,68.5,20.05,69.05,20.55,69.06,21.1,69.25,21.6,69.28,22.4,68.72,23,68.69,23.8,68.82,24.9,68.6,25.15,68.8,25.7,69,25.75,69.35,25.95,69.7,26.5,69.93,27,69.92,27.9,70.09,28.4,69.83,29.15,69.68,29.3,69.47,28.93,69.05,29.3,69.3,30.1,69.65,30.9,69.55,30.85,69.78,30.1,69.85,29,70.07,30,70.07,31.1,70.35,30.6,70.6,29.7,70.75,28.5,70.98,27.2,71.08,25.8,71.17,24.6,71,23.6,70.8,22.3,70.68,21.3,70.25,20,70.15,19,70.1,18,69.7,16.9,69.45,16,69.32,15,69,14.3,68.7,13.4,68.35,12.8,67.85,13.6,68.03,14.6,68.15,15.7,68.35,14.9,67.9,14.1,67.3,13.2,66.9,12.7,66.5,12.3,66,11.8,65.6,11.6,65.2,10.8,64.85,10,64.3,9.3,63.95,8.3,63.7,7.8,63.35,7,63.1,6.1,62.75,5.2,62.35,4.95,61.9,4.8,61.4,4.7,60.9,4.75,60.5,4.95,60.1,5.05,59.6,5.1,59.2,5.45,59,5.45,58.7,5.8,58.4,6.5,58.05,7.05,57.95,7.8,57.98,8.5,58.18,9.2,58.6,9.8,58.92,10.35,59,10.5,59.3,10.45,59.6,10.6,59.88,10.68,59.5,10.85,59.12];
function stedskart(rows){
  const X=(lo,la)=>(lo-15)*Math.cos(la*Math.PI/180)*30+195,Y=la=>(71.4-la)*30,f=n=>n.toLocaleString('nb-NO'),
    e=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),sum=rows.reduce((s,r)=>s+r.n,0);
  if(!sum)return'<p>Ingen steder er telt ennå. Tellingen startet 27. desember 2026.</p>';
  const land=new Intl.DisplayNames(['nb'],{type:'region'}),
    navn=p=>p==='#annet'?'Andre steder (under 5 besøk hver)':p==='#NO'?'Norge, ukjent sted':p==='#?'?'Ukjent':p[0]==='#'?land.of(p.slice(1)):p,
    pst=n=>{const p=100*n/sum;return p<1?'under 1 %':Math.round(p)+' %'},
    rest=p=>p==='#annet'||p==='#?',list=[...rows].sort((a,b)=>rest(a.place)-rest(b.place)||b.n-a.n),
    by=list.filter(r=>r.lat!=null),max=Math.max(1,...by.map(r=>r.n));
  let d='';for(let i=0;i<NORGE.length;i+=2)d+=(i?'L':'M')+X(NORGE[i],NORGE[i+1]).toFixed(1)+' '+Y(NORGE[i+1]).toFixed(1);
  // Navn på de største stedene, så lenge de ikke havner oppå hverandre
  const satt=[],bob=by.map(r=>{const x=X(r.lon,r.lat),y=Y(r.lat),R=4+16*Math.sqrt(r.n/max),fri=satt.length<6&&satt.every(q=>Math.abs(q[1]-y)>17||Math.abs(q[0]-x)>70);if(fri)satt.push([x,y]);
    return`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${R.toFixed(1)}" fill="var(--korall,var(--acc))" fill-opacity=".72" stroke="var(--korall,var(--acc))"><title>${e(r.place)}: ${pst(r.n)}</title></circle>`+
      (fri?`<text x="${(x+R+5).toFixed(1)}" y="${(y+4.5).toFixed(1)}" font-size="13" font-weight="700" fill="currentColor">${e(r.place)}</text>`:'')}).join('');
  return`<div style="display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start">
    <svg viewBox="0 0 390 420" role="img" aria-label="Kart over Norge med en sirkel for hvert sted. Tallene står i listen." style="flex:1 1 280px;max-width:420px;width:100%;height:auto"><path d="${d}Z" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-opacity=".45" stroke-linejoin="round"/>${bob}</svg>
    <div style="flex:1 1 240px;overflow:auto"><table class="edt" style="width:100%"><thead><tr><th>Sted</th><th>Andel</th><th>Besøk</th></tr></thead><tbody>${list.map(r=>`<tr><td>${e(navn(r.place))}</td><td><b>${pst(r.n)}</b></td><td>${f(r.n)}</td></tr>`).join('')}</tbody></table></div></div>
   <p class="small muted">Siste 30 dager. Stedet er et anslag ut fra nettadressen: land er ofte riktig, by bommer ofte. Mobilnett vises gjerne som Oslo, og Telenor-kunder uten kjent sted som «Norge, ukjent sted». Stedsdata: <a href="https://db-ip.com">IP Geolocation by DB-IP</a>.</p>`}
