const NAME='oficina-valencio-shell-v12';
const SHELL=['./','./index.html','./app.mjs','./core.mjs','./staff.mjs','./operacao-os.mjs','./orcamento-core.mjs','./recepcao-core.mjs','./recepcao-store.mjs','./recepcao.mjs','./nav-core.mjs','./agenda-core.mjs','./agenda.mjs','./importar-pdf.mjs','./importar-pdf-core.mjs','./desk-core.mjs','./desk.mjs','./inventory.mjs','./nfe.mjs','./cadastro-nfe.mjs','./recebiveis.mjs','./recebiveis-core.mjs','./app.css','./app.webmanifest','./icone.svg','./icone-192.png','./icone-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(SHELL))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('oficina-valencio-shell-')&&k!==NAME).map(k=>caches.delete(k))))));
const allowed=new Set(SHELL.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!allowed.has(e.request.url))return;e.respondWith(fetch(e.request).catch(()=>caches.open(NAME).then(c=>c.match(e.request))));});
