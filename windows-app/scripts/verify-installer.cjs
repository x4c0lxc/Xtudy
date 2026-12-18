const fs=require('node:fs/promises');const{verifyNsisIntegrity}=require('./nsis-integrity.cjs');
module.exports=async context=>{for(const file of context.artifactPaths||[]){if(file.endsWith('-Setup.exe')){verifyNsisIntegrity(await fs.readFile(file));console.log('Verified final NSIS installer CRC:',file)}}return[]};
