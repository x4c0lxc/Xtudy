// Verify shipped PE icon bytes, rather than merely checking configuration.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const{NtExecutable,NtExecutableResource,Resource,Data}=require('resedit');
const root=path.resolve(__dirname,'..');const expected=Data.IconFile.from(fs.readFileSync(path.join(root,'resources/icon.ico'))).icons.map(i=>Buffer.from(i.data.bin));
for(const file of process.argv.slice(2)){
 const exe=NtExecutable.from(fs.readFileSync(file),{ignoreCert:true}),resources=NtExecutableResource.from(exe),groups=Resource.IconGroupEntry.fromEntries(resources.entries);
 assert.ok(groups.some(g=>{const actual=g.getIconItemsFromEntries(resources.entries);return expected.every(png=>actual.some(icon=>icon.isRaw()&&Buffer.from(icon.bin).equals(png)))}),'Application icon mismatch: '+file);
 console.log('Verified embedded Xtudy icon:',file);
}
