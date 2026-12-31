const $=id=>document.getElementById(id), naira=k=>'₦'+(k/100).toLocaleString();
let token=localStorage.token,socket,st,at,reset=false,ac,muted=localStorage.muted==='1';
const say=t=>{$('msg').textContent=t;if(t)scrollTo({top:0,behavior:'smooth'})};
// sounds are synthesised, so there are no audio files to upload
const SOUNDS={move:[[190,0,.09]],capture:[[320,0,.07],[120,.06,.16]],check:[[880,0,.1],[880,.14,.1]],start:[[392,0,.1],[523,.1,.16]],
  win:[[523,0,.14],[659,.13,.14],[784,.26,.14],[1047,.39,.4]],lose:[[392,0,.2],[311,.2,.2],[233,.4,.45]],low:[[1000,0,.04]]};
function play(n){if(muted)return;ac=ac||new AudioContext();ac.resume();for(const[f,d,len]of SOUNDS[n]){const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+d;
  o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+len)}}
const speaker=()=>$('mute').innerHTML=muted?'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/></svg>':'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M19 6a8 8 0 010 12"/></svg>';speaker();
$('eye').onclick=()=>{const show=$('pw').type==='password';$('pw').type=show?'text':'password';$('eye').innerHTML=show?'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM3 3l18 18"/></svg>':'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';$('eye').setAttribute('aria-label',show?'Hide password':'Show password')};
$('mute').onclick=()=>{muted=!muted;localStorage.muted=muted?'1':'';speaker()};

async function api(path,body){
  const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','x-token':token||''},body:body&&JSON.stringify(body)});
  const d=await r.json();if(!r.ok){say(d.error);throw new Error(d.error)}return d;
}
async function refresh(){$('bal').textContent=naira((await api('me')).balance)}
const pieces=f=>f.split(' ')[0].replace(/[^a-z]/gi,'').length;
function sound(s,old){
  if(s.type&&old&&old.id===s.id&&!s.over)return play('move');
  if(!old||old.id!==s.id)return play('start');
  if(s.over&&!old.over)return play(s.over.winner===s.color?'win':s.over.winner===null?'move':'lose');
  if(s.fen!==old.fen)play(s.check?'check':pieces(s.fen)<pieces(old.fen)?'capture':'move');
}
async function start(){
  try{await refresh()}catch{return}
  $('authBox').hidden=true;$('home').hidden=false;say('');
  socket=io({auth:{token}});
  socket.on('oops',say);socialBind(socket);loadProfile();
  socket.on('invite',id=>{const url=location.origin+'/?join='+id;say('Send this link to your opponent and keep this page open: '+url);navigator.share?.({url}).catch(()=>{})});
  const inv=new URLSearchParams(location.search).get('join');
  if(inv){history.replaceState(null,'','/');const b=document.createElement('button');b.textContent='Accept invite';b.className='wide';b.onclick=()=>{socket.emit('join',inv);b.remove()};$('msg').after(b)}
  api('banks').then(l=>$('bank').replaceChildren(...l.map(([v,n])=>new Option(n,v)))).catch(()=>{});
  socket.on('lobby',list=>{
    $('tables').replaceChildren(...list.map(t=>{const b=document.createElement('button');b.className='wide ghost';
      b.textContent=`${t.game} · ${t.host} · stake ${naira(t.stake)} · join`;b.onclick=()=>socket.emit('join',t.id);return b}));
    if(!list.length)$('tables').textContent='No tables yet. Tap Find opponent to open one.';
  });
  socket.on('state',s=>{
    sound(s,st);st=s;at=Date.now();say('');$('home').hidden=true;$('game').hidden=false;
    $('back').hidden=!s.over;$('resign').hidden=!!s.over;socialState(s);
    $('pot').textContent=`Winner receives ${naira(s.stake*1.8)}`;
    $('board').hidden=!!s.type;$('gboard').hidden=!s.type;
    if(s.type)Games.render($('gboard'),s.type,s.view,s.moves,s.color==='w'?0:1,m=>socket.emit('move',m));
    else Board.show(s,(from,to)=>socket.emit('move',{from,to}));tick();refresh();
  });
}
let lastSecond;
function tick(){
  if(!st)return;
  const left=i=>{let ms=st.left[i];if(!st.over&&st.turn==='wb'[i])ms-=Date.now()-at;return Math.max(0,ms)};
  const f=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
  const me=st.color==='w'?0:1,mine=!st.over&&st.turn===st.color,sec=Math.ceil(left(me)/1000);
  $('myTime').textContent=f(left(me));$('theirTime').textContent=f(left(1-me));
  $('me').classList.toggle('active',mine);$('them').classList.toggle('active',!st.over&&!mine);
  if(mine&&sec<=10&&sec!==lastSecond){lastSecond=sec;play('low')}
  $('info').textContent=st.over?(st.over.winner===null?'Draw, stakes refunded':st.over.winner===st.color?'You won':'You lost')+` (${st.over.reason})`:(mine?(st.check?'You are in check':'Your move'):'Opponent’s move');
}
setInterval(tick,250);

const signedIn=d=>{token=d.token;localStorage.token=token;start()};
const form=()=>({email:$('email').value,password:$('pw').value,adult:$('adult').checked});
async function sendCode(){await api('code',{...form(),reset});$('codeBox').hidden=false;say('Check your email for the code (and your spam folder).')}
$('login').onclick=async()=>signedIn(await api('login',form()));
$('register').onclick=()=>{reset=false;sendCode()};
$('forgot').onclick=()=>{reset=true;if($('pw').value.length<8)return say('Type your email and a NEW password, then tap Forgot password.');sendCode()};
$('resend').onclick=sendCode;
$('verify').onclick=async()=>signedIn(await api('verify',{email:$('email').value,code:$('code').value}));
addEventListener('load',async()=>{const{google:id}=await api('config');if(!id||!window.google)return;
  google.accounts.id.initialize({client_id:id,callback:async x=>signedIn(await api('google',{credential:x.credential,adult:$('adult').checked}))});
  google.accounts.id.renderButton($('gbtn'),{theme:'filled_blue',size:'large',text:'continue_with'})});

const tab=name=>{for(const[n,b]of[['play','tabPlay'],['wallet','tabWallet'],['profile','tabProfile']]){$(n).hidden=n!==name;$(b).classList.toggle('on',n===name)}};
$('tabProfile').onclick=()=>tab('profile');$('tabPlay').onclick=()=>tab('play');$('tabWallet').onclick=()=>tab('wallet');
const payout=()=>{const s=Number($('amt').value)*100;$('payout').textContent=s>=10000?`Win and receive ${naira(s*1.8)}. Lose and you lose ${naira(s)}.`:'Minimum stake is ₦100.'};
$('amt').oninput=payout;payout();
for(const b of $('chips').children)b.onclick=()=>{$('amt').value=b.textContent;payout()};
$('dep').onclick=async()=>{location.href=(await api('deposit',{naira:$('damt').value})).url};
$('wd').onclick=async()=>{await api('withdraw',{naira:$('wamt').value,bank:$('bank').value,account:$('account').value});say('Withdrawal requested.');refresh()};
$('create').onclick=()=>socket.emit('create',{naira:$('amt').value,priv:true,type:$('type').value,mins:$('mins').value});
$('quick').onclick=()=>socket.emit('quick',{naira:$('amt').value,type:$('type').value,mins:$('mins').value});
$('cancel').onclick=()=>{socket.emit('cancel');say('Table cancelled.')};
$('out').onclick=async()=>{socket?.emit('cancel');try{await api('logout',{})}catch{}localStorage.removeItem('token');location.reload()};
let armed;
$('resign').onclick=()=>{if(armed){socket.emit('resign');armed=clearTimeout(armed);$('resign').textContent='Resign';return}
  $('resign').textContent='Tap again to resign';armed=setTimeout(()=>{armed=0;$('resign').textContent='Resign'},3000)};
$('back').onclick=()=>{st=null;$('game').hidden=true;$('home').hidden=false;say('');refresh()};
if(token)addEventListener('DOMContentLoaded',start);
