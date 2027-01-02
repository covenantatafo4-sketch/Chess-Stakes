const $=id=>document.getElementById(id), naira=k=>'₦'+(k/100).toLocaleString();
let token=localStorage.token,socket,st,at,reset=false,ac,muted=localStorage.muted==='1';
const say=t=>{$('msg').textContent=t;if(t)scrollTo({top:0,behavior:'smooth'})};
// sounds are synthesised, so there are no audio files to upload
function play(n){if(muted)return;
  if(n==='win'||n==='lose'||n==='check'){Sfx.knock();return Sfx.call(n)}
  Sfx.knock();if(n==='capture')Sfx.knock(.08)}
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
  if(s.type==='whot'){
    if(!old||old.id!==s.id){play('start');if(!s.over&&s.turn===s.color)Sfx.call('turn');return}
    if(s.over&&!old.over){Sfx.call(s.over.winner===s.color?'win':s.over.winner===null?'check':'lose');return}
    const a=old.view||{},b=s.view||{};
    const count=v=>(v.hand?.length||0)+(v.others||[]).reduce((n,x)=>n+(x.n||0),0);
    const before=count(a),after=count(b),mineBefore=a.hand?.length||0,mineAfter=b.hand?.length||0;
    if(after>before){Sfx.call('draw');return}
    if(mineBefore>1&&mineAfter===1){Sfx.call('lastcard');return}
    if(mineBefore>0&&mineAfter===0){Sfx.call('checkup');return}
    const topChanged=a.top&&b.top&&(a.top.s!==b.top.s||a.top.n!==b.top.n);
    if(topChanged){const c=b.top,n=c.n,shape=c.s;const words={1:'holdon',2:'pick2',5:'pick3',8:'suspension',14:'market'};Sfx.call(n===20?(b.call||shape):words[n]||'played');return}
    if(old.turn!==s.turn&&s.turn===s.color)Sfx.call('turn');
    return;
  }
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
  loadTournaments();
  const tournamentInvite=new URLSearchParams(location.search).get('tInvite');
  if(tournamentInvite)openTournamentInvite(tournamentInvite);
  socket.on('lobby',list=>{
    $('tables').replaceChildren(...list.map(t=>{const b=document.createElement('button');b.className='wide ghost';
      b.textContent=`${t.game} · ${t.host} · stake ${naira(t.stake)} · join`;b.onclick=()=>socket.emit('join',t.id);return b}));
    if(!list.length)$('tables').textContent='No tables yet. Tap Find opponent to open one.';
  });
  socket.on('state',s=>{
    sound(s,st);st=s;at=Date.now();say('');$('home').hidden=true;$('game').hidden=false;
    $('back').hidden=!s.over;$('resign').hidden=!!s.over;socialState(s);$('gtitle').textContent={whot:'Whot',four:'4 in a Row',checkers:'Checkers',tictactoe:'Tic Tac Toe'}[s.type]||'Chess';$('aplay').checked=!!s.auto[s.color==='w'?0:1];
    $('pot').textContent=`Winner receives ${naira(s.stake*1.8)}`;
    $('board').hidden=!!s.type;$('gboard').hidden=!s.type;$('game').dataset.g=s.type||'chess';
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
  const timed=!st.type;$('myTime').parentElement.style.display=timed?'':'none';$('theirTime').parentElement.style.display=timed?'':'none';
  if(timed){$('myTime').textContent=f(left(me));$('theirTime').textContent=f(left(1-me));}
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

const tab=name=>{for(const[n,b]of[['play','tabPlay'],['tournaments','tabTournaments'],['wallet','tabWallet'],['profile','tabProfile']]){$(n).hidden=n!==name;$(b).classList.toggle('on',n===name)}};
$('tabProfile').onclick=()=>tab('profile');$('tabPlay').onclick=()=>tab('play');$('tabWallet').onclick=()=>tab('wallet');$('tabTournaments').onclick=()=>{tab('tournaments');loadTournaments()};
const payout=()=>{const s=Number($('amt').value)*100;$('payout').textContent=s>=10000?`Win and receive ${naira(s*1.8)}. Lose and you lose ${naira(s)}.`:'Minimum stake is ₦100.'};
$('amt').oninput=payout;payout();
for(const b of $('chips').children)b.onclick=()=>{$('amt').value=b.textContent;payout()};
$('dep').onclick=async()=>{location.href=(await api('deposit',{naira:$('damt').value})).url};
$('wd').onclick=async()=>{await api('withdraw',{naira:$('wamt').value,bank:$('bank').value,account:$('account').value});say('Withdrawal requested.');refresh()};
$('type').onchange=()=>{$('mainClockWrap').hidden=$('type').value!=='chess'};
$('mainClockWrap').hidden=$('type').value!=='chess';
$('create').onclick=()=>socket.emit('create',{naira:$('amt').value,priv:true,type:$('type').value,mins:$('mins').value,mode:$('wmode').value});
$('quick').onclick=()=>socket.emit('quick',{naira:$('amt').value,type:$('type').value,mins:$('mins').value,mode:$('wmode').value});
$('cancel').onclick=()=>{socket.emit('cancel');say('Table cancelled.')};
$('out').onclick=async()=>{socket?.emit('cancel');try{await api('logout',{})}catch{}localStorage.removeItem('token');location.reload()};
let armed;
$('resign').onclick=()=>{if(armed){socket.emit('resign');armed=clearTimeout(armed);$('resign').textContent='Resign';return}
  $('resign').textContent='Tap again to resign';armed=setTimeout(()=>{armed=0;$('resign').textContent='Resign'},3000)};
$('back').onclick=()=>{st=null;$('game').hidden=true;$('home').hidden=false;say('');refresh()};
if(token)addEventListener('DOMContentLoaded',start);


// Tournament directory and private invitation flow.
const money=n=>'₦'+Number(n||0).toLocaleString();
const dateLabel=n=>new Date(n).toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
let tournamentEmail='';
function tournamentCard(t,privateOwn=false){
  const el=document.createElement('div');el.className='card';
  const title=document.createElement('h3');title.textContent=t.title;el.append(title);
  const info=document.createElement('p');info.className='dim';
  info.textContent=`${t.game.toUpperCase()} · ${dateLabel(t.startsAt)} · ${t.registered}/${t.maxPlayers} participants · Entry ${money(t.entryFeeNaira)} · Prize ${money(t.prizeNaira)} · ${t.fundingMode==='registration'?'Registration-funded':'Creator-funded'} · ${t.prizeFunded?'Prize funded':'Prize funding in progress'} · Status: ${t.status}${t.game==='chess'?' · '+t.clockMinutes+' min clock':''}`;el.append(info);
  if(privateOwn&&t.inviteToken){const link=location.origin+'/?tInvite='+encodeURIComponent(t.inviteToken);const copy=document.createElement('button');copy.className='wide ghost';copy.textContent='Copy private invite link';copy.onclick=async()=>{try{await navigator.clipboard.writeText(link);say('Private tournament invite link copied.')}catch{say(link)}};el.append(copy)}
  if(t.status==='registration'&&!t.registeredByMe){
    const join=document.createElement('button');join.className='wide';join.textContent='Pay '+money(t.entryFeeNaira)+' and register';join.disabled=t.registered>=t.maxPlayers;join.onclick=async()=>{try{await api('tournaments/join',{id:t.id});say('You are registered for '+t.title+'. Your registration fee was deducted from your wallet.');refresh();loadTournaments()}catch{}};el.append(join);
  }
  if(t.bracket?.length){
    const heading=document.createElement('h4');heading.textContent='Knockout bracket';el.append(heading);
    t.bracket.forEach((round,i)=>{const rh=document.createElement('p');rh.className='dim';rh.textContent='Round '+(i+1);el.append(rh);
      round.forEach(m=>{const line=document.createElement('div');line.className='dim';const names=m.players.map(x=>x?x.split('@')[0]:'BYE').join(' vs ');line.textContent=`Match ${m.number}: ${names} · ${m.status}${m.scheduledAt?' · '+dateLabel(m.scheduledAt):''}${m.winner?' · Winner: '+m.winner.split('@')[0]:''}`;el.append(line);
        if(m.status==='ready'&&m.players.includes(tournamentEmail)){const play=document.createElement('button');play.className='wide';play.textContent='Play tournament match';play.onclick=()=>{socket.emit('tournamentJoin',{tournamentId:t.id,matchId:m.id});say('Joining your scheduled tournament match…')};el.append(play)}
      });
    });
    if(t.status==='settled'){const result=document.createElement('p');result.textContent='Tournament winner: '+(t.winner||'').split('@')[0];el.append(result)}
  }
  return el;
}
async function loadTournaments(){
  if(!$('publicTournaments'))return;
  try{const d=await api('tournaments');tournamentEmail=d.email;$('publicTournaments').replaceChildren(...d.public.map(t=>tournamentCard(t)));
    if(!d.public.length)$('publicTournaments').textContent='No public tournaments are open for registration yet.';
    $('myPrivateTournaments').replaceChildren(...d.mine.map(t=>tournamentCard(t,true)));
    if(!d.mine.length)$('myPrivateTournaments').textContent='No private tournaments yet.';
  }catch(e){$('publicTournaments').textContent=e.message||'Could not load tournaments.'}
}
async function openTournamentInvite(token){
  tab('tournaments');
  try{const d=await api('tournaments/invite/'+encodeURIComponent(token));const t=d.tournament;
    $('inviteTournamentCard').hidden=false;$('inviteTournamentInfo').textContent=`${t.title} · ${t.game.toUpperCase()} · ${dateLabel(t.startsAt)} · ${t.registered}/${t.maxPlayers} participants · Entry ${money(t.entryFeeNaira)} · Prize ${money(t.prizeNaira)} · ${t.fundingMode==='registration'?'Registration-funded':'Creator-funded'} · ${t.prizeFunded?'Prize funded':'Prize funding in progress'}${t.game==='chess'?' · '+t.clockMinutes+' min clock':''}`;
    $('joinPrivateTournament').disabled=d.joined||t.registered>=t.maxPlayers;
    $('joinPrivateTournament').textContent=d.joined?'Already registered':'Pay '+money(t.entryFeeNaira)+' and join';
    $('joinPrivateTournament').onclick=async()=>{try{await api('tournaments/join',{inviteToken:token});say('You are registered for '+t.title+'. Your registration fee was deducted from your wallet.');refresh();$('joinPrivateTournament').disabled=true;$('joinPrivateTournament').textContent='Already registered';loadTournaments()}catch{}};
  }catch(e){$('inviteTournamentCard').hidden=true;say(e.message||'Private invitation is not valid.');}
}
$('refreshTournaments').onclick=loadTournaments;
$('tourGame').onchange=()=>{$('tourClockWrap').hidden=$('tourGame').value!=='chess'};
$('tourFunding').onchange=()=>{$('tourFundingHelp').textContent=$('tourFunding').value==='creator'?'The prize is reserved from your wallet when you create the tournament. The creator receives all registration fees. After the match, StakesMate takes 10% of the advertised prize and the winner receives 90%.':'The prize is funded from the full registration fees. No commission is taken from registration fees. The tournament starts only if total registration fees cover the advertised prize. StakesMate takes 10% of the prize at settlement, the winner receives 90%, and the creator receives any registration money left after the prize is reserved.'};
$('tourClockWrap').hidden=false;
const minDate=new Date(Date.now()+10*60000);minDate.setMinutes(minDate.getMinutes()-minDate.getTimezoneOffset());$('tourStarts').min=minDate.toISOString().slice(0,16);
$('createTournament').onclick=async()=>{
  const button=$('createTournament');button.disabled=true;$('tourCreateMsg').textContent='Creating tournament…';
  try{
    const d=await api('tournaments',{title:$('tourTitle').value,visibility:$('tourVisibility').value,game:$('tourGame').value,
      startsAt:new Date($('tourStarts').value).toISOString(),maxPlayers:$('tourPlayers').value,entryFeeNaira:$('tourFee').value,
      prizeNaira:$('tourPrize').value,fundingMode:$('tourFunding').value,clockMinutes:$('tourClock').value});
    $('tourCreateMsg').textContent=(d.tournament.visibility==='private'?'Private tournament created. Copy its invite link below.':'Public tournament created and listed in Tournaments.')+(d.tournament.fundingMode==='creator'?' Prize amount reserved from your wallet.':' Prize will be funded from registration fees.');refresh();
    if(d.tournament.visibility==='private'){
      const link=location.origin+'/?tInvite='+encodeURIComponent(d.inviteToken);const copy=document.createElement('button');copy.className='wide ghost';copy.textContent='Copy private invite link';copy.onclick=async()=>{try{await navigator.clipboard.writeText(link);$('tourCreateMsg').textContent='Invite link copied.'}catch{$('tourCreateMsg').textContent=link}};$('tourCreateMsg').after(copy);
    }
    loadTournaments();
  }catch(e){$('tourCreateMsg').textContent=e.message||'Could not create tournament.'}
  finally{button.disabled=false}
};

setInterval(()=>{if(token&&$('tournaments')&&!$('tournaments').hidden)loadTournaments()},30000);

setInterval(()=>{$('gtime').textContent=$('myTime').textContent},300);
$('aplay').onchange=e=>socket.emit('autoplay',e.target.checked);
$('gsound').onclick=()=>$('mute').click();
$('gfull').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('game').requestFullscreen?.();
