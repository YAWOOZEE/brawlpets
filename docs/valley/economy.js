const DAY = 86400000;
const caps = [0,15,25,38,52,65,80,100,120];
const days = [0,0,2,6,13,27,41,69,104];
const goods = ['Wood','Stone','Food','Paw Coins'];
// Name, unlock level, benefit, base commercial capacity
const catalog = [
 ['Town Hall',1,'More customers and new construction.'],
 ['House',1,'Room for two more pets per level.'],
 ['Lumber Mill',1,'Produces wood for construction.'],
 ['Mine',1,'Produces stone for construction.'],
 ['Farm',1,'Produces food for orders and adoption.'],
 ['Warehouse',1,'Adds 100 storage per material per level.'],
 ['Construction Yard',2,'Saves 5% on materials per level.'],
 ['Restaurant',2,'Serve hungry visitors.',10],
 ['Café',1,'Brew coffee for the morning crowd.',10],
 ['Shopping Mall',3,'Open a row of local shops.',12],
 ['Arcade',4,'Host game nights.',14],
 ['Movie Theater',5,'Screen the latest films.',14],
 ['Hotel',6,'Welcome overnight guests.',16],
 ['Amusement Park',7,'Bring in thrill seekers.',20],
 ['Central Park',8,'Boosts material output by 10% per level.'],
 ['Path',1,'Connect your favorite places.'],
 ['Pine',1,'Plant a little evergreen.'],
 ['Flower bed',1,'Brighten a corner of town.'],
 ['Pond',1,'A quiet spot for the ducks.']
];
const helpers = ['Maple','Bean','Pip','Clover','Mochi','Scout','Peach','Taro','Biscuit','Miso','Finn','Sunny','Coco','Poppy','Ollie','Mint','Luna','Boba','Pudding','Sprout','Waffles','Cherry','Snow','Rocket'];
const building = (id,worker=-1)=>({id,level:1,worker});
function fresh(now){
 return {start:now,time:now,name:'Honeybrook',stock:[65,55,40,0],safe:0,count:6,
 tiles:{9:building(2,0),12:building(3,1),16:building(15),18:building(15),22:building(1),23:building(15),24:building(0),25:building(15),26:building(4,2),30:building(15),31:building(15),32:building(15),36:building(8,3),38:building(15),40:building(17)},
 gold:[],orders:[],medals:[],earned:0,received:[],served:0};
}
const buildings=s=>Object.values(s.tiles);
const level=(s,id)=>buildings(s).find(b=>b.id===id)?.level||0;
const beds=s=>4+2*buildings(s).reduce((n,b)=>n+(b.id===1?b.level:0),0);
const storage=s=>100+100*level(s,5);
const today=s=>Math.floor(s.time/DAY);
const festival=s=>[0,6].includes(new Date(s.time).getUTCDay());
const business=b=>catalog[b.id][3]||0;
const job=b=>business(b)||[2,3,4].includes(b.id);
function capacity(b,s){
 return b.worker<0?0:business(b)*(1+0.5*(b.level-1))*(s?.gold.includes(b.worker)?1.2:1);
}
function rates(s){
 const production=[2,3,4].map(id=>{
  const b=buildings(s).find(b=>b.id===id);
  return b&&b.worker>=0?(12+8*b.level)*(s.gold.includes(b.worker)?1.2:1)*(1+.1*level(s,14))*(festival(s)?1.25:1):0;
 });
 return [...production,Math.min(caps[level(s,0)],buildings(s).reduce((sum,b)=>sum+capacity(b,s),0))];
}
function advance(s,now){
 if(now<=s.time)return;
 const limit=Math.min(s.time+3*DAY,now);
 while(s.time<limit){
  const end=Math.min((today(s)+1)*DAY,limit);
  rates(s).forEach((rate,i)=>{
   const delta=rate*(end-s.time)/DAY;
   if(i===3){
    // A rush pays part of future service immediately.
    const prepaid=Math.min(s.prepaid||0,delta);
    s.prepaid=(s.prepaid||0)-prepaid;
    s.safe+=delta-prepaid;
   }
   else s.stock[i]=Math.min(storage(s),s.stock[i]+delta);
  });
  s.time=end;
 }
 s.time=now;
 if(s.day!==today(s)){s.orders=[];s.served=0;s.day=today(s)}
}
function price(s,id,n=1){
 if(id>=15)return [0,0,0,0];
 const factor=1-.05*level(s,6);
 const tier=catalog[id][1];
 const base=id===0?[0,0,18,42,75,125,185,260,340][n]:[0,12,24,46,80,125][n]+(tier-1)*5;
 const coins=id===0?[0,0,10,35,65,130,220,350,550][n]:
   business({id})?Math.round(business({id})*(n===1?(id===7?1:4):8)):
   [0,0,10,25,55,95][n];
 return [Math.ceil(base*factor),Math.ceil(base*.75*factor),0,coins];
}
function affordable(s,cost){return cost.every((v,i)=>s.stock[i]>=v)}
function pay(s,cost){cost.forEach((v,i)=>s.stock[i]-=v)}
function reward(s,n){s.stock[3]+=n;s.earned+=n}
function orders(s){
 return [0,1].map(k=>{
  const i=(today(s)+k)%3;
  return {i,qty:5+level(s,0),pet:(today(s)+k)%s.count};
 });
}
function canBuild(s,id){
 return id>0&&catalog[id][1]<=level(s,0)&&(id>=15||!level(s,id)||(id===1&&beds(s)<names.length));
}
