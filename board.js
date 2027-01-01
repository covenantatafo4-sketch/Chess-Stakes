// 3D board with procedural materials; drag to rotate, tap a piece then a square
const Board=(()=>{
  let R,scene,cam,root,pieces,marks,dead,squares=[],state,send,picked,yaw=0,tilt=.87,dist=13,prev,last,slide,down,env,name='wood';
  const F='abcdefgh',pos=q=>[F.indexOf(q[0])-3.5,3.5-(q[1]-1)],rnd=Math.random,cache={};
  // kind, base, detail. Order: light square, dark square, frame, white piece, black piece
  const THEMES={
    wood:[['wood','#e3bf85','#8a5522'],['wood','#6e3d1c','#2a1206'],['wood','#4a220e','#150702'],['wood','#f0d3a0','#a9753a'],['wood','#3b1d0e','#0d0400']],
    marble:[['marble','#ecebe6','#8d9196'],['marble','#3f4a52','#c9d2d6'],['marble','#1b1d20','#b9a064'],['marble','#f6f3ec','#9a948a'],['marble','#17181b','#8c8f96']],
    emerald:[['marble','#efe9d6','#b3a57a'],['gem','#0b6b47','#4fe0a4'],['wood','#3a1d0d','#120602'],['marble','#f4efe0','#b59e66'],['gem','#075c3c','#62f0b4']],
    glass:[['glass','#dff4ff','#ffffff'],['glass','#27566b','#7fb6c9'],['wood','#2b2b30','#0c0c0e'],['glass','#eef9ff','#ffffff'],['glass','#1d3f55','#5fa4c4']]};
  function texture(kind,base,ink){
    const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');x.scale(2,2);x.fillStyle=base;x.fillRect(0,0,256,256);x.strokeStyle=x.fillStyle=ink;
    const line=(w,a,pts)=>{x.lineWidth=w;x.globalAlpha=a;x.beginPath();pts.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.stroke()};
    if(kind==='wood'){
      const kx=rnd()*256,ky=rnd()*256,ph=rnd()*6;
      for(let y=-30;y<290;y+=2+rnd()*6){const p=[];for(let i=0;i<=256;i+=6){const d=Math.hypot((i-kx)/2.5,y-ky);p.push([i,y+Math.sin(i/45+ph+y/70)*5+(y>ky?1:-1)*22*Math.exp(-d/22)])}line(.5+rnd()*2.2,.15+rnd()*.45,p)}
      for(let i=0;i<1400;i++){x.globalAlpha=.3*rnd();x.fillRect(rnd()*256,rnd()*256,1+rnd()*4,1)}
    }else if(kind==='marble'){
      for(let i=0;i<40;i++){x.globalAlpha=.05;x.beginPath();x.arc(rnd()*256,rnd()*256,10+rnd()*40,0,7);x.fill()}
      for(let v=0;v<9;v++){let a=rnd()*256,b=0,p=[];while(b<256){p.push([a,b]);a+=rnd()*28-12;b+=4+rnd()*10}line(v<3?2.4:.7,v<3?.65:.4,p)}
    }else if(kind==='gem'){
      for(let i=0;i<150;i++){x.fillStyle=rnd()<.5?ink:'#012416';x.globalAlpha=.06+rnd()*.22;const a=rnd()*256,b=rnd()*256;x.beginPath();x.moveTo(a,b);for(let k=0;k<3;k++)x.lineTo(a+rnd()*70-35,b+rnd()*70-35);x.fill()}
      for(let i=0;i<14;i++)line(.6,.5,[[rnd()*256,rnd()*256],[rnd()*256,rnd()*256]]);
    }else for(let i=0;i<8;i++){const a=rnd()*256;line(1+rnd()*5,.15,[[a,0],[a-90,256]])}
    const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=R.capabilities.getMaxAnisotropy();return t}
  // glass: see-through face on, bright and solid at the edges, with a back shell for thickness
  function glassMat(i,back){const k='g'+i+(back?'b':'');if(!cache[k]){
    const color=[0xeaf8ff,0x3d7f99,0,0xf2fbff,0x1f5f8f][i],square=i<2,dark=i===4;
    const m=new THREE.MeshPhysicalMaterial({color,envMap:env,envMapIntensity:1.6,emissive:square?0:dark?0x0b2c4a:0x3a5560,roughness:square?.18:.02,metalness:.15,clearcoat:1,clearcoatRoughness:0,
      transparent:true,opacity:square?.92:back?.32:dark?.72:.45,side:back?THREE.BackSide:THREE.FrontSide,depthWrite:!back});
    m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <dithering_fragment>',
      `#include <dithering_fragment>
      float rim=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.2);
      gl_FragColor.rgb+=vec3(${dark?'.15,.55,.9':'.65,.85,1.0'})*rim*.75;
      gl_FragColor.a=clamp(gl_FragColor.a+rim*.75,${square?'0.0':dark?'0.75':'0.5'},1.0);`)};
    m.customProgramCacheKey=()=>k;m.userData={glass:!square&&!back,i};cache[k]=m}return cache[k]}
  function mat(i,v=0){if(name==='glass'&&i!==2)return glassMat(i);const k=name+i+v;if(!cache[k]){const [kind,base,ink]=THEMES[name][i];
    cache[k]=new THREE.MeshPhysicalMaterial({map:texture(kind,base,ink),envMap:env,roughness:{wood:.38,marble:.14,gem:.08,glass:.03}[kind],metalness:kind==='gem'?.25:kind==='glass'?.1:0,
      clearcoat:1,clearcoatRoughness:kind==='wood'?.2:.05,envMapIntensity:kind==='glass'?1.8:.6,transparent:kind==='glass',opacity:kind==='glass'&&i!==2?(i<2?.8:.6):1})}return cache[k]}
  const brass=()=>cache.brass||(cache.brass=new THREE.MeshStandardMaterial({color:0xd4a84a,metalness:.9,roughness:.25,envMap:env}));
  function mesh(g,m,x=0,y=0,z=0){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;
    if(m.userData.glass){o.castShadow=o.receiveShadow=false;const inner=new THREE.Mesh(g,glassMat(m.userData.i,true));inner.scale.setScalar(.96);o.add(inner)}return o}
  // [height, neck radius] then collar profile
  const H={p:[.5,.11],r:[.62,.2],n:[.36,.19],b:[.82,.11],q:[1.12,.11],k:[1.22,.13]};
  function piece(t,white){
    const g=new THREE.Group(),m=mat(white?3:4),[h,n]=H[t];
    const add=(geo,y,x=0,z=0,mm=m)=>{const o=mesh(geo,mm,x,y,z);g.add(o);return o};
    const prof=[[0,0],[.38,0],[.39,.05],[.34,.09],[.36,.13],[.29,.17],[.22,.22],[n+.02,h*.55],[n,h*.82],[n+.11,h*.87],[n+.11,h*.9],[n+.02,h*.93],[n+.07,h*.97],[n,h],[0,h]];
    add(new THREE.LatheGeometry(prof.map(p=>new THREE.Vector2(...p)),48),0);
    const ball=(r,y,x=0,z=0)=>add(new THREE.SphereGeometry(r,24,16),y,x,z);
    const ring=(r,y)=>add(new THREE.TorusGeometry(r,.022,10,40),y,0,0,brass()).rotation.x=Math.PI/2;
    ring(.33,.11);
    const crown=(r0,r1,ht,y,count,tip)=>{add(new THREE.CylinderGeometry(r1,r0,ht,32),y);for(let i=0;i<count;i++){const a=i*2*Math.PI/count;tip(Math.cos(a)*r1*.82,y+ht/2,Math.sin(a)*r1*.82,a)}};
    if(t==='p')ball(.17,h+.13);
    if(t==='b'){const s=ball(.18,h+.2);s.scale.y=1.45;ball(.065,h+.5);const cut=add(new THREE.BoxGeometry(.4,.035,.4),h+.25,0,0,brass());cut.rotation.z=.6;cut.scale.set(.88,1,.88)}
    if(t==='r')crown(.23,.3,.24,h+.11,6,(x,y,z,a)=>{add(new THREE.BoxGeometry(.12,.13,.17),y+.05,x,z).rotation.y=-a});
    if(t==='q'){crown(.14,.3,.28,h+.13,9,(x,y,z)=>{add(new THREE.ConeGeometry(.05,.17,10),y+.07,x,z);ball(.038,y+.17,x,z).material=brass()});ball(.14,h+.29);ball(.07,h+.47).material=brass();ring(.29,h+.25)}
    if(t==='k'){add(new THREE.CylinderGeometry(.25,.15,.25,32),h+.11);ring(.25,h+.23);const d=ball(.2,h+.23);d.scale.y=.6;
      add(new THREE.BoxGeometry(.085,.4,.085),h+.53,0,0,brass());add(new THREE.BoxGeometry(.27,.085,.085),h+.58,0,0,brass())}
    if(t==='n'){const s=new THREE.Shape();s.moveTo(-.22,0);s.lineTo(.2,0);s.quadraticCurveTo(.2,.22,.04,.34);s.quadraticCurveTo(.2,.36,.36,.3);s.lineTo(.42,.42);s.quadraticCurveTo(.3,.56,.13,.68);
      s.lineTo(.08,.83);s.lineTo(-.01,.7);s.quadraticCurveTo(-.32,.6,-.3,.3);s.quadraticCurveTo(-.29,.12,-.22,0);
      const head=new THREE.Group(),geo=new THREE.ExtrudeGeometry(s,{depth:.14,bevelThickness:.06,bevelSize:.035,bevelSegments:4,curveSegments:20});geo.translate(0,0,-.07);
      head.add(mesh(geo,m));for(const z of[-.135,.135])head.add(mesh(new THREE.SphereGeometry(.033,12,8),brass(),.12,.55,z));
      head.position.y=h-.02;head.rotation.y=white?Math.PI/2:-Math.PI/2;g.add(head)}
    return g}
  function label(ch,x,z){const c=document.createElement('canvas');c.width=c.height=64;const k=c.getContext('2d');k.fillStyle='#e8c77a';k.font='bold 40px Georgia';k.textAlign='center';k.textBaseline='middle';k.fillText(ch,32,34);
    const p=new THREE.Mesh(new THREE.PlaneGeometry(.4,.4),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true}));p.rotation.x=-Math.PI/2;p.position.set(x,.002,z);root.add(p)}
  function build(){
    root.clear();squares=[];
    root.add(mesh(new THREE.BoxGeometry(9.3,.4,9.3),mat(2),0,-.25,0));
    for(const s of[-1,1]){root.add(mesh(new THREE.BoxGeometry(8.14,.06,.07),brass(),0,-.05,s*4.035));root.add(mesh(new THREE.BoxGeometry(.07,.06,8.14),brass(),s*4.035,-.05,0))}
    for(let i=0;i<8;i++)for(const s of[-1,1]){label(F[i],i-3.5,s*4.36);label(i+1,s*4.36,3.5-i)}
    F.split('').forEach((f,i)=>{for(let n=1;n<=8;n++){const q=f+n,[x,z]=pos(q),t=mesh(new THREE.BoxGeometry(.995,.1,.995),mat((i+n)%2,(i*3+n)%5),x,-.05,z);t.userData.sq=q;squares.push(t);root.add(t)}})}
  let cy,ct,cd,vel=0,clock=0;const pts=new Map();
  function look(){const goal=yaw+((state.view||state.color)==='w'?0:Math.PI);if(cy===undefined){cy=goal;ct=tilt;cd=dist}
    cam.position.set(Math.sin(cy)*Math.cos(ct)*cd,Math.sin(ct)*cd,Math.cos(cy)*Math.cos(ct)*cd);cam.lookAt(0,-.3,0)}
  // frame-rate independent easing for camera, lifted piece and move markers
  function ease(t){const dt=Math.min(50,t-clock||16);clock=t;const a=1-Math.exp(-dt/55),goal=yaw+((state.view||state.color)==='w'?0:Math.PI);
    if(!down){yaw+=vel*dt;vel*=Math.exp(-dt/260)}
    cy+=(goal-cy)*a;ct+=(tilt-ct)*a;cd+=(dist-cd)*a;
    pieces.children.forEach(p=>{if(slide&&slide.p===p)return;const up=p.userData.sq===picked;p.position.y+=((up?.38+Math.sin(t/260)*.05:0)-p.position.y)*a});
    marks.children.forEach(m=>m.scale.setScalar(1+Math.sin(t/220)*.05))}
  // effects: each entry is [start, duration, step(progress 0..1), object]
  let fx=[],fxg,shake=0,fen,won;
  function add(o,ms,step,delay=0){fxg.add(o);o.visible=!delay;fx.push([performance.now()+delay,ms,step,o])}
  function burst(x,y,z,n,colors,power,delay=0){for(let i=0;i<n;i++){const o=new THREE.Mesh(new THREE.BoxGeometry(.09,.02+rnd()*.05,.06),new THREE.MeshBasicMaterial({color:colors[i%colors.length]}));
    const a=rnd()*7,v=power*(.4+rnd()),up=2+rnd()*power*2,s=rnd()*12;o.position.set(x,y,z);
    add(o,1600,k=>{const t=k*1.6;o.position.set(x+Math.cos(a)*v*t,Math.max(-.02,y+up*t-4.5*t*t),z+Math.sin(a)*v*t);o.rotation.set(s*t,s*t*.7,0);o.scale.setScalar(1-k*k)},delay)}}
  function fly(code,q){const[x,z]=pos(q),white=code===code.toUpperCase(),p=piece(code.toLowerCase(),white),dx=(white?-1:1)*(4+rnd()*3),dz=rnd()*6-3,s=6+rnd()*8;p.position.set(x,0,z);
    add(p,1300,k=>{p.position.set(x+dx*k,Math.sin(Math.PI*k*.85)*3.2,z+dz*k);p.rotation.set(s*k,s*.6*k,s*.4*k);p.scale.setScalar(1-.6*k*k)},250);
    burst(x,.3,z,28,[0xffd166,0xffffff,0xff7b39],1.6,330);setTimeout(()=>shake=.22,330)}
  function banner(text,color){const el=document.getElementById('board'),d=document.createElement('div');el.style.position='relative';d.textContent=text;
    d.style.cssText=`position:absolute;left:0;right:0;top:38%;text-align:center;font:900 44px Georgia,serif;color:${color};text-shadow:0 3px 14px #000;pointer-events:none`;el.appendChild(d);
    d.animate([{transform:'scale(.3)',opacity:0},{transform:'scale(1.15)',opacity:1,offset:.25},{transform:'scale(1)',opacity:1,offset:.75},{transform:'scale(1.3)',opacity:0}],1500).onfinish=()=>d.remove()}
  function clearFx(){fx=[];fxg&&fxg.clear();shake=0;won=false}
  function frame(t){requestAnimationFrame(frame);
    fx=fx.filter(f=>{const[start,ms,step,o]=f,k=(t-start)/ms;if(k<0)return true;o.visible=true;step(Math.min(1,k));if(k<1)return true;if(o.parent===fxg)fxg.remove(o);return false});
    if(state){if(cy===undefined)look();ease(t);look();if(shake>.005){cam.position.x+=(rnd()-.5)*shake;cam.position.y+=(rnd()-.5)*shake;shake*=.9}}
    if(slide){const k=Math.min(1,(t-slide.t)/280),e=k*k*(3-2*k);slide.p.position.set(slide.a[0]+(slide.b[0]-slide.a[0])*e,Math.sin(Math.PI*k)*.7,slide.a[1]+(slide.b[1]-slide.a[1])*e);if(k===1)slide=null}
    R.render(scene,cam)}
  function init(){
    const el=document.getElementById('board');
    R=new THREE.WebGLRenderer({antialias:true,alpha:true});R.setPixelRatio(Math.min(devicePixelRatio,2));
    R.toneMapping=THREE.ACESFilmicToneMapping;R.outputEncoding=THREE.sRGBEncoding;R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;el.appendChild(R.domElement);
    scene=new THREE.Scene();cam=new THREE.PerspectiveCamera(42,1,.1,100);
    // a small studio with soft boxes, for reflections
    const faces=[0,1,2,3,4,5].map(i=>{const c=document.createElement('canvas');c.width=c.height=64;const k=c.getContext('2d');k.fillStyle=i===2?'#99a':i===3?'#221a14':'#4a4f58';k.fillRect(0,0,64,64);if(i!==3){k.fillStyle='#fff';k.fillRect(12,8,i===2?40:14,24)}return c});
    const cube=new THREE.CubeTexture(faces);cube.needsUpdate=true;env=new THREE.PMREMGenerator(R).fromCubemap(cube).texture;
    scene.add(new THREE.HemisphereLight(0xfff6e8,0x223028,.6));
    const sun=new THREE.DirectionalLight(0xfff0d0,1.1);sun.position.set(5,10,4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;sun.shadow.radius=4;
    Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8});scene.add(sun);
    const head=new THREE.PointLight(0xffffff,.35);cam.add(head);scene.add(cam);
    root=new THREE.Group();pieces=new THREE.Group();marks=new THREE.Group();dead=new THREE.Group();fxg=new THREE.Group();scene.add(root,pieces,marks,dead,fxg);build();
    const c=R.domElement;c.style.touchAction='none';let pinch=0,t0=0;
    const zoom=f=>dist=Math.max(8.5,Math.min(18,dist*f));
    const gap=()=>{const[a,b]=[...pts.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
    c.onpointerdown=e=>{pts.set(e.pointerId,{x:e.clientX,y:e.clientY});c.setPointerCapture(e.pointerId);vel=0;
      if(pts.size===2){pinch=gap();if(down)down.moved=true}else down={x:e.clientX,y:e.clientY,lx:e.clientX,yaw,tilt,moved:false};t0=e.timeStamp};
    c.onpointermove=e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pts.size===2){const g=gap();if(g){zoom(pinch/g);pinch=g}return}
      if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;if(Math.hypot(dx,dy)>14)down.moved=true;
      if(down.moved){yaw=down.yaw-dx*.008;tilt=Math.max(.45,Math.min(1.5,down.tilt+dy*.006));vel=-(e.clientX-down.lx)*.008/Math.max(8,e.timeStamp-t0);down.lx=e.clientX;t0=e.timeStamp}};
    const up=e=>{pts.delete(e.pointerId);if(down&&!pts.size){if(e.type==='pointerup'&&!down.moved)tap(e);if(e.timeStamp-t0>80)vel=0;down=null}};
    c.onpointerup=c.onpointercancel=up;
    c.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?1.08:.92)};
    const felt=mesh(new THREE.CylinderGeometry(8.6,8.9,.3,96),new THREE.MeshStandardMaterial({color:0x173c34,roughness:.95}),0,-.61,0);felt.castShadow=false;scene.add(felt);
    const edge=mesh(new THREE.TorusGeometry(8.6,.09,12,120),brass(),0,-.46,0);edge.rotation.x=Math.PI/2;scene.add(edge);
    sun.shadow.normalBias=.02;
    addEventListener('resize',size);requestAnimationFrame(frame)}
  function size(){const w=document.getElementById('board').clientWidth;if(w)R.setSize(w,w,false)}
  function mark(q,color){const[x,z]=pos(q),o=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,8,40),new THREE.MeshBasicMaterial({color}));o.rotation.x=Math.PI/2;o.position.set(x,.035,z);marks.add(o)}
  function highlight(){marks.clear();if(last)last.forEach(q=>mark(q,0x4aa8ff));
    if(state.check){const k=pieces.children.find(p=>p.userData.c===(state.turn==='w'?'K':'k'));if(k)mark(k.userData.sq,0xff3b30)}
    if(picked){mark(picked,0xffc233);state.moves.filter(m=>m[0]===picked).forEach(m=>mark(m[1],0x3ddc97))}}
  function tap(e){
    if(state.over||state.turn!==state.color)return;
    const b=R.domElement.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera({x:(e.clientX-b.left)/b.width*2-1,y:1-(e.clientY-b.top)/b.height*2},cam);
    const found=ray.intersectObjects([...squares,...pieces.children],true).map(h=>{let o=h.object;while(o&&!o.userData.sq)o=o.parent;return o&&o.userData.sq}).filter(Boolean);
    const q=(picked&&found.find(x=>state.moves.some(m=>m[0]===picked&&m[1]===x)))||found[0];if(!q)return;
    if(picked&&state.moves.some(m=>m[0]===picked&&m[1]===q)){const from=picked;picked=null;send(from,q)}else{picked=state.moves.some(m=>m[0]===q)?q:null;highlight()}}
  // captured pieces stand beside the board
  function graveyard(now){dead.clear();const have=Object.values(now);
    for(const white of[true,false]){let i=0;for(const[t,num]of[['q',1],['r',2],['b',2],['n',2],['p',8]]){const c=white?t.toUpperCase():t;
      for(let k=have.filter(v=>v===c).length;k<num;k++){const p=piece(t,white);p.scale.setScalar(.65);p.position.set((white?-1:1)*(5.1+(i>>3)*.6),-.4,3.4-(i%8)*.55);dead.add(p);i++}}}}
  return{theme(n){name=n;if(!R)return;build();prev=null;if(state)this.show(state,send)},
    reset(){clearFx();fen=null;yaw=0;vel=0;dist=13;tilt=.87;prev=last=null;if(state)look()},
    show(s,fn){
      if(!R)init();state=s;send=fn;picked=null;slide=null;pieces.clear();const now={};
      s.fen.split(' ')[0].split('/').forEach((row,r)=>{let f=0;for(const c of row){if(+c){f+=+c;continue}
        const q=F[f++]+(8-r),p=piece(c.toLowerCase(),c===c.toUpperCase()),[x,z]=pos(q);p.position.set(x,0,z);p.userData={sq:q,c};pieces.add(p);now[q]=c}});
      if(prev){const from=Object.keys(prev).find(q=>!now[q]),to=Object.keys(now).find(q=>from&&now[q]!==prev[q]&&now[q]===prev[from]);
        if(from&&to){last=[from,to];
          let hit=prev[to]?to:null;if(!hit&&prev[from].toLowerCase()==='p'&&from[0]!==to[0])hit=to[0]+from[1];
          if(hit){fly(prev[hit],hit);banner('CAPTURE!','#ffd166')}slide={p:pieces.children.find(p=>p.userData.sq===to),a:pos(from),b:pos(to),t:performance.now()}}}
      prev=now;graveyard(now);look();size();highlight();
      const moved=fen&&fen!==s.fen;fen=s.fen;
      if(!s.over){won=false;if(moved&&s.check){banner('CHECK!','#ff5a4f');shake=.15}}
      else if(!won){won=true;banner(s.check?'CHECKMATE!':'GAME OVER','#ffe08a');
        const k=s.check&&pieces.children.find(q=>q.userData.c===(s.turn==='w'?'K':'k'));
        if(k){add(new THREE.Group(),900,n=>{k.rotation.z=n*n*1.5;k.position.y=Math.sin(n*Math.PI/2)*.25},500);shake=.35}
        for(let i=0;i<5;i++)burst(rnd()*6-3,1,rnd()*6-3,40,[0xff4d6d,0xffd166,0x4cc9f0,0x80ed99],1.4,600+i*350)}}};
})();
