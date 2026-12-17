// All artwork is drawn in local tile coordinates.
const group=(x,y,body,scale=1)=>`<g transform="translate(${x} ${y}) scale(${scale})">${body}</g>`;
const path=(d,c)=>`<path d="${d}" fill="${c}"/>`;
const oval=(x,y,r,c,h=r)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${h}" fill="${c}"/>`;
const rect=(x,y,w,h,c,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const shade=oval(2,4,39,'#36562e39',14);
function pine(){
 return oval(3,2,19,'#325c3340',8)+rect(-4,-20,8,22,'#915237',2)+repeat(3,i=>group(0,-13-i*14,
 path('M-21 0Q-22 9 0 10Q24 9 21 0L4 -29Q0 -36 -4 -29Z',['#20805a','#25965a','#48b854'][i])+
 path('M-21 0L-4 -29Q-1 -34 1 -31L-6 1Q-17 6 -21 0','#ffffff32'),1-i*.16));
}
const flower=(x,y,c)=>group(x,y,oval(0,2,5,'#549c43',2)+oval(-2,0,2,c)+oval(2,0,2,c)+oval(0,-2,2,c)+oval(0,0,1.5,'#ffad28'));
function pet(i){
 const id=s.residents?.[i]?.id;
 if(id && BP.ROSTER.by[id]){
  const src=BP.artUrl('art/pets/'+encodeURIComponent(id)+'.png');
  return oval(0,0,14,'#33462e45',4)+`<image class="bob" href="${esc(src)}" x="-20" y="-36" width="40" height="40"/>`;
 }
 const body=['#ed913a','#735648','#fcf1d9','#464861','#f8b3ae','#be8256','#ffc553','#8facbf'][i%8];
 const ear=i%3===0?path('M-13 -18L-11 -31L-2 -23Z M13 -18L11 -31L2 -23Z',body):
 [-8,8].map(x=>oval(x,-23,5,body,i%3===1?5:10)+oval(x,-24,2.6,'#ec9282',i%3===1?2:6)).join('');
 return oval(0,0,12,'#33462e45',4)+`<g class="bob">${ear}`+oval(0,-7,9,body,8)+rect(-9,-5,18,4,'#ea5752',2)+
 oval(0,-15,14,body,11)+oval(0,-11,7,'#fff0d5',5)+[-6,6].map(x=>oval(x,-16,2.4,'#302a35',3)+oval(x-.5,-17,.85,'white')+oval(1.4*x,-12,2,'#ed8678',1)).join('')+oval(0,-12,1.8,'#372634',1.4)+(s.gold.includes(i)?path('M-8 -23L-10 -33L-4 -29L0 -36L4 -29L10 -33L8 -23Z','#ffbf09')+oval(0,-28,2,'#ea4a57'):'')+'</g>';
}
const roof=['#ea5940','#468bcd','#398d70','#6c7496','#df4638','#cc8646','#e39830','#cc424a','#ee7689','#8576cd','#6764bf','#c84861','#3cabb2','#ec683e'];
function art(b){
 const {id,level:n}=b;
 if(id===15)return path('M-60 0L0 -30L60 0L0 30Z','#f8d99d')+oval(10,5,5,'#e8bc81',2)+oval(-15,-6,3,'#e8bc81',2);
 if(id===16)return pine();
 if(id===17)return repeat(12,i=>flower(i%4*13-20,(i>>2)*8-9,['white','#ff7481','#ffd640'][i%3]));
 if(id===18)return oval(0,1,40,'#fff1b2',18)+oval(0,0,37,'#45c5d6',16)+oval(-9,-4,12,'#bafafa',1)+oval(10,5,8,'#73be48',4)+flower(11,4,'#fe9ba7');
 const stars=repeat(n-1,i=>oval(5*(i-(n-2)/2),7,2,'#ffda52'));
 if(id===14)return group(-22,0,pine(),.85)+group(24,-5,pine())+art({id:18})+stars;
 if(id===13)return shade+rect(-4,-53,8,56,'#fff4cb')+`<g class="spin" style="transform-origin:0px -46px"><circle cy="-46" r="37" fill="none" stroke="#fff" stroke-width="5"/>`+repeat(8,i=>`<g transform="rotate(${i*45} 0 -46)">${rect(-1,-83,2,37,'#fff')+oval(0,-83,8,roof[i])}</g>`)+'</g>'+oval(0,-46,9,'#fbb539')+stars;
 const color=roof[id],h=(id===0?47:id===12?58:32)+3*(n-1);
 const windowPane=rect(-5,-16,10,15,'#b16d48',2)+rect(-4,-15,8,11,'#67afc6',1)+rect(-4,-12,8,2,'#c3f6ff')+rect(-6,-3,12,3,'#fff6dd');
 const front=path('M-34 0V-'+h+'L0 -'+(h+27)+'L34 -'+h+'V0Z','#fff0cb')+
 rect(-34,-6,68,6,'#e4a66e')+rect(-9,-22,18,22,'#a15d3c',5)+rect(-6,-20,12,20,'#754536',4)+oval(3,-9,1.5,'#ffd166')+rect(-13,-1,26,5,'#ffe2ae',2)+
 group(-21,-9,windowPane)+group(21,-9,windowPane);
 const sign=['','♥','✦','◆','✿','▤','⚒','♨','☕','★','✚','▶','H'][id];
 const tower=group(0,-h-17,rect(-13,-29,26,32,'#ffe5ad',2)+rect(0,-58,2,23,'#83523d')+path('M2 -58L22 -52L2 -46','#ffb91c')+path('M-18 -27L0 -47L18 -27Z','#337996')+oval(0,-14,11,'#935537')+oval(0,-14,9,'#fffdec')+path('M-1 -21H1V-15L6 -13V-11L-1 -13Z','#443a41'));
 const awning=repeat(9,i=>rect(-36+8*i,-31,8.3,12,i%2?'#fff7d9':color,3));
 let body=shade+rect(17,-h-27,10,22,'#ae6a51')+rect(15,-h-28,14,5,'#ffe4bb',1)+front+
 group(0,-h,path('M-42 4L-4 -29Q0 -32 4 -29L42 4L38 10L0 -17L-38 10Z','#934638')+path('M-43 0L-4 -32Q0 -35 4 -32L43 0L40 6L0 -23L-40 6Z',color)+path('M-43 0L-4 -32L0 -32L-39 1Z','#ffffff70'))+
 (id===0?tower:group(0,-h-3,oval(0,0,11,color)+`<text text-anchor="middle" y="5" font-size="14" font-weight="900" fill="white">${sign}</text>`))+
 (business(b)?awning:'')+stars;
 if(id===8)body+=group(-32,3,rect(-7,-18,14,20,'#985a42',2)+rect(-5,-16,10,15,'#34534a',2)+rect(-3,-12,6,1,'white')+rect(-3,-9,5,1,'white'));
 if(id===4)body+=repeat(3,i=>group(-25+9*i,5,oval(0,0,6,'#bb8242',3)+oval(-2,-5,2,'#ffcf46',6)+oval(2,-4,2,'#e6a026',5)));
 if(id===2)body+=repeat(3,i=>rect(20,1-6*i,20,7,'#924f35',3)+oval(20,4-6*i,4,'#efb573'));
 if(id===3)body+=path('M-43 4L-36 -14L-25 -17L-15 5Z','#838a97')+path('M-43 4L-36 -14L-25 -17L-31 1Z','#bdc4d1');
 if(id===4)body+=group(-23,-43,'<g class="spin">'+repeat(4,i=>`<g transform="rotate(${90*i})">${rect(-1,-27,2,27,'#984e28')+rect(0,-27,7,20,'#fff7db',1)}</g>`)+'</g>'+oval(0,0,4,'#ba7333'));
 if(n>=2)body+=flower(-25,4,'#ff6262')+flower(25,5,'white');
 if(n>=3)body+=group(-35,2,pine(),.55);
 if(n>=4)body+=group(36,2,pine(),.7);
 if(n>=5)body+=group(0,-h-33,path('M-11 0L-14 -14L-5 -8L0 -17L6 -8L14 -14L11 0Z','#ffbd16'));
 return body;
}
const point=k=>[500+60*(k%7-Math.floor(k/7)),140+30*(k%7+Math.floor(k/7))];
const tile='M-60 0L0 -30L60 0L0 30Z';
function island(){
 const edge='M42 320Q42 309 63 299L474 92Q500 79 526 92L937 299Q979 320 937 341L526 548Q500 561 474 548L63 341Q42 331 42 320Z';
 return repeat(85,i=>group(i*193%1000,i*223%640,path('M-15 0Q-10 4 -5 0Q0 4 5 0Q10 4 15 0Q10 8 5 4Q0 8 -5 4Q-10 8 -15 0','#fff7'),.5+i%4*.25))+
 [48,39,30,18,9,0].map((y,i)=>group(0,y,path(edge,['#47b2c6','#a4efed','#ffe3a1','#df985a','#6cb75a','#ade575'][i]))).join('')+
 repeat(49,k=>{const [x,y]=point(k);return group(x,y,path(tile,k%2?'#a4df69':'#afe674')+repeat(3,i=>oval((k*23+i*12)%54-27,(i*5+k*7)%16-8,2,'#87c757',1)))});
}
