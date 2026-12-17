const $=q=>document.querySelector(q);
const key='bp_valley_v1_'+BP.syncKey(BP.ME);
let revision=0,partnerVisit=false;
let town,saveOK=true;
const rankedStatus='';
try{town=JSON.parse(localStorage.getItem(key))}catch{saveOK=false}
let s=town,page='Town',selected=null,placing=null,moving=null,timer;
const wins=BP.rankedWins().filter(Number.isFinite).sort((a,b)=>a-b);
const names=helpers.slice();
let pets=[];
const petLabel=x=>esc([x.pet.finish,BP.petName(x.pet),x.pet.size].filter(Boolean).join(' '));
function populate(){
 pets=BP.myPets();
 const byUid=new Map(pets.map(x=>[x.uid,x]));
 // Keep each occupied slot stable when new eggs hatch. Helpers cover empty slots.
 const slots=helpers.map((_,i)=>byUid.get(town.residents?.[i]?.uid));
 const available=pets.filter(x=>!slots.includes(x));
 town.residents=slots.map((x,i)=>{
  x ||= available.shift();
  names[i]=x?petLabel(x):helpers[i];
  return x?{uid:x.uid,id:x.pet.id}:null;
 });
}
async function commitTown(){
 $('#sync').textContent='Saving…';
 revision=await ValleyCloud.write(town,revision);
 $('#sync').textContent='Saved to cloud · '+BP.player(BP.ME).name;
}
function syncError(err){
 block(err.message==='conflict'?'Another device saved a newer town. Reload to see it. Your last change was not applied.':'Could not confirm the save. Check your connection and reload to recover the latest town.');
}
async function visitPartner(){
 const remote=await ValleyCloud.read(BP.PARTNER);
 if(!remote)return toast(BP.player(BP.PARTNER).name+' hasn’t connected a town yet.');
 s=remote.town;
 advance(s,Date.now());
 partnerVisit=true;
 reset();
}
let busy=false;
function block(message){
 document.querySelector('dialog').close();
 $('main').hidden=true;
 $('#sync').hidden=true;
 $('#status').hidden=false;
 $('#status').textContent=message;
}
function balance(){return Math.max(0,Math.floor(BP.coins()))}
// Save the exact transaction before sending. A retry after a lost response
// verifies the immutable record instead of issuing another payout.
async function settle(){
 const {id,entry}=town.pending;
 const url=BP.dbUrl()+'/siege/'+BP.syncKey(BP.ME)+'/'+id+'.json';
 try{
  const r=await fetch(url,{method:'PUT',body:JSON.stringify(entry)});
  if(!r.ok)throw Error('Checking transaction');
 }catch{
  const r=await fetch(url,{cache:'no-store'});
  const saved=r.ok&&await r.json();
  if(!saved||saved.mode!=='valley'||saved.t!==entry.t||saved.fee!==entry.fee||saved.end?.coins!==entry.end.coins)throw Error('Pending transaction');
 }
 delete town.pending;
 await BP.sync();
 if(!BP.walletReady())throw Error('Wallet unavailable');
 town.stock[3]=balance();
 await commitTown();
}
function toast(msg){
 clearTimeout(timer);$('#toast').textContent=msg;$('#toast').hidden=false;
 timer=setTimeout(()=>$('#toast').hidden=true,3300);
}
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const btn=(text,act,css='',disabled=false)=>`<button class="${css}" data-act="${act}" ${disabled?'disabled':''}>${text}</button>`;
const row=(a,b)=>`<div class="row">${a}${b}</div>`;
const tag=t=>`<span class="tag">${t}</span>`;
const card=(body,css='')=>`<div class="card ${css}">${body}</div>`;
const desc=t=>`<p>${t}</p>`;
const heading=t=>`<h2>${t}</h2>`;
const label=t=>`<label>${t}</label>`;
const costText=c=>c.map((v,i)=>v?v+' '+goods[i].toLowerCase():'').filter(Boolean).join(' · ')||'Free';
const preview=b=>`<svg viewBox="-60 -118 120 150">${art(b)}</svg>`;
const face=i=>`<svg viewBox="-21 -37 42 45">${pet(i)}</svg>`;
const item=(img,name,detail,action='')=>`<div class="item">${img}<div><b>${name}</b><br><small>${detail}</small></div>${action}</div>`;
const icons=[
 '<g transform="rotate(-35)">'+rect(-12,-8,24,16,'#a56131',4)+rect(-8,-5,17,3,'#da9152',1)+oval(-9,0,5,'#f3c17a',8)+oval(-9,0,2,'#c78641',4)+'</g>',
 path('M-13 5L-8 -8L2 -12L12 -4L14 6L3 11L-8 10Z','#8394a6')+path('M-13 5L-8 -8L2 -12L7 -5L-3 1Z','#bdcbd5')+path('M-3 1L7 -5L12 -4L14 6L3 11Z','#64788d'),
 oval(-4,2,8,'#f45943',10)+oval(4,2,8,'#e83d32',10)+oval(6,-10,6,'#53a345',3)+oval(-6,-2,2,'#ffb59d'),
 oval(0,1,13,'#e18a12')+oval(0,-1,12,'#ffca38')+oval(0,2,5,'#c27815',4)+[-6,0,6].map(x=>oval(x,x?-3:-6,2,'#c27815')).join('')
];
const icon=i=>`<svg width="30" height="30" viewBox="-16 -16 32 32">${icons[i]}</svg>`;
const tools={
 Town:'M3 10L12 3L21 10V21H15V14H9V21H3Z',
 Build:'M4 21L14 11M8 5L12 2L21 11L17 15ZM4 21L2 19L12 9',
 Pets:'M6 18Q6 14 12 12Q18 14 18 18Q18 22 12 20Q6 22 6 18M4 9a1.5 2 0 1 0 .1 0M10 4a1.5 2 0 1 0 .1 0M16 4a1.5 2 0 1 0 .1 0M21 9a1.5 2 0 1 0 .1 0',
 Tasks:'M8 5H4V22H20V5H16M8 3H16V7H8ZM8 14L11 17L16 11',
 Visit:'M2 5L9 2L15 5L22 2V19L15 22L9 19L2 22ZM9 2V19M15 5V22'
};
function draw(){
 const visit=s!==town,edit=placing!==null;
 $('#wallet').innerHTML=s.stock.map((v,i)=>`<div class="chip" title="${goods[i]}" aria-label="${goods[i]} ${Math.floor(v)}">${icon(i)}${Math.floor(v)}</div>`).join('');
 $('#title').innerHTML=btn('<b>Lv '+level(s,0)+'</b>'+esc(s.name)+(visit?'':' ✎'),visit?'home':'rename');
 $('nav').innerHTML=visit?btn('Return to my town','home','primary'):Object.entries(tools).map(([name,d])=>btn(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>${name}`,name,page===name?'active':'')).join('');
 $('#hint').hidden=!edit;
 $('#hint').innerHTML=edit?'Place '+catalog[placing][0]+' on a highlighted tile '+btn('Cancel','Town','compact'):'';
 const order=Array.from({length:49},(_,k)=>k).sort((a,b)=>point(a)[1]-point(b)[1]);
 let land=island(),objects='',pets='';
 const free=Array.from({length:s.count},(_,i)=>i).filter(i=>!buildings(s).some(b=>b.worker===i));
 const streets=order.filter(k=>s.tiles[k]?.id===15).reverse().concat(order.filter(k=>!s.tiles[k]));
 order.forEach(k=>{
  const [x,y]=point(k),b=s.tiles[k],ground=b?.id===15;
  const focus=selected===k||moving===k;
  const hit=`<path class="hit" d="${tile}" fill="${focus?'#fff4a8':edit&&!b?'#fbffb7aa':'transparent'}" stroke="${focus?'#fff':edit&&!b?'#fff9':'none'}" stroke-width="3"/>`;
  let decor='';
  if(!b&&!edit){
   if([0,1,5,6,7,13,14,20,28,34,35,41,42,43,47,48].includes(k))decor=group(-10,3,pine(),.78+k%4*.12)+group(15,9,pine(),.55);
   else if(k%3===0)decor=flower(-7,2,'white')+flower(3,5,'#ffcb43')+flower(8,-2,'white');
  }
  const open=`<g data-tile="${k}" role="button" tabindex="0" aria-label="${b?catalog[b.id][0]:'Plot'} ${k+1}">`;
  land+=group(x,y,(ground?art(b):'')+open+hit+'</g>');
  if(b&&!ground)objects+=group(x,y,open.replace('tabindex="0"','tabindex="-1"')+art(b)+'</g>');
  else objects+=group(x,y,'<g pointer-events="none">'+decor+'</g>');
  const idleIndex=streets.indexOf(k);
  const worker=b&&b.worker>=0?b.worker:free[idleIndex];
  if(worker!==undefined&&!edit){
   const other=buildings(s).find(v=>v.worker===worker);
   const chat=!other&&idleIndex%2===0&&free[idleIndex+1]!==undefined?
    '<g class="chat">'+oval(0,-45,11,'white',9)+path('M-3 -38L2 -33L3 -39','white')+path('M0 -40L-5 -45Q-6 -51 0 -48Q6 -51 5 -45Z','#ef6882')+'</g>':'';
   pets+=group(x+(other?29:0),y+(other?12:0),`<g pointer-events="none" class="walk" style="animation-delay:-${worker*1.7}s">${pet(worker)+chat}</g>`,1.16);
  }
 });
 $('#world').innerHTML=land+objects+pets;
 $('#panel').innerHTML=panel();
}
function panel(){
 if(s!==town)return heading(esc(s.name))+desc(partnerVisit?'Visiting '+esc(BP.player(BP.PARTNER).name)+' · Read only':'Visiting a shared snapshot.')+(partnerVisit?btn('Refresh town','partner','wide'):'')+summary()+btn('Return home','home','wide primary');
 if(placing!==null)return heading(moving!==null?'Move building':'Choose a plot')+'<div class="hero">'+preview(building(placing))+'</div>'+desc('Tap any open tile. Wild trees grow back when you move away.')+btn('Cancel','Town','wide');
 if(selected!==null)return details(s.tiles[selected]);
 if(page==='Build')return heading('Build')+desc('Choose an item, then tap a plot. Move buildings for free.')+
 [15,16,17,18,1,5,6,7,9,10,11,12,13,14,2,3,4,8].map(id=>{
  const [name,min]=catalog[id],cost=price(s,id);
  if(id!==1&&level(s,id)&&id<15)return '';
  return item(preview(building(id)),name,(min>level(s,0)?'Hall Lv '+min:costText(cost))+(id<15?'<br>'+catalog[id][2]:''),btn(min>level(s,0)?'Locked':'Place','place-'+id,'',!canBuild(s,id)||!affordable(s,cost)));
 }).join('');
 if(page==='Pets')return row(heading('Residents'),tag(s.count+' / '+beds(s)))+desc('Your hatched Brawl Pets move in first. Helpers fill spare beds until more pets hatch.')+
 btn(s.count>=beds(s)?'Add or upgrade a house':'Move in · 20 food','adopt','wide primary',s.count>=beds(s)||s.stock[2]<20||s.count>=names.length)+
 btn('Golden crown · 900 coins','egg','wide',s.stock[3]<900||s.gold.length>=s.count)+desc('Hatch a golden crown for a random resident. Crowned workers make 20% more.')+
 repeat(s.count,i=>{const b=buildings(s).find(b=>b.worker===i);return item(face(i),names[i],b?catalog[b.id][0]:'Exploring town',(pets.length?btn('Swap','swap-'+i):'')+btn('Job','job-'+i))});
 if(page==='Tasks')return tasks();
 if(page==='Visit')return heading('Visit friends')+
 btn('Visit '+esc(BP.player(BP.PARTNER).name)+'’s town','partner','wide primary')+
 desc('See their latest cloud save, even when they’re offline.')+label('Invitations')+desc('Share a snapshot of your valley. Friends can visit without changing their town.')+btn('Share my town','share','wide')+
 card('<h3>Open an invitation</h3><input id="invite" placeholder="Paste a visit code or link" aria-label="Visit code or link">'+btn('Visit town','invite','wide'))+
 card('<h3>Send supplies</h3>'+desc('Attach 10 supplies to an invitation. This spends them immediately. Each save can redeem a gift once. Send it to one friend.')+repeat(3,i=>btn('Send 10 '+goods[i],'gift-'+i,'wide',s.stock[i]<10)))+
 desc('Invitations show the town as it was when shared. Your town saves to the cloud.')+
 label('This browser')+desc('Disconnect on shared devices. You’ll need your private setup link to reconnect.')+btn('Disconnect this town','disconnect','wide');
 return row(heading('Town overview'),tag('Day '+(1+Math.floor((s.time-s.start)/DAY))))+
 (!saveOK?desc('Storage unavailable. This session will not persist.'):'')+
 card(label('Business income')+row('<strong class="large">'+Math.floor(s.safe)+' <small>Paw Coins</small></strong>',icon(3))+desc(Number(rates(s)[3].toFixed(1))+' of '+caps[level(s,0)]+' coins/day · 72h offline')+(s.safe<1&&!s.served&&level(s,8)?btn('Open café','cafe','wide primary'):btn('Collect earnings','collect','wide primary',s.safe<1)),'earn')+
 summary()+label('Daily requests')+requests()+btn('View all tasks','Tasks','wide');
}
function summary(){
 const r=rates(s);
 return card(row('<h3>Production</h3>',tag(storage(s)+' capacity'))+repeat(3,i=>row('<span class="row">'+icon(i)+goods[i]+'</span>','<b>+'+Number(r[i].toFixed(1))+' / day</b>'))+
 (festival(s)?desc('Weekend festival · +25% supplies'):''));
}
function requests(){
 return orders(s).map(({i,qty,pet},k)=>item(face(pet),names[pet],qty+' '+goods[i]+' → 5 coins',btn(s.orders.includes(k)?'Done':'Deliver','order-'+k,'',s.orders.includes(k)||s.stock[i]<qty))).join('');
}
const milestones=[['New neighbors',()=>s.count>=8],['Main Street',()=>buildings(s).filter(business).length>=3],['Local favorite',()=>s.earned>=100],['Capital city',()=>level(s,0)===8]];
function tasks(){
 const ready=wins.filter(t=>t>(s.lastWin||s.start));
 return heading('Town tasks')+desc('Requests refresh at midnight UTC. Earn up to 10 Paw Coins a day.')+requests()+
 card('<h3>Ranked delivery</h3>'+desc(rankedStatus||'Each new ranked win tracked by this site after founding earns 3 of each supply. Make room in storage before claiming.')+btn('Claim '+ready.length+' wins','wins','wide',!ready.length||s.stock.slice(0,3).some(v=>storage(s)-v<3)))+
 label('Achievements')+milestones.map(([name,test],i)=>item('★',name,'10 Paw Coins',btn(s.medals.includes(i)?'Claimed':'Claim','medal-'+i,'',s.medals.includes(i)||!test()))).join('');
}
function details(b){
 const {id,level:n,worker}=b,max=id===0?8:5,cost=price(s,id,n+1);
 const remaining=id===0?Math.ceil(days[n+1]-(s.time-s.start)/DAY):0;
 let info=catalog[id][2];
 if(id===0){
  info+=' Demand is '+caps[n]+' coins per day.';
  if(n<8)info+=' Next level brings '+caps[n+1]+' and unlocks '+catalog.filter(c=>c[1]===n+1).map(c=>c[0]).join(' and ')+'.';
 }
 if(business(b))info+=' Capacity is '+Number(capacity(b,s).toFixed(1))+' coins/day, shared across town demand.'+(n<5?' Each upgrade adds '+business(b)/2+' base capacity.':'');
 if(id>=2&&id<=4)info+=' Producing '+Number(rates(s)[id-2].toFixed(1))+' per day.';
 return row(heading(catalog[id][0]),btn('×','Town','compact'))+'<div class="hero">'+preview(b)+'</div>'+desc(info)+
 (job(b)?row(worker<0?'No worker':item(face(worker),names[worker],'On duty'),btn('Staff','staff','compact')):'')+
 (business(b)&&worker>=0?btn(s.served?'Rush served today':'Serve a rush · 2 food','rush','wide',s.served||s.stock[2]<2):'')+
 (id<15?card(row('<b>Level '+n+' / '+max+'</b>',tag(n===max?'Max':'Upgrade'))+(n<max?desc(costText(cost))+btn(remaining>0?'Ready in '+remaining+' days':'Upgrade to level '+(n+1),'upgrade','wide primary',remaining>0||!affordable(s,cost)):'')):'')+
 row(btn('Move','move'),id>=15?btn('Remove','remove'):'');
}
function modal(body){
 $('#modal').innerHTML=body;
 $('dialog').showModal();
}
function reset(next='Town'){
 page=next;placing=moving=selected=null;
 $('#panel').scrollTop=0;
}
function select(k){
 if(s!==town)return;
 const b=s.tiles[k];
 if(placing!==null){
  if(b)return toast('Choose an open plot');
  if(moving!==null){s.tiles[k]=s.tiles[moving];delete s.tiles[moving]}
  else{
   const cost=price(s,placing);
   if(!canBuild(s,placing)||!affordable(s,cost))return;
   pay(s,cost);s.tiles[k]=building(placing);
  }
  const repeatPlace=placing>=15&&moving===null;
  if(!repeatPlace){reset();selected=k}
  toast(repeatPlace?'Placed! Tap more plots or finish with Town.':'Settled in!');
 }else if(b){reset();selected=k}
 else{reset('Build')}
}
function share(gift){
 const data={pets:s.residents.slice(0,s.count).map(x=>x?.id),gold:s.gold,plots:Object.entries(s.tiles).map(([k,b])=>[+k,b.id,b.level,b.worker]),name:s.name,count:s.count,stock:s.stock.map(Math.floor),gift,from:s.start};
 const local=location.protocol==='file:';
 const url=(local?'':location.href.split('#')[0])+'#visit='+btoa(encodeURIComponent(JSON.stringify(data)));
 const type=local?'code':'link';
 modal(heading(gift?'Gift packed':'Town invitation')+desc('Send this '+type+' to a friend. They can paste it into Visit.')+'<input id="link" readonly aria-label="Town invitation">'+btn('Copy '+type,'copy','wide primary'));
 $('#link').value=url;
 $('#link').select();
}
function visit(){
 partnerVisit=false;s=town;reset();
 if(!location.hash.startsWith('#visit='))return;
 try{
  const data=JSON.parse(decodeURIComponent(atob(location.hash.slice(7))));
  if(!Array.isArray(data.plots)||data.plots.length>49)throw Error();
  const tiles=Object.fromEntries(data.plots.map(([k,id,level,worker])=>[k,{id,level,worker}]));
  const {name,count,stock,gift,from}=data;
  if(!Number.isSafeInteger(from)||typeof name!=='string'||name.length>22||!Number.isInteger(count)||count<1||count>names.length||
   !Array.isArray(stock)||stock.length!==4||!stock.every(Number.isSafeInteger)||!tiles||Array.isArray(tiles)||
   !Object.entries(tiles).every(([k,b])=>String(+k)===k&&Number.isInteger(+k)&&+k>=0&&+k<49&&Number.isInteger(b.id)&&b.id>=0&&b.id<catalog.length&&Number.isInteger(b.level)&&b.level>=1&&b.level<=(b.id===0?8:5)&&Number.isInteger(b.worker)&&b.worker>=-1&&b.worker<count)||
   !level({tiles},0))throw Error();
  s={...fresh(Date.now()),tiles,name,count,stock,residents:Array.from({length:count},(_,i)=>{const id=data.pets?.[i];return typeof id==="string"&&Object.hasOwn(BP.ROSTER.by,id)?{id}:null})};
  if(Array.isArray(data.gold))s.gold=data.gold.filter(Number.isInteger);
  if(gift&&from!==town.start&&Number.isSafeInteger(gift.n)&&[0,1,2].includes(gift.i)&&!town.received.includes(gift.n)){
   if(town.stock[gift.i]+10<=storage(town)){
    town.stock[gift.i]+=10;town.received.push(gift.n);toast('Received 10 '+goods[gift.i]);
   }else toast('Make room for 10 '+goods[gift.i]+' and reopen this link');
  }
 }catch{toast('This visit link is incomplete')}
}
let rush=null;
function showRush(b,message='Match each visitor to their order.'){
 const menu={
  7:['🍜','🍕','🥗'],8:['☕','🥐','🍰'],9:['🛍️','👟','🧢'],10:['🕹️','🎯','🎮'],
  11:['🍿','🎟️','🥤'],12:['🛎️','🔑','🧳'],13:['🎈','🎡','🎠']
 }[b.id];
 const j=rush.step;
 modal(heading(catalog[b.id][0]+' rush')+desc(message)+
  item(face((today(s)+j)%s.count),names[(today(s)+j)%s.count],'Guest '+(j+1)+' of 3','<strong class="large">'+menu[rush.queue[j]]+'</strong>')+
  '<div class="row">'+menu.map((m,k)=>btn(m,'serve-'+k,'large')).join('')+'</div>'+desc('Spend 2 food to collect 3 coins early. This counts toward business income.'));
}
function act(action){
 const [op,arg]=action.split('-'),i=Number(arg),b=s.tiles[selected];
 if(op==='zoom'){
  const map=$('#map');map.classList.toggle('big');
  map.scrollLeft=(map.scrollWidth-map.clientWidth)/2;map.scrollTop=(map.scrollHeight-map.clientHeight)/2;
  return;
 }
 if(op==='guide')return modal(heading('Welcome to Pet Valley')+desc('Tap the pink café and serve a rush for your first coins. Deliver requests, then upgrade the café to meet daily demand.')+desc('Use Build to add a warehouse. Add housing to adopt pets, then assign one pet to each workplace. Idle pets explore the island. Trees on empty plots clear automatically.')+desc('Businesses share Town Hall demand. A rush costs 2 food and advances up to 3 coins of today’s service, once per UTC day. Collect from Town. Weekend festivals increase supplies.')+desc('Town Hall upgrades unlock after 2, 6, 13, 27, 41, 69 and 104 days. Production runs for up to 72 hours between visits.')+desc('Paw Coins are shared with Brawl Pets. Use your private setup link once on each device. Never share it as an invitation. Use Visit to send a snapshot.'));
 if(op==='home'){partnerVisit=false;history.replaceState(null,'',location.href.split('#')[0]);s=town;reset();return}
 if(s!==town)return;
 if(Object.hasOwn(tools,op))reset(op);
 if(op==='disconnect'){
  if(confirm('Remove this town’s private key from this browser? Your town will stay in the cloud.')){
   localStorage.removeItem('bp_valley_key_'+BP.ME);
   location.replace(location.pathname);
  }
  return;
 }
 if(op==='rename'){
  modal(heading('Name your town')+'<input id="name" maxlength="22" aria-label="Town name">'+btn('Save name','name','primary wide'));
  $('#name').value=s.name;$('#name').select();
 }
 if(op==='name'){s.name=$('#name').value.trim()||s.name;$('dialog').close()}
 if(op==='place'&&canBuild(s,i)){placing=i;$('#panel').scrollTop=0}
 if(op==='move'){moving=selected;placing=b.id}
 if(op==='remove'&&b.id>=15){delete s.tiles[selected];reset()}
 if(op==='upgrade'){
  const cost=price(s,b.id,b.level+1);
  if(b.level>=(b.id===0?8:5)||!affordable(s,cost)||(b.id===0&&s.time-s.start<days[b.level+1]*DAY))return;
  pay(s,cost);b.level++;toast(catalog[b.id][0]+' upgraded!');
 }
 if(op==='cafe')select(+Object.keys(s.tiles).find(k=>s.tiles[k].id===8));
 if(op==='collect'){const n=Math.floor(s.safe);s.safe-=n;reward(s,n);toast('Collected '+n+' Paw Coins')}
 if(op==='egg'&&s.stock[3]>=900&&s.gold.length<s.count){
  const pool=Array.from({length:s.count},(_,j)=>j).filter(j=>!s.gold.includes(j));
  const winner=pool[Math.floor(Math.random()*pool.length)];
  s.gold.push(winner);s.stock[3]-=900;
  modal(heading('Crowned!')+'<div class="hero">'+face(winner)+'</div>'+desc(names[winner]+' now produces 20% more at work.'));
 }
 if(op==='rush'&&!s.served&&s.stock[2]>=2&&capacity(b)){
  rush={step:0,queue:Array.from({length:3},()=>Math.floor(Math.random()*3))};
  showRush(b);
 }
 if(op==='serve'&&rush&&!s.served&&s.stock[2]>=2){
  if(i!==rush.queue[rush.step]){
   rush.step=0;showRush(b,'Mixed up the order! Try again.');return;
  }
  if(++rush.step<3){showRush(b);return}
  rush=null;$('dialog').close();
  s.stock[2]-=2;s.served=1;s.safe+=3;s.prepaid=(s.prepaid||0)+3;
  toast('Rush served! 3 coins ready to collect');
 }
 if(op==='adopt'&&s.stock[2]>=20&&s.count<Math.min(names.length,beds(s))){
  s.stock[2]-=20;toast(names[s.count++]+' moved in!');
 }
 if(op==='swap'){
  modal(heading('Choose a resident')+desc('Jobs and crowns stay with each slot. Swapping leaves your collection and equipped pets unchanged.')+
   pets.map((x,j)=>{
    const slot=s.residents.findIndex(v=>v?.uid===x.uid);
    const src=BP.artUrl('art/pets/'+encodeURIComponent(x.pet.id)+'.png');
    return item(`<img loading="lazy" alt="" src="${esc(src)}">`,petLabel(x),slot>=0&&slot<s.count?'Resident '+(slot+1):'In collection',btn(slot===i?'Here':'Select','choose-'+i+'-'+j,'',slot===i));
   }).join(''));
 }
 if(op==='choose'){
  const x=pets[Number(action.split('-')[2])];
  const slot=s.residents.findIndex(v=>v?.uid===x.uid);
  if(slot>=0)s.residents[slot]=s.residents[i];
  s.residents[i]={uid:x.uid,id:x.pet.id};
  populate();
  $('dialog').close();
 }
 if(op==='job'||op==='staff'){
  modal(heading(op==='job'?names[i]:'Choose staff')+desc('Assigning a new worker frees the previous one.')+
   (op==='job'?Object.entries(s.tiles).filter(([,v])=>job(v)).map(([k,v])=>btn(catalog[v.id][0]+' · '+(names[v.worker]||'Vacant'),'assign-'+i+'-'+k,'wide')).join('')+btn('Take time off','assign-'+i+'-off','wide'):
   repeat(s.count,j=>{const place=buildings(s).find(v=>v.worker===j);return item(face(j),names[j],place?catalog[place.id][0]:'Free',btn('Assign','assign-'+j+'-'+selected))})));
 }
 if(op==='assign'){
  const k=action.split('-')[2];
  buildings(s).forEach(v=>{if(v.worker===i)v.worker=-1});
  if(k!=='off')s.tiles[k].worker=i;
  $('dialog').close();
 }
 if(op==='order'&&!s.orders.includes(i)){
  const o=orders(s)[i];if(s.stock[o.i]<o.qty)return;
  s.stock[o.i]-=o.qty;reward(s,5);s.orders.push(i);toast('Delivered! +5 Paw Coins');
 }
 if(op==='medal'&&!s.medals.includes(i)&&milestones[i][1]()){s.medals.push(i);reward(s,10)}
 if(op==='wins'){
  for(const t of wins){
   if(t<=(s.lastWin||s.start)||s.stock.slice(0,3).some(v=>storage(s)-v<3))continue;
   s.lastWin=t;for(let j=0;j<3;j++)s.stock[j]+=3;
  }
 }
 if(op==='invite'){
  const code=$('#invite').value.trim().split('#visit=').pop();
  if(!code||code.length>16000)return toast('Paste a valid invitation');
  location.hash='visit='+code;
 }
 if(op==='share')share();
 if(op==='gift'&&s.stock[i]>=10){s.stock[i]-=10;share({i,n:Date.now()})}
 if(op==='copy'){
  $('#link').select();
  navigator.clipboard?.writeText($('#link').value).then(()=>$('#modal button').textContent='Copied!').catch(()=>$('#link').select());
 }
}
async function handle(e){
 const target=e.target.closest('[data-act],[data-tile]');
 if(!target||busy||$('main').hidden)return;
 busy=true;
 try{
  const action=target.dataset.act||'';
  if(action==='partner'){
   try{await visitPartner();draw()}catch{toast('Could not load this town. Try again.')}
   return;
  }
  const money=placing!==null&&target.hasAttribute('data-tile')||/^(upgrade|egg|collect|order|medal)(-|$)/.test(action);
  if(money){
   await BP.sync();
   if(!BP.walletReady()||!saveOK)throw Error('Cannot verify wallet');
   town.stock[3]=balance();
   populate();
  }
  const before=town.stock[3];
  advance(town,Date.now());
  const oldState=JSON.stringify(town);
  if(target.hasAttribute('data-tile'))select(+target.dataset.tile);
  else act(action);
  const delta=town.stock[3]-before;
  if(delta){
   const t=new Date().toISOString();
   town.pending={id:'b'+Date.now()+String(crypto.getRandomValues(new Uint32Array(1))[0])+'-6',
    entry:{map:'Pet Valley',mode:'valley',fee:Math.max(0,-delta),t,end:{won:true,waves:0,coins:Math.max(0,delta),t}}};
   // Reserve this revision before charging the shared wallet.
   await commitTown();
   await settle();
  }else if(oldState!==JSON.stringify(town))await commitTown();
  draw();
  if(matchMedia('(max-width:1000px)').matches){
   if(placing!==null)$('section').scrollIntoView({block:'nearest'});
   else if(target.hasAttribute('data-tile')||Object.hasOwn(tools,action))$('#panel').scrollIntoView({block:'start'});
  }
 }catch(err){
  syncError(err);
 }finally{busy=false}
}
document.addEventListener('click',handle);
document.addEventListener('keydown',e=>{
 if(busy||$('main').hidden)return;
 if(e.key==='Escape'&&!$('dialog').open){reset();draw()}
 if(e.key==='Enter'&&e.target.id==='name'){e.preventDefault();$('#modal [data-act=name]').click()}
 if(['Enter',' '].includes(e.key)&&e.target.hasAttribute('data-tile')){e.preventDefault();handle(e)}
});
window.addEventListener('hashchange',async()=>{
 if(busy||$('main').hidden)return;
 busy=true;
 try{await openVisitLink()}catch(err){syncError(err)}finally{busy=false}
});
window.addEventListener('storage',e=>{
 if(e.key==='bp_me'||e.key==='bp_valley_key_'+BP.ME||e.key===null)location.reload();

});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
async function tick(){
 if(busy||$('main').hidden||document.hidden||document.activeElement?.id==='invite')return;
 busy=true;
 try{
  const latest=await ValleyCloud.read(BP.ME);
  if(latest?.revision>revision)return location.reload();
  advance(town,Date.now());
  if(partnerVisit)await visitPartner();
  draw();
 }catch{toast('Cloud sync unavailable. Check your connection.')}finally{busy=false}
}
document.addEventListener('visibilitychange',tick);
setInterval(tick,60000);
async function openVisitLink(){
 const before=town.received.length;
 visit();
 if(town.received.length!==before)await commitTown();
 draw();
}
async function start(){
 if(!saveOK)return block('Enable browser storage to play Pet Valley.');
 if(!BP.walletReady())return block('No connection to Brawl Pets. Reload when online to sync your pets and coins.');
 const remote=await ValleyCloud.read(BP.ME);
 // Keep the original v1 local save intact. Once published, the database
 // is authoritative, including any interrupted Paw Coin transaction.
 if(remote){
  revision=remote.revision;
  town=remote.town;
 }else if(!town){
  $('#status').innerHTML='No cloud town yet. If you already built a town, open your private link on that device first.<br><br>'+btn('Start a new town','found','primary');
  await new Promise(resolve=>$('#status button').onclick=resolve);
  $('#status').textContent='Founding your town…';
  town=fresh(Date.now());
  town.name=(BP.player(BP.ME).name+' Valley').slice(0,22);
 }
 s=town;
 const away=Date.now()-town.time;
 const original=JSON.stringify(town.residents);
 populate();
 town.stock[3]=balance();
 advance(town,Date.now());
 if(!revision||original!==JSON.stringify(town.residents)||away>=60000)await commitTown();
 if(town.pending)await settle();
 await openVisitLink();
 $('#status').hidden=true;
 $('#sync').hidden=false;
 $('#sync').textContent='Saved to cloud · '+BP.player(BP.ME).name;
 $('main').hidden=false;
 if(away>3600000&&s===town)toast('Welcome back! '+Math.min(72,Math.floor(away/3600000))+' hours of production');
}
async function openTown(){
 if(!navigator.locks)return start();
 await navigator.locks.request(key,{ifAvailable:true},async lock=>{
  if(!lock)return block('This town is open in another tab. Close it and reload here.');
  await start();
  return new Promise(resolve=>window.addEventListener('pagehide',resolve,{once:true}));
 });
}
openTown().catch(syncError);
