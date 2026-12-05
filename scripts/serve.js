const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
const port = Number(process.env.TOEKAN_PORT || 5177);
http.createServer((req,res) => {
  let name = (req.url || '').split('?')[0];
  if (name === '/') name='/index.html';
  if (!['GET','HEAD'].includes(req.method) ||
      !/^\/(?:index\.html|fireworks\.html|(?:src|styles|assets)\/[a-z0-9.-]+)$/i.test(name)) {
    res.writeHead(404).end(); return;
  }
  const file = path.join(root,name);
  if (!fs.existsSync(file) || !types[path.extname(file)]) {res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  if (req.method==='HEAD') res.end(); else fs.createReadStream(file).pipe(res);
}).listen(port,'127.0.0.1',()=>console.log('Toe-Kan Clicker is at http://127.0.0.1:'+port));
