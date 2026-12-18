// Play on navigation and user selections. Background refreshes keep their place.
(() => {
 const root = document.documentElement;
 const systemMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
 const reduced = () => root.classList.contains('reduce-workspace-motion') || systemMotion?.matches;
 const active = new Map();
 const settle = 'cubic-bezier(.18,.75,.22,1)';

 function play(node, frames, duration) {
  if (!node?.animate || reduced() || !node.getClientRects().length) return;
  active.get(node)?.cancel();
  const animation = node.animate(frames, {duration, easing: settle});
  active.set(node, animation);
  const release = () => { if (active.get(node) === animation) active.delete(node); };
  animation.onfinish = animation.oncancel = release;
 }

 function enterPane(node, direction = 1) {
  play(node, [
   {opacity: .55, transform: `translateX(${10 * direction}px)`},
   {opacity: 1, transform: 'none'}
  ], 285);
 }

 // The reader calls this after the requested PDF page has actually arrived.
 window.animateWorkspacePane = enterPane;

 const order = ['home','study','exercise','dictionary','progress','settings'];
 let pageInMotion;
 const navigate = selectWorkspace;
 root.classList.add('workspace-motion');
 selectWorkspace = function(mode) {
  const previous = workspaceModule;
  navigate(mode);
  if (previous === mode) return;
  active.get(pageInMotion)?.cancel();
  const page = document.querySelector('main > [id$="Module"]:not(.hidden)');
  if (!page) return;
  pageInMotion = page;
  const direction = order.indexOf(mode) < order.indexOf(previous) ? -1 : 1;
  play(page, [
   {opacity: .52, transform: `perspective(1500px) translate3d(${direction*24}px,4px,-14px) rotateY(${direction*-1.2}deg)`},
   {opacity: 1, transform: 'none'}
  ], 420);
  enterPane(document.querySelector('#navigationTree > div:not(.hidden):has(button)'), direction);
 };

 // Capture the previous selection while its DOM still exists. The existing
 // handlers can synchronously rebuild their panels and tree before we animate.
 document.addEventListener('click', event => {
  if (reduced()) return;
  const summary = event.target.closest('summary');
  if (summary && !summary.parentElement.open) {
   const details = summary.parentElement;
   requestAnimationFrame(() => {
    if (!details.open) return;
    for (const child of [...details.children].slice(1, 7)) enterPane(child);
   });
   return;
  }
  const target = event.target.closest('button, [data-select]');
  if (!target) return;
  const tabs = target.closest('.tabs, .review-tabs');
  if (tabs && target.matches('[data-tab],[data-review-tool]')) {
   const previous = tabs.querySelector('.selected,.active');
   if (!previous || target === previous) return;
   const old = previous.getBoundingClientRect();
   requestAnimationFrame(() => {
    if (reduced() || !target.isConnected || !target.animate || !target.matches('.selected,.active')) return;
    const next = target.getBoundingClientRect();
    const review = target.hasAttribute('data-review-tool');
    // Slide the selection underneath stationary button labels.
    const track = document.createElement('i');
    track.className = review ? 'selection-glide review-glide' : 'selection-glide';
    track.setAttribute('aria-hidden','true');
    tabs.querySelector('.selection-glide')?.remove();
    const bounds = tabs.getBoundingClientRect();
    Object.assign(track.style,{left:(next.left-bounds.left-tabs.clientLeft)+'px',width:next.width+'px'});
    if (review) Object.assign(track.style,{top:target.offsetTop+'px',height:next.height+'px'});
    tabs.append(track);
    const animation = track.animate([
     {transform:`translateX(${old.left-next.left}px) scaleX(${old.width/Math.max(1,next.width)})`},
     {transform:'none'}
    ],{duration:290,easing:settle});
    animation.onfinish = animation.oncancel = () => track.remove();
    enterPane(document.getElementById(review ? 'lectureReviewForm' : target.dataset.tab), next.left < old.left ? -1 : 1);
   });
   return;
  }
  if (target.matches('[data-select],[data-dictionary-select]')) {
   if (target.matches('[data-select]') && Number(target.dataset.select) === selected) return;
   requestAnimationFrame(() => enterPane(document.getElementById(target.hasAttribute('data-select') ? 'detail' : 'dictionaryEntries')));
   return;
  }
  if (target.matches('[data-archive-toggle],[data-dictionary-toggle]')) {
   const heading = target.closest('.archive-heading');
   if (!heading) return;
   const id = heading.dataset.studyArchive ?? heading.dataset.dictionaryArchive;
   const attr = heading.hasAttribute('data-study-archive') ? 'data-study-archive' : 'data-dictionary-archive';
   const next = heading.nextElementSibling;
   const folding = next?.classList.contains('archive-children');
   const follower = folding ? next.nextElementSibling : next;
   const before = follower?.getBoundingClientRect().top;
   requestAnimationFrame(() => {
    const current = document.querySelector(`[${attr}="${CSS.escape(id)}"]`);
    const sibling = current?.nextElementSibling;
    if (!folding && sibling?.classList.contains('archive-children')) enterPane(sibling);
    if (folding && sibling && before != null) {
     play(sibling,[{transform:`translateY(${Math.min(22,Math.max(0,before-sibling.getBoundingClientRect().top))}px)`},{transform:'none'}],230);
    }
   });
  }
 }, true);

 function stopIfReduced() {
  if (!reduced()) return;
  active.forEach(animation => animation.cancel());
  document.querySelectorAll('.selection-glide').forEach(track => track.remove());
 }
 document.getElementById('reduceWorkspaceMotion')?.addEventListener('change', stopIfReduced);
 systemMotion?.addEventListener?.('change', stopIfReduced);
})();
