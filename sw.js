// Economia Doméstica · service worker: deixa o app abrir sem internet.
// Ao publicar uma versão nova, aumente o número da VERSAO.
const VERSAO = "nc-v18-clean";
const BASE = ["./", "index.html", "manifest.webmanifest", "supabase.js", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const fonte = url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com";
  if (url.origin !== location.origin && !fonte) return; // dados do Supabase nunca passam pelo cache

  // Página principal: tenta a internet primeiro para pegar atualizações.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(r => { const c = r.clone(); caches.open(VERSAO).then(x => x.put("index.html", c)); return r; })
        .catch(() => caches.match("index.html"))
    );
    return;
  }
  // Arquivos fixos e fontes: usa o cache e atualiza em segundo plano.
  e.respondWith(
    caches.match(req).then(hit => {
      const rede = fetch(req).then(r => {
        if (r.ok || r.type === "opaque") { const c = r.clone(); caches.open(VERSAO).then(x => x.put(req, c)); }
        return r;
      }).catch(() => hit);
      return hit || rede;
    })
  );
});
