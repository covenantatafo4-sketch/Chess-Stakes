const express=require('express'),http=require('http'),crypto=require('crypto'),fs=require('fs');
const {Server}=require('socket.io'),{Chess}=require('chess.js');
const KEY=process.env.PAYSTACK_SECRET_KEY, BASE=process.env.BASE_URL||'http://localhost:3000';
if(!KEY)throw new Error('Set PAYSTACK_SECRET_KEY in .env');
const FEE=0.10, CLOCK=300000;
let db={users:{},payments:{},withdrawals:[],active:{}};
if(fs.existsSync('db.json'))db=JSON.parse(fs.readFileSync('db.json'));
const save=()=>{fs.writeFileSync('db.tmp',JSON.stringify(db));fs.renameSync('db.tmp','db.json')};
// money is always integer kobo
for(const g of Object.values(db.active))for(const e of g.players)db.users[e].balance+=g.stake; // refund games cut off by a restart
db.active={};save();

const app=express(),server=http.createServer(app),io=new Server(server);
app.use(express.json({verify:(req,_res,buf)=>{req.raw=buf}}));
// share only the page files, never server.js or db.json
for(const f of ['index.html','app.js','board.js','practice.html'])app.get('/'+(f==='index.html'?'':f),(q,r)=>r.sendFile(__dirname+'/'+f));
app.get('/index.html',(q,r)=>r.redirect('/'));
// sign-ins survive restarts and last 30 days; only a hash of each token is stored
db.sessions||={};
const DAY=86400000,key=t=>crypto.createHash('sha256').update(String(t)).digest('hex');
const who=t=>{const x=db.sessions[key(t)];return x&&x.exp>Date.now()?x.email:undefined};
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
app.get('/api/me',auth,(q,r)=>r.json({email:q.email,balance:db.users[q.email].balance}));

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
  u.balance-=amount;db.withdrawals.push({ref,email:q.email,amount,status:'pending',at:Date.now()});save();
  try{const t=await paystack('/transfer',{source:'balance',amount,recipient:rec.data.recipient_code,reference:ref,reason:'Chess winnings'});
    if(t.status===false){settle(ref,'failed');return r.status(502).json({error:'Withdrawal was rejected. Your balance is unchanged.'})}
  }catch(e){console.error('check transfer',ref,e)} // unknown result: stays pending, never auto-refunded
  r.json({ok:true});
});

const games=new Map();
const busy=e=>[...games.values()].some(g=>g.players.includes(e));
const lobby=()=>io.emit('lobby',[...games.values()].filter(g=>!g.chess&&!g.priv).map(g=>({id:g.id,stake:g.stake,host:g.players[0].split('@')[0].slice(0,3)+'***'})));
function state(g){
  const left=[...g.left];if(!g.over)left[g.chess.turn()==='w'?0:1]-=Date.now()-g.since;
  g.sockets.forEach((s,i)=>s.emit('state',{id:g.id,fen:g.chess.fen(),color:'wb'[i],turn:g.chess.turn(),left,
    moves:g.chess.moves({verbose:true}).map(m=>[m.from,m.to]),stake:g.stake,over:g.over,check:g.chess.inCheck()}));
}
function end(g,winner,reason){
  if(g.over)return;clearTimeout(g.timer);
  if(winner===null)g.players.forEach(e=>db.users[e].balance+=g.stake);
  else {const fee=Math.floor(g.stake*2*FEE);db.users[g.players[winner]].balance+=g.stake*2-fee;db.earnings=(db.earnings||0)+fee}
  delete db.active[g.id];save();g.over={winner:winner===null?null:'wb'[winner],reason};
  state(g);games.delete(g.id);
}
function arm(g){clearTimeout(g.timer);const i=g.chess.turn()==='w'?0:1;g.since=Date.now();
  g.timer=setTimeout(()=>{g.left[i]=0;end(g,1-i,'time ran out')},g.left[i])}
io.use((s,next)=>{s.email=who(s.handshake.auth.token);next(s.email?undefined:new Error('auth'))});
io.on('connection',s=>{
  lobby();
  const mine=[...games.values()].find(g=>g.players.includes(s.email));
  if(mine){mine.sockets[mine.players.indexOf(s.email)]=s;if(mine.chess)state(mine)}
  const create=(naira,priv)=>{
    const stake=Math.round(Number(naira)*100);
    if(busy(s.email))return s.emit('oops','You already have a table open.');
    if(!(stake>=10000&&stake<=db.users[s.email].balance))return s.emit('oops','Stake at least ₦100, within your balance.');
    const id=crypto.randomUUID();games.set(id,{id,stake,priv,players:[s.email],sockets:[s]});lobby();if(priv)s.emit('invite',id);else s.emit('oops','Waiting for an opponent. Keep this page open.');
  };
  s.on('create',o=>create(o?.naira,!!o?.priv));
  s.on('cancel',()=>{for(const g of games.values())if(!g.chess&&g.players[0]===s.email)games.delete(g.id);lobby()});
  const join=id=>{
    const g=games.get(id);
    if(!g||g.chess||busy(s.email))return s.emit('oops','That table is not available to you.');
    const players=[g.players[0],s.email];
    if(players.some(e=>db.users[e].balance<g.stake))return s.emit('oops','Not enough balance for this stake.');
    players.forEach(e=>db.users[e].balance-=g.stake);db.active[id]={stake:g.stake,players};save();
    Object.assign(g,{players,chess:new Chess(),left:[CLOCK,CLOCK]});g.sockets[1]=s;arm(g);lobby();state(g);
  };
  s.on('join',join);
  s.on('quick',naira=>{const stake=Math.round(Number(naira)*100);
    const g=[...games.values()].find(g=>!g.chess&&!g.priv&&g.stake===stake&&g.players[0]!==s.email);g?join(g.id):create(naira,false)});
  const current=()=>[...games.values()].find(g=>g.chess&&g.players.includes(s.email));
  s.on('move',m=>{
    const g=current();if(!g)return;const i=g.players.indexOf(s.email),c=g.chess;
    if(c.turn()!=='wb'[i])return;
    const spent=Date.now()-g.since;if(spent>=g.left[i])return end(g,1-i,'time ran out');
    try{c.move({from:m.from,to:m.to,promotion:'q'})}catch{return}
    g.left[i]-=spent;arm(g);
    if(c.isCheckmate())end(g,i,'checkmate');else if(c.isGameOver())end(g,null,'draw');else state(g);
  });
  s.on('resign',()=>{const g=current();if(g)end(g,1-g.players.indexOf(s.email),'resignation')});
  s.on('disconnect',()=>{for(const g of games.values())if(!g.chess&&g.sockets[0]===s){games.delete(g.id);lobby()}});
});
server.listen(process.env.PORT||3000,()=>console.log('Running on '+BASE));
