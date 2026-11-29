import { cache,catalog,index,marketMinute,quotes } from '../../lib/feed.mjs';
export default async function(){
 if(!marketMinute(new Date())||!process.env.WIBE_ACCESS_KEY)return new Response(null,{status:204});
 const priority=(process.env.WIBE_PRIORITY||'RELIANCE,TCS,HDFCBANK,INFY,SBIN,ICICIBANK').split(',').map(s=>index.get(s.trim().toUpperCase())).filter(Boolean);
 const seen=new Set(priority.map(r=>r[0]));
 const rows=[...priority,...catalog.filter(r=>!seen.has(r[0]))].slice(0,Math.max(1,Math.min(catalog.length,Number(process.env.WIBE_MAX_SYMBOLS)||catalog.length)));
 const store=cache();
 const started=Date.now(), previous=await store.get('quotes',{type:'json'});
 const {result,sources}=await quotes(rows);
 const current=await store.get('quotes',{type:'json'});
 if(current?.checkedAt>started)return new Response(null,{status:204});
 const values={...previous?.values,...result};
 await store.setJSON('quotes',{checkedAt:started,values,sources,coverage:rows.length,updated:Object.keys(result).length});
 return new Response(null,{status:204});
}
