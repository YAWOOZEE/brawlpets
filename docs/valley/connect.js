const statusLine=document.querySelector('#status');
const pairing=document.querySelector('#pairing');
const supplied=location.hash.startsWith('#pair=')?location.hash.slice(6):null;
if(supplied!==null)history.replaceState(null,'',location.pathname+location.search);
function promptLink(message){
 statusLine.textContent=message;
 pairing.hidden=false;
}
document.querySelector('#pairForm').onsubmit=e=>{
 e.preventDefault();
 const input=document.querySelector('#pairLink');
 const token=input.value.trim().split('#pair=').pop();
 input.value='';
 if(!/^[a-f0-9]{48}$/.test(token))return promptLink('Check your private setup link.');
 history.replaceState(null,'',location.pathname+location.search+'#pair='+token);
 location.reload();
};
async function connect(){
 const cfg=await fetch('config.json',{cache:'no-store'}).then(r=>r.json());
 const active=JSON.parse(localStorage.getItem('bp_me')||'null');
 const token=supplied??localStorage.getItem('bp_valley_key_'+active);
 if(!token)return promptLink('Connect your town on this browser');
 if(!/^[a-f0-9]{48}$/.test(token))return promptLink('Check your private setup link.');
 const base=cfg.sync.url.replace(/\/+$/,'');
 const r=await fetch(base+'/valleyKeys/'+token+'.json',{cache:'no-store',referrerPolicy:'no-referrer'});
 if(!r.ok)return promptLink('Could not verify this link. Check the link and your connection.');
 const {player,reader}=await r.json();
 const tag=cfg.players.find(p=>p.tag==='#'+player)?.tag;
 if(!tag||(!supplied&&tag!==active)||!/^[a-f0-9]{48}$/.test(reader))return promptLink('Check your private setup link.');
 localStorage.setItem('bp_valley_key_'+tag,token);
 if(active!==tag)localStorage.setItem('bp_me',JSON.stringify(tag));
 window.ValleyAccess={token,reader};
 window.BP_HEADLESS=true;
 await import('../app.js?v=54');
 window.BP=await window.BP_HEAD;
 if(BP.ME!==tag)throw Error('Player changed');
 const script=document.createElement('script');
 script.src='valley/game.js?v=2';
 script.onerror=()=>statusLine.textContent='Could not load Pet Valley. Reload to retry.';
 document.body.append(script);
}
connect().catch(()=>{statusLine.textContent='Could not connect to Brawl Pets. Check your connection and browser storage, then reload.'});
