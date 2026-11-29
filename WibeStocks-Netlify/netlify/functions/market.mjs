import { XMLParser } from 'fast-xml-parser';
import { allowed,cache,candles,index,json } from '../../lib/feed.mjs';
async function news(store){
 const saved=await store.get('news',{type:'json'});
 if(saved&&Date.now()-saved.checkedAt<300000)return saved;
 const feeds=(process.env.WIBE_RSS_URLS||'').split(',').map(s=>s.trim()).filter(s=>s.startsWith('https://')).slice(0,3);
 const parser=new XMLParser({processEntities:false});
 const replies=await Promise.allSettled(feeds.map(async url=>{
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(3200)});
  if(!response.ok)throw Error('Feed unavailable');
  const reader=response.body.getReader();const chunks=[];let length=0;
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>500000){await reader.cancel();throw Error('Feed too large');}chunks.push(Buffer.from(value));}
  const parsed=parser.parse(Buffer.concat(chunks).toString()).rss?.channel?.item||[];
  return [parsed].flat().slice(0,15).flatMap(item=>typeof item.link==='string'&&/^https?:\/\//.test(item.link)&&typeof item.title==='string'?[{title:item.title.slice(0,220),url:item.link,date:String(item.pubDate||''),source:new URL(url).hostname}]:[]);
 }));
 const healthy=replies.some(r=>r.status==='fulfilled');
 const items=healthy?[...new Map(replies.flatMap(r=>r.status==='fulfilled'?r.value:[]).map(x=>[x.url,x])).values()]:saved?.items||[];
 const result={checkedAt:Date.now(),items,configured:feeds.length,stale:feeds.length>0&&!healthy};
 await store.setJSON('news',result);
 return result;
}
export default async function(req){
 if(req.method!=='GET')return json({error:'Method not allowed'},405);
 if(!allowed(req))return json({error:'Private market access required'},401);
 try{
   const params=new URL(req.url).searchParams, store=cache();
   if(params.get('view')==='news')return json(await news(store));
   const symbol=params.get('symbol');
   if(symbol){
     const r=index.get(symbol);if(!r)return json({error:'Unknown NSE symbol'},404);
     const key='candles/'+symbol,saved=await store.get(key,{type:'json'});
     if(saved&&Date.now()-saved.checkedAt<60000)return json(saved);
     const live=await candles(r);
     const result={...saved,...live,checkedAt:Date.now(),stale:!live};
     await store.setJSON(key,result);
     return json(result);
   }
   return json(await store.get('quotes',{type:'json'})||{values:{},sources:[],message:'Waiting for first collection'});
 }catch{return json({error:'Market service unavailable'},503);}
}
