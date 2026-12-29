'use strict';
// Vertice Portfolio (tab 4), Screener (tab 5), Research (tab 6)
let STK=null,STKP=null;
const $id=x=>document.getElementById(x);
function loadStocks(){return STKP||(STKP=fetch('stocks/index.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null).then(d=>{if(d){STK=d;d.rows.forEach(fixRow);STK.by=new Map(d.rows.map(r=>[r.s,r]))}else STKP=null;return d}))}
// The free feed returns no PEG, so it is estimated: P/E ÷ next year's expected EPS growth in percent.
// A margin of exactly 0 is how the feed reports a missing value.
function fixRow(r){r.peg=r.pe>0&&r.eps_ny>0?r.pe/(r.eps_ny*100):null;['gm','om','nm'].forEach(k=>{if(r[k]===0)r[k]=null})}
const AST='<a href="#" class="ast" data-peg="1" title="Estimated. Click for the formula">*</a>';
const ast=k=>k==='peg'?AST:'';
const NOSTK='<div class="panel"><b>Stock data is not ready yet.</b><p class="mut">The first evening run builds it. It can take an hour or two.</p></div>';

// key, label, type: t=text choice, n=number, p=percent, m=money, b=big number
const FIELDS={
 'Descriptive':[['idx','Index','t'],['exch','Exchange','t'],['sector','Sector','t'],['industry','Industry','t'],['country','Country','t'],['mcap','Market cap ($B)','b'],['divy','Dividend yield %','p'],['rec','Analyst rating','t'],['short','Short float %','p'],['vol','Volume (M shares)','v'],['avgvol','Average volume (M)','v'],['price','Price $','m'],['target','Target price $','m'],['upside','Upside to target %','p'],['dil','Share count change 1y % (dilution)','p']],
 'Fundamental':[['pe','P/E','n'],['fpe','Forward P/E','n'],['peg','PEG','n'],['ps','P/S','n'],['pb','P/B','n'],['pfcf','Price / free cash flow','n'],['evebitda','EV/EBITDA','n'],['divgr','Dividend growth (last year) %','p'],['eps_ty','EPS growth this year %','p'],['eps_ny','EPS growth next year %','p'],['epsq','EPS growth latest qtr, year over year %','p'],['eps3','EPS growth past 3 yrs %/yr','p'],['salesq','Sales growth latest qtr, year over year %','p'],['sales3','Sales growth past 3 yrs %/yr','p'],['roa','Return on assets %','p'],['roe','Return on equity %','p'],['roic','Return on invested capital %','p'],['ltde','LT debt / equity','n'],['de','Debt / equity','n'],['gm','Gross margin %','p'],['om','Operating margin %','p'],['nm','Net margin %','p'],['payout','Payout ratio %','p'],['insown','Insider ownership %','p'],['instrans','Insider net buying 6m %','p'],['instown','Institutional ownership %','p']],
 'Technical':[['chg','Change %','p'],['perf_w','Performance 1 week %','p'],['perf_m','Performance 1 month %','p'],['perf_q','Performance 3 months %','p'],['perf_h','Performance 6 months %','p'],['perf_ytd','Performance YTD %','p'],['perf_y','Performance 1 year %','p'],['perf_5y','Performance 5 years %','p'],['volat','Volatility (daily, 1 month) %','p'],['rsi','RSI (14)','n'],['sma20','Price vs 20-day SMA %','p'],['sma50','Price vs 50-day SMA %','p'],['sma200','Price vs 200-day SMA %','p'],['wma200','Price vs 200-week SMA %','p'],['hi52','Vs 52-week high %','p'],['lo52','Vs 52-week low %','p'],['ath','Vs all-time high %','p'],['atl','Vs all-time low %','p'],['beta','Beta','n'],['ah','After-hours price $','m'],['ahchg','After-hours change %','p']]};
const ALLF=Object.values(FIELDS).flat();
const FT=new Map(ALLF.map(f=>[f[0],f]));
const NA='Not available from free data: Theme, Option (optionable), Chart pattern, Institutional transactions, EPS and sales growth TTM, EPS and sales growth past 5 years.';
const sv=(r,k)=>k==='upside'?(r.target&&r.price?r.target/r.price-1:null):r[k]??null;
function sf(r,k){const v=sv(r,k),t=FT.get(k)?.[2];if(v==null)return'—';
  if(t==='p'){const signed=/^(perf|sma|wma|hi|lo|at|chg|ahchg|upside|eps|sales|divgr|dil|instrans)/.test(k);return signed?`<span class="${cls(v)}">${pct(v,1)}</span>`:(v*100).toFixed(1)+'%'}
  if(t==='m')return'$'+comma(v);if(t==='b')return v>=1e12?'$'+(v/1e12).toFixed(2)+'T':'$'+(v/1e9).toFixed(2)+'B';
  if(t==='v')return v>=1e6?(v/1e6).toFixed(2)+'M':v>=1e3?(v/1e3).toFixed(1)+'K':String(Math.round(v));if(t==='n')return v.toFixed(2);return esc(String(v).replace(/_/g,' '))}
const unit={p:.01,b:1e9,v:1e6};

const SC=store.get('screen')||{f:{},grp:'Descriptive',sort:['mcap',-1]};SC.page=0;
Object.keys(SC.f).forEach(k=>{if(!FT.has(k))delete SC.f[k]});
if(SC.sort[0]!=='s'&&!FT.has(SC.sort[0]))SC.sort=['mcap',-1];
const COLS=['price','chg','mcap','pe','fpe','peg','sma200','wma200','rsi','perf_ytd'];
async function screener(){
  main.innerHTML='<p class="mut">Loading stocks…</p>';
  await loadStocks();if(tab!=='screener')return;
  if(!STK){main.innerHTML=NOSTK;return}
  main.innerHTML=`<div class="row"><div class="seg">${Object.keys(FIELDS).map(g=>`<button data-grp="${g}" class="${SC.grp===g?'on':''}">${g}</button>`).join('')}</div><button class="chip" data-reset="1">Reset filters</button><span id="count" class="mut"></span></div>
  <div class="panel filters">${FIELDS[SC.grp].map(([k,n,t])=>{const f=SC.f[k]||{};
    if(t==='t'){const opts=[...new Set(STK.rows.map(r=>r[k]).filter(Boolean))].sort();return`<label>${n}<select data-f="${k}"><option value="">Any</option>${opts.map(o=>`<option value="${esc(o)}" ${f.eq===o?'selected':''}>${esc(o.replace(/_/g,' '))}</option>`).join('')}</select></label>`}
    return`<label><div>${n}${ast(k)}</div><span><input type="number" step="any" data-f="${k}" data-b="min" placeholder="min" value="${f.min??''}"><input type="number" step="any" data-f="${k}" data-b="max" placeholder="max" value="${f.max??''}"></span></label>`}).join('')}</div>
  <p class="mut">Fill both boxes for a range (either order). Min alone means that number or higher; max alone, that number or lower. For "below" an average or a high, use negative numbers.</p>
  <p id="active"></p>
  <p class="mut">${NA}</p><div class="panel" id="res"></div>
  <p class="mut">Prices as of the last evening run (${new Date(STK.updated).toLocaleString()}). Fundamentals loaded for ${STK.fundamentals} of ${STK.count}. S&amp;P 1500, US-listed companies worth $2 billion or more, smaller ones that trade heavily (foreign ones included), tracker ETFs and your extra tickers.</p>`;
  results();
}
// Two numbers mean "between", typed in either order. One number means "or higher" (min) or "or lower" (max).
const bounds=f=>f.min!=null&&f.max!=null&&f.min>f.max?{min:f.max,max:f.min}:f;
function describe(k,f){
  const[,n,t]=FT.get(k),name=n.replace(/ (%|\$)(?=$| )/,'').replace(/ \((M|M shares|\$B)\)/,'');
  if(f.eq)return`${name}: ${f.eq.replace(/_/g,' ')}`;
  const{min,max}=bounds(f),u=v=>t==='p'?v+'%':t==='b'?'$'+v+'B':t==='v'?v+'M':t==='m'?(v<0?'-$':'$')+Math.abs(v):String(v);
  return`${name}: ${min!=null&&max!=null?`from ${u(min)} to ${u(max)}`:min!=null?`${u(min)} or higher`:`${u(max)} or lower`}`;
}
function results(){
  const act=Object.entries(SC.f);
  const rows=STK.rows.filter(r=>act.every(([k,raw])=>{const f=bounds(raw),v=sv(r,k);if(f.eq)return v===f.eq;if(v==null)return false;const u=unit[FT.get(k)[2]]||1;
    if(v<0&&['pe','fpe','evebitda'].includes(k)&&f.max>0&&!(f.min<0))return false;
    return(f.min==null||v>=f.min*u-1e-12)&&(f.max==null||v<=f.max*u+1e-12)}));
  const[k,d]=SC.sort;
  rows.sort((a,b)=>{const x=k==='s'?a.s:sv(a,k),y=k==='s'?b.s:sv(b,k);if(x==null)return 1;if(y==null)return -1;return(x>y?1:x<y?-1:0)*d});
  const cols=[...new Set([...COLS,...act.map(a=>a[0]).filter(x=>FT.get(x)[2]!=='t')])];
  const pages=Math.max(1,Math.ceil(rows.length/100));SC.page=Math.min(SC.page,pages-1);
  $id('count').textContent=`${rows.length} matches · ${act.length} filter(s)`;
  $id('active').textContent=act.length?'Showing stocks with '+act.map(([k,f])=>describe(k,f)).join('; ')+'.':'';
  $id('res').innerHTML=rows.length?`<table class="stick"><tr><th data-ssort="s">Stock</th>${cols.map(c=>`<th data-ssort="${c}">${FT.get(c)[1].replace(' %','').replace(' $','').replace(/ \((M|M shares|\$B)\)/,'')}${ast(c)}</th>`).join('')}</tr>${rows.slice(SC.page*100,SC.page*100+100).map(r=>`<tr class="go" data-go="${r.s}"><td><b>${r.s}</b> <span class="mut">${esc((r.n||'').slice(0,28))}</span></td>${cols.map(c=>`<td>${sf(r,c)}</td>`).join('')}</tr>`).join('')}</table>
    <div class="row" style="margin-top:10px"><button class="chip" data-page="-1">‹ Previous</button><span class="mut">Page ${SC.page+1} of ${pages}</span><button class="chip" data-page="1">Next ›</button></div>`:'No stocks match these filters.';
}

const RS={sel:store.get('research')||['AAPL'],tf:'1Y',ma:store.get('ma')||['s50','s200']};
const MAS=[['s20','20-day','#d28e05'],['s50','50-day','#00a888'],['s200','200-day','#e24d8b'],['w200','200-week','#9887ef']];
const RTF=['1D','1W','1M','YTD','1Y','5Y','10Y','All'],SH={};
function shist(s){return SH[s]||(SH[s]=fetch('stocks/h/'+s.replace('^','_')+'.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null))}
function rslice(h,tf){
  if(!h)return[];
  // after hours: the regular close, then the 30-minute prices that followed it
  if(tf==='AH'){const last=h.a&&h.d[h.d.length-1];return last?[[last[0]+(h.a[0]&&h.a[0][0].slice(11)<'15:59'?' 12:59':' 15:59'),last[1]],...h.a.filter(x=>x[0].startsWith(last[0]))]:[]}
  if(tf==='1D'){const day=h.i.length&&h.i[h.i.length-1][0].slice(0,10);const p=h.i.filter(x=>x[0].startsWith(day));
    const prev=h.d.filter(x=>x[0]<day).pop(),last=h.d.find(x=>x[0]===day);
    if(p.length&&prev){p.unshift([day+' 00:00',prev[1]]);if(last)p.push([day+' 23:59',last[1]])}return p}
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
  main.innerHTML=`<div class="row"><input type="search" id="rq" list="syms" placeholder="Add ticker (max 5)"><datalist id="syms">${STK.rows.map(r=>`<option value="${r.s}">${esc(r.n||'')}</option>`).join('')}</datalist>
  ${RS.sel.map(s=>`<button class="chip on" data-rm="${s}" title="Remove">${s} ✕</button>`).join('')}</div>
  <div class="row"><div class="seg">${RTF.map(t=>`<button data-rtf="${t}" class="${RS.tf===t?'on':''}">${t}</button>`).join('')}</div></div>
  <div class="row picks">${MAS.map(([k,n,c])=>`<label style="border-color:${c}"><input type="checkbox" data-ma="${k}" ${RS.ma.includes(k)?'checked':''} ${intraday?'disabled':''}> ${n} average</label>`).join('')}<button class="chip" data-maall="1">All / none</button></div>
  <div class="panel" id="rchart"></div><div id="rinfo"></div>`;
  info();draw();
}
const tm=t=>t.endsWith('00:00')?'prev close':t.endsWith('23:59')?'close':t.slice(11);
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
  const W=Math.max(320,el.clientWidth-26),H=440,L=have.some(d=>single&&d.p.some(x=>x[1]>=1e5))?80:64,R=14,T=10,B=28;
  const X=i=>L+(W-L-R)*i/n,Y=y=>T+(H-T-B)*(hi-y)/(hi-lo);
  const f=v=>v==null?'—':single?'$'+comma(v):pct(v);
  const r=(hi-lo)/5,mg=10**Math.floor(Math.log10(r)),step=[1,2,5,10].map(x=>x*mg).find(x=>x>=r);
  let g='';for(let y=Math.ceil(lo/step)*step;y<=hi;y+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${Y(y)}" y2="${Y(y)}" stroke="#222d3b"/><text x="${L-6}" y="${Y(y)+4}" text-anchor="end">${single?'$'+y.toLocaleString('en-US',{minimumFractionDigits:step<1?2:0,maximumFractionDigits:step<1?2:0}):(y*100).toFixed(step<.01?1:0)+'%'}</text>`;
  const lab=t=>tf==='1D'?tm(t):tf==='5Y'||tf==='10Y'||tf==='All'?t.slice(0,7):t.slice(5,10);
  for(let k=0,N=W<600?3:6;k<N;k++){const i=Math.round(n*k/(N-1));g+=`<text x="${X(i)}" y="${H-8}" text-anchor="${k===0?'start':k===N-1?'end':'middle'}">${lab(times[i])}</text>`}
  g+=lines.map(l=>`<polyline fill="none" stroke="${l.c}" stroke-width="${l.w}" stroke-dasharray="${l.dash||''}" points="${times.map((t,i)=>l.m.get(t)==null?null:X(i).toFixed(1)+','+Y(l.m.get(t)).toFixed(1)).filter(Boolean).join(' ')}"/>`).join('');
  el.innerHTML=`<svg width="${W}" height="${H}">${g}<line id="cross" y1="${T}" y2="${H-B}" stroke="#93a1b3" visibility="hidden"/></svg>
  <div class="legend">${lines.map(l=>`<span><i style="border-color:${l.c};border-top-style:${l.dash?'dashed':'solid'}"></i>${l.name} <b>${f([...l.m.values()].pop())}</b></span>`).join('')}</div>
  <p class="mut">${tf==='1D'&&single?'Last trading session, starting from the previous close.':single?'Daily closing price (weekly points on 5Y and 10Y, monthly on All).':'Percent change from the start of the period. Averages shown are for '+main1.s+', the first one selected.'} Split-adjusted; dividends not included.${intraday?' Moving averages show on 1M and longer.':''}</p>`;
  const svg=el.querySelector('svg'),cross=$id('cross');
  svg.onmousemove=e=>{const i=Math.max(0,Math.min(n,Math.round((e.offsetX-L)/(W-L-R)*n))),t=times[i];cross.setAttribute('x1',X(i));cross.setAttribute('x2',X(i));cross.setAttribute('visibility','visible');
    tip.innerHTML=`<b>${tf==='1D'?t.slice(0,10)+' '+tm(t):t}</b><br>`+lines.map(l=>`<span style="color:${l.c}">■</span> ${l.name} ${f(l.m.get(t))}`).join('<br>');tip.hidden=false;tip.style.left=Math.min(e.clientX+14,innerWidth-170)+'px';tip.style.top=Math.min(e.clientY+14,innerHeight-tip.offsetHeight-8)+'px'};
  svg.onmouseleave=()=>{tip.hidden=true;cross.setAttribute('visibility','hidden')};
}
function info(){
  const rs=RS.sel.map(s=>STK.by.get(s));
  $id('rinfo').innerHTML=rs.length?Object.entries(FIELDS).map(([g,fs])=>`<h2>${g}</h2><div class="panel"><table><tr><th></th>${rs.map(r=>`<th>${r.s}</th>`).join('')}</tr>${fs.map(([k,n])=>`<tr><td>${n.replace(/ \((M|M shares|\$B)\)/,'')}${ast(k)}</td>${rs.map(r=>`<td>${sf(r,k)}</td>`).join('')}</tr>`).join('')}</table></div>`).join('')+`<p class="mut">${NA}</p>`:'';
}

let PF=null,PFV='hold';
const ACT=['','Buy at $','Buy','Hold','Sell','Sell at $','Pass'],RATE=['','Buy-Full Position','Buy-Moderate','Buy-Starter','Hold-Watchlist','Sell-Starter','Sell-Moderate','Sell-Full Position','Pass'];
const usd=v=>v==null?'—':(v<0?'-$':'$')+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const gain=v=>`<span class="${cls(v)}">${usd(v)}</span>`,gpct=v=>`<span class="${cls(v)}">${pct(v)}</span>`;
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
async function call(body){
  const c=store.get('conn');
  // text/plain keeps this a simple request, which Apps Script accepts
  const r=await fetch(c.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,key:c.key})});
  const d=await r.json().catch(()=>{throw new Error('The script did not reply as expected. Check the link, and that the web app is deployed with access set to Anyone.')});if(d.error)throw new Error(d.error);return d;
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
  PF.buys.filter(b=>b.left>1e-9).forEach(b=>{const h=m.get(b.ticker)||{t:b.ticker,sh:0,cost:0,now:b.now,day:b.day??null};h.sh+=b.left;h.cost+=b.left*b.price;m.set(b.ticker,h)});
  return[...m.values()].map(h=>({...h,value:h.now==null?null:h.sh*h.now,pl:h.now==null?null:h.sh*h.now-h.cost}));
}
// Sale money goes to cash; a purchase uses cash first and any extra counts as new money.
function cashNow(){
  const ev=[...PF.sells.filter(x=>x.check==='OK').map(x=>({d:x.date,o:0,v:x.shares*x.price})),
    ...PF.buys.map(x=>({d:x.date,o:1,v:-(x.shares*x.price||0)}))].sort((a,b)=>a.d.localeCompare(b.d)||a.o-b.o);
  return Math.round(ev.reduce((c,e)=>Math.max(0,c+e.v),0)*100)/100;
}
// watchlist signal: Buy at or below the buy price, Sell at or above the sell price
const signal=w=>w.now==null?'':w.buyAt&&w.now<=w.buyAt?'<b class="up">Buy</b>':w.sellAt&&w.now>=w.sellAt?'<b class="dn">Sell</b>':'';
const field=(n,l,type,extra='')=>`<label>${l}<input name="${n}" type="${type}" ${extra}></label>`;
const tradeForm=(kind,label)=>`<form class="pf" data-form="${kind}">${field('ticker','Ticker','text','required')}${field('date',kind==='buy'?'Buy date':'Sell date','date',`required value="${today()}"`)}${field('shares',kind==='buy'?'Shares bought':'Number of sold shares','number','step="any" min="0" required')}${field('price',kind==='buy'?'Price paid':'Sell price','number','step="any" min="0" required')}<button class="chip on">${label}</button></form>`;
const table=(heads,rows,empty)=>rows.length?`<table><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>`:`<p class="mut">${empty}</p>`;
function drawPF(){
  const h=holdings(),cash=cashNow(),tot=h.reduce((a,x)=>a+(x.value||0),cash),upl=h.reduce((a,x)=>a+(x.pl||0),0),rpl=PF.sells.reduce((a,x)=>a+(x.pl||0),0);
  const head=`<div class="row"><div class="seg"><button data-pfv="hold" class="${PFV==='hold'?'on':''}">Portfolio</button><button data-pfv="watch" class="${PFV==='watch'?'on':''}">Watchlist</button></div>
  <button class="chip" data-refresh="1">Refresh</button><button class="chip" data-forget="1">Disconnect</button><span id="pfmsg" class="dn"></span></div>`;
  if(PFV==='watch'){
    const opt=(n,l,list)=>`<label>${l}<select name="${n}">${list.map(o=>`<option>${o}</option>`).join('')}</select></label>`;
    const list=[...PF.watch].sort((a,b)=>(a.priority??1e9)-(b.priority??1e9)||a.ticker.localeCompare(b.ticker));
    const planned=list.reduce((a,w)=>a+(w.target||0),0),old=list.some(w=>w.priority===undefined);
    const box=(w,k,extra)=>`<input class="cellin" type="number" ${extra} data-wl="${k}" data-t="${esc(w.ticker)}" value="${w[k]??''}">`;
    main.innerHTML=head+(old?'<p class="dn">Priority, Portfolio % and Pass need the new Code.gs in your sheet, deployed as a new version.</p>':'')+`<h2>Add or update a stock</h2><div class="panel"><form class="pf" data-form="watch">${field('ticker','Ticker','text','required')}${opt('act','Action',ACT)}${field('buyAt','Buy at $','number','step="any" min="0"')}${field('sellAt','Sell at $','number','step="any" min="0"')}${field('priority','Priority','number','step="1" min="1"')}${field('target','Portfolio %','number','step="any" min="0" max="100"')}${opt('ceo','CEO',RATE)}${opt('cro','CRO',RATE)}<button class="chip on">Save</button></form></div>
    <h2>Watchlist</h2><div class="panel">${table(['Priority','Stock','Price','Action','Buy at','Sell at','Alert','Portfolio %','CEO','CRO',''],list.map(w=>`<tr><td>${box(w,'priority','step="1" min="1"')}</td><td><b>${esc(w.ticker)}</b></td><td>${usd(w.now)}</td><td>${esc(w.act)}</td><td>${usd(w.buyAt)}</td><td>${usd(w.sellAt)}</td><td>${signal(w)}</td><td>${box(w,'target','step="any" min="0" max="100"')}</td><td>${esc(w.ceo)}</td><td>${esc(w.cro)}</td><td><button class="chip" data-edit="${esc(w.ticker)}">Edit</button> <button class="chip" data-unwatch="${esc(w.ticker)}">Remove</button></td></tr>`),'Nothing on the watchlist yet.')}
    <p class="mut">Priority 1 is first in line. Alert shows Buy when the price is at or below "Buy at", and Sell when it is at or above "Sell at".${planned?` Portfolio % on the watchlist adds up to ${+planned.toFixed(2)}%.`:''}</p></div>`;
    return;
  }
  main.innerHTML=head+perfHTML()+`<h2>Add a purchase</h2><div class="panel">${tradeForm('buy','Add purchase')}<p class="mut">Cash available: ${usd(cash)}. A purchase uses cash first; anything above it counts as new money.</p></div>
  <h2>Current holdings · value ${usd(tot)} · unrealized ${gain(upl)}</h2><div class="panel">${table(['Stock','Shares','Average cost','Price','Value','Gain / loss $','Gain / loss %','% of portfolio',''],
    [...h.map(x=>`<tr><td><b>${esc(x.t)}</b></td><td>${+x.sh.toFixed(4)}</td><td>${usd(x.cost/x.sh)}</td><td>${usd(x.now)}</td><td>${usd(x.value)}</td><td>${gain(x.pl)}</td><td>${gpct(x.pl==null?null:x.pl/x.cost)}</td><td>${x.value==null||!tot?'—':(x.value/tot*100).toFixed(1)+'%'}</td><td><button class="chip" data-sellit="${esc(x.t)}">Sell</button></td></tr>`),...(cash>0?[`<tr><td><b>Cash</b></td><td></td><td></td><td></td><td>${usd(cash)}</td><td></td><td></td><td>${(cash/tot*100).toFixed(1)}%</td><td></td></tr>`]:[])],'No holdings yet.')}</div>
  <h2>Record a sale</h2><div class="panel">${tradeForm('sell','Record sale')}<p class="mut">Profit or loss uses your oldest shares first.</p></div>
  <h2>Sold · realized ${gain(rpl)}</h2><div class="panel">${table(['Stock','Sell date','Sold shares','Sell price','Cost','Profit / loss $','Profit / loss %'],
    [...PF.sells].sort((a,b)=>b.date.localeCompare(a.date)).map(x=>`<tr><td><b>${esc(x.ticker)}</b></td><td>${esc(x.date)}</td><td>${x.shares}</td><td>${usd(x.price)}</td><td>${usd(x.cost)}</td><td>${x.check==='OK'?gain(x.pl):`<span class="dn">${esc(x.check)}</span>`}</td><td>${gpct(x.plPct)}</td></tr>`),'No sales yet.')}</div>
  <p class="mut">Prices come from Google Finance and may be delayed. To correct or delete an entry, edit the row in your Google Sheet, then press Refresh.</p>`;
  drawPerf();
}
function taken(t,n){
  const hit=n===''?null:PF.watch.find(w=>w.priority===+n&&w.ticker!==String(t).trim().toUpperCase());
  if(hit)alert(`Priority ${+n} is already used by ${hit.ticker}. Pick a different number.`);
  return!!hit;
}
async function save(body,form){
  const btn=form?.querySelector('button');if(btn)btn.disabled=true;
  try{PF=await call(body);if(tab==='portfolio')drawPF()}
  catch(e){const m=$id('pfmsg');if(m){m.textContent=e.message;m.scrollIntoView({block:'center'})}if(btn)btn.disabled=false}
}
document.addEventListener('click',e=>{
  if(!e.target.closest('[data-peg]'))return;
  e.preventDefault();e.stopPropagation();tab='glossary';render();
  const q=$id('gq');q.value='PEG';q.oninput();scrollTo(0,0);
},true);
document.addEventListener('submit',e=>{
  const f=e.target,k=f.dataset.form;if(!k)return;e.preventDefault();
  const v=Object.fromEntries(new FormData(f));
  if(k==='connect'){if(!/^https:\/\/script\.google\.com\/.+\/exec$/.test(v.url.trim()))return connect('The link should start with https://script.google.com/ and end with /exec');
    store.set('conn',{url:v.url.trim(),key:v.key});PF=null;portfolio()}
  else if(k==='watch'&&taken(v.ticker,v.priority))return;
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
  else if(d.edit){const w=PF.watch.find(x=>x.ticker===d.edit),f=document.querySelector('form[data-form=watch]');['ticker','act','buyAt','sellAt','priority','target','ceo','cro'].forEach(k=>f[k].value=w[k]??'');f.scrollIntoView({block:'center'})}
  else if(d.unwatch){if(confirm('Remove '+d.unwatch+' from the watchlist?'))save({action:'watch',ticker:d.unwatch,remove:true})}
});
document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(t.name==='ticker'&&t.form?.dataset.form==='watch'){
    const q=t.value.trim().toUpperCase().replace(/^([A-Z]+)-([A-Z])$/,'$1.$2'),w=PF.watch.find(x=>x.ticker.replace('-','.')===q);
    if(w)['act','buyAt','sellAt','priority','target','ceo','cro'].forEach(k=>{if(t.form[k].value==='')t.form[k].value=w[k]??''});
    return}
  if(d.wl){const w=PF.watch.find(x=>x.ticker===d.t),n=t.value;
    if(!t.checkValidity()){t.reportValidity();t.value=w[d.wl]??'';return}
    if(d.wl==='priority'&&taken(w.ticker,n)){t.value=w.priority??'';return}
    main.querySelectorAll('.cellin').forEach(i=>i.disabled=true);
    save({action:'watch',...Object.fromEntries(['ticker','act','buyAt','sellAt','priority','target','ceo','cro'].map(k=>[k,w[k]??''])),[d.wl]:n}).then(()=>main.querySelectorAll('.cellin').forEach(i=>i.disabled=false))}
  else if(d.f){if(t.tagName==='SELECT'){t.value?SC.f[d.f]={eq:t.value}:delete SC.f[d.f]}
    else{const f=SC.f[d.f]||{};t.value===''?delete f[d.b]:f[d.b]=+t.value;f.min==null&&f.max==null?delete SC.f[d.f]:SC.f[d.f]=f}
    SC.page=0;store.set('screen',SC);results()}
  else if(d.ma){RS.ma=t.checked?[...RS.ma,d.ma]:RS.ma.filter(x=>x!==d.ma);store.set('ma',RS.ma);draw()}
  else if(t.id==='rq'){const q=t.value.trim().toUpperCase();if(!q)return;
    const hit=STK.by.get(q)||STK.rows.find(r=>(r.n||'').toUpperCase().startsWith(q));
    if(!hit){t.value='';t.placeholder=q+' is not in the list';return}
    if(!RS.sel.includes(hit.s)){if(RS.sel.length>=5){t.value='';t.placeholder='Maximum of 5: remove one first';return}RS.sel.push(hit.s)}
    store.set('research',RS.sel);research()}
});

document.head.insertAdjacentHTML('beforeend','<style>.pf{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}.pf label{display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:#c3cde0}.pf input,.pf select{background:#0c1118;border:1px solid #2b394b;color:#fff;border-radius:6px;padding:6px 8px;color-scheme:dark;cursor:text}.pf input[type=url]{min-width:min(420px,70vw)}.pf button:disabled{opacity:.5}.cellin{width:72px;background:#0c1118;border:1px solid #2b394b;color:#fff;border-radius:6px;padding:4px 6px;text-align:right}.stat{font-size:22px;font-weight:700;margin:4px 0}#pfsum{grid-template-columns:repeat(auto-fill,minmax(170px,1fr))}</style>');

// ---------- Portfolio performance (tab 4) ----------
const PP={tf:'YTD',mode:'actual',heat:'chg',cmp:store.get('pfcmp')||['VOO']};
const PTF=[['AH','After hours'],['1D','Daily'],['1W','Weekly'],['YTD','YTD'],['1Y','1 Year'],['5Y','5 Years'],['10Y','10 Years']];
const HEAT=[['chg','Daily'],['ahchg','After hours'],['perf_w','1 week'],['perf_ytd','YTD'],['perf_y','1 year'],['gain','Since bought']];
const dsym=t=>{const s=String(t).toUpperCase().replace(/^[A-Z]+:/,'');return STK.by.has(s)?s:s.replace('.','-')};
const day10=t=>t.slice(0,10);
// the "previous close" point of the Daily graph belongs to the day before, so today's trades fall after it
const tradeDay=t=>t.endsWith(' 00:00')?new Date(Date.parse(day10(t))-864e5).toISOString().slice(0,10):day10(t);
function perfHTML(){
  return`<h2>Overall performance</h2><div id="pfsum" class="grid"></div>
  <h2>Holdings heat map</h2><div class="row"><div class="seg">${HEAT.map(([k,n])=>`<button data-pfheat="${k}" class="${PP.heat===k?'on':''}">${n}</button>`).join('')}</div></div><div id="pfheat" class="grid"></div><p id="pfahnote" class="mut"></p>
  <h2>Performance graph</h2><div class="row"><div class="seg">${PTF.map(([k,n])=>`<button data-pftf="${k}" class="${PP.tf===k?'on':''}">${n}</button>`).join('')}</div>
  <div class="seg"><button data-pfmode="actual" class="${PP.mode==='actual'?'on':''}">My actual results</button><button data-pfmode="whatif" class="${PP.mode==='whatif'?'on':''}">Today's holdings, full period</button></div></div>
  <div class="row"><input type="search" id="pfq" list="pfsyms" placeholder="Compare with a stock or ETF (max 4)"><datalist id="pfsyms"></datalist>${PP.cmp.map(s=>`<button class="chip on" data-pfrm="${esc(s)}" title="Remove">${esc(s)} ✕</button>`).join('')}</div>
  <div class="panel" id="pfchart">Loading prices…</div>`;
}
async function drawPerf(){
  await loadStocks();
  if(tab!=='portfolio'||PFV!=='hold'||!$id('pfchart'))return;
  summary();heatmap();
  if(!STK){$id('pfchart').innerHTML=NOSTK;return}
  $id('pfsyms').innerHTML=STK.rows.map(r=>`<option value="${r.s}">${esc(r.n||'')}</option>`).join('');
  chart();
}
// today's move from the sheet (Google Finance); until Code.gs is updated, the evening run's figure
const daily=x=>x.day??STK?.by.get(dsym(x.t))?.chg??null;
function summary(){
  const h=holdings(),p=h.filter(x=>x.value!=null),val=p.reduce((a,x)=>a+x.value,0),cost=p.reduce((a,x)=>a+x.cost,0),
    cash=cashNow(),upl=val-cost,rpl=PF.sells.reduce((a,x)=>a+(x.pl||0),0),sold=PF.sells.reduce((a,x)=>a+(x.pl==null?0:x.cost),0);
  let dNow=0,dPrev=0;const weekday=new Date().getDay()%6!==0;
  h.forEach(x=>{const m=daily(x),live=x.day!=null&&x.now!=null,price=live?x.now:STK?.by.get(dsym(x.t))?.price;if(!price||m==null)return;
    let sh=0,paid=0;if(live&&weekday)PF.buys.forEach(b=>{if(b.ticker===x.t&&b.date===today()){sh+=b.left;paid+=b.left*b.price}});
    dNow+=x.sh*price;dPrev+=(x.sh-sh)*price/(1+m)+paid});
  const unpriced=h.filter(x=>x.value==null).map(x=>x.t);
  const box=(n,v,sub,tone)=>`<div class="panel"><small class="mut">${n}</small><div class="stat ${tone==null?'':cls(tone)}">${v}</div><small>${sub||'&nbsp;'}</small></div>`;
  $id('pfsum').innerHTML=box('Current value',usd(p.length||cash?val+cash:null),`Holdings ${usd(val)} · Cash ${usd(cash)}`+(unpriced.length?`<br><span class="dn">Not counted, no price: ${esc(unpriced.join(', '))}</span>`:''))
    +box('Unrealized gain / loss',usd(p.length?upl:null),cost?pct(upl/cost):'',p.length?upl:null)
    +box('Realized gain / loss',usd(rpl),sold?pct(rpl/sold)+' on shares sold':'No sales yet',rpl)
    +box('Total gain / loss',usd(p.length||PF.sells.length?upl+rpl:null),cost+sold?pct((upl+rpl)/(cost+sold)):'',upl+rpl)
    +box('Daily change',usd(dPrev?dNow-dPrev:null),dPrev?pct(dNow/dPrev-1):'',dPrev?dNow-dPrev:null);
}
function heatmap(){
  const el=$id('pfheat'),h=holdings(),tot=h.reduce((a,x)=>a+(x.value||0),cashNow()),[key]=HEAT.find(x=>x[0]===PP.heat);
  el.innerHTML=h.length?[...h].sort((a,b)=>(b.value||0)-(a.value||0)).map(x=>{const r=STK?.by.get(dsym(x.t)),v=key==='gain'?(x.pl==null?null:x.pl/x.cost):key==='chg'?daily(x):r?.[key]??null;
    return`<button class="tile ${cls(v)}" data-go="${r?esc(r.s):''}"><b>${esc(x.t)}</b><span class="p">${pct(v)}</span><small>${key==='ahchg'&&r?.ah!=null?'After hours '+usd(r.ah):usd(x.value)}</small><small>${x.value!=null&&tot?(x.value/tot*100).toFixed(1)+'% of portfolio':''}</small></button>`}).join(''):'<p class="mut">No holdings yet.</p>';
  // dollar effect of the after-hours moves across the holdings
  let move=0,base=0,day='';
  h.forEach(x=>{const r=STK?.by.get(dsym(x.t));if(r?.ah!=null&&r.price){move+=x.sh*(r.ah-r.price);base+=x.sh*r.price;if(r.date>day)day=r.date}});
  const stale=h.filter(x=>x.day==null&&x.now!=null).map(x=>x.t),noPrice=h.filter(x=>x.now==null).map(x=>x.t);
  $id('pfahnote').innerHTML=key==='chg'&&h.length?(stale.length?`<span class="dn">Not live yet, showing the last evening run: ${esc(stale.join(', '))}. Press Refresh; if it stays, update Code.gs.</span>`:"Today's move from Google Finance, delayed up to 20 minutes. Press Refresh for the latest.")+(noPrice.length?` <span class="dn">No price for ${esc(noPrice.join(', '))}: check the ticker in your sheet.</span>`:''):key!=='ahchg'||!h.length?'':(base?`After the ${esc(day)} close, your holdings with after-hours trades moved ${gain(move)} (${gpct(move/base)}). `:'No after-hours prices for these holdings. ')+'Stock after-hours prices update with the evening run, so during the day this shows the previous session.';
}
// price points for one symbol and period; Daily starts from the previous close
const pfSlice=(h,tf)=>rslice(h,tf).map(x=>[x[0],x[1]]);
// Time-weighted return: money added or taken out does not count as gain or loss.
function twr(times,px,trades){
  const held=(s,d)=>trades.reduce((a,t)=>t.s===s&&t.d<=d?a+t.q:a,0);
  const out=[];let acc=1,started=false;
  for(let i=1;i<times.length;i++){
    const d0=tradeDay(times[i-1]),d1=tradeDay(times[i]);let start=0,end=0;
    for(const s in px){const a=px[s][i-1],b=px[s][i];if(a==null||b==null)continue;
      const before=Math.max(0,held(s,d0)),after=Math.max(0,held(s,d1));start+=before*a;end+=after*b;
      trades.forEach(t=>{if(t.s===s&&t.d>d0&&t.d<=d1){if(t.q>0)start+=t.q*t.price;else end+=-t.q*t.price}})}
    if(start>0){if(!started){out[i-1]=0;started=true}acc*=end/start}
    if(started)out[i]=acc-1;
  }
  return out;
}
async function chart(){
  const tf=PP.tf,mode=PP.mode,cmp=[...PP.cmp],data=PF;
  const trades=[...data.buys.map(b=>({s:dsym(b.ticker),d:b.date,q:+b.shares,price:+b.price})),...data.sells.filter(x=>x.check==='OK').map(x=>({s:dsym(x.ticker),d:x.date,q:-x.shares,price:+x.price}))];
  const now=holdings().map(h=>({s:dsym(h.t),d:'0000-00-00',q:h.sh,price:0}));
  const use=mode==='actual'?trades:now,mine=[...new Set(use.map(t=>t.s))];
  const need=[...new Set([...mine,...cmp])],got=new Map(await Promise.all(need.map(async s=>[s,STK.by.has(s)?pfSlice(await shist(s),tf):[]])));
  const el=$id('pfchart');if(!el||tab!=='portfolio'||tf!==PP.tf||mode!==PP.mode||cmp.join()!==PP.cmp.join()||data!==PF)return;
  const missing=need.filter(s=>!got.get(s)?.length);
  const times=[...new Set(need.flatMap(s=>got.get(s).map(x=>x[0])))].sort();
  if(times.length<2){el.innerHTML=`<p class="mut">No price history to show yet.${tf==='AH'?' After-hours points appear after the next evening run, when the market traded after hours.':''}${missing.length&&tf!=='AH'?' Not in the site data: '+esc(missing.join(', '))+'.':''}</p>`;return}
  // line every symbol up on the same dates, carrying the last price forward
  const align=s=>{const m=new Map(got.get(s));let last=null;return times.map(t=>(last=m.get(t)??last))};
  const px=Object.fromEntries(mine.filter(s=>got.get(s).length).map(s=>[s,align(s)]));
  const port=twr(times,px,use);
  let from=port.findIndex(v=>v!=null);const has=from>=0;if(!has)from=0;
  const T2=times.slice(from),n=T2.length-1||1;
  const lines=has?[{name:'My portfolio',c:'#2fb5a4',w:3,v:port.slice(from)}]:[];
  cmp.forEach((s,k)=>{if(!got.get(s).length)return;const a=align(s).slice(from),b=a.find(v=>v!=null);lines.push({name:s,c:['#338ced','#e76624','#d28e05','#e24d8b'][k],w:1.8,v:a.map(v=>v==null?null:v/b-1)})});
  if(!lines.length){el.innerHTML='<p class="mut">Add a purchase, or a stock or ETF to compare.</p>';return}
  const all=lines.flatMap(l=>l.v.filter(v=>v!=null));let lo=Math.min(0,...all),hi=Math.max(0,...all);if(hi-lo<.001){hi+=.01;lo-=.01}
  const pad=(hi-lo)*.05;hi+=pad;lo-=pad;
  const W=Math.max(320,el.clientWidth-26),H=400,L=58,R=14,T=10,B=28;
  const X=i=>L+(W-L-R)*i/n,Y=y=>T+(H-T-B)*(hi-y)/(hi-lo);
  const r=(hi-lo)/5,mg=10**Math.floor(Math.log10(r)),step=[1,2,5,10].map(x=>x*mg).find(x=>x>=r);
  let g='';for(let y=Math.ceil(lo/step)*step;y<=hi;y+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${Y(y)}" y2="${Y(y)}" stroke="${Math.abs(y)<1e-9?'#4a5a70':'#222d3b'}"/><text x="${L-6}" y="${Y(y)+4}" text-anchor="end">${(y*100).toFixed(step<.01?1:0)}%</text>`;
  const lab=t=>tf==='AH'?(/(12|15):59$/.test(t)?'close':t.slice(11)):tf==='1D'?(t.endsWith('00:00')?'prev':t.endsWith('23:59')?'close':t.slice(11)):tf==='5Y'||tf==='10Y'?t.slice(0,7):t.slice(5,10);
  for(let k=0,N=W<600?3:6;k<N;k++){const i=Math.round(n*k/(N-1));g+=`<text x="${X(i)}" y="${H-8}" text-anchor="${k===0?'start':k===N-1?'end':'middle'}">${lab(T2[i])}</text>`}
  g+=lines.map(l=>`<polyline fill="none" stroke="${l.c}" stroke-width="${l.w}" points="${l.v.map((v,i)=>v==null?null:X(i).toFixed(1)+','+Y(v).toFixed(1)).filter(Boolean).join(' ')}"/>`).join('');
  const first=trades.map(t=>t.d).sort()[0],period=tf==='YTD'?'year-to-date':PTF.find(x=>x[0]===tf)[1].toLowerCase().replace(/s$/,'');
  const short=mode==='actual'&&has&&!['AH','1D','1W'].includes(tf)&&from>0;
  el.innerHTML=`<svg width="${W}" height="${H}">${g}<line id="pfcross" y1="${T}" y2="${H-B}" stroke="#93a1b3" visibility="hidden"/></svg>
  <div class="legend">${lines.map(l=>`<span><i style="border-color:${l.c}"></i>${esc(l.name)} <b class="${cls(l.v.at(-1))}">${pct(l.v.at(-1))}</b></span>`).join('')}</div>
  ${short?`<p class="mut">Your first purchase was ${esc(first)}, so every line starts there, not at the start of the ${period} period.</p>`:''}
  ${mode==='whatif'?'<p class="mut"><b>What-if view:</b> it assumes you held today\'s shares for the whole period. It is not what you actually earned. Younger stocks join when their price history starts.</p>':''}
  ${tf==='AH'?'<p class="mut">30-minute prices after the regular close, measured from that close. Updated by the evening run.</p>':''}
    ${missing.length?`<p class="dn">Left out, not in the site data: ${esc(missing.join(', '))}. Add to extra_tickers.txt.</p>`:''}
  <p class="mut">Percent change, without dividends. Money you add or take out is not counted as gain or loss. Prices are from the last evening run (${new Date(STK.updated).toLocaleDateString()}). After a stock split, update shares and price in your sheet.</p>`;
  const svg=el.querySelector('svg'),cross=$id('pfcross');
  svg.onmousemove=e=>{const i=Math.max(0,Math.min(n,Math.round((e.offsetX-L)/(W-L-R)*n)));cross.setAttribute('x1',X(i));cross.setAttribute('x2',X(i));cross.setAttribute('visibility','visible');
    tip.innerHTML=`<b>${/(00:00|12:59|15:59)$/.test(T2[i])?day10(T2[i])+' close':T2[i]}</b><br>`+lines.map(l=>`<span style="color:${l.c}">■</span> ${esc(l.name)} ${pct(l.v[i])}`).join('<br>');tip.hidden=false;tip.style.left=Math.min(e.clientX+14,innerWidth-170)+'px';tip.style.top=Math.min(e.clientY+14,innerHeight-tip.offsetHeight-8)+'px'};
  svg.onmouseleave=()=>{tip.hidden=true;cross.setAttribute('visibility','hidden')};
}
const pfRedraw=()=>{const y=scrollY;drawPF();scrollTo(0,y)};
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-pftf],[data-pfmode],[data-pfheat],[data-pfrm]');if(!el)return;const d=el.dataset;
  if(d.pftf)PP.tf=d.pftf;else if(d.pfmode)PP.mode=d.pfmode;else if(d.pfheat)PP.heat=d.pfheat;
  else{PP.cmp=PP.cmp.filter(s=>s!==d.pfrm);store.set('pfcmp',PP.cmp)}
  pfRedraw();
});
document.addEventListener('change',e=>{
  if(e.target.id!=='pfq'||!STK)return;const q=e.target.value.trim().toUpperCase();if(!q)return;
  const hit=STK.by.get(q)||STK.rows.find(r=>(r.n||'').toUpperCase().startsWith(q));
  if(!hit){e.target.value='';e.target.placeholder=q+' is not in the site data';return}
  if(!PP.cmp.includes(hit.s)&&PP.cmp.length<4){PP.cmp.push(hit.s);store.set('pfcmp',PP.cmp)}
  pfRedraw();
});
