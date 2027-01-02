// The game has moved to https://sunsetwhip.github.io/ : throw the old offline copy away, step aside and bring open pages to the new address.
addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (/^sunsetwhip-\d+$/.test(k) && +k.slice(11) < 46) await caches.delete(k);
  await clients.claim(); await registration.unregister();
  for (const c of await clients.matchAll({ type: 'window' })) { const u = new URL(c.url); if (c.url.startsWith(registration.scope) && c.navigate) await c.navigate('/' + u.search + u.hash).catch(() => {}); }
})()));
