// Service worker do app Hidratação: funciona offline e mostra lembretes em segundo plano.
const CACHE = 'hidratacao-v2';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request))
  );
});

// O app envia o estado atual; guardamos para checar em segundo plano.
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'state') {
    e.waitUntil(caches.open('hidratacao-state').then(c =>
      c.put('state', new Response(JSON.stringify({ state: e.data.state, intervalMin: e.data.intervalMin })))));
  }
});

// Checagem periódica (quando o Android permite) — lembra se passou do intervalo.
self.addEventListener('periodicsync', e => {
  if (e.tag === 'lembrete-agua') e.waitUntil(checkAndNotify());
});

async function checkAndNotify() {
  const c = await caches.open('hidratacao-state');
  const r = await c.match('state');
  if (!r) return;
  const { state, intervalMin } = await r.json();
  const s = state.settings;
  if (!s.reminders) return;
  const now = new Date();
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (nowMin < toMin(s.start) || nowMin > toMin(s.end)) return;
  const sameDay = t => new Date(t).toDateString() === now.toDateString();
  const today = state.entries.filter(e => sameDay(e.t));
  if (today.length >= s.goal) return;
  const start = new Date(now); start.setHours(...s.start.split(':').map(Number), 0, 0);
  const last = today.length ? Math.max(...today.map(e => e.t)) : start.getTime();
  if (now - last < intervalMin * 60000) return;
  return self.registration.showNotification('💧 Beba água', {
    body: `Você está em ${today.length} de ${s.goal} garrafas — faltam ${s.goal - today.length}.`,
    icon: 'icon-192.png', badge: 'icon-192.png', tag: 'agua', renotify: true, vibrate: [200, 100, 200]
  });
}

// Lembrete enviado pelo servidor (Supabase) — chega mesmo com o app fechado.
self.addEventListener('push', e => {
  let d = { title: '💧 Beba água', body: 'Hora de beber água!' };
  try { d = { ...d, ...e.data.json() }; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'agua', renotify: true, vibrate: [200, 100, 200]
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const w of list) if ('focus' in w) return w.focus();
    return self.clients.openWindow('./');
  }));
});
