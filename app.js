'use strict';
const TABS=[['world','1 · Stock Market'],['sectors','2 · Sector Tracker'],['news','3 · News'],['portfolio','4 · Vertice Portfolio'],['screener','5 · Screener'],['research','6 · Research'],['glossary','7 · Glossary']];
const TF=['1D','1W','1M','YTD','1Y','5Y','10Y','All'];
const COLORS=['#338ced','#e76624','#00a888','#d28e05','#e24d8b','#0aac23','#9887ef','#eb6263'];
const METRICS=[['price','Price'],['chg','Day %'],['post','After hours'],['pe','P/E (TTM)'],['fpe','Forward P/E'],['peg','PEG'],['er','Expense ratio'],['r5','5-yr total return']];
let CFG,Q={},MAN={},GLOSS=[],HIST={},tab='world';
const S={}; // per-tab view state
const main=document.getElementById('main'),tip=document.getElementById('tip');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const file=s=>'data/'+s.replace('^','_')+'.json';
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const pct=(v,d=2)=>{if(v==null)return'—';const t=(v*100).toFixed(d);return Number(t)===0?(0).toFixed(d)+'%':(v>0?'+':'')+t+'%'};
const comma=v=>v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const cls=v=>v==null?'mut':v>=-.00005?'up':'dn';

function state(){
  if(!S[tab]){const all=CFG[tab].flatMap(g=>g.items.map(i=>i.s));
    const def=tab==='world'?['VTI','VGK','EWJ','VWO']:['VOO','VGT','VFH','VHT'];
    S[tab]={view:'heat',tf:tab==='world'?'1D':'1D',metric:'all',sel:(store.get('sel-'+tab)||def).filter(s=>all.includes(s)),sort:null}}
  return S[tab];
}
function items(){ // unique by symbol, in config order
  const seen=new Set();return CFG[tab].flatMap(g=>g.items).filter(i=>!seen.has(i.s)&&seen.add(i.s));
}
const nameOf=s=>(items().find(i=>i.s===s)||{}).n||s;

// ---------- data ----------
async function hist(s){if(!(s in HIST))HIST[s]=fetch(file(s)).then(r=>r.ok?r.json():null).catch(()=>null);return HIST[s]}
function slice(h,tf){
  if(!h)return[];
  if(tf==='1D'){if(!h.i1.length)return[];
    // end on the day's latest daily price (the official close once the market shuts), as the heat map does
    const day=h.i1[0][0].slice(0,10),last=h.d.find(x=>x[0]===day);
    return[[day+' prev close',h.prev],...h.i1,...(last?[[day+' 23:59',last[1]]]:[])]}
  if(tf==='1W')return h.i5;
  const src=tf==='5Y'||tf==='10Y'?h.w:tf==='All'?h.m:h.d;
  if(tf==='All'||!src.length)return src;
  const end=new Date(src[src.length-1][0]+'T00:00:00Z'),start=new Date(end);
  if(tf==='1M')start.setUTCMonth(start.getUTCMonth()-1);
  else if(tf==='YTD')start.setUTCFullYear(end.getUTCFullYear()-1,11,31);
  else start.setUTCFullYear(end.getUTCFullYear()-parseInt(tf));
  const key=start.toISOString().slice(0,10);
  let i=0;while(i<src.length-1&&src[i+1][0]<=key)i++;
  // too young to cover the whole window: show from inception and say so
  const out=src.slice(i);out.short=src[0][0]>key&&tf!=='YTD';return out;
}

// ---------- views ----------
function render(){
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===tab));
  tip.hidden=true;
  if(tab==='news')return news();
  if(tab==='glossary')return glossary();
  if(tab==='screener')return screener();
  if(tab==='research')return research();
  if(tab==='portfolio')return portfolio();
  const st=state();
  main.innerHTML=`<div class="row"><div class="seg">${[['heat','Heat map'],['graph','Graph'],['detail','Detailed view']].map(([k,n])=>`<button data-view="${k}" class="${st.view===k?'on':''}">${n}</button>`).join('')}</div>
  ${st.view!=='detail'?`<div class="seg">${(st.view==='heat'?['After hours',...TF]:TF).map(t=>`<button data-tf="${t}" class="${st.tf===t?'on':''}">${t}</button>`).join('')}</div>`:''}</div>
  ${st.view!=='heat'?picker():''}<div id="view"></div>`;
  ({heat,graph,detail})[st.view]();
}
function picker(){
  const st=state(),quick=tab==='sectors'?['Sectors','Market']:[];
  return `<details ${st.open?'open':''} id="pk"><summary>Choose what to compare (${st.sel.length} selected)</summary>
  <div class="row" style="margin-top:8px"><button class="chip" data-pick="all">Select all</button><button class="chip" data-pick="none">Clear</button>${quick.map(q=>`<button class="chip" data-pick="${q}">${q==='Market'?'Market ETFs':'Vanguard sectors + S&amp;P 500'}</button>`).join('')}</div>
  ${CFG[tab].map(g=>`<h2>${esc(g.group)}</h2><div class="picks">${g.items.map(i=>`<label><input type="checkbox" value="${i.s}" ${st.sel.includes(i.s)?'checked':''}> ${i.s.replace('^','')} · ${esc(i.n)}</label>`).join('')}</div>`).join('')}</details>`;
}
function color(v,max){ // red/green deepening with size of move
  if(v==null)return'#2a3a4d';const k=Math.min(Math.abs(v)/max,1),a=[42,58,77],b=v>=-.00005?[22,135,74]:[180,30,47];
  return`rgb(${a.map((x,i)=>Math.round(x+(b[i]-x)*(.25+.75*k)))})`;
}
async function heat(){
  const st=state(),tf=st.tf,max={'After hours':.02,'1D':.02,'1W':.04,'1M':.08,'YTD':.2,'1Y':.3,'5Y':1,'10Y':2.5,'All':5}[tf];
  const vals={},young={};
  if(tf==='1D')items().forEach(i=>vals[i.s]=Q[i.s]?.chg);
  else if(tf==='After hours')items().forEach(i=>{const q=Q[i.s];vals[i.s]=q?.post?q.post/q.price-1:null});
  else await Promise.all(items().map(async i=>{const p=slice(await hist(i.s),tf);young[i.s]=p.short;vals[i.s]=p.length>1?p[p.length-1][1]/p[0][1]-1:null}));
  const v=document.getElementById('view');if(!v||state().tf!==tf||state().view!=='heat')return;
  v.innerHTML=CFG[tab].map(g=>`<h2>${esc(g.group)}</h2><div class="grid">${g.items.map(i=>`<button class="tile" data-open="${i.s}" style="background:${color(vals[i.s],max)}"><b>${i.s.replace('^','')}</b><small>${esc(i.n)}</small><span class="p">${pct(vals[i.s])}${young[i.s]?'*':''}</span><small>${tf==='After hours'&&Q[i.s]?.post?'$'+comma(Q[i.s].post):price(i.s)}</small></button>`).join('')}</div>`).join('')
  +(tf==='After hours'?'<p class="mut">Change from the regular-session close. A dash means no after-hours price at the last update.</p>':'')
  +'<p class="mut">Green = up, red = down; deeper color = bigger move. Click a tile to graph it. * = fund is younger than the period, shown since it started.</p>';
}
function price(s){const q=Q[s];if(!q)return'no data';return(s[0]==='^'?'':'$')+comma(q.price)+(s==='^TNX'?'%':'')}

async function graph(){
  const st=state(),tf=st.tf,sel=[...st.sel];
  const data=await Promise.all(sel.map(async s=>({s,p:slice(await hist(s),tf)})));
  const v=document.getElementById('view');if(!v||state().tf!==tf||state().view!=='graph')return;
  const lines=data.filter(d=>d.p.length>1);
  if(!lines.length){v.innerHTML='<div class="panel">Select at least one item with price history.</div>';return}
  const times=[...new Set(lines.flatMap(l=>l.p.map(x=>x[0])))].sort((a,b)=>a.replace(' prev close',' 00:00').localeCompare(b.replace(' prev close',' 00:00')));
  const xi=new Map(times.map((t,i)=>[t,i]));
  lines.forEach((l,k)=>{l.c=COLORS[k%8];l.dash=['','6 4','2 3'][Math.floor(k/8)%3];l.v=l.p.map(x=>[xi.get(x[0]),x[1]/l.p[0][1]-1]);l.map=new Map(l.v)});
  const all=lines.flatMap(l=>l.v.map(x=>x[1]));let lo=Math.min(0,...all),hi=Math.max(0,...all);if(hi===lo)hi=lo+.01;
  const W=Math.max(320,v.clientWidth-26),H=420,L=62,R=56,T=10,B=28,n=times.length-1||1;
  const X=i=>L+(W-L-R)*i/n,Y=y=>T+(H-T-B)*(hi-y)/(hi-lo);
  const step=(()=>{const r=(hi-lo)/5,m=10**Math.floor(Math.log10(r));return[1,2,5,10].map(x=>x*m).find(x=>x>=r)})();
  let g='';for(let y=Math.ceil(lo/step)*step;y<=hi+1e-9;y+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${Y(y)}" y2="${Y(y)}" stroke="${Math.abs(y)<1e-9?'#5b7088':'#22344a'}"/><text x="${L-6}" y="${Y(y)+4}" text-anchor="end">${(y*100).toFixed(step<.01?1:0)}%</text>`;
  const lab=t=>tf==='1D'?(t.includes('prev')?'prev':t.endsWith('23:59')?'latest':t.slice(11)):tf==='1W'?t.slice(5,10):tf==='5Y'||tf==='10Y'||tf==='All'?t.slice(0,7):t.slice(5,10);
  const ticks=W<600?3:6;for(let k=0;k<ticks;k++){const i=Math.round(n*k/(ticks-1));g+=`<text x="${X(i)}" y="${H-8}" text-anchor="middle">${lab(times[i])}</text>`}
  g+=lines.map(l=>`<polyline fill="none" stroke="${l.c}" stroke-width="2" stroke-dasharray="${l.dash}" points="${l.v.map(([i,y])=>X(i).toFixed(1)+','+Y(y).toFixed(1)).join(' ')}"/>`).join('');
  if(lines.length<=8){let prevY=-99;[...lines].map(l=>({l,y:Y(l.v[l.v.length-1][1])})).sort((a,b)=>a.y-b.y).forEach(o=>{const y=Math.max(o.y+4,prevY+13);prevY=y;g+=`<text x="${W-R+6}" y="${y}">${o.l.s.replace('^','')}</text>`})}
  const final=l=>l.v[l.v.length-1][1];
  v.innerHTML=`<div class="panel"><svg id="chart" width="${W}" height="${H}">${g}<line id="cross" y1="${T}" y2="${H-B}" stroke="#8fa3b8" visibility="hidden"/></svg>
  <div class="legend">${[...lines].sort((a,b)=>final(b)-final(a)).map(l=>`<span><i style="border-color:${l.c};border-top-style:${l.dash?'dashed':'solid'}"></i>${l.s.replace('^','')} ${esc(nameOf(l.s))} <b class="${cls(final(l))}">${pct(final(l))}</b>${l.p.short?' *':''}</span>`).join('')}</div>
  <p class="mut">Percent change from the start of the period. Periods of 1 month and longer include reinvested dividends.${lines.some(l=>l.p.short)?' * = fund is younger than the period; its line starts later or at its first price.':''}${data.length>lines.length?' No history for: '+data.filter(d=>d.p.length<2).map(d=>d.s).join(', ')+'.':''}</p></div>`;
  const svg=document.getElementById('chart'),cross=document.getElementById('cross');
  svg.onmousemove=e=>{const i=Math.max(0,Math.min(n,Math.round((e.offsetX-L)/(W-L-R)*n)));
    cross.setAttribute('x1',X(i));cross.setAttribute('x2',X(i));cross.setAttribute('visibility','visible');
    tip.innerHTML=`<b>${times[i].replace('23:59','latest')}</b><br>`+lines.filter(l=>l.map.has(i)).sort((a,b)=>b.map.get(i)-a.map.get(i)).map(l=>`<span style="color:${l.c}">■</span> ${l.s.replace('^','')} ${pct(l.map.get(i))}`).join('<br>');
    tip.hidden=false;tip.style.left=Math.min(e.clientX+14,innerWidth-150)+'px';tip.style.top=Math.min(e.clientY+14,innerHeight-tip.offsetHeight-8)+'px'};
  svg.onmouseleave=()=>{tip.hidden=true;cross.setAttribute('visibility','hidden')};
}

function val(s,k){ // live value first, hand-entered value as fallback
  if(s[0]==='^'&&k==='r5')return{v:null}; // VIX and yields are levels, not investments
  const q=Q[s]||{};if(q[k]!=null&&!MAN[s]?.override?.includes(k))return{v:k==='er'?q[k]/100:q[k]};
  const m=MAN[s]?.[k];if(MAN[s]?.override?.includes(k))return{v:m,man:MAN[s].asof+' · '+MAN[s].source};return m!=null?{v:k==='er'?m/100:m,man:MAN[s].asof}:{v:null};
}
function fmt(s,k){const{v,man}=val(s,k);let t=v==null?'—':k==='price'||k==='post'?(s[0]==='^'?'':'$')+comma(v):k==='chg'||k==='r5'?pct(v,k==='r5'?1:2):k==='er'?(v*100).toFixed(2)+'%':v.toFixed(2);
  return`<span class="${k==='chg'||k==='r5'?cls(v):''}">${t}</span>${man?`<sup title="Entered by hand, as of ${man}">†</sup>`:''}`}
function detail(){
  const st=state(),v=document.getElementById('view');
  const cols=METRICS.filter(([k])=>tab==='sectors'||k!=='peg');
  if(st.metric!=='all'&&!cols.some(c=>c[0]===st.metric))st.metric='all';
  const head=`<div class="row"><div class="seg"><button data-metric="all" class="${st.metric==='all'?'on':''}">All metrics</button>${cols.map(([k,n])=>`<button data-metric="${k}" class="${st.metric===k?'on':''}">${n}</button>`).join('')}</div></div>`;
  let rows=[...st.sel],body;
  if(st.metric==='all'){
    if(st.sort){const[k,d]=st.sort;rows.sort((a,b)=>((val(a,k).v??-1e18)-(val(b,k).v??-1e18))*d)}
    body=`<table class="stick"><tr><th>ETF</th>${cols.map(([k,n])=>`<th data-sort="${k}">${n}</th>`).join('')}</tr>${rows.map(s=>`<tr><td><b>${s.replace('^','')}</b> <span class="mut">${esc(nameOf(s))}</span></td>${cols.map(([k])=>`<td>${fmt(s,k)}</td>`).join('')}</tr>`).join('')}</table>`;
  }else{
    const k=st.metric,have=rows.filter(s=>val(s,k).v!=null).sort((a,b)=>val(b,k).v-val(a,k).v);
    const vs=have.map(s=>val(s,k).v),lo=Math.min(0,...vs),hi=Math.max(0,...vs),span=hi-lo||1,signed=k==='chg'||k==='r5';
    body=have.map(s=>{const x=val(s,k).v,a=(Math.min(x,0)-lo)/span*100,w=Math.abs(x)/span*100;
      return`<div class="bar"><div><b>${s.replace('^','')}</b> <span class="mut">${esc(nameOf(s))}</span></div><div class="track"><span style="left:${a}%;width:${Math.max(w,.4)}%;background:${signed?(x>=0?'#1f9d5c':'#d64550'):'#338ced'}"></span></div><div style="text-align:right">${fmt(s,k)}</div></div>`}).join('')
      +(rows.length>have.length?`<p class="mut">Not available: ${rows.filter(s=>!have.includes(s)).join(', ').replace(/\^/g,'')}</p>`:'');
  }
  v.innerHTML=head+`<div class="panel">${rows.length?body:'Select at least one item above.'}</div><p class="mut">† entered by hand (date, and source if not your reviewed spreadsheet, shown on hover). — = not available from the free source.</p>`;
}

function glossary(){
  main.innerHTML=`<div class="row"><input type="search" id="gq" placeholder="Search a term…"><span id="gg"></span></div><div class="cards" id="gl"></div>`;
  const q=document.getElementById('gq');
  const draw=()=>{const t=q.value.trim().toLowerCase();
    const hit=GLOSS.filter(g=>!t||(g.t+' '+g.d+' '+g.c).toLowerCase().includes(t)).sort((a,b)=>b.t.toLowerCase().includes(t)-a.t.toLowerCase().includes(t));
    document.getElementById('gl').innerHTML=hit.map(g=>`<div class="panel"><h3>${esc(g.t)}</h3><small class="mut">${esc(g.c)}</small><p>${esc(g.d)}</p>${g.w?`<p class="mut">${esc(g.w)}</p>`:''}</div>`).join('')||'<p>Not in the glossary yet.</p>';
    document.getElementById('gg').innerHTML=t?`<a target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(q.value.trim()+' investing definition')}">Search Google for “${esc(q.value.trim())}” ↗</a>`:''};
  q.oninput=draw;draw();
}

// ---------- news ----------
async function news(){
  if(!main.querySelector('#news'))main.innerHTML='<div id="news"><p class="mut">Loading headlines…</p></div>';
  const n=await fetch('data/news.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
  const box=document.getElementById('news');if(!box||tab!=='news')return;
  if(!n){box.innerHTML='<p>No headlines yet. They arrive with the next data update.</p>';return}
  const when=d=>d?new Date(d).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
  const col=(title,list)=>`<div><h2>${title}</h2><div class="panel">${list.map(h=>/^https?:/.test(h.u)?`<div class="story"><a href="${esc(h.u)}" target="_blank" rel="noopener noreferrer">${esc(h.t)}</a><small class="mut">${esc(h.s)} · ${when(h.d)}</small></div>`:'').join('')||'<p class="mut">No headlines right now.</p>'}</div></div>`;
  box.innerHTML=`<div class="news">${col('Economy',n.economy)}${col('Stock market',n.markets)}</div><p class="mut">Headlines open on the publisher's site; some articles may need a subscription. Checked ${when(n.updated)}.${n.failed.length?' Could not load: '+esc(n.failed.join(', '))+'.':''}</p>`;
}

// ---------- events ----------
document.addEventListener('click',e=>{
  const b=e.target.closest('button,th');if(!b)return;const d=b.dataset;
  if(d.t){tab=d.t;return render()}
  if(!CFG?.[tab])return;const st=state();
  if(d.view){st.view=d.view;if(st.view!=='heat'&&st.tf==='After hours')st.tf='1D'}
  else if(d.tf)st.tf=d.tf;
  else if(d.metric)st.metric=d.metric;
  else if(d.sort)st.sort=[d.sort,st.sort?.[0]===d.sort?-st.sort[1]:-1];
  else if(d.open){st.sel=[d.open];st.view='graph';if(st.tf==='After hours')st.tf='1D'}
  else if(d.pick){const g=CFG[tab];st.sel=d.pick==='all'?items().map(i=>i.s):d.pick==='none'?[]:d.pick==='Market'?g[0].items.map(i=>i.s):['VOO',...g[1].items.map(i=>i.s)]}
  else return;
  st.open=document.getElementById('pk')?.open;store.set('sel-'+tab,st.sel);render();
});
document.addEventListener('change',e=>{
  if(e.target.type!=='checkbox'||!CFG?.[tab])return;const st=state(),s=e.target.value;
  st.sel=e.target.checked?[...new Set([...st.sel,s])]:st.sel.filter(x=>x!==s);
  st.open=true;store.set('sel-'+tab,st.sel);render();
});
(async()=>{
  document.getElementById('tabs').innerHTML=TABS.map(([k,n])=>`<button data-t="${k}">${n}</button>`).join('');
  const get=f=>fetch(f,{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
  const[c,q,m,g]=await Promise.all(['config.json','data/quotes.json','manual.json','glossary.json'].map(get));
  CFG=c;MAN=m||{};GLOSS=g||[];
  if(!CFG){main.textContent='Could not load the site files. Open it from its web address, not by double-clicking the file.';return}
  Q=q?.quotes||{};
  document.getElementById('stamp').textContent=q?'Updated '+new Date(q.updated).toLocaleString([], {dateStyle:'medium',timeStyle:'short'})+' · delayed data'+(q.failed.length?' · missing: '+q.failed.join(', '):''):'No market data yet: run the update once';
  render();
})();
