import { timingSafeEqual } from 'node:crypto';
import catalog from './catalog.json' with { type: 'json' };
import { getStore } from '@netlify/blobs';
const index=new Map(catalog.map(r=>[r[0],r]));
export { catalog,index };
export const cache=()=>getStore({name:'market-data',consistency:'strong'});
export const allowed=req=>{
  const key=process.env.WIBE_ACCESS_KEY;
  if(!key||key.length<24)return false;
  const got=Buffer.from(req.headers.get('authorization')||'');
  const want=Buffer.from('Bearer '+key);
  return got.length===want.length&&timingSafeEqual(got,want);
};
export const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store'}});
async function request(url,headers,body){
  const res=await fetch(url,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(3200)});
  if(!res.ok)throw Error('Provider HTTP '+res.status);
  const data=await res.json();
  if(data.status===false||data.s==='error'||data.status==='error')throw Error('Provider declined request');
  return data;
}
const auth=token=>({Authorization:'Bearer '+token,Accept:'application/json'});
const angel=()=>({...auth(process.env.ANGEL_JWT),'Content-Type':'application/json','X-PrivateKey':process.env.ANGEL_API_KEY,'X-UserType':'USER','X-SourceID':'WEB','X-ClientLocalIP':process.env.ANGEL_LOCAL_IP||'127.0.0.1','X-ClientPublicIP':process.env.ANGEL_PUBLIC_IP||'127.0.0.1','X-MACAddress':process.env.ANGEL_MAC||'00:00:00:00:00:00'});
const smart='https://apiconnect.angelone.in/rest/secure/angelbroking/';
const fyers='https://api-t1.fyers.in/data/';
const fyAuth=()=>({Authorization:process.env.FYERS_AUTH});
function quote(price,change,source){
  if(price==null||!Number.isFinite(+price)||+price<=0)return;
  return {price:+price,change:change!=null&&Number.isFinite(+change)?+change:null,source,fetchedAt:Date.now()};
}
const providers=[
 {name:'Upstox',enabled:()=>!!process.env.UPSTOX_TOKEN,size:200,async quotes(rows){
   const args=new URLSearchParams({instrument_key:rows.map(r=>r[2]).join(',')});
   const data=await request('https://api.upstox.com/v2/market-quote/quotes?'+args,auth(process.env.UPSTOX_TOKEN));
   const byId=new Map(Object.values(data.data||{}).map(x=>[x.instrument_token,x]));
   return rows.map(r=>{const x=byId.get(r[2]);const close=x?.ohlc?.close;return [r[0],quote(x?.last_price,close?100*(x.last_price-close)/close:null,'Upstox')];});
 },async candles(r){
   const data=await request('https://api.upstox.com/v3/historical-candle/intraday/'+encodeURIComponent(r[2])+'/minutes/5',auth(process.env.UPSTOX_TOKEN));
   if(data.data?.candles?.length)return data.data.candles;
   const day=offset=>new Date(Date.now()+19800000-offset*86400000).toISOString().slice(0,10);
   const backup=await request('https://api.upstox.com/v3/historical-candle/'+encodeURIComponent(r[2])+'/minutes/5/'+day(0)+'/'+day(7),auth(process.env.UPSTOX_TOKEN));
   return backup.data?.candles||[];
 }},
 {name:'FYERS',enabled:()=>!!process.env.FYERS_AUTH,size:40,async quotes(rows){
   const args=new URLSearchParams({symbols:rows.map(r=>'NSE:'+r[0]+'-EQ').join(',')});
   const data=await request(fyers+'quotes?'+args,fyAuth());
   const quotes=new Map((data.d||[]).map(x=>[x.n,x.v]));
   return rows.map(r=>{const x=quotes.get('NSE:'+r[0]+'-EQ');return [r[0],quote(x?.lp,x?.chp,'FYERS')];});
 },async candles(r){
   const now=Math.floor(Date.now()/1000);
   const args=new URLSearchParams({symbol:'NSE:'+r[0]+'-EQ',resolution:'5',date_format:'0',range_from:String(now-7*86400),range_to:String(now),cont_flag:'1'});
   return (await request(fyers+'history?'+args,fyAuth())).candles||[];
 }},
 {name:'Angel One',enabled:()=>!!(process.env.ANGEL_JWT&&process.env.ANGEL_API_KEY),size:40,async quotes(rows){
   const data=await request(smart+'market/v1/quote/',angel(),{mode:'FULL',exchangeTokens:{NSE:rows.map(r=>r[3])}});
   const quotes=new Map((data.data?.fetched||[]).map(x=>[String(x.symbolToken),x]));
   return rows.map(r=>{const x=quotes.get(r[3]);return [r[0],quote(x?.ltp,x?.percentChange,'Angel One')];});
 },async candles(r){
   const date=new Date(Date.now()+19800000).toISOString().slice(0,10);
   const data=await request(smart+'historical/v1/getCandleData',angel(),{exchange:'NSE',symboltoken:r[3],interval:'FIVE_MINUTE',fromdate:date+' 09:15',todate:date+' 15:30'});
   return data.data||[];
 }}
];
export function normalize(rows,now=Date.now()){
 const bars=new Map();
 for(const [start,o,h,l,c,v] of rows){
   const ts=typeof start==='number'?start*1000:Date.parse(start);
   if(Number.isFinite(ts)&&ts+300000<=now&&[o,h,l,c,v].every(x=>typeof x==='number'&&Number.isFinite(x))&&l>0&&l<=Math.min(o,c)&&h>=Math.max(o,c)&&v>=0)bars.set(ts,[ts,o,h,l,c,v]);
 }
 return [...bars.values()].sort((a,b)=>a[0]-b[0]).slice(-100);
}
export async function candles(r){
 for(const p of providers)if(p.enabled()){
   try{const rows=normalize(await p.candles(r));if(rows.length)return {rows,source:p.name,fetchedAt:Date.now()};}catch{}
 }
 return null;
}
export async function quotes(rows,chain=providers){
 const result={},sources=[];
 for(const [i,p] of chain.entries()){
   if(!p.enabled()){sources.push({name:p.name,status:'Not configured'});continue;}
   let pending=rows.filter(r=>!result[r[0]]);
   if(!pending.length){sources.push({name:p.name,status:'Standby'});continue;}
   if(i>0)pending=pending.slice(0,p.size*2);
   const batches=Array.from({length:Math.ceil(pending.length/p.size)},(_,n)=>pending.slice(n*p.size,(n+1)*p.size));
   const replies=await Promise.allSettled(batches.map(batch=>p.quotes(batch)));
   let count=0;
   for(const reply of replies)if(reply.status==='fulfilled')for(const [symbol,q] of reply.value)if(q){result[symbol]=q;count++;}
   sources.push({name:p.name,status:count===pending.length?'Available':count?'Partial':'Unavailable',count});
 }
 return {result,sources};
}
export function marketMinute(date){
 const ist=new Date(date.getTime()+19800000);
 const minute=ist.getUTCHours()*60+ist.getUTCMinutes();
 return ist.getUTCDay()>=1&&ist.getUTCDay()<=5&&minute>=555&&minute<=930&&!String(process.env.NSE_HOLIDAYS||'').split(',').map(x=>x.trim()).includes(ist.toISOString().slice(0,10));
}
