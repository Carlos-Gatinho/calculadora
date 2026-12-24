/* Servidor local só para os testes: entrega os arquivos do projeto como o site faria. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(process.env.PASTA_APP || path.join(__dirname, '..'));   // PASTA_APP: testar outra cópia do app
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

module.exports = () => new Promise((ok) => {
  const srv = http.createServer((req, res) => {
    const rota = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const arq = path.join(RAIZ, rota === '/' ? 'index.html' : rota);
    if (!arq.startsWith(RAIZ + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' });
    fs.createReadStream(arq).pipe(res);
  });
  srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/`, fecha: () => { srv.closeAllConnections(); srv.close(); } }));
});
