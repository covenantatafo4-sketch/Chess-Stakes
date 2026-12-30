const $=id=>document.getElementById(id), naira=k=>'₦'+(k/100).toLocaleString();
let token=localStorage.token,socket,st,at;
const say=t=>$('msg').textContent=t;
async function api(path,body){
  const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','x-token':token||''},body:body&&JSON.stringify(body)});
  const d=await r.json();if(!r.ok){say(d.error);throw new Error(d.error)}return d;
}
async function refresh(){$('bal').textContent=naira((await api('me')).balance)}
async function start(){
  try{await refresh()}catch{return}
  $('authBox').hidden=true;$('home').hidden=false;say('');
  socket=io({auth:{token}});
  socket.on('oops',say);
  socket.on('invite',id=>{const url=location.origin+'/?join='+id;say('Send this link to your opponent and keep this page open: '+url);navigator.share?.({url}).catch(()=>{})});
  const inv=new URLSearchParams(location.search).get('join');
  if(inv){history.replaceState(null,'','/');const b=document.createElement('button');b.textContent='Accept invite';b.onclick=()=>{socket.emit('join',inv);b.remove()};$('msg').after(b)}
  api('banks').then(l=>$('bank').replaceChildren(...l.map(([v,n])=>new Option(n,v)))).catch(()=>{});
  socket.on('lobby',list=>{
    $('tables').replaceChildren(...list.map(t=>{const b=document.createElement('button');
      b.textContent=`Join ${t.host} for ${naira(t.stake)}`;b.onclick=()=>socket.emit('join',t.id);return b}));
    if(!list.length)$('tables').textContent='No tables yet. Enter an amount and open one.';
  });
  socket.on('state',s=>{
    st=s;at=Date.now();$('home').hidden=true;$('game').hidden=false;
    $('back').hidden=!s.over;$('resign').hidden=!!s.over;
    Board.show(s,(from,to)=>socket.emit('move',{from,to}));tick();refresh();
  });
}
function tick(){
  if(!st)return;
  const t=i=>{let ms=st.left[i];if(!st.over&&st.turn==='wb'[i])ms-=Date.now()-at;ms=Math.max(0,ms);
    return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')};
  const me=st.color==='w'?0:1;
  $('info').textContent=(st.over?(st.over.winner===null?'Draw, stakes refunded':st.over.winner===st.color?'You won':'You lost')+` (${st.over.reason}). `:(st.turn===st.color?'Your move. ':'Opponent’s move. '))+`You ${t(me)}, opponent ${t(1-me)}. Stake ${naira(st.stake)}`;
}
setInterval(tick,500);
const signedIn=d=>{token=d.token;localStorage.token=token;start()};
const form=()=>({email:$('email').value,password:$('pw').value,adult:$('adult').checked});
let reset=false;
async function sendCode(){await api('code',{...form(),reset});$('codeBox').hidden=false;say('Check your email for the code (and your spam folder).')}
$('login').onclick=async()=>signedIn(await api('login',form()));
$('register').onclick=()=>{reset=false;sendCode()};
$('forgot').onclick=()=>{reset=true;if($('pw').value.length<8)return say('Type your email and a NEW password, then tap Forgot password.');sendCode()};
$('resend').onclick=sendCode;
$('verify').onclick=async()=>signedIn(await api('verify',{email:$('email').value,code:$('code').value}));
addEventListener('load',async()=>{const{google:id}=await api('config');if(!id||!window.google)return;
  google.accounts.id.initialize({client_id:id,callback:async x=>signedIn(await api('google',{credential:x.credential,adult:$('adult').checked}))});
  google.accounts.id.renderButton($('gbtn'),{theme:'filled_blue',size:'large',text:'continue_with'})});
$('dep').onclick=async()=>{location.href=(await api('deposit',{naira:$('amt').value})).url};
$('wd').onclick=async()=>{await api('withdraw',{naira:$('amt').value,bank:$('bank').value,account:$('account').value});say('Withdrawal requested.');refresh()};
$('create').onclick=()=>socket.emit('create',{naira:$('amt').value,priv:true});
$('quick').onclick=()=>socket.emit('quick',$('amt').value);
$('cancel').onclick=()=>{socket.emit('cancel');say('Table cancelled.')};
$('out').onclick=async()=>{socket?.emit('cancel');try{await api('logout',{})}catch{}localStorage.removeItem('token');location.reload()};
$('resign').onclick=()=>socket.emit('resign');
$('back').onclick=()=>{st=null;$('game').hidden=true;$('home').hidden=false;say('');refresh()};
if(token)start();
