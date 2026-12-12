// Production pages with a local in-memory API transport; never a live backend.
import { createServer } from 'vite';
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local CRUD Authorization</title></head><body><div id="root"></div><script type="module" src="/tests/fixtures/module-crud.jsx"></script></body></html>';
const server=await createServer({server:{host:'127.0.0.1',port:Number(process.env.CRUD_FIXTURE_PORT||5181),strictPort:true},plugins:[{name:'module-crud-fixture',configureServer(server){server.middlewares.use(async(req,res,next)=>{
  if(req.headers.accept?.includes('text/html')&&!req.url.startsWith('/@')&&!req.url.startsWith('/src/')&&!req.url.startsWith('/tests/')){res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml(req.url,html));}else next();
});}}]});await server.listen();server.printUrls();
