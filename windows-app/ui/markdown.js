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

/* Older analyses sometimes omit math delimiters in outline labels. Keep this
   conservative repair local to labels; prose, code and explicit math stay intact. */
window.studyLabelInline=value=>{
 const protectedParts=[];let text=String(value??'').replace(/(```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g,s=>{const n=protectedParts.push(s)-1;return `\uE000${n}\uE001`});
 text=text.replace(/(?:\\lim|\blim)_\{[^}]+\}/g,formula=>{const tex=formula.replace(/^lim/,'\\lim').replace(/→/g,'\\to ').replace(/∞/g,'\\infty ');const n=protectedParts.push('$'+tex+'$')-1;return `\uE000${n}\uE001`});
 // Split off ordinary English words, so formulas cannot swallow translations.
 text=text.split(/(\b[A-Za-z]{2,}\b)/g).map(part=>{
  if(/^[A-Za-z]{2,}$/.test(part))return part;
  return part.replace(/[0-9A-Za-zα-ωΑ-Ω∞√][0-9A-Za-zα-ωΑ-Ω∞√{}()[\]_^²³⁴⁵⁶⁷⁸⁹⁰⁻⁺/.*+−=<>≤≥→|!\s-]*/g,run=>{
   const formula=run.trimEnd();if(!/[_^²³⁴⁵⁶⁷⁸⁹⁰/→≤≥]/.test(formula))return run;
   // Unbalanced fragments (e.g. after splitting a TeX command) stay literal.
   if(['{}','()','[]'].some(pair=>[...formula].filter(c=>c===pair[0]).length!==[...formula].filter(c=>c===pair[1]).length))return run;
   const tex=formula.replace(/→/g,'\\to ').replace(/∞/g,'\\infty ').replace(/−/g,'-').replace(/≤/g,'\\le ').replace(/≥/g,'\\ge ').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g,c=>'^{'+ '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)+'}');
   return '$'+tex+'$'+run.slice(formula.length);
  });
 }).join('');
 text=text.replace(/\uE000(\d+)\uE001/g,(_,n)=>protectedParts[Number(n)]);
 return studyRender(text,true);
};
