'use strict';

// This worker owns only the film site. A blog worker may share this origin.
const base = new URL(self.registration.scope);
const shell = 'yuxi-static-9.6';
const store = 'yuxi-video-1';
const block = 512 * 1024;
const movies = new Map([
  // Byte length and first 12 digits of each SHA-256. Identical files share chunks across releases.
  ['film/jidu.mp4', [37334655, '2372486ff416']],
  ['film/poshi-96-lite.mp4', [5735704, 'd5f826466a93']],
  ['film/poshi-96.mp4', [37991200, 'e55b5bf53adf']]
]);
// A previous registration can fetch this build under its old script URL.
// Let the browser serve media ranges until the page registers the new URL.
// An open stream on the interim worker can hold up its replacement.
const servingRevision = shell === 'yuxi-static-' + new URL(self.location.href).searchParams.get('v');
const pending = new Map();
const documents = new Set(['', 'index.html', 'review.html', 'compare.html']);
const staticFile = /^(?:mark\.svg|style\.css|show\.js|loading\.js|(?:fonts|film|art|stills)\/[\w.-]+\.(?:jpg|woff2))$/;
const keyFor = (id, n) => new URL('chunks/' + id + '/' + n, base).href;
const local = url => url.startsWith(base.href) ? url.slice(base.href.length).split('?')[0] : null;

self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Let the page update its own URL. A second navigation can interrupt playback.
  await self.clients.claim();
  const live = new Set([shell, store]);
  for (const name of await caches.keys()) {
    if (/^yuxi-(static|video)-/.test(name) && !live.has(name)) await caches.delete(name);
  }
  // Discard only obsolete movie revisions, never the blog's caches.
  const cache = await caches.open(store);
  const ids = new Set(Array.from(movies.values(), ([, id]) => id));
  for (const req of await cache.keys()) {
    if (!ids.has(local(req.url)?.split('/')[1])) await cache.delete(req);
  }
})()));

function interval(range, size) {
  if (!range) return [0, size - 1];
  const m = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!m || (!m[1] && !m[2])) return null; // Leave unsupported ranges to the server.
  if (!m[1]) return [Math.max(0, size - Number(m[2])), size - 1];
  return [Number(m[1]), m[2] ? Math.min(size - 1, Number(m[2])) : size - 1];
}

async function readBlock(url, size, n, key) {
  const first = n * block;
  const last = Math.min(first + block, size) - 1;
  let cache;
  try {
    cache = await caches.open(store);
    const hit = await cache.match(key);
    if (hit) {
      const bytes = await hit.arrayBuffer();
      if (bytes.byteLength === last - first + 1) return bytes;
    }
  } catch { /* Storage may be disabled. The player can still stream. */ }

  const res = await fetch(url, {
    headers: {Range: 'bytes=' + first + '-' + last}, cache: 'no-store'
  });
  if (res.status !== 206 || res.headers.get('Content-Range') !== 'bytes ' + first + '-' + last + '/' + size) {
    await res.body?.cancel();
    throw new Error('Range unavailable or file updated');
  }
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength !== last - first + 1) throw new Error('Incomplete video data');
  // Cache Storage only accepts complete responses. Each chunk is its own object.
  try { await cache?.put(key, new Response(bytes)); } catch { /* Quota exceeded. */ }
  return bytes;
}

function chunk(url, [size, id], n) {
  const key = keyFor(id, n);
  if (!pending.has(key)) {
    pending.set(key, readBlock(url, size, n, key).finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

async function serveMovie(req, movie) {
  const [size] = movie;
  const range = req.headers.get('Range');
  const bounds = interval(range, size);
  if (!bounds || req.headers.has('If-Range')) return fetch(req);
  const [start, end] = bounds;
  if (start > end || start >= size) {
    return new Response(null, {status: 416, headers: {'Content-Range': 'bytes */' + size}});
  }
  const headers = {
    'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1)
  };
  if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;

  // Check before committing response headers. Plain static preview servers may ignore Range.
  let n = Math.floor(start / block);
  let first;
  try { first = await chunk(req.url, movie, n); } catch { return fetch(req); }
  let cancelled = false;
  let ahead;
  const stream = new ReadableStream({
    async pull(controller) {
      const offset = n * block;
      // Keep at most two adjacent reads in flight to hide round-trip latency.
      // A cancelled seek cannot start any further reads.
      const current = first || ahead || chunk(req.url, movie, n);
      first = null;
      ahead = null;
      if ((n + 1) * block <= end) {
        ahead = chunk(req.url, movie, n + 1);
        ahead.catch(() => {}); // A cancelled stream may never consume this promise.
      }
      let bytes;
      try { bytes = await current; }
      catch { bytes = await chunk(req.url, movie, n); }
      if (cancelled) return;
      const from = Math.max(0, start - offset);
      const to = Math.min(bytes.byteLength, end + 1 - offset);
      controller.enqueue(new Uint8Array(bytes, from, to - from));
      n++;
      if (n * block > end) controller.close();
    },
    cancel() { cancelled = true; }
  });
  return new Response(stream, {status: range ? 206 : 200, headers});
}

function pageKey(path) {
  return new URL(path || 'index.html', base).href;
}
async function cached(req, path, refresh = false) {
  const html = !path || path.endsWith('.html');
  const key = html ? pageKey(path) : req.url;
  const cache = await caches.open(shell);
  const hit = await cache.match(key);
  if (hit && !refresh) return hit;
  try {
    const response = await fetch(req, refresh ? {cache:'no-cache'} : {});
    if (response.status === 200 && !response.redirected) {
      try { await cache.put(key, response.clone()); } catch { /* Optional cache. */ }
    }
    return response.status >= 500 && hit ? hit : response;
  } catch (err) {
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const path = local(req.url);
  if (path === null) return;
  if (movies.has(path)) {
    if (!servingRevision) return;
    event.respondWith(serveMovie(req, movies.get(path)));
    return;
  }
  if (req.headers.has('Range')) return;
  const html = documents.has(path);
  if (!html && !staticFile.test(path)) return;
  const refresh = html && (req.mode === 'navigate' || req.cache === 'reload');
  event.respondWith(cached(req, path, refresh).catch(() => fetch(req)));
});

self.addEventListener('message', event => {
  const {type, url} = event.data || {};
  if (typeof url !== 'string') return;
  const path = local(url);
  if (type === 'first' && movies.has(path)) {
    event.waitUntil(chunk(url, movies.get(path), 0).catch(() => {}));
  }
  if (type === 'prime' && (documents.has(path) || staticFile.test(path))) {
    event.waitUntil(cached(new Request(url, {cache:'force-cache'}), path).then(() => {}, () => {}));
  }
});
