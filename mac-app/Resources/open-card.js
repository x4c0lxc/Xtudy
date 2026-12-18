(() => {
 const xMark = `<svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round">
  <path d="M14 15H29L50 42L71 15H86L58 50L86 85H71L50 58L29 85H14L42 50Z"/>
 </svg>`;
 let current;
 window.dismissCardOpening = () => current?.cancel();

 window.openWithCardMotion = function(card, open) {
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduced = () => media?.matches || document.documentElement.classList.contains('reduce-workspace-motion');
  if (current) return;
  const rect = card?.getBoundingClientRect();
  if (!rect?.width || !rect.height || !card.animate || reduced()) { open(); return; }
  const width = card.offsetWidth || rect.width, height = card.offsetHeight || rect.height;
  const main = document.querySelector('main').getBoundingClientRect();
  const left = Math.max(0,main.left), right = Math.min(innerWidth,main.right);
  const cx = (left+right)/2, cy = innerHeight*.48;
  const finalScale = Math.min(3.5,(right-left)*.68/width,innerHeight*.72/height);
  const finalWidth=width*finalScale, finalHeight=height*finalScale;
  const fromX=rect.left+rect.width/2-cx, fromY=rect.top+rect.height/2-cy;
  const angle=parseFloat(getComputedStyle(card).getPropertyValue('--card-angle'))||0;

  const layer = document.createElement('div');
  layer.className='card-opening'; layer.setAttribute('aria-hidden','true');
  layer.innerHTML=`<div class="opening-veil"></div><div class="opening-flight"><div class="opening-hinge">
   <div class="opening-face opening-front"></div><div class="opening-face opening-back" hidden>${xMark}</div>
  </div></div>`;
  const veil=layer.firstElementChild, flight=layer.querySelector('.opening-flight');
  const hinge=flight.firstElementChild, front=hinge.firstElementChild, back=hinge.lastElementChild;
  Object.assign(flight.style,{left:(cx-finalWidth/2)+'px',top:(cy-finalHeight/2)+'px',width:finalWidth+'px',height:finalHeight+'px'});
  const cover=card.cloneNode(true);
  cover.removeAttribute('data-box-card');cover.tabIndex=-1;cover.inert=true;
  Object.assign(cover.style,{width:width+'px',height:height+'px',margin:'0',transformOrigin:'0 0',transform:`scale(${finalScale})`});
  front.append(cover);
  document.body.append(layer);
  card.classList.add('card-in-flight');

  const animations=new Set();
  let opened=false, destination;
  function enter(){if(!opened){opened=true;destination=open()}}
  function animate(node,frames,duration) {
   const a=node.animate(frames,{duration,fill:'both',easing:'linear'});
   animations.add(a);
   return a.finished;
  }
  function cancel(){
   current=null;
   for(const a of animations)a.cancel();
   layer.remove();card.classList.remove('card-in-flight');
   media?.removeEventListener?.('change',skip);
   window.removeEventListener('resize',skip);
   document.removeEventListener('keydown',key,true);
   document.removeEventListener('visibilitychange',visibility);
  }
  function skip(){if(current===run){cancel();enter()}}
  function key(event){
   if(event.key==='Escape'){
    cancel();
    if(!opened){event.preventDefault();event.stopImmediatePropagation()}
   }else if(event.key==='Tab'){skip()}
  }
  function visibility(){if(document.hidden)skip()}
  const run={cancel};current=run;
  media?.addEventListener?.('change',skip);window.addEventListener('resize',skip);
  document.addEventListener('keydown',key,true);document.addEventListener('visibilitychange',visibility);
  const pose=(x,y,r,s)=>`translate(${x}px,${y}px) rotate(${r}deg) scale(${s})`;
  const settle='cubic-bezier(.18,.76,.25,1)';
  async function flipToBack() {
   // Swap the painted face only while the edge is pointing at the viewer.
   // Keeping the visible plane front-facing avoids WebKit mirroring a composited cover.
   await animate(hinge,[
    {transform:'rotateY(0deg)',offset:0},
    {transform:'rotateY(0deg)',offset:.12,easing:'cubic-bezier(.44,0,.82,.65)'},
    {transform:'rotateY(90deg)',offset:1}
   ],75);
   {
    const face=back;
    if(current!==run)return;
    front.hidden=face!==front;
    back.hidden=face!==back;
    await animate(hinge,[
     {transform:'rotateY(-90deg)',easing:settle},
     {transform:'rotateY(0deg)'}
    ],75);
   }
  }
  void (async()=>{
   try{
    const centred = pose(0,0,0,1.42/finalScale);
    await Promise.all([
     animate(flight,[
      {transform:pose(fromX,fromY,angle,1/finalScale),offset:0,easing:settle},
      {transform:pose(fromX,fromY-36,0,1.08/finalScale),offset:.18,easing:settle},
      {transform:centred,offset:1}
     ],160),
     flipToBack(),
     animate(veil,[{opacity:0},{opacity:.5}],160)
    ]);
    if(current!==run)return;
    // Expand the card immediately after the flip.
    await Promise.all([
     animate(flight,[
      {transform:centred,offset:0},
      {transform:centred,offset:.08,easing:'cubic-bezier(.46,.02,.18,1)'},
      {transform:pose(0,0,0,1),offset:1}
     ],100),
     animate(veil,[{opacity:.5},{opacity:1}],100),
     animate(document.getElementById('homeModule'),[{opacity:1},{opacity:0}],100)
    ]);
    if(current!==run)return;
    enter();
    // Two halves of the card back part at the centre, revealing the
    // already mounted reader.
    const halves=['left','right'].map(side=>{
     const half=back.cloneNode(true);
     half.className='opening-face opening-back opening-half '+side;
     flight.append(half);return half;
    });
    hinge.style.visibility='hidden';
    await Promise.all([
     ...halves.map((half,i)=>animate(half,[
      {transform:'none',opacity:1},{transform:'none',opacity:1,offset:.08,easing:settle},
      {transform:`perspective(1100px) translateX(${i?26:-26}%) rotateY(${i?38:-38}deg)`,opacity:0}
     ],100)),
     animate(veil,[{opacity:1},{opacity:1,offset:.08,easing:settle},{opacity:0}],100),
     destination && animate(destination,[{opacity:0},{opacity:0,offset:.08,easing:settle},{opacity:1}],100)
    ]);
   }catch{
    if(current===run)enter();
   }finally{if(current===run)cancel()}
  })();
 };
})();
