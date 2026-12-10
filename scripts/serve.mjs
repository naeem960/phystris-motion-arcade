import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve(process.argv[2] ?? '.');
const port=Number(process.env.PHYSTRIS_PORT ?? 4173);
const content={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const path=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!path.startsWith(root+sep)||!content[extname(path)]||url.pathname.split('/').some(s=>s.startsWith('.'))) {
      res.writeHead(404).end();return;
    }
    const body=await readFile(path);
    res.writeHead(200,{'Content-Type':content[extname(path)],'Cache-Control':'no-cache'});
    res.end(body);
  }catch{res.writeHead(404).end();}
}).listen(port,'127.0.0.1',()=>console.log('Local http://127.0.0.1:'+port));
