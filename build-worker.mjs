import {mkdir,readFile,readdir,writeFile,copyFile} from 'node:fs/promises';
const assets={};
const types={html:'text/html',css:'text/css',js:'application/javascript',json:'application/json'};
for(const file of await readdir('dist',{withFileTypes:true})){
  const ext=file.name.split('.').at(-1);
  if(file.isFile()&&Object.hasOwn(types,ext))assets['/'+file.name]=[await readFile('dist/'+file.name,'utf8'),types[ext]];
}
const bitget=await readFile('worker/bitget.mjs','utf8');
const chartsDir='node_modules/lightweight-charts/';
const license=await readFile(chartsDir+'LICENSE','utf8');
const script=await readFile(chartsDir+'dist/lightweight-charts.standalone.production.js','utf8');
assets['/tradingview.js']=['/* '+license+' */\n'+script, 'application/javascript'];
const venues=await readFile('worker/venues.mjs','utf8'),handler=await readFile('worker/handler.mjs','utf8');
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
await writeFile('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+bitget.replace('export const Spot','const Spot')+'\n'+venues.replace('export const Venues=','const Venues=')+'\n'+handler);
console.log('Worker built with '+Object.keys(assets).length+' site assets');
