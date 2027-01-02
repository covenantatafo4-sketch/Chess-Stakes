// profile, player pictures, chat, auto-play notice and the Whot "last card" countdown
let lc=null,sock=null;
const blank='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#a9c1b8"><circle cx="12" cy="8" r="5"/><path d="M3 24c0-12 18-12 18 0"/></svg>');
function socialBind(s){sock=s;s.on('chat',m=>{const p=document.createElement('p');p.className='chat-message';p.textContent=m.name+': '+m.text;$('chat').append(p);$('chat').scrollTop=$('chat').scrollHeight;if(m.text==='Last card!')Sfx.call('lastcard')})}
let gameId,me=0;
function socialState(s){
  me=s.color==='w'?0:1;if(gameId!==s.id){gameId=s.id;$('chat').replaceChildren()}
  $('theirName').textContent=s.people[1-me].name;$('myName').textContent=s.people[me].name+' (you)';
  $('theirPic').src=s.people[1-me].avatar||blank;$('myPic').src=s.people[me].avatar||blank;
  lc=s.lc&&!s.over?{mine:s.lc.p===me,end:Date.now()+s.lc.ms}:null;
  $('auto').hidden=!s.auto[me]||!!s.over;$('hint').textContent=s.type?Games[s.type].help:'Tap a piece, then a highlighted square.';
}
setInterval(()=>{const n=lc?Math.ceil((lc.end-Date.now())/1000):0;
  $('myCount').textContent=n>0&&lc.mine?n:'';$('theirCount').textContent=n>0&&!lc.mine?n:'';$('lastcard').hidden=!(n>0&&lc.mine)},200);
$('them').onclick=()=>{if(lc&&!lc.mine)sock.emit('catch')};
$('lastcard').onclick=()=>sock.emit('lastcard');
$('auto').onclick=()=>sock.emit('back');
function sendChat(){const input=$('say'),t=input.value.trim();if(!t||!sock)return; sock.emit('chat',t);input.value='';input.focus()}
$('send').onclick=sendChat;
$('say').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendChat()}});
let avatar='';
$('photo').onchange=async e=>{const f=e.target.files[0];if(!f)return;const im=await createImageBitmap(f),c=document.createElement('canvas');c.width=c.height=96;
  const d=Math.min(im.width,im.height);c.getContext('2d').drawImage(im,(im.width-d)/2,(im.height-d)/2,d,d,0,0,96,96);avatar=c.toDataURL('image/jpeg',.8);$('preview').src=avatar};
async function loadProfile(){const p=(await api('me')).profile;$('uname').value=p.name||'';$('gender').value=p.gender||'';avatar=p.avatar||'';$('preview').src=avatar||blank}
$('saveProfile').onclick=async()=>{await api('profile',{name:$('uname').value,gender:$('gender').value,avatar});say('Profile saved.')};
