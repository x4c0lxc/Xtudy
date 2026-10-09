/* Local PDF rendering: images come from the saved document, never from AI. */
(()=>{
 const cache=new Map();let generation=0;const previous=render;
 render=function(){previous();const token=++generation,c=current(),item=items()[selected]||items()[0],detail=document.querySelector('#detail');if(!c.documentID||!item||!detail)return;
 const block=c.sourceBlocks?.find(b=>b.id===item.blockID),pages=[...new Set((block?.parts?.map(p=>p.page)||item.pages||[]).filter(p=>Number.isInteger(p)&&p>0))].sort((a,b)=>a-b);
 if(!pages.length)return;
 const panel=document.createElement('section');panel.className='source-preview';panel.setAttribute('aria-label','PDF 原文画面');
 panel.innerHTML='<div class="source-preview-tools"><strong>PDF 原文</strong><select aria-label="原文页码"></select><button type="button" class="secondary" data-region>查看整页</button><button type="button" class="secondary" data-zoom>放大</button></div><div class="source-preview-status" role="status"></div><div class="source-preview-image"><img alt="当前知识点对应的 PDF 原文" hidden></div>';
 const quote=detail.querySelector('.quote'),original=detail.querySelector('.original-block');if(quote){const heading=quote.previousElementSibling;if(heading?.tagName==='H3')heading.remove();quote.remove()}if(original)original.remove();const intro=detail.querySelector('.english');if(intro)intro.after(panel);else{const title=detail.querySelector('h2');if(title)title.after(panel);else detail.prepend(panel)}
 const picker=panel.querySelector('select'),status=panel.querySelector('[role=status]'),img=panel.querySelector('img'),region=panel.querySelector('[data-region]'),zoom=panel.querySelector('[data-zoom]');
 pages.forEach(p=>{const option=document.createElement('option');option.value=p;option.textContent=`第 ${p} 页`;picker.append(option)});picker.hidden=pages.length===1;
 let fullPage=false,request=0;const itemIndex=items().indexOf(item);
 async function load(){const sequence=++request;img.hidden=true;status.textContent='正在从本地 PDF 读取原文…';region.disabled=true;const args={courseID:c.id,itemIndex,page:Number(picker.value),fullPage},key=JSON.stringify([c.documentID,item.blockID,itemIndex,args.page,fullPage]);try{let result=cache.get(key);if(!result){result=await nativeCall('sourcePreview',args);if(typeof result.image!=='string'||!/^data:image\/(jpeg|png);base64,/.test(result.image))throw Error('原文图像无法读取。');cache.set(key,result);while(cache.size>8)cache.delete(cache.keys().next().value)}if(token!==generation||sequence!==request||!panel.isConnected)return;img.src=result.image;img.hidden=false;status.textContent=`第 ${result.page} 页 · ${result.fullPage?'整页原文':'本板块原文区域'}`;region.hidden=!result.hasRegion;region.disabled=false;region.textContent=fullPage?'查看本板块':'查看整页'}catch(e){if(token!==generation||sequence!==request||!panel.isConnected)return;status.textContent=e.message||'原文读取失败';region.disabled=false;region.hidden=false;region.textContent='查看整页 / 重试'}}
 picker.onchange=load;region.onclick=()=>{fullPage=!fullPage;load()};zoom.onclick=()=>{const expanded=panel.classList.toggle('source-preview-zoom');zoom.textContent=expanded?'适应宽度':'放大'};load();
 };
 render();
})();
