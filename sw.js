/* Funciona offline: guarda os arquivos do app e as fontes.
   Ao publicar uma versão nova, aumente VERSAO e o ?v= aqui e no index.html.
   Versão no padrão SemVer (MAIOR.MENOR.CORREÇÃO); ver CHANGELOG.md. */
const VERSAO = 'calc-cg-3.2.1';
const ARQUIVOS = [
  './',
  './index.html',
  './entrar.html',
  './css/style.css?v=3.2.1',
  './js/dados.js?v=3.2.1',
  './js/anima.js?v=3.2.1',
  './js/config.js?v=3.2.1',
  './js/pacotes.js?v=3.2.1',
  './js/conta.js?v=3.2.1',
  './js/nuvem.js?v=3.2.1',
  './js/app.js?v=3.2.1',
  './js/entrar.js?v=3.2.1',
  './manifest.webmanifest',
  './assets/logo-icone.png',
  './assets/logo-texto.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' ignora o cache do navegador, para não guardar uma versão antiga
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Página: tenta a rede primeiro (para pegar atualizações) e usa o cache sem internet.
// Demais arquivos e fontes: responde do cache e atualiza em segundo plano.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.cache === 'no-store') return;   // conferência de versão: vai direto à rede
  const url = new URL(req.url);
  const fonte = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonte) return;

  if (req.mode === 'navigate') {
    // cada página no seu lugar. Entrar precisa de internet, mas sem ela a própria página avisa e tem como voltar
    const pagina = url.pathname.endsWith('/entrar.html') ? './entrar.html' : './index.html';
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => { const copia = res.clone(); caches.open(VERSAO).then((c) => c.put(pagina, copia)); return res; })
        .catch(() => caches.match(pagina))
    );
    return;
  }

  e.respondWith(
    caches.open(VERSAO).then((c) => c.match(req).then((cache) => {
      const rede = fetch(fonte ? req : new Request(req, { cache: 'no-cache' })).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => cache);
      return cache || rede;
    }))
  );
});
