import{test}from'node:test';import assert from'node:assert/strict';import fs from'node:fs/promises';import os from'node:os';import path from'node:path';import{createRequire}from'node:module';const require=createRequire(import.meta.url),{Library,archiveLayout}=require('../src/library.cjs');
const parent='12345678-1234-1234-1234-123456789abc',child='abcdef12-1234-1234-1234-123456789abc',doc='aaaaaaaa-1234-1234-1234-123456789abc';
test('nested archive validation rejects cycles and traversal names stay within generated folders',()=>{const state={archives:[{id:parent,name:'../课程',parentID:null},{id:child,name:'一',parentID:parent}],courses:[{id:doc,archiveID:child}]};const layout=archiveLayout(state);assert.ok(!layout.documents[0].folder.includes('../'));state.archives[0].parentID=child;assert.throws(()=>archiveLayout(state),/循环/)});
test('library copies only study data, keeps originals, reloads location and moves/deletes managed archive copies',async()=>{const temp=await fs.mkdtemp(path.join(os.tmpdir(),'lecture-library-'));try{const base=path.join(temp,'base'),chosen=path.join(temp,'chosen');await fs.mkdir(chosen);const lib=new Library(base);await lib.init();await fs.writeFile(path.join(base,'accounts.encrypted.json'),'SECRET');await fs.writeFile(path.join(base,'PDFs',doc+'.pdf'),'PDF');const c={id:doc,documentID:doc,archiveID:child,title:'讲义'},state={archives:[{id:parent,name:'课程',parentID:null},{id:child,name:'单元',parentID:parent}],courses:[c],done:{[doc+':0']:true}};await lib.save(state);let oldFolder=archiveLayout(state).documents[0].folder;assert.equal(await fs.readFile(path.join(base,oldFolder,'original.pdf'),'utf8'),'PDF');const result=await lib.relocate(chosen);await assert.rejects(fs.access(path.join(result.path,'accounts.encrypted.json')));assert.equal(await fs.readFile(path.join(base,'PDFs',doc+'.pdf'),'utf8'),'PDF');const reload=new Library(base);await reload.init();assert.equal(reload.directory,result.path);c.archiveID=parent;await reload.save(state);await assert.rejects(fs.access(path.join(result.path,oldFolder,'notes.json')));const newFolder=archiveLayout(state).documents[0].folder;assert.equal(await fs.readFile(path.join(result.path,newFolder,'original.pdf'),'utf8'),'PDF');state.courses=[];await reload.save(state);await assert.rejects(fs.access(path.join(result.path,newFolder,'notes.json')));assert.equal(await fs.readFile(path.join(result.path,'PDFs',doc+'.pdf'),'utf8'),'PDF');assert.equal((await reload.relocate(chosen)).path,result.path)}finally{await fs.rm(temp,{recursive:true,force:true})}});

test('portable backup restores the indexed original and excludes account credentials',async()=>{
 const {copyStudyBackup}=require('../src/library.cjs');
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'xtudy-backup-'));
 try{
  const base=path.join(temp,'base'),backup=path.join(temp,'backup'),restored=path.join(temp,'restored');
  const library=new Library(base);await library.init();
  await fs.writeFile(path.join(base,'accounts.encrypted.json'),'local-only');
  await fs.writeFile(path.join(base,'PDFs',doc+'.pdf'),'%PDF-1.7');
  await library.registerImport({id:doc,name:'讲义',pageCount:1});
  await library.save({archives:[{id:parent,name:'课程'}],courses:[{
   id:child,archiveID:parent,documentID:doc,title:'讲义',source:'原文',mode:'keywords',terms:[],sections:[]
  }]});
  await copyStudyBackup(base,backup);
  await copyStudyBackup(backup,restored);
  assert.equal(await fs.readFile(path.join(restored,'PDFs',doc+'.pdf'),'utf8'),'%PDF-1.7');
  await assert.rejects(fs.access(path.join(backup,'accounts.encrypted.json')),{code:'ENOENT'});
 }finally{await fs.rm(temp,{recursive:true,force:true})}
});
