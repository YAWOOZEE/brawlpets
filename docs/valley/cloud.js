// Firebase drops empty arrays and converts sparse numeric keys. Store the
// game as a bounded JSON string so plots and vacant slots round-trip exactly.
const ValleyCloud = (() => {
 const endpoint=tag=>BP.dbUrl()+'/valley/'+BP.syncKey(tag);
 const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const amount=n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER;
 function validate(t){
  if(!t||typeof t.name!=='string'||t.name.length>22||!int(t.count,1,helpers.length)||
     !int(t.start,1,Date.now()+DAY)||!int(t.time,t.start,Date.now()+DAY)||
     ![t.safe,t.earned,t.prepaid??0,t.lastWin??0].every(amount)||
     !Array.isArray(t.stock)||t.stock.length!==4||!t.stock.every(amount)||
     ![t.orders,t.gold,t.medals,t.received].every(a=>Array.isArray(a)&&a.every(Number.isSafeInteger))||
     !Array.isArray(t.residents)||t.residents.length>helpers.length||
     !t.residents.every(x=>x===null||typeof x?.uid==='string'&&typeof x.id==='string')||
     !t.tiles||Array.isArray(t.tiles)||!Object.entries(t.tiles).every(([k,b])=>
       String(+k)===k&&int(+k,0,48)&&int(b?.id,0,catalog.length-1)&&
       int(b.level,1,b.id===0?8:5)&&int(b.worker,-1,t.count-1))||
     buildings(t).filter(b=>b.id===0).length!==1)throw Error('Invalid town');
  // Never forward arbitrary remote fields or paths to the Paw Coin ledger.
  if(t.pending){
   const {id,entry}=t.pending;
   const {fee,t:stamp,end}=entry;
   if(typeof id!=='string'||!/^b[0-9]{13,24}-6$/.test(id)||typeof stamp!=='string'||
      new Date(stamp).toISOString()!==stamp||!int(fee,0,1000)||!int(end.coins,0,2000)||
      (fee>0)===(end.coins>0))throw Error('Invalid payment');
   t.pending={id,entry:{map:'Pet Valley',mode:'valley',fee,t:stamp,end:{won:true,waves:0,coins:end.coins,t:stamp}}};
  }
  return t;
 }
 async function read(tag){
  const r=await fetch(endpoint(tag)+'/saves/'+ValleyAccess.reader+'.json',{cache:'no-store'});
  if(!r.ok)throw Error('Town read failed '+r.status);
  const record=await r.json();
  if(!record)return null;
  if(!int(record.revision,1,999999999))throw Error('Invalid revision');
  return {...record,town:validate(JSON.parse(record.body))};
 }
 async function write(town,previous){
  const revision=previous+1;
  const body=JSON.stringify(validate(town));
  const record={revision,body};
  try{
   // One atomic PATCH. The private proof changes on every revision, even
   // for partial updates. Visitors can read the save but never the proof.
   const {token,reader}=ValleyAccess;
   const nonce=crypto.randomUUID().replaceAll('-','');
   const update={
    proof:{token,nonce,seal:token+nonce,revision},
    ['saves/'+reader]:record,
    ['history/'+nonce]:record
   };
   const r=await fetch(endpoint(BP.ME)+'.json',{
    method:'PATCH',body:JSON.stringify(update),keepalive:body.length<12000
   });
   if(r.ok)return revision;
  }catch{/* The server may have committed before the connection dropped. */}
  const latest=await read(BP.ME);
  if(latest?.revision===revision&&latest.body===body)return revision;
  if(latest?.revision>previous)throw Error('conflict');
  throw Error('Town write failed');
 }
 return {read,write};
})();
