'use strict';
const get = id => document.getElementById(id);
const featured = ['RELIANCE','TCS','INFY','HDFCBANK','SBIN','ICICIBANK','ETERNAL','TMPV'];
const aliases = {RELIANCE:'ril jio',TCS:'tata consultancy',INFY:'infosys',HDFCBANK:'hdfc bank',SBIN:'sbi state bank',ICICIBANK:'icici bank',ETERNAL:'zomato blinkit',TMPV:'tata motors passenger vehicles tatamotors',TMCV:'tata motors commercial vehicles'};
const simplify = text => text.toUpperCase().replace(/[^A-Z0-9]/g,'');
const make = (tag,text='',className='') => {
  const node=document.createElement(tag);
  node.textContent=text;
  node.className=className;
  return node;
};
const pageSize=24;
const formatCount=new Intl.NumberFormat('en-IN');
let catalog=[], selected, page=0, filterSaved=false;
let saved=new Set();
try{
  const previous=JSON.parse(localStorage.getItem('wibe-favorites')||'[]');
  if(Array.isArray(previous))saved=new Set(previous);
}catch{}
function button(label,handler,pressed,className=''){
  const node=make('button',label,className);
  node.type='button';
  if(pressed!==undefined)node.setAttribute('aria-pressed',String(pressed));
  node.onclick=handler;
  return node;
}
function updateSave(){
  const node=get('chart-save'), isSaved=!!selected&&saved.has(selected[0]);
  node.disabled=!selected;
  node.textContent=isSaved?'★ Saved':'☆ Save';
  node.setAttribute('aria-pressed',String(isSaved));
}
function save(symbol){
  if(saved.has(symbol))saved.delete(symbol);
  else saved.add(symbol);
  try{localStorage.setItem('wibe-favorites', JSON.stringify([...saved]));}catch{}
  renderList();
  updateSave();
}
function show(entry){
  selected=entry;
  renderList();
  renderFeatured();
  updateSave();
  renderChart();
}
function renderFeatured(){
  get('popular').replaceChildren(...featured.flatMap(symbol=>{
    const row=catalog.find(stock=>stock[0]===symbol);
    if(!row)return [];
    const shortcut=button('',()=>show(row),selected?.[0]===symbol,'quick-stock');
    shortcut.append(make('strong',symbol),make('small',symbol==='ETERNAL'?'Eternal · Zomato':row[1]));
    return [shortcut];
  }));
}
function renderList(){
  const query=simplify(get('search').value);
  const matches=catalog.filter(([symbol,name])=>
    (!filterSaved||saved.has(symbol))&&(!query||[symbol,name,aliases[symbol]||''].some(value=>simplify(value).includes(query)))
  );
  if(query){
    const rank=symbol=>simplify(symbol)===query?0:simplify(symbol).startsWith(query)?1:2;
    matches.sort(([a],[b])=>rank(a)-rank(b));
  }
  const total=Math.ceil(matches.length/pageSize);
  page=Math.max(0,Math.min(page,total-1));
  get('all').setAttribute('aria-pressed',String(!filterSaved));
  get('saved').setAttribute('aria-pressed',String(filterSaved));
  get('saved-count').textContent=formatCount.format(saved.size);
  get('status').textContent=formatCount.format(matches.length)+' NSE stocks';
  get('page').textContent=total?'Page '+(page+1)+' of '+total:'';
  get('prev').disabled=page===0;
  get('next').disabled=page+1>=total;
  const rows=matches.slice(page*pageSize,(page+1)*pageSize).map(entry=>{
    const [symbol,name]=entry, row=make('li','','company-row');
    const select=button('',()=>show(entry),selected?.[0]===symbol,'company');
    const label=make('span');
    label.append(make('strong',symbol),make('small',name));
    select.append(make('span',symbol.slice(0,2),'ticker-tile'),label);
    const star=button(saved.has(symbol)?'★':'☆',()=>save(symbol),saved.has(symbol),'watch-star');
    star.setAttribute('aria-label',(saved.has(symbol)?'Remove ':'Save ')+symbol);
    row.append(select,star);
    return row;
  });
  get('stocks').replaceChildren(...(rows.length?rows:[make('li',filterSaved&&!query?'Star a stock to add it here.':'No matching stocks.','market-empty')]));
}
function mountWidget(target,type,settings,onError){
  const widget=make('div','','tradingview-widget-container');
  const host=make('div','','tradingview-widget-container__widget');
  const script=document.createElement('script');
  script.src='https://s3.tradingview.com/external-embedding/embed-widget-'+type+'.js';
  script.async=true;
  script.textContent=JSON.stringify(settings);
  script.onerror=()=>{if(widget.isConnected)onError();};
  widget.append(host,script);
  target.append(widget);
}
function renderChart(refreshQuote=true){
  if(!selected)return;
  const [symbol,name,bse]=selected;
  const target=get('chart');
  get('company').textContent=name;
  get('exchange').textContent='NSE · '+symbol;
  get('nse-link').href='https://www.nseindia.com/get-quotes/equity?symbol='+encodeURIComponent(symbol);
  target.replaceChildren();
  const quote=get('quote');
  if(refreshQuote)quote.replaceChildren();
  quote.hidden=!bse;
  if(!bse){
    get('quote-status').textContent='NSE listing';
    get('coverage').textContent='Use NSE quote for the exchange’s data.';
    target.append(make('p','No BSE match for this stock.','market-empty'));
    return;
  }
  get('quote-status').textContent='BSE:'+bse+' · Last available close';
  get('coverage').textContent='TradingView · BSE end-of-day data. NSE prices can differ.';
  const ticker='BSE:'+bse;
  if(refreshQuote)mountWidget(quote,'symbol-info',{symbol:ticker,width:'100%',locale:'en',colorTheme:'light',isTransparent:true},()=>{quote.hidden=true;});
  mountWidget(target,'advanced-chart',{autosize:true,symbol:ticker,interval:get('interval').value,timezone:'Asia/Kolkata',theme:'light',style:get('view').value,locale:'en',allow_symbol_change:false,hide_side_toolbar:true,hide_legend:false,hide_volume:false,withdateranges:true,range:'6M'},()=>{
    target.replaceChildren(make('p','Chart provider could not load. Use NSE quote to view the stock.','market-empty'));
  });
}
get('search').oninput=()=>{page=0;renderList();};
get('all').onclick=()=>{filterSaved=false;page=0;renderList();};
get('saved').onclick=()=>{filterSaved=true;page=0;renderList();};
function paginate(delta){
  page+=delta;
  renderList();
  get('stocks').scrollTop=0;
}
get('prev').onclick=()=>paginate(-1);
get('next').onclick=()=>paginate(1);
get('chart-save').onclick=()=>{if(selected)save(selected[0]);};
get('interval').onchange=()=>renderChart(false);
get('view').onchange=()=>renderChart(false);
updateSave();
fetch('/catalog.json').then(response=>{
  if(!response.ok)throw Error('Catalogue unavailable');
  return response.json();
}).then(rows=>{
  const order=new Map(featured.map((symbol,index)=>[symbol,index]));
  catalog=rows.sort(([a],[b])=>(order.get(a)??Infinity)===(order.get(b)??Infinity)?a.localeCompare(b):(order.get(a)??Infinity)-(order.get(b)??Infinity));
  if(catalog.length)show(catalog[0]);
  else renderList();
}).catch(()=>{
  get('status').textContent='Catalogue unavailable. Refresh to retry.';
  get('quote-status').textContent='Catalogue unavailable';
});
