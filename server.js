const G=require('./games.js');
const express=require('express'),http=require('http'),crypto=require('crypto'),fs=require('fs');
const {Server}=require('socket.io'),{Chess}=require('chess.js');
const KEY=process.env.PAYSTACK_SECRET_KEY, BASE=process.env.BASE_URL||'http://localhost:3000';
if(!KEY)throw new Error('Set PAYSTACK_SECRET_KEY in .env');
const FEE=0.10, CLOCK=300000;
// data lives in Postgres (DATABASE_URL), or in db.json when testing on your own computer
const db={users:{},payments:{},withdrawals:[],active:{},games:[],visits:{}};
const pool=process.env.DATABASE_URL?new (require('pg').Pool)({connectionString:process.env.DATABASE_URL}):null;
pool?.on('error',e=>console.error('database',e.message));
let saving=Promise.resolve(),queued=false;
function save(){
  if(!pool){fs.writeFileSync('db.tmp',JSON.stringify(db));return fs.renameSync('db.tmp','db.json')}
  if(queued)return;queued=true;
  saving=saving.then(()=>{queued=false;return pool.query('insert into app_state(id,data) values(1,$1) on conflict(id) do update set data=$1',[JSON.stringify(db)])})
    .catch(e=>{console.error('save failed',e.message);setTimeout(save,3000)});
}
// resolves only once the data is really stored, so money is never sent before the debit is saved
function flush(){
  if(!pool)return Promise.resolve(save());
  const p=saving.then(()=>pool.query('insert into app_state(id,data) values(1,$1) on conflict(id) do update set data=$1',[JSON.stringify(db)]));
  saving=p.catch(()=>{});return p;
}
// rebuild a balance from the records: deposits, game results, withdrawals and stakes in play
function expected(email){
  let n=0;
  for(const p of Object.values(db.payments))if(p.email===email&&p.done)n+=p.amount;
  for(const w of db.withdrawals)if(w.email===email&&w.status!=='refunded')n-=w.amount;
  for(const g of db.games)if(g.winner&&g.players.includes(email))n+=g.winner===email?g.paid-g.stake:-g.stake;
  for(const g of Object.values(db.active))if(g.players.includes(email))n-=g.stake;
  return n;
}
const DAILY=Number(process.env.DAILY_WITHDRAW_LIMIT||50000)*100;
async function init(){
  if(pool){await pool.query('create table if not exists app_state(id int primary key,data jsonb not null)');
    Object.assign(db,(await pool.query('select data from app_state where id=1')).rows[0]?.data)}
  else if(fs.existsSync('db.json'))Object.assign(db,JSON.parse(fs.readFileSync('db.json')));
  // money is always integer kobo; refund games cut off by a restart
  for(const g of Object.values(db.active))for(const e of g.players)db.users[e].balance+=g.stake;
  db.active={};db.sessions||={};save();
}
process.on('SIGTERM',()=>saving.finally(()=>process.exit(0)));

const app=express(),server=http.createServer(app),io=new Server(server);
app.use(express.json({verify:(req,_res,buf)=>{req.raw=buf}}));
// visit counter: page views and unique visitors per day
const today=()=>new Date(Date.now()+3600000).toISOString().slice(0,10); // Nigeria time
app.set('trust proxy',true);
app.use((q,r,next)=>{
  if(q.method==='GET'&&['/','/practice.html'].includes(q.path)&&!/bot|crawl|spider|curl|render/i.test(q.get('user-agent')||'')){
    const d=today(),v=db.visits[d]||={views:0,visitors:0,seen:[]},id=key(d+q.ip+q.get('user-agent')).slice(0,16);
    v.views++;if(v.seen&&!v.seen.includes(id)){v.seen.push(id);v.visitors++}
    for(const k of Object.keys(db.visits))if(k!==d)delete db.visits[k].seen;
    save();
  }
  next();
});
// admin: needs ADMIN_PASSWORD (12+ characters); five wrong tries locks that address for 15 minutes
const tries=new Map();
function admin(q,r,next){
  const pw=process.env.ADMIN_PASSWORD||'',t=tries.get(q.ip);
  if(t&&t.n>=5&&Date.now()-t.at<900000)return r.status(429).json({error:'Too many tries. Wait 15 minutes.'});
  if(pw.length>=12&&crypto.timingSafeEqual(Buffer.from(key(q.get('x-admin')||'')),Buffer.from(key(pw)))){tries.delete(q.ip);return next()}
  tries.set(q.ip,{n:t&&Date.now()-t.at<900000?t.n+1:1,at:Date.now()});r.status(401).json({error:'Wrong admin password.'});
}
const sum=a=>a.reduce((n,x)=>n+x,0);
app.get('/api/admin',admin,(q,r)=>r.json({
  visits:Object.entries(db.visits).sort().reverse().map(([d,v])=>[d,v.views,v.visitors]),
  earnings:db.earnings||0,
  owed:sum(Object.values(db.users).map(u=>u.balance))+sum(Object.values(db.active).map(g=>g.stake*2)),
  deposits:sum(Object.values(db.payments).filter(p=>p.done).map(p=>p.amount)),
  players:Object.entries(db.users).map(([email,u])=>({email,balance:u.balance,blocked:!!u.blocked})),
  withdrawals:db.withdrawals.slice(-50).reverse(),games:db.games.slice(-50).reverse()}));
app.post('/api/admin/block',admin,(q,r)=>{
  const u=Object.hasOwn(db.users,q.body.email)&&db.users[q.body.email];if(!u)return r.sendStatus(404);
  u.blocked=!!q.body.blocked;
  if(u.blocked)for(const[k,x]of Object.entries(db.sessions||{}))if(x.email===q.body.email)delete db.sessions[k];
  save();r.json({ok:true});
});
// share only the page files, never server.js or db.json
for(const f of ['index.html','app.js','board.js','practice.html','admin.html','games.js','play.html','social.js'])app.get('/'+(f==='index.html'?'':f),(q,r)=>r.sendFile(__dirname+'/'+f));
app.get('/index.html',(q,r)=>r.redirect('/'));
// sign-ins survive restarts and last 30 days; only a hash of each token is stored
db.sessions||={};
const DAY=86400000,key=t=>crypto.createHash('sha256').update(String(t)).digest('hex');
const who=t=>{const x=db.sessions[key(t)];return x&&x.exp>Date.now()&&!db.users[x.email]?.blocked?x.email:undefined};
const hash=(p,s)=>crypto.scryptSync(p,s,32).toString('hex');
const login=email=>{const t=crypto.randomBytes(24).toString('hex');for(const[k,x]of Object.entries(db.sessions))if(x.exp<Date.now())delete db.sessions[k];
  db.sessions[key(t)]={email,exp:Date.now()+30*DAY};save();return t};

// sign-up and password reset are confirmed with a code emailed by Resend
const pending=new Map(), norm=e=>String(e||'').trim().toLowerCase(), find=e=>Object.hasOwn(db.users,e)?db.users[e]:undefined;
const fail=(r,error,code=400)=>r.status(code).json({error});
app.get('/api/config',(q,r)=>r.json({google:process.env.GOOGLE_CLIENT_ID||null}));
app.post('/api/code',async(q,r)=>{
  const email=norm(q.body.email),pw=String(q.body.password||''),reset=!!q.body.reset,old=pending.get(email);
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||pw.length<8)return fail(r,'Enter a valid email and 8+ character password.');
  if(!reset&&!q.body.adult)return fail(r,'You must confirm you are 18 or older.');
  if(!reset&&find(email))return fail(r,'That email already has an account. Sign in or reset your password.');
  if(old&&Date.now()-old.sent<60000)return fail(r,'Wait a minute before asking for another code.',429);
  const code=String(crypto.randomInt(100000,1000000)),salt=crypto.randomBytes(16).toString('hex');
  pending.set(email,{code,salt,hash:hash(pw,salt),reset,sent:Date.now(),tries:0});
  if(reset&&!find(email))return r.json({ok:true}); // don't reveal who has an account
  try{const x=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({from:process.env.EMAIL_FROM||'onboarding@resend.dev',to:email,subject:'Your Chess Stakes code',text:`Your code is ${code}. It expires in 10 minutes. If you did not ask for it, ignore this email.`})});
    if(!x.ok)throw new Error(await x.text());r.json({ok:true});
  }catch(e){console.error(e);pending.delete(email);fail(r,'Could not send the email. Try again.',502)}
});
app.post('/api/verify',(q,r)=>{
  const email=norm(q.body.email),p=pending.get(email);
  if(!p||Date.now()-p.sent>600000||++p.tries>5)return fail(r,'Code expired. Tap Resend code.');
  if(String(q.body.code||'').trim()!==p.code)return fail(r,'Wrong code.');
  pending.delete(email);let u=find(email);
  if(p.reset){if(!u)return fail(r,'Wrong code.');for(const[k,x]of Object.entries(db.sessions))if(x.email===email)delete db.sessions[k]}
  else{if(u)return fail(r,'That email already has an account.');u=db.users[email]={balance:0}}
  Object.assign(u,{salt:p.salt,hash:p.hash,verified:true});r.json({token:login(email)});
});
app.post('/api/login',(q,r)=>{
  const email=norm(q.body.email),u=find(email);
  if(!u?.hash||hash(String(q.body.password||''),u.salt)!==u.hash)return fail(r,'Wrong email or password.',401);
  r.json({token:login(email)});
});
app.post('/api/google',async(q,r)=>{
  let d;try{d=await(await fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(q.body.credential))).json()}catch{}
  const email=norm(d?.email),id=process.env.GOOGLE_CLIENT_ID;
  if(!id||d?.aud!==id||d.email_verified!=='true'||!['accounts.google.com','https://accounts.google.com'].includes(d.iss)||!(email.endsWith('@gmail.com')||d.hd))return fail(r,'Google sign-in failed.',401);
  let u=find(email);
  if(!u){if(!q.body.adult)return fail(r,'Tick "I am 18 or older", then tap the Google button again.');u=db.users[email]={balance:0}}
  if(!u.verified){delete u.hash;delete u.salt;u.verified=true} // drop any password set before the email was proven
  r.json({token:login(email)});
});
const auth=(q,r,next)=>{q.email=who(q.get('x-token'));q.email?next():r.status(401).json({error:'Please sign in again.'})};
app.post('/api/logout',auth,(q,r)=>{delete db.sessions[key(q.get('x-token'))];save();r.json({ok:true})});
app.post('/api/profile',auth,(q,r)=>{
  const name=String(q.body.name||'').trim(),gender=String(q.body.gender||''),avatar=String(q.body.avatar||'');
  if(!/^\w{3,16}$/.test(name)||Object.entries(db.users).some(([e,u])=>e!==q.email&&u.name?.toLowerCase()===name.toLowerCase()))return r.status(400).json({error:'Choose a free username: 3 to 16 letters, numbers or _.'});
  if(!['','male','female'].includes(gender)||avatar&&!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{1,30000}$/.test(avatar))return r.status(400).json({error:'That picture or choice is not valid.'});
  Object.assign(db.users[q.email],{name,gender,avatar});save();r.json({ok:true});
});
app.get('/api/me',auth,(q,r)=>r.json({profile:{name:db.users[q.email].name,gender:db.users[q.email].gender,avatar:db.users[q.email].avatar},email:q.email,balance:db.users[q.email].balance}));

const paystack=async(path,body)=>(await fetch('https://api.paystack.co'+path,{method:body?'POST':'GET',
  headers:{Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:body&&JSON.stringify(body)})).json();
async function credit(ref){
  if(!db.payments[ref]||db.payments[ref].done)return;
  const res=await paystack('/transaction/verify/'+encodeURIComponent(ref)),p=db.payments[ref],d=res.data;
  if(p.done||!d||d.status!=='success'||d.amount!==p.amount||d.currency!=='NGN')return;
  p.done=true;db.users[p.email].balance+=p.amount;save();
}
app.post('/api/deposit',auth,async(q,r)=>{
  const amount=Math.round(Number(q.body.naira)*100);
  if(!(amount>=10000&&amount<=5000000))return r.status(400).json({error:'Deposit ₦100 to ₦50,000.'});
  const reference='cs_'+crypto.randomBytes(12).toString('hex');
  db.payments[reference]={email:q.email,amount,done:false};save();
  try{const res=await paystack('/transaction/initialize',{email:q.email,amount,reference,currency:'NGN',callback_url:BASE+'/paystack/callback'});
    if(!res.status)throw new Error(res.message);r.json({url:res.data.authorization_url});
  }catch(e){r.status(502).json({error:'Paystack did not start the payment. Try again.'})}
});
app.get('/paystack/callback',async(q,r)=>{try{await credit(String(q.query.reference))}catch(e){console.error(e)}r.redirect('/')});
app.post('/paystack/webhook',async(q,r)=>{
  const sig=crypto.createHmac('sha512',KEY).update(q.raw||'').digest('hex');
  if(sig!==q.get('x-paystack-signature'))return r.sendStatus(401);
  try{const ev=q.body.event,d=q.body.data;if(ev==='charge.success')await credit(d.reference);if(ev.startsWith('transfer.'))settle(d.reference,ev.slice(9));r.sendStatus(200)}catch(e){r.sendStatus(500)}
});
// withdrawals through Paystack Transfers (needs a Registered business, a funded balance and transfer OTP off)
function settle(ref,status){
  const w=db.withdrawals.find(w=>w.ref===ref);if(!w||w.status==='refunded')return;
  if(status==='success')w.status='paid';
  if(status==='failed'||status==='reversed'){w.status='refunded';db.users[w.email].balance+=w.amount}
  save();
}
app.get('/api/banks',auth,async(q,r)=>{try{const x=await paystack('/bank?currency=NGN');r.json(x.data.map(b=>[b.code,b.name]))}catch{r.status(502).json({error:'Could not load banks.'})}});
app.post('/api/withdraw',auth,async(q,r)=>{
  const amount=Math.round(Number(q.body.naira)*100),u=db.users[q.email],account=String(q.body.account||''),bank=String(q.body.bank||'');
  if(!(amount>=10000&&amount<=u.balance)||!/^\d{10}$/.test(account)||!bank)return r.status(400).json({error:'Choose a bank, enter a 10-digit account number and ₦100 or more within your balance.'});
  let rec;
  try{rec=await paystack('/transferrecipient',{type:'nuban',name:q.email,account_number:account,bank_code:bank,currency:'NGN'})}catch{}
  if(!rec?.status)return r.status(400).json({error:'Paystack could not confirm that account.'});
  if(u.balance<amount)return r.status(400).json({error:'Not enough balance.'});
  const ref='wd_'+crypto.randomBytes(12).toString('hex');
  if(u.balance!==expected(q.email)){u.blocked=true;save();console.error('BALANCE MISMATCH',q.email,u.balance,expected(q.email));
    return r.status(403).json({error:'Your account is on hold for review. Contact support.'})}
  const day=db.withdrawals.filter(w=>w.email===q.email&&w.status!=='refunded'&&Date.now()-w.at<86400000).reduce((n,w)=>n+w.amount,0);
  if(day+amount>DAILY)return r.status(400).json({error:'That is above the daily withdrawal limit.'});
  const entry={ref,email:q.email,amount,status:'pending',at:Date.now()};u.balance-=amount;db.withdrawals.push(entry);
  try{await flush()}catch{u.balance+=amount;db.withdrawals.splice(db.withdrawals.indexOf(entry),1);return r.status(503).json({error:'Try again shortly. Nothing was withdrawn.'})}
  try{const t=await paystack('/transfer',{source:'balance',amount,recipient:rec.data.recipient_code,reference:ref,reason:'Chess winnings'});
    if(t.status===false){settle(ref,'failed');return r.status(502).json({error:'Withdrawal was rejected. Your balance is unchanged.'})}
  }catch(e){console.error('check transfer',ref,e)} // unknown result: stays pending, never auto-refunded
  r.json({ok:true});
});

const games=new Map();
const busy=e=>[...games.values()].some(g=>g.players.includes(e));
const lobby=()=>io.emit('lobby',[...games.values()].filter(g=>!g.started&&!g.priv).map(g=>({id:g.id,game:g.type==='chess'?`Chess ${g.clock/60000} min`:G[g.type].name,stake:g.stake,host:pub(g.players[0]).name})));
const turnOf=g=>g.type==='chess'?(g.chess.turn()==='w'?0:1):g.s.turn;
function state(g){
  if(g.type!=='chess'){const t=G[g.type],left=[...g.left];if(!g.over)left[g.s.turn]-=Date.now()-g.since;
    return g.sockets.forEach((s,i)=>s.emit('state',{id:g.id,type:g.type,view:t.view(g.s,i),color:'wb'[i],turn:'wb'[g.s.turn],left,moves:!g.over&&g.s.turn===i?t.moves(g.s):[],stake:g.stake,over:g.over,...extra(g)}))}
  const left=[...g.left];if(!g.over)left[g.chess.turn()==='w'?0:1]-=Date.now()-g.since;
  g.sockets.forEach((s,i)=>s.emit('state',{id:g.id,fen:g.chess.fen(),color:'wb'[i],turn:g.chess.turn(),left,
    moves:g.chess.moves({verbose:true}).map(m=>[m.from,m.to]),stake:g.stake,over:g.over,...extra(g),check:g.chess.inCheck()}));
}
function end(g,winner,reason){
  if(g.over)return;clearTimeout(g.timer);clearTimeout(g.idle);
  if(winner===null)g.players.forEach(e=>db.users[e].balance+=g.stake);
  else {const fee=Math.floor(g.stake*2*FEE);db.users[g.players[winner]].balance+=g.stake*2-fee;db.earnings=(db.earnings||0)+fee}
  db.games.push({paid:winner===null?0:g.stake*2-Math.floor(g.stake*2*FEE),at:Date.now(),players:g.players,stake:g.stake,winner:winner===null?null:g.players[winner],reason});
  delete db.active[g.id];save();g.over={winner:winner===null?null:'wb'[winner],reason};
  state(g);games.delete(g.id);
}
const pub=e=>({name:db.users[e].name||e.slice(0,3)+'***',avatar:db.users[e].avatar||''});
const say=(g,e,text)=>g.sockets.forEach(x=>x.emit('chat',{name:pub(e).name,text}));
const extra=g=>({people:g.players.map(pub),auto:g.auto,lc:g.lc&&g.lc.until>Date.now()?{p:g.lc.p,ms:g.lc.until-Date.now()}:null});
function apply(g,i,m){
  if(g.over||turnOf(g)!==i)return;const spent=Date.now()-g.since;if(spent>=g.left[i])return end(g,1-i,'time ran out');
  let res,why;
  if(g.type==='chess'){const c=g.chess;try{c.move({from:m.from,to:m.to,promotion:'q'})}catch{return}
    if(c.isCheckmate()){res=i;why='checkmate'}else if(c.isGameOver()){res=null;why='draw'}}
  else{const t=G[g.type],legal=t.moves(g.s).find(x=>JSON.stringify(x)===JSON.stringify(m));if(legal===undefined)return;t.play(g.s,legal);
    if(g.type==='whot'&&legal.d===undefined&&g.s.hands[i].length===1&&!g.auto[i])g.lc={p:i,until:Date.now()+5000};
    res=t.result(g.s);why=res===null?'draw':t.name}
  g.left[i]-=spent;arm(g);res===undefined?state(g):end(g,res,why);
}
// no move for 30 seconds: the computer plays until the player returns
function idle(g){clearTimeout(g.idle);const i=turnOf(g);g.idle=setTimeout(()=>{if(g.over)return;g.auto[i]=true;
  if(g.type!=='chess')return apply(g,i,G.bot(g.type,g.s));
  const all=g.chess.moves({verbose:true}),mates=all.filter(x=>x.san.includes('#')),takes=all.filter(x=>x.captured),list=mates.length?mates:takes.length?takes:all;
  apply(g,i,list[crypto.randomInt(list.length)])},g.auto[i]?1500:30000)}
function arm(g){clearTimeout(g.timer);const i=turnOf(g);g.since=Date.now();idle(g);
  g.timer=setTimeout(()=>{g.left[i]=0;end(g,1-i,'time ran out')},g.left[i])}
io.use((s,next)=>{s.email=who(s.handshake.auth.token);next(s.email?undefined:new Error('auth'))});
io.on('connection',s=>{
  lobby();
  const mine=[...games.values()].find(g=>g.players.includes(s.email));
  if(mine){mine.sockets[mine.players.indexOf(s.email)]=s;if(mine.started)state(mine)}
  const create=(naira,priv,type='chess',mins)=>{
    const clock=type==='chess'&&[1,3,5,10].includes(Number(mins))?Number(mins)*60000:CLOCK;
    if(type!=='chess'&&!Object.hasOwn(G,type)||type==='bot'||type==='render')return;
    const stake=Math.round(Number(naira)*100);
    if(busy(s.email))return s.emit('oops','You already have a table open.');
    if(!(stake>=10000&&stake<=db.users[s.email].balance))return s.emit('oops','Stake at least ₦100, within your balance.');
    const id=crypto.randomUUID();games.set(id,{id,stake,priv,type,clock,players:[s.email],sockets:[s]});lobby();if(priv)s.emit('invite',id);else s.emit('oops','Waiting for an opponent. Keep this page open.');
  };
  s.on('create',o=>create(o?.naira,!!o?.priv,o?.type,o?.mins));
  s.on('cancel',()=>{for(const g of games.values())if(!g.started&&g.players[0]===s.email)games.delete(g.id);lobby()});
  const join=id=>{
    const g=games.get(id);
    if(!g||g.started||busy(s.email))return s.emit('oops','That table is not available to you.');
    const players=[g.players[0],s.email];
    if(players.some(e=>db.users[e].balance<g.stake))return s.emit('oops','Not enough balance for this stake.');
    players.forEach(e=>db.users[e].balance-=g.stake);db.active[id]={stake:g.stake,players};save();
    Object.assign(g,{players,started:true,left:[g.clock,g.clock],auto:[false,false],...(g.type==='chess'?{chess:new Chess()}:{s:G[g.type].start(n=>crypto.randomInt(n))})});g.sockets[1]=s;arm(g);lobby();state(g);
  };
  s.on('join',join);
  s.on('quick',o=>{const naira=o?.naira,type=o?.type||'chess',stake=Math.round(Number(naira)*100);
    const g=[...games.values()].find(g=>!g.started&&!g.priv&&g.type===type&&(type!=='chess'||g.clock===(Number(o?.mins)||5)*60000)&&g.stake===stake&&g.players[0]!==s.email);g?join(g.id):create(naira,false,type,o?.mins)});
  const current=()=>[...games.values()].find(g=>g.started&&g.players.includes(s.email));
  s.on('move',m=>{const g=current();if(!g)return;const i=g.players.indexOf(s.email);g.auto[i]=false;apply(g,i,m)});
  s.on('back',()=>{const g=current();if(!g)return;g.auto[g.players.indexOf(s.email)]=false;idle(g);state(g)});
  s.on('lastcard',()=>{const g=current();if(g?.lc&&g.players[g.lc.p]===s.email){g.lc=null;state(g);say(g,s.email,'Last card!')}});
  s.on('catch',()=>{const g=current();if(!g?.lc||Date.now()>g.lc.until||g.players[g.lc.p]===s.email||!g.players.includes(s.email))return;
    G.whot.penalty(g.s,g.lc.p);say(g,s.email,'Caught you! Pick 3.');g.lc=null;state(g)});
  s.on('chat',t=>{const g=current();if(!g||Date.now()-(s.said||0)<1000)return;s.said=Date.now();const text=String(t).slice(0,200).trim();if(text)say(g,s.email,text)});
  s.on('resign',()=>{const g=current();if(g)end(g,1-g.players.indexOf(s.email),'resignation')});
  s.on('disconnect',()=>{for(const g of games.values())if(!g.started&&g.sockets[0]===s){games.delete(g.id);lobby()}});
});
init().then(()=>server.listen(process.env.PORT||3000,()=>console.log('Running on '+BASE+(pool?' with database':' with db.json'))))
  .catch(e=>{console.error('Could not load data:',e.message);process.exit(1)});
