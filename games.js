// rules, computer player and screens for the non-chess games (used by the server and the browser)
(function(){
const G={},range=n=>[...Array(n).keys()];
const line=(b,w,h,n)=>{for(let i=0;i<b.length;i++){if(!b[i])continue;const x=i%w,y=i/w|0;for(const[dx,dy]of[[1,0],[0,1],[1,1],[-1,1]]){let k=1;while(k<n&&x+dx*k>=0&&x+dx*k<w&&y+dy*k<h&&b[i+dy*k*w+dx*k]===b[i])k++;if(k===n)return b[i]-1}}return b.every(Boolean)?null:undefined};
// 10x10: every new line of three scores a point, first to five wins
const DIRS=[[1,0],[0,1],[1,1],[-1,1]];
function run(b,i,v,d,used){const[dx,dy]=DIRS[d],cells=[i];for(const k of[1,-1])for(let n=1;;n++){const x=i%10+dx*n*k,y=(i/10|0)+dy*n*k,j=y*10+x;
  if(x<0||x>9||y<0||y>9||b[j]!==v||used[j]&1<<d)break;cells.push(j)}return cells}
G.tictactoe={name:'Tic Tac Toe',start:()=>({turn:0,b:Array(100).fill(0),used:Array(100).fill(0),score:[0,0]}),moves:s=>range(100).filter(i=>!s.b[i]),
  play(s,m){const v=s.turn+1;s.b[m]=v;DIRS.forEach((_,d)=>{const c=run(s.b,m,v,d,s.used);if(c.length>=3){s.score[s.turn]++;c.forEach(j=>s.used[j]|=1<<d)}});s.turn^=1},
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
  moves(s){const top=s.pile[s.pile.length-1],out=[];s.hands[s.turn].forEach((c,i)=>{if(c.n===20)SHAPES.forEach(call=>out.push({i,call}));else if(s.call?c.s===s.call:c.s===top.s||c.n===top.n)out.push({i})});out.push({d:1});return out},
  play(s,m){const p=s.turn;if(m.d){take(s,p,1);if(!marketEnd(s))s.turn=alive(s,p);return}
    const[c]=s.hands[p].splice(m.i,1);s.pile.push(c);s.call=c.n===20?m.call:null;if(!s.hands[p].length){s.done=p;return}
    if(c.n===2||c.n===5){take(s,alive(s,p),c.n===2?2:3);s.turn=alive(s,p,2)}
    else if(c.n===14){s.hands.forEach((_,i)=>{if(i!==p&&!s.out[i])take(s,i,1)})}
    else if(c.n===8)s.turn=alive(s,p,2);else if(c.n!==1)s.turn=alive(s,p);
    marketEnd(s)},
  result:s=>s.done};
G.whot.penalty=(s,p)=>{take(s,p,3);marketEnd(s)};
G.whot.help='Match the shape or number. Stuck? Tap the deck. At one card, tap LAST CARD.';
G.tictactoe.help='Make a line of three to score. First to 5 points wins.';G.four.help='Tap a column. Connect four to win.';G.checkers.help='Tap your piece, then a green square. Captures are compulsory.';
if(typeof document!=='undefined'){const st=document.createElement('style');st.textContent=`
.wc{position:relative}.cn{position:absolute;left:5px;top:3px;font-size:14px;line-height:13px;text-align:center}.cn.low{left:auto;top:auto;right:5px;bottom:3px;transform:rotate(180deg)}
.felt{background:radial-gradient(circle,#1f6b4a,#0b3323);border:8px solid #4a2a12;border-radius:20px;padding:8px;box-shadow:inset 0 0 30px #0009}
.wc{width:68px;height:100px;border-radius:10px;border:1px solid #cbb;background:repeating-linear-gradient(45deg,#0000 0 2px,#8b1e2d08 2px 4px),linear-gradient(150deg,#fff,#efe3c8);box-shadow:0 4px 8px #0007;color:#8b1e2d;font:700 18px Georgia,serif;transition:transform .15s}
.wc:not(.dim):hover,.wc:not(.dim):active{transform:translateY(-8px)}.dim{filter:brightness(.6)}.pile{transform:rotate(-5deg);box-shadow:-5px 3px 0 #e6d9bd,0 8px 14px #0009}.back.mini{border-width:2px;border-radius:5px;box-shadow:0 2px 4px #0008}
.drop{animation:drop .3s ease-out}@keyframes drop{from{transform:translateY(90px) rotate(20deg) scale(1.2)}to{transform:rotate(-5deg)}}
.back{width:68px;height:100px;border-radius:10px;border:3px solid #e0ab46;background:radial-gradient(#14523a,#06261a);box-shadow:3px 3px 0 #fdf6e6,6px 6px 10px #0008;color:#fff;font:700 13px system-ui}`;document.head.append(st)}
for(const t of Object.values(G))t.view=(s,p)=>t.hidden?{market:s.deck.length,mode:s.mode,note:s.note,hand:s.hands[p],mine:total(s.hands[p]),others:s.hands.map((h,i)=>({i,n:h.length,out:s.out[i]})).filter(x=>x.i!==p),other:Math.min(...s.hands.filter((h,i)=>i!==p&&!s.out[i]).map(h=>h.length)),top:s.pile[s.pile.length-1],call:s.call}:{b:s.b};
G.tictactoe.view=(s,p)=>({b:s.b,score:[s.score[p],s.score[1-p]]});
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
    const ranked=moves.map(m=>({m,v:(m.d?-3:0)+(m.call?common(m.call)*1.5:0)+(m.i!==undefined?(h[m.i].n===20?-2:[2,5,14].includes(h[m.i].n)?2:0):0)+Math.random()*.25})).sort((a,b)=>b.v-a.v);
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
  holdon:'Hold on',suspension:'Suspension',market:'General market',lastcard:'Last card',checkup:'Check up',check:'Check',win:'You win',lose:'You lose'};
let queue=Promise.resolve();
function speak(name){return new Promise(done=>{if(!window.speechSynthesis||!LINES[name])return done();
  const u=new SpeechSynthesisUtterance(LINES[name]),voices=speechSynthesis.getVoices();
  const v=voices.find(x=>/en[-_]NG/i.test(x.lang))||voices.find(x=>/^en/i.test(x.lang));if(v){u.voice=v;u.lang=v.lang}
  u.onend=u.onerror=done;speechSynthesis.speak(u);setTimeout(done,3000)})}
function call(name){if(quiet()||typeof Audio==='undefined')return;queue=queue.then(()=>new Promise(done=>{const a=new Audio('/snd/'+name);let failed=false;
  const fallback=()=>{if(failed)return;failed=true;speak(name).then(done)};
  a.onended=done;a.onerror=fallback;a.play().catch(fallback);setTimeout(done,4000)}))}
if(typeof window!=='undefined')window.Sfx={call,slap,knock:(d=0)=>noise(420,.12,d),muted:quiet};
function announce(v){const key=v.top.s+v.top.n,fresh=key!==seen.key,drew=v.hand.length>seen.hand||v.other>seen.other;
  if(fresh||drew)slap();
  if(fresh&&seen.key){const words={1:'holdon',2:'pick2',5:'pick3',8:'suspension',14:'market'}[v.top.n];
    if(!v.hand.length||!v.other)call('checkup');else if(v.top.n===20&&v.call)call(v.call);else if(words)call(words)}
  seen={key,hand:v.hand.length,other:v.other};return fresh}
G.render=(el,type,v,moves,me,send)=>{
  const make=(tag,css,kids=[])=>{const e=document.createElement(tag);e.style.cssText=css;e.append(...kids);return e};
  const btn=(css,kids,on)=>{const e=make('button','min-height:0;padding:0;border:0;cursor:pointer;'+css,kids);e.onclick=on||null;return e};
  const disc=(c,extra='')=>make('span',`display:block;width:76%;aspect-ratio:1;margin:auto;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff9,${c} 45%,#0008 130%),${c};box-shadow:inset 0 -4px 6px #0006;color:#ffd76a;font:700 18px serif;display:grid;place-items:center;${extra}`,extra?[]:[]);
  const color=p=>p?'#1b1b1b':'#f3ead2',grid=(n,cells)=>make('div',`display:grid;grid-template-columns:repeat(${n},1fr);gap:${n===8?0:6}px;margin:8px 0`,cells);
  if(type==='tictactoe'){const g=grid(10,v.b.map((x,i)=>btn('aspect-ratio:1;border-radius:4px;background:var(--'+(x?'xo'[x-1]:'tile')+') center/cover;font-size:0;font:0/0 clamp(16px,6vw,28px) system-ui;color:'+(x===1?'#ffd21f':'#ff2d2d'),[x?'XO'[x-1]:''],()=>moves.includes(i)&&send(i))));
    g.style.cssText+=';gap:2px;padding:6px;background:#15151c;border:2px solid #e0ab46;border-radius:14px';el.replaceChildren(make('p','text-align:center;font-weight:700',[`You ${v.score[0]}  -  ${v.score[1]} Opponent (first to 5)`]),g)}
  if(type==='four')el.replaceChildren(make('div','background:linear-gradient(#1d5fe0,#0b3aa0);border-radius:14px;padding:6px;border-bottom:14px solid #082a78;box-shadow:0 12px 20px #0009',[grid(7,v.b.map((x,i)=>btn('aspect-ratio:1;background:#1d4f8f;border-radius:8px',[make('span',`display:block;width:90%;aspect-ratio:1;margin:auto;background:var(--${x===1?'red':x?'yellow':'hole'}) center/contain no-repeat`)],()=>moves.includes(i%7)&&send(i%7))))]));
  if(type==='checkers'){const left=p=>v.b.filter(x=>own(x)===p).length,panel=(t,n)=>make('div','flex:1;text-align:center;background:#0b0b0e;border:1px solid #e0ab46;border-radius:12px;padding:6px',[t+' pieces: '+n]);
    const draw=()=>el.replaceChildren(make('div','display:flex;gap:8px',[panel('Your',left(me)),panel('Opponent',left(1-me))]),make('div','border:10px solid #5a2f14;outline:2px solid #e0ab46;border-radius:8px;box-shadow:0 14px 22px #000a',[grid(8,range(64).map(k=>{const i=me?63-k:k,x=v.b[i],goal=moves.find(m=>m.f===picked&&m.t===i);
      const piece=x?make('span',`display:grid;place-items:center;width:90%;aspect-ratio:1;margin:auto;color:#d4a017;font:700 18px serif;background:var(--${own(x)?'black':'white'}) center/contain no-repeat`):null;if(piece&&x>2)piece.textContent='K';
      return btn(`aspect-ratio:1;border-radius:0;background:var(--${(i%8+(i/8|0))%2?'dark':'light'}) center/cover;${picked===i?'outline:3px solid #3ddc97;':''}${goal?'box-shadow:inset 0 0 0 4px #3ddc97;':''}`,piece?[piece]:[],
        ()=>{if(goal){picked=null;send(goal)}else{picked=moves.some(m=>m.f===i)?i:null;draw()}})}))]));draw()}
  if(type==='whot'){const sym={circle:'<circle cx="12" cy="12" r="9"/>',triangle:'<path d="M12 3l10 18H2z"/>',cross:'<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',square:'<path d="M4 4h16v16H4z"/>',star:'<path d="M12 2l3 7h7l-6 4.500 3 8-7-5-7 5 3-8-6-4.500h7z"/>'};
    el.className='felt';const card=(c,on,dim)=>{const e=btn('',[],on);e.className=dim?'wc dim':'wc';
      const draw=z=>sym[c.s]?`<svg viewBox="0 0 24 24" width="${z}" height="${z}" fill="currentColor">${sym[c.s]}</svg>`:'';const corner=`<span class="cn">${c.n}<br>${draw(11)}</span>`;
      e.innerHTML=corner+(c.s==='star'?`<span style="position:relative;display:block">${draw(40)}<b style="position:absolute;inset:0;display:grid;place-items:center;color:#fff;font-size:12px">${c.n*2}</b></span>`:draw(40)||'<b>WHOT</b>')+corner.replace('"cn"','"cn low"');return e};
    const row=k=>make('div','display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center;margin:12px 0',k);
    const market=btn('',['MARKET '+v.market],()=>moves.some(m=>m.d)&&send({d:1}));market.className='back';
    const choose=make('div',''),fresh=announce(v);
    const top=card(v.top);top.classList.add('pile');if(fresh)top.classList.add('drop');
    const fan=make('div','display:flex;justify-content:center;margin:6px 0 2px',range(Math.min(v.other,10)).map(k=>{const e=make('span',`width:34px;height:50px;margin-left:-14px;transform:rotate(${(k-(Math.min(v.other,10)-1)/2)*6}deg)`);e.className='back mini';return e}));
    el.replaceChildren(fan,make('p','text-align:center;font-weight:700',[v.others.map(x=>`Player ${x.i+1}: ${x.out?'out':x.n+' cards'}`).join('  ·  ')+(v.call?`. Called: ${v.call}`:'')+(v.mode==='market'?`. Your total: ${v.mine}`:'')+(v.note?'. '+v.note:'')]),row([top,market]),choose,
      row(v.hand.map((c,i)=>{const mine=moves.filter(m=>m.i===i);return card(c,()=>{if(!mine.length)return;if(c.n!==20)return send(mine[0]);
        choose.replaceChildren(row(mine.map(m=>btn('padding:10px;border-radius:8px;background:#e0ab46',[m.call],()=>send(m)))))},!mine.length)})))}
};
if(typeof module!=='undefined')module.exports=G;else window.Games=G;
})();
