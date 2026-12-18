const{viewportRect}=require('./pdf.cjs');
function pageRegions(course,page){
 const live=new Set((course.sections||[]).flatMap(s=>s.items||[]).map(i=>i.blockID)),regions=[];
 for(const block of course.sourceBlocks||[]){if(!live.has(block.id))continue;for(const part of block.parts||[]){if(part.page!==page.number||!Array.isArray(part.rect)||part.rect.length!==4||!part.rect.every(Number.isFinite)||part.rect[2]<=0||part.rect[3]<=0)continue;
 const r=viewportRect(part.rect,page);if(r.x>=page.pixelWidth||r.y>=page.pixelHeight)continue;
 regions.push({blockID:block.id,label:block.label,rect:[r.x/page.pixelWidth,r.y/page.pixelHeight,r.width/page.pixelWidth,r.height/page.pixelHeight]});
 }}return regions;
}
module.exports={pageRegions};
function contentBounds(bitmap,width,height){
 let left=width,right=0,top=height,bottom=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4;if(bitmap[i]<245||bitmap[i+1]<245||bitmap[i+2]<245){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}}
 if(right<left||bottom<top)return{x:0,y:0,width,height};
 const pad=Math.max(12,Math.floor(width*.02)),x=Math.max(0,left-pad),y=Math.max(0,top-pad);return{x,y,width:Math.min(width,right+pad+1)-x,height:Math.min(height,bottom+pad+1)-y};
}
function fitRegions(regions,page,box){return regions.flatMap(region=>{const[x,y,w,h]=region.rect.map((v,i)=>v*(i%2?page.pixelHeight:page.pixelWidth)),left=Math.max(x,box.x),top=Math.max(y,box.y),right=Math.min(x+w,box.x+box.width),bottom=Math.min(y+h,box.y+box.height);return right>left&&bottom>top?[{...region,rect:[(left-box.x)/box.width,(top-box.y)/box.height,(right-left)/box.width,(bottom-top)/box.height]}]:[]})}
module.exports.contentBounds=contentBounds;module.exports.fitRegions=fitRegions;
