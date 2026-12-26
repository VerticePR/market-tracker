'use strict';
// Screener (tab 3), Research (tab 4), Vertice Portfolio (tab 5)
let STK=null,STKP=null;
const $id=x=>document.getElementById(x);
function loadStocks(){return STKP||(STKP=fetch('stocks/index.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null).then(d=>{if(d){STK=d;STK.by=new Map(d.rows.map(r=>[r.s,r]))}else STKP=null;return d}))}
const NOSTK='<div class="panel"><b>Stock data is not ready yet.</b><p class="mut">The first evening run builds it. It can take an hour or two.</p></div>';

// key, label, type: t=text choice, n=number, p=percent, m=money, b=big number
const FIELDS={
 'Descriptive':[['idx','Index','t'],['sector','Sector','t'],['industry','Industry','t'],['country','Country','t'],['mcap','Market cap ($B)','b'],['divy','Dividend yield %','p'],['rec','Analyst rating','t'],['short','Short float %','p'],['vol','Volume (M shares)','v'],['avgvol','Average volume (M)','v'],['price','Price $','m'],['target','Target price $','m'],['upside','Upside to target %','p'],['dil','Share count change 1y % (dilution)','p']],
 'Fundamental':[['pe','P/E','n'],['fpe','Forward P/E','n'],['peg','PEG','n'],['ps','P/S','n'],['pb','P/B','n'],['pfcf','Price / free cash flow','n'],['evebitda','EV/EBITDA','n'],['divgr','Dividend growth (last year) %','p'],['eps_ty','EPS growth this year %','p'],['eps_ny','EPS growth next year %','p'],['epsq','EPS growth latest qtr, year over year %','p'],['eps3','EPS growth past 3 yrs %/yr','p'],['eps_5n','EPS growth next 5 yrs %/yr','p'],['salesq','Sales growth latest qtr, year over year %','p'],['sales3','Sales growth past 3 yrs %/yr','p'],['roa','Return on assets %','p'],['roe','Return on equity %','p'],['roic','Return on invested capital %','p'],['ltde','LT debt / equity','n'],['de','Debt / equity','n'],['gm','Gross margin %','p'],['om','Operating margin %','p'],['nm','Net margin %','p'],['payout','Payout ratio %','p'],['insown','Insider ownership %','p'],['instrans','Insider net buying 6m %','p'],['instown','Institutional ownership %','p']],
 'Technical':[['chg','Change %','p'],['perf_w','Performance 1 week %','p'],['perf_m','Performance 1 month %','p'],['perf_q','Performance 3 months %','p'],['perf_h','Performance 6 months %','p'],['perf_ytd','Performance YTD %','p'],['perf_y','Performance 1 year %','p'],['perf_5y','Performance 5 years %','p'],['volat','Volatility (daily, 1 month) %','p'],['rsi','RSI (14)','n'],['sma20','Price vs 20-day SMA %','p'],['sma50','Price vs 50-day SMA %','p'],['sma200','Price vs 200-day SMA %','p'],['wma200','Price vs 200-week SMA %','p'],['hi52','Vs 52-week high %','p'],['lo52','Vs 52-week low %','p'],['ath','Vs all-time high %','p'],['atl','Vs all-time low %','p'],['beta','Beta','n'],['ah','After-hours price $','m'],['ahchg','After-hours change %','p']]};
const ALLF=Object.values(FIELDS).flat();
const FT=new Map(ALLF.map(f=>[f[0],f]));
const NA='Not available from free data: Theme, Option (optionable), Chart pattern, Institutional transactions, EPS and sales growth TTM, EPS and sales growth past 5 years.';
const sv=(r,k)=>k==='upside'?(r.target&&r.price?r.target/r.price-1:null):r[k]??null;
function sf(r,k){const v=sv(r,k),t=FT.get(k)?.[2];if(v==null)return'—';
  if(t==='p'){const signed=/^(perf|sma|wma|hi|lo|at|chg|ahchg|upside|eps|sales|divgr|dil|instrans)/.test(k);return signed?`<span class="${cls(v)}">${pct(v,1)}</span>`:(v*100).toFixed(1)+'%'}
  if(t==='m')return'$'+v.toFixed(2);if(t==='b')return v>=1e12?'$'+(v/1e12).toFixed(2)+'T':'$'+(v/1e9).toFixed(2)+'B';
  if(t==='v')return(v/1e6).toFixed(2)+'M';if(t==='n')return v.toFixed(2);return esc(String(v).replace(/_/g,' '))}
const unit={p:.01,b:1e9,v:1e6};

const SC=store.get('screen')||{f:{},grp:'Descriptive',sort:['mcap',-1]};SC.page=0;
const COLS=['price','chg','mcap','pe','fpe','peg','sma200','wma200','rsi','perf_ytd'];
async function screener(){
  main.innerHTML='<p class="mut">Loading stocks…</p>';
  await loadStocks();if(tab!=='screener')return;
  if(!STK){main.innerHTML=NOSTK;return}
  main.innerHTML=`<div class="row"><div class="seg">${Object.keys(FIELDS).map(g=>`<button data-grp="${g}" class="${SC.grp===g?'on':''}">${g}</button>`).join('')}</div><button class="chip" data-reset="1">Reset filters</button><span id="count" class="mut"></span></div>
  <div class="panel filters">${FIELDS[SC.grp].map(([k,n,t])=>{const f=SC.f[k]||{};
    if(t==='t'){const opts=[...new Set(STK.rows.map(r=>r[k]).filter(Boolean))].sort();return`<label>${n}<select data-f="${k}"><option value="">Any</option>${opts.map(o=>`<option value="${esc(o)}" ${f.eq===o?'selected':''}>${esc(o.replace(/_/g,' '))}</option>`).join('')}</select></label>`}
    return`<label>${n}<span><input type="number" step="any" data-f="${k}" data-b="min" placeholder="min" value="${f.min??''}"><input type="number" step="any" data-f="${k}" data-b="max" placeholder="max" value="${f.max??''}"></span></label>`}).join('')}</div>
  <p class="mut">${NA}</p><div class="panel" id="res"></div>
  <p class="mut">Prices as of the last evening run (${new Date(STK.updated).toLocaleString()}). Fundamentals loaded for ${STK.fundamentals} of ${STK.count}. S&amp;P 1500 plus tracker ETFs.</p>`;
  results();
}
function results(){
  const act=Object.entries(SC.f);
  const rows=STK.rows.filter(r=>act.every(([k,f])=>{const v=sv(r,k);if(f.eq)return v===f.eq;if(v==null)return false;const u=unit[FT.get(k)[2]]||1;
    return(f.min==null||v>=f.min*u-1e-12)&&(f.max==null||v<=f.max*u+1e-12)}));
  const[k,d]=SC.sort;
  rows.sort((a,b)=>{const x=k==='s'?a.s:sv(a,k),y=k==='s'?b.s:sv(b,k);if(x==null)return 1;if(y==null)return -1;return(x>y?1:x<y?-1:0)*d});
  const cols=[...new Set([...COLS,...act.map(a=>a[0]).filter(x=>FT.get(x)[2]!=='t')])];
  const pages=Math.max(1,Math.ceil(rows.length/100));SC.page=Math.min(SC.page,pages-1);
  $id('count').textContent=`${rows.length} matches · ${act.length} filter(s)`;
  $id('res').innerHTML=rows.length?`<table><tr><th data-ssort="s">Stock</th>${cols.map(c=>`<th data-ssort="${c}">${FT.get(c)[1].replace(' %','').replace(' $','').replace(' ($B)','')}</th>`).join('')}</tr>${rows.slice(SC.page*100,SC.page*100+100).map(r=>`<tr class="go" data-go="${r.s}"><td><b>${r.s}</b> <span class="mut">${esc((r.n||'').slice(0,28))}</span></td>${cols.map(c=>`<td>${sf(r,c)}</td>`).join('')}</tr>`).join('')}</table>
    <div class="row" style="margin-top:10px"><button class="chip" data-page="-1">‹ Previous</button><span class="mut">Page ${SC.page+1} of ${pages}</span><button class="chip" data-page="1">Next ›</button></div>`:'No stocks match these filters.';
}

const RS={sel:store.get('research')||['AAPL'],tf:'1Y',ma:store.get('ma')||['s50','s200']};
const MAS=[['s20','20-day','#d28e05'],['s50','50-day','#00a888'],['s200','200-day','#e24d8b'],['w200','200-week','#9887ef']];
const RTF=['1D','1W','1M','YTD','1Y','5Y','10Y','All'],SH={};
function shist(s){return SH[s]||(SH[s]=fetch('stocks/h/'+s.replace('^','_')+'.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null))}
function rslice(h,tf){
  if(!h)return[];
  if(tf==='1D'){const day=h.i.length&&h.i[h.i.length-1][0].slice(0,10);return h.i.filter(x=>x[0].startsWith(day))}
  if(tf==='1W')return h.i;
  if(tf==='All')return h.m;
  const src=tf==='5Y'||tf==='10Y'?h.w:h.d;if(!src.length)return src;
  const end=new Date(src[src.length-1][0]+'T00:00:00Z'),a=new Date(end);
  if(tf==='1M')a.setUTCMonth(a.getUTCMonth()-1);else if(tf==='YTD')a.setUTCFullYear(end.getUTCFullYear()-1,11,31);else a.setUTCFullYear(end.getUTCFullYear()-parseInt(tf));
  const key=a.toISOString().slice(0,10);let i=0;while(i<src.length-1&&src[i+1][0]<=key)i++;return src.slice(i);
}
async function research(){
  main.innerHTML='<p class="mut">Loading…</p>';
  await loadStocks();if(tab!=='research')return;
  if(!STK){main.innerHTML=NOSTK;return}
  RS.sel=RS.sel.filter(s=>STK.by.has(s));
  const intraday=RS.tf==='1D'||RS.tf==='1W';
  main.innerHTML=`<div class="row"><input type="search" id="rq" list="syms" placeholder="Add a ticker or company (max 5)"><datalist id="syms">${STK.rows.map(r=>`<option value="${r.s}">${esc(r.n||'')}</option>`).join('')}</datalist>
  ${RS.sel.map(s=>`<button class="chip on" data-rm="${s}" title="Remove">${s} ✕</button>`).join('')}</div>
  <div class="row"><div class="seg">${RTF.map(t=>`<button data-rtf="${t}" class="${RS.tf===t?'on':''}">${t}</button>`).join('')}</div></div>
  <div class="row picks">${MAS.map(([k,n,c])=>`<label style="border-color:${c}"><input type="checkbox" data-ma="${k}" ${RS.ma.includes(k)?'checked':''} ${intraday?'disabled':''}> ${n} average</label>`).join('')}<button class="chip" data-maall="1">All / none</button></div>
  <div class="panel" id="rchart"></div><div id="rinfo"></div>`;
  info();draw();
}
async function draw(){
  const sel=[...RS.sel],tf=RS.tf;
  const data=await Promise.all(sel.map(async s=>({s,p:rslice(await shist(s),tf)})));
  const el=$id('rchart');if(!el||tab!=='research'||tf!==RS.tf||sel.join()!==RS.sel.join())return;
  const have=data.filter(d=>d.p.length>1);
  if(!have.length){el.textContent='Add a stock or ETF to see its chart.';return}
  const single=sel.length===1,main1=have[0],intraday=tf==='1D'||tf==='1W';
  const base=p=>single?1:p[0][1];
  const conv=(v,b)=>v==null?null:single?v:v/b-1;
  const lines=have.map((d,k)=>({name:d.s,c:single?'#338ced':['#338ced','#e76624','#00a888','#d28e05','#e24d8b'][k],w:2.2,m:new Map(d.p.map(x=>[x[0],conv(x[1],base(d.p))]))}));
  if(!intraday)MAS.forEach(([k,n,c],j)=>{if(!RS.ma.includes(k))return;const b=base(main1.p);
    const m=new Map(main1.p.map(x=>[x[0],conv(x[2+j],b)]).filter(x=>x[1]!=null));
    if(m.size)lines.push({name:(single?'':main1.s+' ')+n,c:single?c:'#cfd8e3',w:1.4,dash:single?'':['2 3','6 4','10 4','14 4 2 4'][j],m})});
  const times=[...new Set(have.flatMap(d=>d.p.map(x=>x[0])))].sort(),n=times.length-1||1;
  const all=lines.flatMap(l=>[...l.m.values()].filter(v=>v!=null));let lo=Math.min(...all),hi=Math.max(...all);if(!single){lo=Math.min(lo,0);hi=Math.max(hi,0)}
  const pad=(hi-lo)*.05||1;lo-=single?pad:0;hi+=pad;
  const W=Math.max(320,el.clientWidth-26),H=440,L=64,R=14,T=10,B=28;
  const X=i=>L+(W-L-R)*i/n,Y=y=>T+(H-T-B)*(hi-y)/(hi-lo);
  const f=v=>v==null?'—':single?'$'+v.toFixed(2):pct(v);
  const r=(hi-lo)/5,mg=10**Math.floor(Math.log10(r)),step=[1,2,5,10].map(x=>x*mg).find(x=>x>=r);
  let g='';for(let y=Math.ceil(lo/step)*step;y<=hi;y+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${Y(y)}" y2="${Y(y)}" stroke="#22344a"/><text x="${L-6}" y="${Y(y)+4}" text-anchor="end">${single?'$'+y.toFixed(step<1?2:0):(y*100).toFixed(step<.01?1:0)+'%'}</text>`;
  const lab=t=>tf==='1D'?t.slice(11):tf==='5Y'||tf==='10Y'||tf==='All'?t.slice(0,7):t.slice(5,10);
  for(let k=0,N=W<600?3:6;k<N;k++){const i=Math.round(n*k/(N-1));g+=`<text x="${X(i)}" y="${H-8}" text-anchor="${k===0?'start':k===N-1?'end':'middle'}">${lab(times[i])}</text>`}
  g+=lines.map(l=>`<polyline fill="none" stroke="${l.c}" stroke-width="${l.w}" stroke-dasharray="${l.dash||''}" points="${times.map((t,i)=>l.m.get(t)==null?null:X(i).toFixed(1)+','+Y(l.m.get(t)).toFixed(1)).filter(Boolean).join(' ')}"/>`).join('');
  el.innerHTML=`<svg width="${W}" height="${H}">${g}<line id="cross" y1="${T}" y2="${H-B}" stroke="#8fa3b8" visibility="hidden"/></svg>
  <div class="legend">${lines.map(l=>`<span><i style="border-color:${l.c};border-top-style:${l.dash?'dashed':'solid'}"></i>${l.name} <b>${f([...l.m.values()].pop())}</b></span>`).join('')}</div>
  <p class="mut">${single?'Daily closing price (weekly points on 5Y and 10Y, monthly on All).':'Percent change from the start of the period. Averages shown are for '+main1.s+', the first one selected.'} Split-adjusted; dividends not included.${intraday?' Moving averages show on 1M and longer.':''}</p>`;
  const svg=el.querySelector('svg'),cross=$id('cross');
  svg.onmousemove=e=>{const i=Math.max(0,Math.min(n,Math.round((e.offsetX-L)/(W-L-R)*n))),t=times[i];cross.setAttribute('x1',X(i));cross.setAttribute('x2',X(i));cross.setAttribute('visibility','visible');
    tip.innerHTML=`<b>${t}</b><br>`+lines.map(l=>`<span style="color:${l.c}">■</span> ${l.name} ${f(l.m.get(t))}`).join('<br>');tip.hidden=false;tip.style.left=Math.min(e.clientX+14,innerWidth-170)+'px';tip.style.top=Math.min(e.clientY+14,innerHeight-tip.offsetHeight-8)+'px'};
  svg.onmouseleave=()=>{tip.hidden=true;cross.setAttribute('visibility','hidden')};
}
function info(){
  const rs=RS.sel.map(s=>STK.by.get(s));
  $id('rinfo').innerHTML=rs.length?Object.entries(FIELDS).map(([g,fs])=>`<h2>${g}</h2><div class="panel"><table><tr><th></th>${rs.map(r=>`<th>${r.s}</th>`).join('')}</tr>${fs.map(([k,n])=>`<tr><td>${n.replace(' (M shares)','').replace(' ($B)','')}</td>${rs.map(r=>`<td>${sf(r,k)}</td>`).join('')}</tr>`).join('')}</table></div>`).join('')+`<p class="mut">${NA}</p>`:'';
}

let PF=null,PFV='hold';
const ACT=['','Buy at $','Buy','Hold','Sell','Sell at $'],RATE=['','Buy-Full Position','Buy-Moderate','Buy-Starter','Hold-Watchlist','Sell-Starter','Sell-Moderate','Sell-Full Position'];
const usd=v=>v==null?'—':(v<0?'-$':'$')+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const gain=v=>`<span class="${cls(v)}">${usd(v)}</span>`,gpct=v=>`<span class="${cls(v)}">${pct(v)}</span>`;
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
async function call(body){
  const c=store.get('conn');
  // text/plain keeps this a simple request, which Apps Script accepts
  const r=await fetch(c.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,key:c.key})});
  const d=await r.json();if(d.error)throw new Error(d.error);return d;
}
function portfolio(){
  if(!store.get('conn'))return connect();
  if(PF)return drawPF();
  main.innerHTML='<p class="mut">Opening your private sheet…</p>';
  call({action:'get'}).then(d=>{PF=d;if(tab==='portfolio')drawPF()}).catch(e=>{if(tab==='portfolio')connect(e.message)});
}
function connect(msg){
  main.innerHTML=`<div class="panel"><h3>Connect your private sheet</h3><p>Your holdings stay in your Google Sheet. This browser remembers the two entries below.</p>
  ${msg?`<p class="dn">Could not connect: ${esc(msg)}</p>`:''}
  <form class="pf" data-form="connect"><label>Script web app link<input name="url" type="url" required placeholder="https://script.google.com/macros/s/…/exec" value="${esc(store.get('conn')?.url||'')}"></label>
  <label>Passcode<input name="key" type="password" required></label><button class="chip on">Connect</button></form></div>`;
}
function holdings(){
  const m=new Map();
  PF.buys.filter(b=>b.left>1e-9).forEach(b=>{const h=m.get(b.ticker)||{t:b.ticker,sh:0,cost:0,now:b.now};h.sh+=b.left;h.cost+=b.left*b.price;m.set(b.ticker,h)});
  return[...m.values()].map(h=>({...h,value:h.now==null?null:h.sh*h.now,pl:h.now==null?null:h.sh*h.now-h.cost}));
}
const field=(n,l,type,extra='')=>`<label>${l}<input name="${n}" type="${type}" ${extra}></label>`;
const tradeForm=(kind,label)=>`<form class="pf" data-form="${kind}">${field('ticker','Ticker','text','required')}${field('date',kind==='buy'?'Buy date':'Sell date','date',`required value="${today()}"`)}${field('shares',kind==='buy'?'Shares bought':'Number of sold shares','number','step="any" min="0" required')}${field('price',kind==='buy'?'Price paid':'Sell price','number','step="any" min="0" required')}<button class="chip on">${label}</button></form>`;
const table=(heads,rows,empty)=>rows.length?`<table><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>`:`<p class="mut">${empty}</p>`;
function drawPF(){
  const h=holdings(),tot=h.reduce((a,x)=>a+(x.value||0),0),upl=h.reduce((a,x)=>a+(x.pl||0),0),rpl=PF.sells.reduce((a,x)=>a+(x.pl||0),0);
  const head=`<div class="row"><div class="seg"><button data-pfv="hold" class="${PFV==='hold'?'on':''}">Portfolio</button><button data-pfv="watch" class="${PFV==='watch'?'on':''}">Watchlist</button></div>
  <button class="chip" data-refresh="1">Refresh</button><button class="chip" data-forget="1">Disconnect</button><span id="pfmsg" class="dn"></span></div>`;
  if(PFV==='watch'){
    const opt=(n,l,list)=>`<label>${l}<select name="${n}">${list.map(o=>`<option>${o}</option>`).join('')}</select></label>`;
    main.innerHTML=head+`<h2>Add or update a stock</h2><div class="panel"><form class="pf" data-form="watch">${field('ticker','Ticker','text','required')}${opt('act','Action',ACT)}${field('buyAt','Buy at $','number','step="any" min="0"')}${field('sellAt','Sell at $','number','step="any" min="0"')}${opt('ceo','CEO',RATE)}${opt('cro','CRO',RATE)}<button class="chip on">Save</button></form></div>
    <h2>Watchlist</h2><div class="panel">${table(['Stock','Price','Action','Buy at','Sell at','Alert','CEO','CRO',''],PF.watch.map(w=>`<tr><td><b>${esc(w.ticker)}</b></td><td>${usd(w.now)}</td><td>${esc(w.act)}</td><td>${usd(w.buyAt)}</td><td>${usd(w.sellAt)}</td><td>${esc(w.alert)}</td><td>${esc(w.ceo)}</td><td>${esc(w.cro)}</td><td><button class="chip" data-edit="${esc(w.ticker)}">Edit</button> <button class="chip" data-unwatch="${esc(w.ticker)}">Remove</button></td></tr>`),'Nothing on the watchlist yet.')}</div>`;
    return;
  }
  main.innerHTML=head+`<h2>Add a purchase</h2><div class="panel">${tradeForm('buy','Add purchase')}</div>
  <h2>Current holdings · value ${usd(tot)} · unrealized ${gain(upl)}</h2><div class="panel">${table(['Stock','Shares','Average cost','Price','Value','Gain / loss $','Gain / loss %','% of portfolio',''],
    h.map(x=>`<tr><td><b>${esc(x.t)}</b></td><td>${+x.sh.toFixed(4)}</td><td>${usd(x.cost/x.sh)}</td><td>${usd(x.now)}</td><td>${usd(x.value)}</td><td>${gain(x.pl)}</td><td>${gpct(x.pl==null?null:x.pl/x.cost)}</td><td>${x.value==null||!tot?'—':(x.value/tot*100).toFixed(1)+'%'}</td><td><button class="chip" data-sellit="${esc(x.t)}">Sell</button></td></tr>`),'No holdings yet.')}</div>
  <h2>Record a sale</h2><div class="panel">${tradeForm('sell','Record sale')}<p class="mut">Profit or loss uses your oldest shares first.</p></div>
  <h2>Sold · realized ${gain(rpl)}</h2><div class="panel">${table(['Stock','Sell date','Sold shares','Sell price','Cost','Profit / loss $','Profit / loss %'],
    [...PF.sells].sort((a,b)=>b.date.localeCompare(a.date)).map(x=>`<tr><td><b>${esc(x.ticker)}</b></td><td>${esc(x.date)}</td><td>${x.shares}</td><td>${usd(x.price)}</td><td>${usd(x.cost)}</td><td>${x.check==='OK'?gain(x.pl):`<span class="dn">${esc(x.check)}</span>`}</td><td>${gpct(x.plPct)}</td></tr>`),'No sales yet.')}</div>
  <p class="mut">Prices come from Google Finance and may be delayed. To correct or delete an entry, edit the row in your Google Sheet, then press Refresh.</p>`;
}
async function save(body,form){
  const btn=form?.querySelector('button');if(btn)btn.disabled=true;
  try{PF=await call(body);if(tab==='portfolio')drawPF()}
  catch(e){const m=$id('pfmsg');if(m){m.textContent=e.message;m.scrollIntoView({block:'center'})}if(btn)btn.disabled=false}
}
document.addEventListener('submit',e=>{
  const f=e.target,k=f.dataset.form;if(!k)return;e.preventDefault();
  const v=Object.fromEntries(new FormData(f));
  if(k==='connect'){if(!/^https:\/\/script\.google\.com\/.+\/exec$/.test(v.url.trim()))return connect('The link should start with https://script.google.com/ and end with /exec');
    store.set('conn',{url:v.url.trim(),key:v.key});PF=null;portfolio()}
  else save({action:k,...v},f);
});

document.addEventListener('click',e=>{
  const el=e.target.closest('[data-grp],[data-reset],[data-ssort],[data-go],[data-page],[data-rm],[data-rtf],[data-maall],[data-pfv],[data-refresh],[data-forget],[data-sellit],[data-edit],[data-unwatch]');if(!el)return;const d=el.dataset;
  if(d.grp){SC.grp=d.grp;screener()}
  else if(d.reset){SC.f={};SC.page=0;store.set('screen',SC);screener()}
  else if(d.ssort){SC.sort=[d.ssort,SC.sort[0]===d.ssort?-SC.sort[1]:-1];results()}
  else if(d.go){RS.sel=[d.go];store.set('research',RS.sel);tab='research';render();scrollTo(0,0)}
  else if(d.page){SC.page=Math.max(0,SC.page+ +d.page);results()}
  else if(d.rm){RS.sel=RS.sel.filter(s=>s!==d.rm);store.set('research',RS.sel);research()}
  else if(d.rtf){RS.tf=d.rtf;research()}
  else if(d.maall){RS.ma=RS.ma.length===4?[]:MAS.map(m=>m[0]);store.set('ma',RS.ma);research()}
  else if(d.pfv){PFV=d.pfv;drawPF()}
  else if(d.refresh){PF=null;portfolio()}
  else if(d.forget){store.set('conn',null);PF=null;connect()}
  else if(d.sellit){const f=document.querySelector('form[data-form=sell]');f.ticker.value=d.sellit;f.scrollIntoView({block:'center'});f.shares.focus()}
  else if(d.edit){const w=PF.watch.find(x=>x.ticker===d.edit),f=document.querySelector('form[data-form=watch]');['ticker','act','buyAt','sellAt','ceo','cro'].forEach(k=>f[k].value=w[k]??'');f.scrollIntoView({block:'center'})}
  else if(d.unwatch){if(confirm('Remove '+d.unwatch+' from the watchlist?'))save({action:'watch',ticker:d.unwatch,remove:true})}
});
document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(d.f){if(t.tagName==='SELECT'){t.value?SC.f[d.f]={eq:t.value}:delete SC.f[d.f]}
    else{const f=SC.f[d.f]||{};t.value===''?delete f[d.b]:f[d.b]=+t.value;f.min==null&&f.max==null?delete SC.f[d.f]:SC.f[d.f]=f}
    SC.page=0;store.set('screen',SC);results()}
  else if(d.ma){RS.ma=t.checked?[...RS.ma,d.ma]:RS.ma.filter(x=>x!==d.ma);store.set('ma',RS.ma);draw()}
  else if(t.id==='rq'){const q=t.value.trim().toUpperCase();if(!q)return;
    const hit=STK.by.get(q)||STK.rows.find(r=>(r.n||'').toUpperCase().startsWith(q));
    if(!hit){t.value='';t.placeholder=q+' is not in the list';return}
    if(!RS.sel.includes(hit.s)){if(RS.sel.length>=5){t.value='';t.placeholder='Maximum of 5: remove one first';return}RS.sel.push(hit.s)}
    store.set('research',RS.sel);research()}
});

document.head.insertAdjacentHTML('beforeend','<style>.pf{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}.pf label{display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:#b9c8d8}.pf input,.pf select{background:#0f1b2a;border:1px solid #2b4058;color:#fff;border-radius:6px;padding:6px 8px;color-scheme:dark;cursor:text}.pf input[type=url]{min-width:min(420px,70vw)}.pf button:disabled{opacity:.5}</style>');
