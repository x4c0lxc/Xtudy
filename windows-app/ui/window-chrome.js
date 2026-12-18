(() => {
 const bridge=window.xtudyWindow;if(!bridge)return;
 const header=document.createElement('header');header.className='window-chrome';
 header.innerHTML='<span class="window-brand"><span class="window-mark">X</span>Xtudy</span><div class="window-controls"><button data-window="minimize" aria-label="最小化" title="最小化"><svg viewBox="0 0 16 16"><path d="M3 8h10"/></svg></button><button data-window="maximize" aria-label="最大化" title="最大化"><svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9"/></svg></button><button data-window="close" aria-label="关闭" title="关闭"><svg viewBox="0 0 16 16"><path d="m4 4 8 8m0-8-8 8"/></svg></button></div>';
 document.body.prepend(header);document.documentElement.classList.add('custom-window');
 const maximize=header.querySelector('[data-window="maximize"]');
 function update(state){const on=!!state.maximized;maximize.title=on?'还原':'最大化';maximize.setAttribute('aria-label',maximize.title);maximize.querySelector('svg').innerHTML=on?'<path d="M6 3.5h6.5V10M3.5 6h6.5v6.5H3.5z"/>':'<rect x="3.5" y="3.5" width="9" height="9"/>';}
 header.addEventListener('click',event=>{const button=event.target.closest('[data-window]');if(button)bridge.control(button.dataset.window).then(update).catch(console.error);});
 bridge.onState(update);bridge.control('state').then(update).catch(console.error);
})();
