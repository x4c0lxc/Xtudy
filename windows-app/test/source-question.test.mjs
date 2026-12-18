import assert from 'node:assert/strict';
import {test} from 'node:test';
import sourceQuestion from '../src/source-question.cjs';

test('follow-up requests use the chosen original block and return only verifiable quotations', async () => {
 const course={sourceBlocks:[
  {id:'first',parts:[{page:2,text:'此处是原文。\n下一行'}]},
  {id:'other',parts:[{page:3,text:'其他段落'}]}
 ]};
 const response=await sourceQuestion.askSourceQuestion({course,blockID:'first',question:'这一步如何得到？',call:async({content})=>{
  assert.match(content[0].text,/第 2 页/);
  assert.doesNotMatch(content[0].text,/其他段落/);
  return {answer:'这里省略了推导。',quotes:[
   {page:3,text:'此处是原文。'},
   {page:2,text:'此处是原文。 下一行'},
   {page:2,text:'模型编造的引用'}
  ]};
 }});
 assert.deepEqual(response.quotes,[{page:2,text:'此处是原文。 下一行'}]);
});
