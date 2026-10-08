/* Offline, sanitized Markdown with math protected before Markdown parsing. */
function studyRender(value,inline=false){
 const math=[],salt='MATH'+crypto.getRandomValues(new Uint32Array(1))[0]+'TOKEN';
 let source=String(value??'').replace(/(```[\s\S]*?```|`[^`\n]*`)|(\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\\w])\$([^$\n]+?)\$)/g,(whole,code,expression,a,b,c,d)=>{
  if(code)return code;const display=!inline&&(a!==undefined||b!==undefined);const tex=a??b??c??d;const index=math.push({tex,display})-1;return display?'\n\n'+salt+index+'END\n\n':salt+index+'END';
 });
 let html=DOMPurify.sanitize((inline?marked.parseInline(source,{breaks:true,gfm:true}):marked.parse(source,{breaks:true,gfm:true})),{FORBID_TAGS:['img','iframe','style','form','input','button','video','audio'],FORBID_ATTR:['style','target']});
 html=html.replace(new RegExp(salt+'(\\d+)END','g'),(_,i)=>{const m=math[Number(i)];return katex.renderToString(m.tex,{displayMode:m.display,throwOnError:false,trust:false,maxExpand:1000,strict:'ignore'});});
 return html;
};

window.studyMarkdown=value=>studyRender(value);
window.studyInline=value=>studyRender(value,true);
