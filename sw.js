// Night Voyage：オフラインで遊べるように、全部のファイルを端末に保存する
// 更新するたびに CACHE の番号を上げる（index.html の VER と合わせる）
const CACHE = 'night-voyage-1.0';
const FILES = ["./", "index.html", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))) });
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting() });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())) });
// 保存済みのファイルを使う。ページを開くときは index.html を返す
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const nav = e.request.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(c => c.match(nav ? 'index.html' : e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
