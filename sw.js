// soma — guarda os arquivos do app para abrir rápido e sem internet.
// Os dados ficam no Firebase (com cópia offline própria), não aqui.
const CACHE = 'soma-v8';
const ARQUIVOS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './icon-maskable-512.png', './logo-s.png', './favicon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'soma-cfg').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Rede primeiro (pega sempre a versão nova); sem internet, usa a cópia guardada
  e.respondWith(fetch(req, {cache: 'no-cache'}).then(res => {
    const copia = res.clone();
    caches.open(CACHE).then(c => c.put(req, copia));
    return res;
  }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
});

// Lembrete diário em segundo plano (Android/Chrome com o app instalado)
const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
async function lembrete() {
  const cache = await caches.open('soma-cfg');
  const r = await cache.match('lembrete'); if (!r) return;
  const c = await r.json(); if (!c.on) return;
  const n = new Date(), hm = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
  if (hm < c.hora || c.lancouHoje === hoje() || c.avisado === hoje()) return;
  const abertos = await self.clients.matchAll({type: 'window'});
  if (abertos.some(w => w.visibilityState === 'visible')) return;
  await self.registration.showNotification('Soma · lançamentos do dia', {body: 'Você ainda não lançou as despesas de hoje. Leva 1 minuto.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'soma-lembrete'});
  await cache.put('lembrete', new Response(JSON.stringify({...c, avisado: hoje()})));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'soma-lembrete') e.waitUntil(lembrete()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    const w = ws.find(x => x.url.includes(self.registration.scope)); return w ? w.focus() : self.clients.openWindow('./');
  }));
});
