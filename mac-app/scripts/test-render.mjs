import {JSDOM} from 'jsdom';import{readFileSync}from'node:fs';import assert from'node:assert/strict';
const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only',url:'https://localhost/'});const w=dom.window;
for(const path of ['vendor/katex.min.js','vendor/marked.umd.js','vendor/purify.min.js','markdown.js'])w.eval(readFileSync(new URL('../Resources/'+path,import.meta.url),'utf8'));
const html=w.studyMarkdown('## 收敛\n\n**关键**：$a_n \\to a$\n\n$$\\lim_{n\\to\\infty}\\frac{n+1}{n}=1$$\n\n- 步骤一\n- 步骤二\n\n| 条件 | 结论 |\n|---|---|\n| 有界 | 不保证收敛 |');
w.document.body.innerHTML=html;assert.equal(w.document.querySelectorAll('.katex').length,2);assert.ok(w.document.querySelector('.katex-display'));assert.ok(w.document.querySelector('table'));assert.equal(w.document.querySelectorAll('li').length,2);assert.ok(w.document.querySelector('strong'));
const escaped=w.studyMarkdown('\\(x_n^2\\) 和 \\[\\sqrt{x}\\]');assert.equal((escaped.match(/class="katex"/g)||[]).length,2);
const unsafe=w.studyMarkdown('<img src=x onerror="alert(1)"><script>alert(1)</script>[bad](javascript:alert(1)) $\\href{javascript:alert(1)}{x}$');assert.ok(!unsafe.includes('onerror'));assert.ok(!unsafe.includes('<script'));assert.ok(!unsafe.includes('href="javascript:'));
assert.ok(!w.studyMarkdown('`$x$`').includes('class="katex"'));assert.ok(!w.studyMarkdown('```\n$x$\n```').includes('class="katex"'));
console.log('PASS: inline/display LaTeX, fractions, limits, Markdown headings/lists/tables, code preservation, HTML sanitization');

const title=w.studyInline(String.raw`例1：证明 $f(x)=\frac{1}{x}$ 在 $(0,1]$ 上无界`);
w.document.body.innerHTML='<h2>'+title+'</h2>';
assert.equal(w.document.querySelectorAll('h2 .katex').length,2);
assert.equal(w.document.querySelectorAll('h2 p').length,0);
assert.ok(!w.studyInline('<img src=x onerror="alert(1)">').includes('onerror'));
console.log('PASS: screenshot title renders fraction and interval inline, without paragraph nesting');
for(const label of ['例2 证明 1/n^α 的极限为0','Example 2 Prove: lim_{n→∞} 1/n^α = 0, where α is a positive number.','例3：证明 3n²/(n²−3) 的极限为 3','例4：证明 q^n → 0（|q| < 1）']){
 w.document.body.innerHTML=w.studyLabelInline(label);assert.ok(w.document.querySelector('.katex'),label);assert.equal(w.document.querySelector('.katex-error'),null,label);
}
w.document.body.innerHTML=w.studyLabelInline('Example 2 Prove: lim_{n→∞} 1/n^α = 0, where α is a positive number.');assert.ok(w.document.body.textContent.includes('where α is a positive number.'));assert.equal(w.document.querySelectorAll('.katex').length,2);
assert.equal((w.studyLabelInline('例 $x^2$ 与 `q^n`').match(/class="katex"/g)||[]).length,1);
assert.ok(!w.studyLabelInline('Example 12: ordinary English title').includes('class="katex"'));
console.log('PASS: legacy outline powers, fractions, Unicode superscripts and limits; prose and code preserved');
