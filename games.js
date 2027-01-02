// rules, computer player and screens for the non-chess games (used by the server and the browser)
(function(){
const G={},range=n=>[...Array(n).keys()];
const line=(b,w,h,n)=>{for(let i=0;i<b.length;i++){if(!b[i])continue;const x=i%w,y=i/w|0;for(const[dx,dy]of[[1,0],[0,1],[1,1],[-1,1]]){let k=1;while(k<n&&x+dx*k>=0&&x+dx*k<w&&y+dy*k<h&&b[i+dy*k*w+dx*k]===b[i])k++;if(k===n)return b[i]-1}}return b.every(Boolean)?null:undefined};
// 10x10: every new line of three scores a point, first to five wins
const DIRS=[[1,0],[0,1],[1,1],[-1,1]];
function run(b,i,v,d,used){const[dx,dy]=DIRS[d],cells=[i];for(const k of[1,-1])for(let n=1;;n++){const x=i%10+dx*n*k,y=(i/10|0)+dy*n*k,j=y*10+x;
  if(x<0||x>9||y<0||y>9||b[j]!==v||used[j]&1<<d)break;cells.push(j)}return cells}
G.tictactoe={name:'Tic Tac Toe',start:()=>({turn:0,b:Array(100).fill(0),used:Array(100).fill(0),score:[0,0],lastWin:[]}),moves:s=>range(100).filter(i=>!s.b[i]),
  play(s,m){const v=s.turn+1;s.b[m]=v;s.lastWin=[];DIRS.forEach((_,d)=>{const c=run(s.b,m,v,d,s.used);if(c.length>=3){s.score[s.turn]++;c.forEach(j=>s.used[j]|=1<<d);s.lastWin.push(...c)}});s.lastWin=[...new Set(s.lastWin)];s.turn^=1},
  result(s){const[a,b]=s.score;return a>=5?0:b>=5?1:s.b.every(Boolean)?(a===b?null:a>b?0:1):undefined},
  smart(s){const worth=i=>[s.turn+1,2-s.turn].reduce((n,v,k)=>n+DIRS.reduce((t,_,d)=>t+10**Math.min(run(s.b,i,v,d,s.used).length,3)*(k?.8:1),0),0)-Math.abs(i%10-4.5)-Math.abs((i/10|0)-4.5);
    return this.moves(s).reduce((best,i)=>worth(i)>worth(best)?i:best)}};
G.four={name:'4 in a Row',depth:5,start:()=>({turn:0,b:Array(42).fill(0)}),moves:s=>[3,2,4,1,5,0,6].filter(c=>!s.b[c]),
  play(s,c){let r=5;while(s.b[r*7+c])r--;s.b[r*7+c]=s.turn+1;s.turn^=1},result:s=>line(s.b,7,6,4),
  score:(s,p)=>s.b.reduce((n,v,i)=>v?n+(v===p+1?1:-1)*(3-Math.abs(i%7-3)):n,0)};
const own=v=>v?(v-1)%2:-1;
function steps(b,i){const v=b[i],p=own(v),out=[],x=i%8,y=i/8|0;
  for(const dy of v>2?[-1,1]:[p?1:-1])for(const dx of[-1,1]){const a=x+dx,c=y+dy;if(a<0||a>7||c<0||c>7)continue;const j=c*8+a;
    if(!b[j])out.push({f:i,t:j});else if(own(b[j])!==p){const u=a+dx,w=c+dy;if(u>=0&&u<8&&w>=0&&w<8&&!b[w*8+u])out.push({f:i,t:w*8+u,x:j})}}
  return out}
G.checkers={name:'Checkers',depth:5,
  start:()=>({turn:0,chain:null,quiet:0,b:range(64).map(i=>(i%8+(i/8|0))%2?(i<24?2:i>39?1:0):0)}),
  moves(s){const all=(s.chain===null?range(64):[s.chain]).filter(i=>own(s.b[i])===s.turn).flatMap(i=>steps(s.b,i)),jumps=all.filter(m=>m.x!==undefined);return jumps.length||s.chain!==null?jumps:all},
  play(s,m){let v=s.b[m.f];s.b[m.f]=0;const crown=v<3&&(m.t<8||m.t>55);if(crown)v+=2;s.b[m.t]=v;s.quiet++;
    if(m.x!==undefined){s.b[m.x]=0;s.quiet=0;if(!crown&&steps(s.b,m.t).some(n=>n.x!==undefined)){s.chain=m.t;return}}s.chain=null;s.turn^=1},
  result(s){return !this.moves(s).length?1-s.turn:s.quiet>=80?null:undefined},
  score:(s,p)=>s.b.reduce((n,v)=>v?n+(own(v)===p?1:-1)*(v>2?5:3):n,0)};
const SHAPES=['circle','triangle','cross','square','star'],NUMS=[[1,2,3,4,5,7,8,10,11,12,13,14],[1,2,3,4,5,7,8,10,11,12,13,14],[1,2,3,5,7,10,11,13,14],[1,2,3,5,7,10,11,13,14],[1,2,3,4,5,7,8]];
function take(s,p,n){while(n--){if(!s.deck.length&&s.mode!=='market'){s.deck=s.pile.splice(0,s.pile.length-1)}if(s.deck.length)s.hands[p].push(s.deck.pop())}}
// 2 to 5 players. classic: first empty hand wins. market: when the market ends, the highest total is out
const alive=(s,p,k=1)=>{while(k){p=(p+1)%s.hands.length;if(!s.out[p])k--}return p};
const total=h=>h.reduce((n,c)=>n+c.n,0);
function deal(s,rnd){const d=NUMS.flatMap((ns,i)=>ns.map(n=>({s:SHAPES[i],n}))).concat(range(5).map(()=>({s:'whot',n:20})));
  for(let i=d.length-1;i>0;i--){const j=rnd(i+1);[d[i],d[j]]=[d[j],d[i]]}
  s.hands=s.out.map(o=>o?[]:d.splice(0,5));const k=d.findIndex(c=>![1,2,5,8,14,20].includes(c.n));s.pile=d.splice(k,1);s.deck=d;s.call=null}
function marketEnd(s){if(s.mode!=='market'||s.deck.length||s.done!==undefined)return false;
  const left=s.hands.map((h,i)=>i).filter(i=>!s.out[i]),t=left.map(i=>total(s.hands[i])),high=Math.max(...t);
  if(t.every(x=>x===high)){if(left.length===2){s.done=null;return true}}
  const loser=left[t.indexOf(high)];s.out[loser]=true;s.note='Market finished. Player '+(loser+1)+' is out with '+high+'.';
  const rest=left.filter(i=>i!==loser);if(rest.length===1){s.done=rest[0];return true}
  deal(s,n=>Math.random()*n|0);s.turn=alive(s,loser);return true}
G.whot={name:'Whot',hidden:true,
  start(rnd=n=>Math.random()*n|0,o={}){const n=Math.max(2,Math.min(5,o.players||2)),s={turn:0,mode:o.mode==='market'?'market':'classic',out:Array(n).fill(false)};deal(s,rnd);return s},
  moves(s){const top=s.pile[s.pile.length-1],out=[];s.hands[s.turn].forEach((c,i)=>{if(c.n===20)SHAPES.forEach(call=>out.push({i,call}));else if(s.call?c.s===s.call:c.s===top.s||c.n===top.n)out.push({i})});
    // The draw market is always tappable. The top discard can also be collected
    // into the hand; leave at least one card in the discard pile as its new top.
    out.push({d:1});if(s.pile.length>1)out.push({p:1});return out},
  play(s,m){const p=s.turn;if(m.d){take(s,p,1);if(!marketEnd(s))s.turn=alive(s,p);return}
    if(m.p){const picked=s.pile.pop();s.hands[p].push(picked);if(!marketEnd(s))s.turn=alive(s,p);return}
    const[c]=s.hands[p].splice(m.i,1);s.pile.push(c);s.call=c.n===20?m.call:null;if(!s.hands[p].length){s.done=p;return}
    if(c.n===2||c.n===5){take(s,alive(s,p),c.n===2?2:3);s.turn=alive(s,p,2)}
    else if(c.n===14){s.hands.forEach((_,i)=>{if(i!==p&&!s.out[i])take(s,i,1)})}
    else if(c.n===8)s.turn=alive(s,p,2);else if(c.n!==1)s.turn=alive(s,p);
    marketEnd(s)},
  result:s=>s.done};
G.whot.penalty=(s,p)=>{take(s,p,3);marketEnd(s)};
G.whot.help='Play a matching shape or number. Tap the draw pile to draw, or tap the top discard to pick it up. Call LAST CARD when you have one card left.';
G.tictactoe.help='Make a line of three to score. First to 5 points wins.';G.four.help='Tap a column. Connect four to win.';G.checkers.help='Tap your piece, then a green square. Captures are compulsory.';
if(typeof document!=='undefined'){const st=document.createElement('style');st.textContent=`
.wc{position:relative}.cn{position:absolute;left:5px;top:3px;font-size:14px;line-height:13px;text-align:center}.cn.low{left:auto;top:auto;right:5px;bottom:3px;transform:rotate(180deg)}
.felt{background:radial-gradient(circle,#1f6b4a,#0b3323);border:8px solid #4a2a12;border-radius:20px;padding:8px;box-shadow:inset 0 0 30px #0009}
.wc{width:68px;height:100px;border-radius:10px;border:1px solid #cbb;background:repeating-linear-gradient(45deg,#0000 0 2px,#8b1e2d08 2px 4px),linear-gradient(150deg,#fff,#efe3c8);box-shadow:0 4px 8px #0007;color:#8b1e2d;font:700 18px Georgia,serif;transition:transform .15s}
.wc:not(.dim):hover,.wc:not(.dim):active{transform:translateY(-8px)}.dim{filter:brightness(.6)}.pile{transform:rotate(-5deg);box-shadow:-5px 3px 0 #e6d9bd,0 8px 14px #0009}.back.mini{border-width:2px;border-radius:5px;box-shadow:0 2px 4px #0008}
.drop{animation:drop .3s ease-out}@keyframes drop{from{transform:translateY(90px) rotate(20deg) scale(1.2)}to{transform:rotate(-5deg)}}
@keyframes smWinPulse{from{filter:brightness(1);transform:scale(1)}to{filter:brightness(1.8);transform:scale(.94)}}@keyframes smWinPop{from{opacity:0;transform:scale(.65)}to{opacity:1;transform:scale(1)}}\n.back{width:68px;height:100px;border-radius:10px;border:3px solid #e0ab46;background:radial-gradient(#14523a,#06261a);box-shadow:3px 3px 0 #fdf6e6,6px 6px 10px #0008;color:#fff;font:700 13px system-ui}`;document.head.append(st)}
for(const t of Object.values(G))t.view=(s,p)=>t.hidden?{market:s.deck.length,mode:s.mode,note:s.note,hand:s.hands[p],mine:total(s.hands[p]),others:s.hands.map((h,i)=>({i,n:h.length,total:total(h),out:s.out[i]})).filter(x=>x.i!==p),other:Math.min(...s.hands.filter((h,i)=>i!==p&&!s.out[i]).map(h=>h.length)),top:s.pile[s.pile.length-1],call:s.call}:{b:s.b};
G.tictactoe.view=(s,p)=>({b:s.b,score:[s.score[p],s.score[1-p]],lastWin:s.lastWin||[]});
function search(t,s,d,a,b){const r=t.result(s);if(r!==undefined)return r===null?0:r===s.turn?1000+d:-1000-d;if(!d)return t.score(s,s.turn);
  for(const m of t.moves(s)){const n=structuredClone(s);t.play(n,m);const v=n.turn===s.turn?search(t,n,d-1,a,b):-search(t,n,d-1,-b,-a);if(v>=b)return v;if(v>a)a=v}return a}
// Optional sandbox profiles add controllable skill and personality without changing live-game rules.
G.bot=(type,s,profile={})=>{const t=G[type],skill=Math.max(1,Math.min(5,Number(profile.skill)||4)),style=profile.style||'balanced';
  const moves=t.moves(s);if(!moves.length)return null;
  const mistake=[.48,.32,.19,.08,.015][skill-1];
  const randomPick=()=>moves[Math.random()*moves.length|0];
  if(Math.random()<mistake||style==='unpredictable'&&Math.random()<.28)return randomPick();
  let best;
  if(t.hidden){const h=s.hands[s.turn],common=x=>h.filter(c=>c.s===x).length;
    const ranked=moves.map(m=>({m,v:(m.d?-3:0)+(m.p?-2:0)+(m.call?common(m.call)*1.5:0)+(m.i!==undefined?(h[m.i].n===20?-2:[2,5,14].includes(h[m.i].n)?2:0):0)+Math.random()*.25})).sort((a,b)=>b.v-a.v);
    best=ranked[0].m;if(style==='aggressive'){const action=ranked.find(x=>x.m.i!==undefined&&[2,5,14,20].includes(h[x.m.i]?.n));if(action)best=action.m}
    if(skill<=2&&Math.random()<.25)best=randomPick();return best;
  }
  if(t.smart)best=t.smart(s);else{let top=-1e9;for(const m of moves){const n=structuredClone(s);t.play(n,m);const v=n.turn===s.turn?search(t,n,t.depth-1,top,1e9):-search(t,n,t.depth-1,-1e9,-top);if(v>top){top=v;best=m}}}
  if(style==='aggressive'){
    const tactical=moves.filter(m=>m.x!==undefined);if(tactical.length&&Math.random()<.8)best=tactical[Math.random()*tactical.length|0];
  }else if(style==='defensive'&&moves.length>1){
    const safe=moves.filter(m=>{const n=structuredClone(s);t.play(n,m);return t.result(n)===undefined});if(safe.length)best=safe[Math.random()*safe.length|0];
  }
  if(skill<=2&&Math.random()<.35)best=randomPick();return best};
// screens: me is 0 or 1, moves is empty when it is not your turn
let picked=null,seen={};
let ac;
const quiet=()=>typeof localStorage!=='undefined'&&localStorage.muted==='1';
// short bursts of filtered noise sound like wood and card, not like electronic beeps
function noise(freq,len,delay=0){if(quiet()||!window.AudioContext)return;ac||=new AudioContext();ac.resume();const n=ac.sampleRate*len|0,b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**6;const src=ac.createBufferSource(),f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=1.4;src.buffer=b;src.connect(f).connect(ac.destination);src.start(ac.currentTime+delay)}
const slap=()=>noise(1900,.09);
// your own recording (pick2.mp3 and so on) is used if uploaded, otherwise the phone's built-in voice
const LINES={circle:'I need circle',triangle:'I need triangle',cross:'I need cross',square:'I need square',star:'I need star',pick2:'Pick two',pick3:'Pick three',
  holdon:'Hold on',suspension:'Suspension',market:'General market',lastcard:'Last card',checkup:'Check up',check:'Check',win:'You win',lose:'You lose',turn:'Your turn',draw:'Card drawn',played:'Card played'};
let activeAudio=null,voiceToken=0;
function speak(name){return new Promise(done=>{if(!window.speechSynthesis||!LINES[name])return done();
  const token=++voiceToken;try{speechSynthesis.cancel()}catch{}
  const u=new SpeechSynthesisUtterance(LINES[name]),voices=speechSynthesis.getVoices();
  const v=voices.find(x=>/en[-_]NG/i.test(x.lang))||voices.find(x=>/^en/i.test(x.lang));if(v){u.voice=v;u.lang=v.lang}
  u.rate=1.22;u.pitch=1;let settled=false;const finish=()=>{if(settled)return;settled=true;done()};
  u.onend=finish;u.onerror=finish;speechSynthesis.speak(u);setTimeout(()=>{if(token===voiceToken)finish()},2600)})}
function call(name){if(quiet()||typeof Audio==='undefined')return;
  // New game events take priority: never let an old announcement delay the current one.
  if(activeAudio){activeAudio.pause();activeAudio.currentTime=0;activeAudio=null}
  try{speechSynthesis.cancel()}catch{}
  const a=new Audio('/snd/'+name);activeAudio=a;a.preload='auto';a.playbackRate=1.22;let failed=false;
  const fallback=()=>{if(failed)return;failed=true;if(activeAudio===a)activeAudio=null;speak(name)};
  a.onended=()=>{if(activeAudio===a)activeAudio=null};a.onerror=fallback;a.play().catch(fallback);
  setTimeout(()=>{if(activeAudio===a&&a.readyState<2)fallback()},700)}
if(typeof window!=='undefined')window.Sfx={call,slap,knock:(d=0)=>noise(420,.12,d),muted:quiet};
function announce(v){const key=v.top.s+v.top.n,fresh=key!==seen.key,drew=v.hand.length>seen.hand||v.other>seen.other;
  if(fresh||drew)slap();
  if(fresh&&seen.key){const words={1:'holdon',2:'pick2',5:'pick3',8:'suspension',14:'market'}[v.top.n];
    if(!v.hand.length||!v.other)call('checkup');else if(v.top.n===20&&v.call)call(v.call);else if(words)call(words)}
  seen={key,hand:v.hand.length,other:v.other};return fresh}
G.render=(el,type,v,moves,me,send)=>{
 const make=(tag,css,kids=[])=>{const e=document.createElement(tag);e.style.cssText=css;e.append(...kids);return e};
 const btn=(css,kids,on)=>{const e=make('button','min-height:0;padding:0;border:0;cursor:pointer;'+css,kids);e.type='button';e.onclick=on||null;return e};
 const grid=(n,cells)=>make('div',`display:grid;grid-template-columns:repeat(${n},minmax(0,1fr));gap:4px;width:100%;margin:8px auto`,cells);
 const panel=(label,value)=>make('div','flex:1;min-width:0;text-align:center;background:#08090d;border:1px solid #d9ae38;border-radius:12px;padding:8px;color:#fff',[label,make('b','display:block;font-size:clamp(18px,4vw,28px);color:#ffd52a',[String(value)])]);
 if(type==='tictactoe'){
  const wins=new Set(v.lastWin||[]);
  const cells=v.b.map((x,i)=>btn(`aspect-ratio:1;min-width:0;border-radius:6px;border:1px solid ${wins.has(i)?'#ffe45c':'#555'};background:${wins.has(i)?'linear-gradient(145deg,#715400,#17120a)':'#080a10'};color:${x===1?'#ffd21f':'#ff354b'};font-size:clamp(14px,4vw,28px);font-weight:900;box-shadow:${wins.has(i)?'0 0 12px #ffd21f,inset 0 0 10px #ffdc42':'inset 0 0 5px #ffffff18'};${wins.has(i)?'animation:smWinPulse .8s ease-in-out infinite alternate;':''}`,[x?(x===1?'×':'○'):''],()=>moves.includes(i)&&send(i)));
  const board=grid(10,cells);board.style.cssText+=';gap:3px;padding:clamp(5px,1vw,10px);background:linear-gradient(145deg,#292b33,#08090e);border:3px solid #d9ae38;border-radius:16px;box-shadow:0 0 18px #000a,0 0 8px #e5bd42';
  el.replaceChildren(make('div','display:flex;gap:8px',[panel('You',v.score[0]),panel('Opponent',v.score[1])]),make('p','text-align:center;font-weight:800;color:#ffd52a;margin:8px 0',[v.lastWin?.length?'★ LINE SCORED! ★':'Complete a line of 3 to score · First to 5 wins']),board);
  if(v.lastWin?.length)el.append(make('div','text-align:center;font-size:clamp(18px,4vw,28px);font-weight:900;color:#ffe45c;text-shadow:0 0 12px #ffd21f;animation:smWinPop .55s ease-out',['★ POINT! ★']));
 }
 if(type==='four'){
  const cells=v.b.map((x,i)=>btn(`aspect-ratio:1;min-width:0;border-radius:50%;background:${x===1?'radial-gradient(circle at 32% 25%,#fff7,#ff3030 35%,#9a0011 85%)':x===2?'radial-gradient(circle at 32% 25%,#fff9,#ffe21d 38%,#a86c00 90%)':'radial-gradient(circle,#050d35,#00051b)'};border:2px solid #1a58c5;box-shadow:inset 0 2px 6px #0009`,[],()=>moves.includes(i%7)&&send(i%7)));
  const board=grid(7,cells);board.style.cssText+=';gap:clamp(3px,1vw,8px);padding:clamp(6px,1.5vw,14px);background:linear-gradient(#2474ef,#063caa);border:4px solid #6ba6ff;border-radius:14px;box-shadow:0 12px 22px #0009';el.replaceChildren(board);
 }
 if(type==='checkers'){
  let picked=null;const left=p=>v.b.filter(x=>x&&own(x)===p).length;
  const draw=()=>{const cells=range(64).map(k=>{const i=me?63-k:k,x=v.b[i],goal=moves.find(m=>m.f===picked&&m.t===i);
   const piece=x?make('span',`display:grid;place-items:center;width:82%;aspect-ratio:1;margin:auto;border-radius:50%;border:3px solid ${own(x)?'#777':'#fff0b0'};background:${own(x)?'radial-gradient(circle at 30% 25%,#555,#050505 70%)':'radial-gradient(circle at 30% 25%,#fff,#e8d9ad 70%,#9b8755)'};box-shadow:0 4px 7px #0009;color:${own(x)?'#ffd75a':'#8b6415'};font-weight:900;font-size:clamp(12px,3vw,22px}`,[x>2?'♛':'']):null;
   return btn(`aspect-ratio:1;background:${(i%8+(i/8|0))%2?'#70401f':'#f0cc91'};${picked===i?'outline:3px solid #36e28a;outline-offset:-3px;':''}${goal?'box-shadow:inset 0 0 0 4px #36e28a;':''}`,piece?[piece]:[],()=>{if(goal){const m=goal;picked=null;send(m)}else{picked=moves.some(m=>m.f===i)?i:null;draw()}})});
   const board=grid(8,cells);board.style.cssText+=';gap:0;padding:5px;background:#3b1d0c;border:4px solid #c58b3b;border-radius:10px;max-width:min(88vw,680px)';
   el.replaceChildren(make('div','display:flex;gap:8px;margin-bottom:8px',[panel('Your pieces',left(me)),panel('Opponent pieces',left(1-me))]),board)};draw();
 }
 if(type==='whot'){
  const shapes={circle:'●',triangle:'▲',cross:'✚',square:'■',star:'★',whot:'♞'},colors={circle:'#1687e8',triangle:'#e53a35',cross:'#a52bd3',square:'#1677d2',star:'#e5ad16',whot:'#111'};
  el.className='felt';
  const card=(c,on,dim=false,small=false)=>{const e=make(on?'button':'div',`position:relative;flex:0 0 auto;width:${small?'clamp(30px,7vw,52px)':'clamp(54px,10vw,78px)'};height:${small?'clamp(46px,10vw,72px)':'clamp(82px,15vw,116px)'};border-radius:10px;border:2px solid #d8c89b;background:linear-gradient(145deg,#fffef3,#e7d8b7);color:${colors[c.s]||'#222'};box-shadow:0 4px 8px #0008;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-weight:900;cursor:${on?'pointer':'default'};${dim?'opacity:.48;filter:saturate(.55);':''}`,[make('span','position:absolute;left:5px;top:3px;font-size:11px',[c.n===20?'W':String(c.n)]),make('span','font-size:clamp(22px,5vw,40px);line-height:1',[shapes[c.s]||'★']),make('b','font-size:clamp(10px,2vw,14px)',[c.n===20?'WHOT':c.s.toUpperCase()]),make('span','position:absolute;right:5px;bottom:3px;font-size:11px;transform:rotate(180deg)',[c.n===20?'W':String(c.n)])]);if(on){e.type='button';e.onclick=on;e.disabled=!!dim}return e};
  const row=kids=>make('div','display:flex;flex-wrap:wrap;gap:clamp(4px,1vw,9px);justify-content:center;align-items:center;margin:8px 0',kids);
  const canPickup=moves.some(x=>x.p);
  const top=card(v.top,canPickup?()=>send({p:1}):null,false,true);top.style.transform='rotate(-3deg)';
  if(canPickup){top.title='Pick up this played card';top.setAttribute('aria-label','Pick up the top discard card into your hand')}

  const deck=btn('width:clamp(58px,10vw,78px);height:clamp(86px,15vw,116px);border:3px solid #e0b64b;border-radius:10px;background:repeating-linear-gradient(45deg,#073d2b,#073d2b 5px,#0d583c 5px,#0d583c 10px);color:#ffe18a;font-weight:900;box-shadow:4px 5px 0 #e8d8b8,0 8px 12px #0009;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px',[make('span','font-size:24px',['♞']),make('b','font-size:12px',['MARKET / DRAW']),make('span','font-size:12px',[String(v.market)])],()=>{const m=moves.find(x=>x.d);if(m)send(m)});deck.disabled=!moves.some(x=>x.d);deck.style.opacity=deck.disabled?'.45':'1';deck.style.cursor=deck.disabled?'not-allowed':'pointer';
  const opponents=v.others.map(x=>make('div','flex:1;min-width:90px;background:#061c14;border:1px solid #caa54d;border-radius:10px;padding:7px;text-align:center;color:#fff',[make('b','display:block;font-size:12px',[`Player ${x.i+1}`]),make('div','display:flex;justify-content:center;gap:2px;margin:4px 0',range(Math.min(x.n,5)).map(()=>make('span','width:13px;height:20px;border:1px solid #d8b75d;border-radius:3px;background:linear-gradient(135deg,#073d2b,#02170f)'))),make('strong','display:block;color:#ffd84b',[`${x.n} cards`]),make('small','color:#ddd',[v.mode==='market'?`Total: ${x.total}`:x.out?'Out':'In play'])]));
  const info=make('div','text-align:center;color:#fff;font-size:13px;margin:5px 0',[`${v.mode==='market'?'MARKET FINISH':'CLASSIC'} · ${v.market} cards in draw pile${v.call?' · Called shape: '+v.call.toUpperCase():''}${v.note?' · '+v.note:''}`]);
  const choose=make('div','display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:6px 0');
  const hand=row(v.hand.map((c,i)=>{const legal=moves.filter(m=>m.i===i);return card(c,()=>{if(!legal.length)return;if(c.n!==20)send(legal[0]);else choose.replaceChildren(...legal.map(m=>btn('padding:9px 12px;border-radius:8px;background:#e0ab46;color:#111;font-weight:800',[m.call.toUpperCase()],()=>send(m))))},!legal.length)}));
  const table=make('div','display:flex;align-items:center;justify-content:center;gap:clamp(18px,5vw,44px);flex-wrap:wrap;padding:10px;background:#062d20;border:2px solid #a47a32;border-radius:14px;margin:8px 0',[make('div','text-align:center;color:#fff',[deck,make('small','display:block;margin-top:8px',['Draw pile'])]),make('div','text-align:center;color:#fff',[top,make('small','display:block;margin-top:8px',[canPickup?'Discard pile · tap to pick up':'Discard pile'])])]);
  el.replaceChildren(make('div','display:flex;gap:8px;flex-wrap:wrap;justify-content:space-around',opponents),info,table,choose,make('p','text-align:center;color:#ffd84b;font-weight:900;margin:8px 0',[`YOUR HAND · ${v.hand.length} CARDS${v.mode==='market'?' · TOTAL '+v.mine:''}`]),hand);
 }
};
if(typeof module!=='undefined')module.exports=G;else window.Games=G;
})();
