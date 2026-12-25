// firebase-messaging-sw.js — COMBINED: FCM + App Cache
// ⚠️ هذا الملف يحل محل sw.js — لا تحتاج sw.js بعد الآن

importScripts('https://www.gstatic.com/firebasejs/12.15.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.15.0/firebase-messaging-compat.js');

// ─── Cache (غيّر VERSION كل ما ترفع تحديث جديد) ───
const VERSION = 'v117';   // ← رفّعها عن v50 عشان يُجبر المتصفح يتحدث
const CACHE   = 'nursing-hub-' + VERSION;
const ASSETS  = ['./', './index.html', './manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);

  // Only same-origin GETs. Never touch uploads (POST), external APIs (Firebase / Cloudinary / Workers).
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Never touch video/audio, and let the browser handle range requests (PDF streaming) itself.
  if (
    req.destination === 'video' ||
    req.destination === 'audio' ||
    /\.(mp4|webm|mov|mp3|wav)$/i.test(url.pathname) ||
    req.headers.has('range')
  ) return;

  // App shell is always cached (for offline); content files only when small.
  const isShell = req.mode === 'navigate' ||
    ASSETS.some(a => new URL(a, self.location).pathname === url.pathname);
  const MAX_CACHE_BYTES = 1.5 * 1024 * 1024; // don't keep big PDFs in the cache (storage + memory cost)

  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === 'basic') {
          const len = parseInt(res.headers.get('content-length') || '0', 10);
          const isPdf = (res.headers.get('content-type') || '').includes('pdf');
          const tooBig = isPdf ? !(len && len <= MAX_CACHE_BYTES) : (len > MAX_CACHE_BYTES);
          if (isShell || !tooBig) {
            const clone = res.clone();
            caches.open(CACHE).then(cache => cache.put(req, clone)).catch(() => {});
          }
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || Response.error()))
  );
});

// ─── Firebase Cloud Messaging ───
firebase.initializeApp({
  apiKey: "AIzaSyBJGf-9KbQF-aCi3iH9rDxmF4xxgrpc_UI",
  authDomain: "nursing-hub-bb7e9.firebaseapp.com",
  projectId: "nursing-hub-bb7e9",
  storageBucket: "nursing-hub-bb7e9.firebasestorage.app",
  messagingSenderId: "484923512052",
  appId: "1:484923512052:web:738ee4a6762b5895b93aa1"
});

const messaging = firebase.messaging();

// استقبال الإشعارات في الخلفية (التطبيق مغلق أو في الخلفية)
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || '🔔 Nursing Hub';
  const body  = payload.notification?.body  || payload.data?.body  || '';
  const icon  = './icon-192.png';

  self.registration.showNotification(title, {
    body,
    icon,
    badge: icon,
    tag: payload.messageId || 'nursing-hub-notif',
    data: { url: payload.data?.url || '/' },
    vibrate: [200, 100, 200],
  });
});

// الضغط على الإشعار → فتح التطبيق
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      return clients.openWindow(url);
    })
  );
});
