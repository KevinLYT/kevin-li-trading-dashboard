import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import './build-worker.mjs';

const {default:worker}=await import(pathToFileURL(resolve('dist/server/index.js')).href);
const host='127.0.0.1',port=Number(process.env.PORT||8378);
const server=http.createServer(async(req,res)=>{
  try{
    const request=new Request(new URL(req.url,`http://${host}:${port}`),{method:req.method,headers:req.headers});
    const response=await worker.fetch(request,{}, {waitUntil:promise=>promise.catch(()=>{})});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch(error){
    console.error(error.message);
    res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'});
    res.end('Local preview request failed.');
  }
});
server.listen(port,host,()=>console.log(`Local: http://${host}:${port}`));
