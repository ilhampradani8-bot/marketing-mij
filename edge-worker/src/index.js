export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Endpoint sinkronisasi snapshot & UI HTML dari UTM ke Cloudflare KV
    if (pathname === '/edge/sync' && request.method === 'POST') {
      const secret = request.headers.get('x-edge-sync-secret') || '';
      if (!env.EDGE_SYNC_SECRET || secret !== env.EDGE_SYNC_SECRET) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const body = await request.json().catch(() => null);
      if (!body) {
        return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 });
      }
      if (body.ui_html) {
        await env.MARKETING_CACHE.put('ui_html', String(body.ui_html));
      }
      if (body.snapshot) {
        await env.MARKETING_CACHE.put('snapshot_json', JSON.stringify(body.snapshot));
      }
      return new Response(JSON.stringify({ ok: true, syncedAt: body.snapshot?.syncedAt || new Date().toISOString() }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. Helper fetch ke origin UTM dengan timeout agar cepat fallback saat UTM maintenance/offline
    const tryOrigin = async (timeoutMs = 5000) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(request, { signal: controller.signal });
        clearTimeout(timer);
        if ([502, 503, 504, 520, 521, 522, 523, 524, 530].includes(res.status)) {
          return null;
        }
        return res;
      } catch {
        clearTimeout(timer);
        return null;
      }
    };

    // 3. SSE /api/events: jika UTM online teruskan stream; jika offline kirim event utm_offline
    if (pathname === '/api/events' && request.method === 'GET') {
      const originRes = await tryOrigin(4000);
      if (originRes && originRes.ok) return originRes;

      const snapRaw = await env.MARKETING_CACHE.get('snapshot_json');
      const snap = snapRaw ? JSON.parse(snapRaw) : {};
      const sseBody = `retry: 10000\nevent: utm_offline\ndata: ${JSON.stringify({
        offline: true,
        syncedAt: snap.syncedAt || '',
        mytNow: snap.status?.mytNow || 'UTM Maintenance',
      })}\n\n`;
      return new Response(sseBody, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
        },
      });
    }

    // 4. UI Utama (/): selalu tampil walau UTM sedang mati/maintenance
    if (pathname === '/' && request.method === 'GET') {
      const originRes = await tryOrigin(4000);
      if (originRes && originRes.ok) {
        const html = await originRes.text();
        ctx.waitUntil(env.MARKETING_CACHE.put('ui_html', html));
        return new Response(html, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }
      const cachedHtml = await env.MARKETING_CACHE.get('ui_html');
      if (cachedHtml) {
        return new Response(cachedHtml, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Edge-Cache': 'HIT' },
        });
      }
      return new Response('<h1>MIJ Digital</h1><p>UTM server is currently under maintenance. Please wait a moment.</p>', {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    // 5. GET /api/*: fallback ke snapshot KV jika UTM sedang maintenance
    if (pathname.startsWith('/api/') && request.method === 'GET') {
      const originRes = await tryOrigin(5000);
      if (originRes) return originRes;

      const snapRaw = await env.MARKETING_CACHE.get('snapshot_json');
      if (!snapRaw) {
        return new Response(JSON.stringify({ error: 'UTM server maintenance (no cache yet)' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const snap = JSON.parse(snapRaw);
      const map = {
        '/api/status': snap.status,
        '/api/projects': { items: snap.projects || [], offlineMode: true, syncedAt: snap.syncedAt },
        '/api/contents': { items: snap.contents || [], offlineMode: true, syncedAt: snap.syncedAt },
        '/api/calendar': snap.calendar || { items: [], days: [], offlineMode: true },
        '/api/analytics': snap.analytics || { accounts: {}, byDay: [], offlineMode: true },
        '/api/video/ideas': { items: snap.video_ideas || [], offlineMode: true, syncedAt: snap.syncedAt },
        '/api/video/jobs': { items: snap.video_jobs || [], offlineMode: true, syncedAt: snap.syncedAt },
        '/api/logs': { items: snap.logs || [], offlineMode: true, syncedAt: snap.syncedAt },
      };
      if (pathname in map && map[pathname]) {
        return new Response(JSON.stringify(map[pathname]), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Edge-Cache': 'HIT' },
        });
      }
      return new Response(JSON.stringify({ error: 'UTM server maintenance' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 6. Halaman /watch/* saat UTM maintenance
    if (pathname.startsWith('/watch/') && request.method === 'GET') {
      const originRes = await tryOrigin(5000);
      if (originRes) return originRes;
      return new Response(
        '<!doctype html><html><body style="font-family:system-ui;background:#090d16;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px"><div><h2>UTM Server Sedang Maintenance</h2><p style="color:#94a3b8">File video MP4 tersimpan di UTM. Halaman ini akan otomatis bisa memutar video kembali setelah UTM online.</p></div></body></html>',
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    }

    // 7. Request lainnya (/media/*, /health, POST/PATCH/DELETE) diteruskan ke UTM
    const originRes = await tryOrigin(12000);
    if (originRes) return originRes;

    return new Response(JSON.stringify({ error: 'UTM server sedang maintenance/offline sementara' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  },
};
