function selectSource(course,args){
 const items=(course.sections||[]).flatMap(s=>s.items||[]);
 if(!Number.isInteger(args.itemIndex)||!items[args.itemIndex])throw Error('知识点不存在。');
 const item=items[args.itemIndex],block=course.sourceBlocks?.find(b=>b.id===item.blockID);
 const parts=block?.parts||[],pages=[...new Set((parts.length?parts.map(p=>p.page):item.pages||[]).filter(p=>Number.isInteger(p)&&p>0))].sort((a,b)=>a-b);
 const page=args.page??pages[0];if(!pages.includes(page))throw Error('该知识点没有对应页码，请重新按原文分析。');
 const rects=parts.filter(p=>p.page===page).map(p=>p.rect).filter(r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[2]>0&&r[3]>0);
 let rect=null;if(rects.length&&!args.fullPage){const x=Math.min(...rects.map(r=>r[0])),y=Math.min(...rects.map(r=>r[1]));rect=[x,y,Math.max(...rects.map(r=>r[0]+r[2]))-x,Math.max(...rects.map(r=>r[1]+r[3]))-y]}
 return{page,pages,rect,hasRegion:rects.length>0};
}
module.exports={selectSource};
