// Offline virtual HLS server inside Service Worker for native Safari / iOS fallback
const OFFLINE_DB_NAME = 'cinema_plus_offline_v1';
const OFFLINE_DB_VERSION = 1;

function openOfflineDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}

async function getRecord(storeName, key) {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result || null);
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!url.pathname.startsWith('/offline-hls/')) return;

  event.respondWith(
    (async () => {
      const rest = url.pathname.slice('/offline-hls/'.length);
      const slashIdx = rest.indexOf('/');
      if (slashIdx <= 0) return new Response('Not found', { status: 404 });

      const downloadId = decodeURIComponent(rest.slice(0, slashIdx));
      const fileName = decodeURIComponent(rest.slice(slashIdx + 1));

      try {
        if (
          fileName === 'master.m3u8' ||
          fileName === 'video.m3u8' ||
          fileName === 'audio.m3u8'
        ) {
          const pkg = await getRecord('packages', downloadId);
          if (!pkg) return new Response('Not found', { status: 404 });
          const content =
            fileName === 'master.m3u8'
              ? pkg.masterM3u8
              : fileName === 'video.m3u8'
              ? pkg.videoM3u8
              : pkg.audioM3u8;
          if (!content) return new Response('Not found', { status: 404 });
          return new Response(content, {
            status: 200,
            headers: {
              'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          });
        }

        const fileRec = await getRecord('files', `${downloadId}::${fileName}`);
        if (!fileRec || !fileRec.data) {
          return new Response('Segment missing', { status: 404 });
        }

        const bytes = new Uint8Array(fileRec.data);
        const rangeHeader = event.request.headers.get('range');
        if (rangeHeader) {
          const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
          if (match) {
            const start = Number(match[1]);
            const end = match[2] ? Math.min(Number(match[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
            const chunk = bytes.slice(start, end + 1);
            return new Response(chunk, {
              status: 206,
              headers: {
                'Content-Type': 'video/mp4',
                'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`,
                'Content-Length': String(chunk.byteLength),
                'Accept-Ranges': 'bytes',
              },
            });
          }
        }

        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': 'video/mp4',
            'Content-Length': String(bytes.byteLength),
            'Accept-Ranges': 'bytes',
          },
        });
      } catch {
        return new Response('Offline read error', { status: 500 });
      }
    })()
  );
});
