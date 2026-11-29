const $=id=>document.getElementById(id);
let catalog=[],snapshot={},bars=[],selected='',position=0,offset=0,controller,epoch=0;
let key=sessionStorage.getItem('wibe-key')||'';
let fav;
try{fav=new Set(JSON.parse(localStorage.getItem('wibe-favorites')||'[]'));}catch{fav=new Set();}
const number=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const time=ts=>new Date(ts).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});
const stale=ts=>!ts||Date.now()-ts>150000;
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
async function api(query='',signal){
 const res=await fetch('/api/market'+query,{headers:{Authorization:'Bearer '+key},signal:signal||AbortSignal.timeout(16000)});
 if(!res.ok)throw Error(res.status===401?'Check your private feed key.':'Market data service unavailable.');
 return res.json();
}
function render(){
 const search=$('search').value.trim().toLowerCase();
 const rows=catalog.filter(([s,n])=>(!$('only').checked||fav.has(s))&&(!search||(s+' '+n).toLowerCase().includes(search)));
 const mode=$('sort').value;
 if(mode!=='symbol')rows.sort(([a],[b])=>{const x=snapshot.values?.[a]?.change,y=snapshot.values?.[b]?.change;return x==null?(y==null?0:1):y==null?-1:mode==='gainers'?y-x:x-y;});
 offset=Math.max(0,Math.min(offset,Math.max(0,Math.ceil(rows.length/20)-1)));
 $('total').textContent=number.format(rows.length)+' symbols';
 $('page').textContent=rows.length?'Page '+(offset+1)+' of '+Math.ceil(rows.length/20):'No results';
 $('prev').disabled=offset===0;$('next').disabled=(offset+1)*20>=rows.length;
 $('stocks').replaceChildren(...rows.slice(offset*20,(offset+1)*20).map(([symbol,name])=>{
 const row=el('tr',''),q=snapshot.values?.[symbol];
 const star=el('button',fav.has(symbol)?'★':'☆');star.className='fav';star.setAttribute('aria-label','Favourite '+symbol);star.setAttribute('aria-pressed',fav.has(symbol));
 star.onclick=()=>{fav.has(symbol)?fav.delete(symbol):fav.add(symbol);localStorage.setItem('wibe-favorites',JSON.stringify([...fav]));render();};
 const pick=el('button','');pick.className='stock';pick.append(el('strong',symbol),el('small',name));pick.onclick=()=>select(symbol,true);
 const first=el('td',''),second=el('td','');first.append(star);second.append(pick);
 const price=el('td',q?'₹'+number.format(q.price):'—');
 if(q){const hint=el('small',stale(q.fetchedAt)?'Last saved':q.source);hint.title=time(q.fetchedAt)+' IST · '+q.source;price.append(hint);}
 const change=el('td',q?.change==null?'—':(q.change>0?'+':'')+q.change.toFixed(2)+'%');
 if(q?.change!=null)change.className=q.change<0?'negative':'positive';
 row.append(first,second,price,change);return row;
 }));
 const sources=['Upstox','FYERS','Angel One'];
 $('sources').replaceChildren(...sources.map((name,i)=>{const line=el('div','');line.className='source';line.append(el('strong',(i+1)+'. '+name),el('span',snapshot.sources?.find(s=>s.name===name)?.status||'Waiting for connection'));return line;}));
}
function draw(){
 const canvas=$('chart'),ctx=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight,d=devicePixelRatio;
 canvas.width=w*d;canvas.height=h*d;ctx.scale(d,d);
 if(!bars.length)return;
 const lo=Math.min(...bars.map(b=>b[3])),hi=Math.max(...bars.map(b=>b[2])),x=(i)=>(i+.5)*(w-48)/bars.length,y=p=>10+(hi-p)/(hi-lo||1)*(h-24);
 ctx.font='11px system-ui';
 for(let i=0;i<5;i++){const p=lo+(hi-lo)*i/4;ctx.strokeStyle='#dce7e2';ctx.beginPath();ctx.moveTo(0,y(p));ctx.lineTo(w-45,y(p));ctx.stroke();ctx.fillStyle='#52635d';ctx.fillText(number.format(p),w-44,y(p)+3);}
 bars.forEach(([,o,h,l,c],i)=>{const bw=Math.max(1,(w-48)/bars.length*.55);ctx.strokeStyle=ctx.fillStyle=c>=o?'#19835e':'#af4949';ctx.beginPath();ctx.moveTo(x(i),y(h));ctx.lineTo(x(i),y(l));ctx.stroke();ctx.fillRect(x(i)-bw/2,Math.min(y(o),y(c)),bw,Math.max(1,Math.abs(y(o)-y(c))));});
}
function inspect(i){
 if(!bars.length)return;
 position=Math.max(0,Math.min(bars.length-1,i));
 const [t,o,h,l,c,v]=bars[position];
 $('ohlc').textContent=time(t)+' IST · O '+o+' · H '+h+' · L '+l+' · C '+c+' · Vol '+number.format(v);
}
async function select(symbol,scroll=false){
 const changed=selected!==symbol;selected=symbol;controller?.abort();
 const active=new AbortController();controller=active;
 if(changed){bars=[];$('ohlc').textContent='';draw();}
 $('symbol').textContent=symbol;
 if(scroll)$('detail').scrollIntoView({block:'nearest'});
 if(!key){$('summary').textContent='Connect the private feed to load candles.';return;}
 const timer=setTimeout(()=>active.abort(),16000);
 try{
 const d=await api('?symbol='+encodeURIComponent(symbol),active.signal);
 if(controller!==active)return;
 bars=d.rows||[];
 $('summary').textContent=bars.length?(d.source+' · '+(d.stale?'Last saved candles':'Latest completed candles')):'No completed candles available.';
 draw();inspect(bars.length-1);
 }catch(e){if(controller===active)$('summary').textContent=bars.length?'Last saved candles':(e.name==='AbortError'?'Candle request timed out.':e.message);}
 finally{clearTimeout(timer);}
}
let nextNews=0;
async function refresh(){
 const version=epoch;
 if(!key){$('status').textContent='Catalogue available · live feed disconnected';render();return;}
 try{
 const data=await api();
 if(version!==epoch)return;
 snapshot=data;
 $('status').textContent=data.checkedAt?'Last collection '+time(data.checkedAt)+' IST · '+(data.updated||0)+' of '+(data.coverage||0)+' updated':data.message||'Waiting for collection';
 render();
 if(selected)void select(selected);
 if(Date.now()>=nextNews){
 nextNews=Date.now()+300000;
 const {items,configured,stale}=await api('?view=news');
 if(version!==epoch)return;
 $('news').replaceChildren(...(items.length?items.slice(0,8).map(item=>{const p=el('p',''),a=el('a',item.title);a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';p.append(a,el('small',' · '+item.source));return p;}):[el('p',configured?'No headlines available.':'No approved RSS feeds configured.')]));
 if(stale)$('news').prepend(el('p','Feed unavailable · showing previously saved headlines'));
 }
 }catch(e){if(version===epoch)$('status').textContent=e.message;}
}
$('access').onsubmit=e=>{e.preventDefault();key=$('key').value.trim();$('key').value='';sessionStorage.setItem('wibe-key',key);epoch++;nextNews=0;void refresh();};
$('disconnect').onclick=()=>{key='';epoch++;sessionStorage.removeItem('wibe-key');controller?.abort();controller=null;snapshot={};bars=[];$('ohlc').textContent='';$('summary').textContent='Connect the private feed to load candles.';$('news').textContent='Private feed disconnected.';draw();void refresh();};
for(const id of ['search','only','sort'])$(id).addEventListener(id==='search'?'input':'change',()=>{offset=0;render();});
$('prev').onclick=()=>{offset--;render();};$('next').onclick=()=>{offset++;render();};
$('chart').onclick=e=>inspect(Math.floor(e.offsetX/($('chart').clientWidth-48)*bars.length));
$('chart').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();inspect(position+(e.key==='ArrowRight'?1:-1));}};
addEventListener('resize',draw);
fetch('/catalog.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(rows=>{catalog=rows;render();void refresh();}).catch(()=>$('status').textContent='Stock catalogue unavailable.');
setInterval(()=>{if(!document.hidden)void refresh();},60000);
