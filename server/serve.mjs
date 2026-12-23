import { createServer } from 'node:http';
import { existsSync, createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGroqMiddleware } from './groq.mjs';

for(const file of ['.env.local','.env'])if(existsSync(file)&&process.loadEnvFile)process.loadEnvFile(file);
const root=resolve(fileURLToPath(new URL('../dist',import.meta.url)));
const middleware=createGroqMiddleware({apiKey:process.env.GROQ_API_KEY,model:process.env.GROQ_VISION_MODEL||undefined});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.json':'application/json'};
createServer((req,res)=>{
  void middleware(req,res,()=>{
    let path;try{path=resolve(root,'.'+decodeURIComponent(new URL(req.url??'/','http://localhost').pathname));}catch{res.writeHead(400);res.end();return;}
    if(path!==root&&!path.startsWith(root+sep)){res.writeHead(403);res.end();return;}
    if(!existsSync(path)||!statSync(path).isFile())path=resolve(root,'index.html');
    if(!existsSync(path)){res.writeHead(503);res.end('Execute npm run build primeiro.');return;}
    res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});createReadStream(path).pipe(res);
  });
}).listen(Number(process.env.PORT)||4173,process.env.HOST||'127.0.0.1',()=>console.log('YVA Tools disponível na porta '+(process.env.PORT||4173)));
