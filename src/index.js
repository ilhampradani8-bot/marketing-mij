import { CHANNELS, getMYTParts } from './config.js';
import { validatePostContent, checkPublishEligibility, computeJitterTimestamp } from './guardrails.js';
import { publishToBuffer } from './bufferClient.js';
import { generateMainProjectDraft, generateSecondTopicDraft } from './generator.js';
import { renderAdminHTML } from './ui.js';
import { getRealtimeSEOContext } from './seoRealtime.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function signToken(secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('mij-admin-session-v1'));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function isAuthorized(request, env) {
  const password = env.ADMIN_PASSWORD || '';
  if (!password) return true;
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return false;
  const expected = await signToken(password);
  return token === expected;
}

async function addAuditLog(db, level, action, accountRole = '', detail = '') {
  await db
    .prepare('INSERT INTO audit_logs (level, action, account_role, detail) VALUES (?, ?, ?, ?)')
    .bind(level, action, accountRole, String(detail).slice(0, 500))
    .run();
}

function computeAutoSlotISO(dateStr, slotIndex, now = new Date()) {
  // Sebar slot di MYT (UTC+8): slot 0 (~09:15-11:15), slot 1 (~14:00-16:15), slot 2 (~18:45-20:45)
  const windows = [
    [9 * 60 + 15, 11 * 60 + 15],
    [14 * 60, 16 * 60 + 15],
    [18 * 60 + 45, 20 * 60 + 45],
  ];
  const [minM, maxM] = windows[slotIndex % windows.length];
  const randM = minM + Math.floor(Math.random() * (maxM - minM + 1));
  const hh = String(Math.floor(randM / 60)).padStart(2, '0');
  const mm = String(randM % 60).padStart(2, '0');
  const targetTs = Date.parse(`${dateStr}T${hh}:${mm}:00+08:00`);
  if (targetTs > now.getTime()) {
    return new Date(targetTs).toISOString();
  }
  return computeJitterTimestamp(now);
}

async function runDailyGenerate(env) {
  const db = env.DB;
  const geminiKey = env.GEMINI_API_KEY || '';
  const now = new Date();
  const myt = getMYTParts(now);
  let created = 0;

  // 1. Akun Second (@notabisnis_mij): FULL OTOMATIS -> langsung APPROVED + random jitter
  const topicsRes = await db
    .prepare('SELECT * FROM topics WHERE is_active = 1 ORDER BY used_count ASC, id ASC LIMIT 2')
    .all();

  let slotIdx = 0;
  for (const topic of topicsRes.results || []) {
    const modCta = topic.used_count % 2 === 0 ? 'DISKUSI' : 'RUJUKAN';
    const { posts, topicTag } = await generateSecondTopicDraft(topic, geminiKey, modCta);
    const check = validatePostContent({
      accountRole: 'second',
      channelId: CHANNELS.second.channelId,
      posts,
      mediaUrl: '',
    });
    if (check.ok) {
      const scheduledFor = computeAutoSlotISO(myt.dateStr, slotIdx++, now);
      await db
        .prepare('INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind('second', CHANNELS.second.channelId, 'topic', topic.id, JSON.stringify(posts), topicTag || '', 'APPROVED', scheduledFor)
        .run();
      await db
        .prepare("UPDATE topics SET used_count = used_count + 1, last_used_at = datetime('now') WHERE id = ?")
        .bind(topic.id)
        .run();
      created++;
    }
  }

  // 2. Akun Utama (@mijdigital.my): SEMI-OTOMATIS -> hanya dari project yang BELUM di-push (is_pushed = 0)
  if (CHANNELS.main.allowedDaysMYT.includes(myt.dayOfWeek)) {
    const proj = await db
      .prepare(`
        SELECT p.* FROM projects p
        WHERE p.status = 'active' AND p.is_pushed = 0
          AND NOT EXISTS (
            SELECT 1 FROM queue q
            WHERE q.account_role = 'main' AND q.source_type = 'project' AND q.source_id = p.id
              AND q.status IN ('DRAFT', 'APPROVED')
          )
        ORDER BY p.id ASC LIMIT 1
      `)
      .first();
    if (proj) {
      const { posts, topicTag } = await generateMainProjectDraft(proj, geminiKey);
      const check = validatePostContent({
        accountRole: 'main',
        channelId: CHANNELS.main.channelId,
        posts,
        mediaUrl: proj.image_url || '',
      });
      if (check.ok) {
        await db
          .prepare('INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .bind('main', CHANNELS.main.channelId, 'project', proj.id, JSON.stringify(posts), topicTag || '', proj.image_url || '', 'DRAFT')
          .run();
        await db.prepare('UPDATE projects SET used_count = used_count + 1 WHERE id = ?').bind(proj.id).run();
        created++;
      }
    }
  }

  await addAuditLog(db, 'INFO', 'AUTO_GENERATE', '', `Generated ${created} item(s) pada ${myt.isoMYT}`);
  return created;
}

async function publishQueueItem(env, item, bypassSchedule = false) {
  const db = env.DB;
  const now = new Date();
  const checkItem = bypassSchedule ? { ...item, scheduled_for: null } : item;
  const elig = await checkPublishEligibility(db, checkItem, now);
  if (!elig.eligible) {
    return { ok: false, reason: elig.reason };
  }

  const posts = JSON.parse(item.posts_json || '[]');
  const validation = validatePostContent({
    accountRole: item.account_role,
    channelId: item.channel_id,
    posts,
    mediaUrl: item.media_url,
  });
  if (!validation.ok) {
    throw new Error(validation.errors.join('; '));
  }

  const publishedPost = await publishToBuffer({
    token: env.BUFFER_API_TOKEN,
    channelId: item.channel_id,
    posts,
    mediaUrl: item.media_url,
    topicTag: item.topic_tag || '',
  });

  const nowISO = now.toISOString();
  await db
    .prepare("UPDATE queue SET status = 'PUBLISHED', published_at = ?, buffer_post_id = ?, error_message = '', updated_at = datetime('now') WHERE id = ?")
    .bind(nowISO, publishedPost.id || '', item.id)
    .run();

  if (item.account_role === 'main' && item.source_type === 'project' && item.source_id) {
    await db
      .prepare('UPDATE projects SET is_pushed = 1, pushed_at = ? WHERE id = ?')
      .bind(nowISO, item.source_id)
      .run();
  }

  await addAuditLog(db, 'INFO', 'PUBLISHED', item.account_role, `Queue #${item.id} -> Buffer ID ${publishedPost.id}`);
  return { ok: true, bufferPostId: publishedPost.id };
}

async function runWorkerTick(env) {
  const db = env.DB;
  const approved = await db
    .prepare("SELECT * FROM queue WHERE status = 'APPROVED' ORDER BY scheduled_for ASC, id ASC LIMIT 10")
    .all();

  let published = 0;
  let skipped = 0;

  for (const item of approved.results || []) {
    try {
      const res = await publishQueueItem(env, item, false);
      if (res.ok) published++;
      else skipped++;
    } catch (err) {
      await db
        .prepare("UPDATE queue SET status = 'FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(err.message, item.id)
        .run();
      await addAuditLog(db, 'ERROR', 'PUBLISH_FAILED', item.account_role, `Queue #${item.id}: ${err.message}`);
    }
  }

  return { published, skipped };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // Public: Health check
    if (pathname === '/health') {
      return json({ ok: true, service: 'marketing-mij', mytNow: getMYTParts().isoMYT });
    }

    // Public: Serve uploaded project media from R2 or D1 fallback
    if (pathname.startsWith('/media/') && request.method === 'GET') {
      const key = pathname.slice('/media/'.length);
      if (!key) return new Response('Not Found', { status: 404 });
      if (env.MEDIA) {
        const obj = await env.MEDIA.get(key);
        if (obj) {
          const headers = new Headers();
          obj.writeHttpMetadata(headers);
          headers.set('Cache-Control', 'public, max-age=31536000');
          return new Response(obj.body, { headers });
        }
      }
      const row = await env.DB.prepare('SELECT content_type, data_base64 FROM media_files WHERE key = ?').bind(key).first();
      if (!row) return new Response('Not Found', { status: 404 });
      const bin = Uint8Array.from(atob(row.data_base64), (c) => c.charCodeAt(0));
      return new Response(bin, {
        headers: {
          'Content-Type': row.content_type || 'image/png',
          'Cache-Control': 'public, max-age=31536000',
        },
      });
    }

    // Admin UI HTML
    if (pathname === '/' && request.method === 'GET') {
      return new Response(renderAdminHTML(), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    // Login endpoint
    if (pathname === '/api/login' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const expectedPw = env.ADMIN_PASSWORD || '';
      if (!expectedPw || body.password === expectedPw) {
        const token = expectedPw ? await signToken(expectedPw) : 'open';
        return json({ ok: true, token });
      }
      return json({ error: 'Password salah' }, 401);
    }

    // Auth gate for all /api/* endpoints
    if (pathname.startsWith('/api/')) {
      if (!(await isAuthorized(request, env))) {
        return json({ error: 'Unauthorized' }, 401);
      }
    }

    const db = env.DB;

    try {
      // Status Dashboard
      if (pathname === '/api/status' && request.method === 'GET') {
        const myt = getMYTParts(new Date());
        const todayStartUTC = new Date(Date.parse(`${myt.dateStr}T00:00:00+08:00`)).toISOString();
        const accounts = [];
        for (const role of ['main', 'second']) {
          const cfg = CHANNELS[role];
          const pub = await db
            .prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status = 'PUBLISHED' AND published_at >= ?")
            .bind(role, todayStartUTC)
            .first();
          const draft = await db
            .prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status = 'DRAFT'")
            .bind(role)
            .first();
          const appr = await db
            .prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status = 'APPROVED'")
            .bind(role)
            .first();
          accounts.push({
            role,
            handle: cfg.handle,
            maxPerDay: cfg.maxPerDay,
            publishedToday: pub?.c || 0,
            draftCount: draft?.c || 0,
            approvedCount: appr?.c || 0,
            description:
              role === 'main'
                ? 'Semi-Otomatis (Sen/Rab/Jum) • List Project + Foto'
                : '100% Otomatis (Harian) • Promosi Aktif & Edukasi',
          });
        }
        return json({ mytNow: myt.isoMYT, accounts });
      }

      // Upload Image (R2 if enabled, otherwise D1 media_files up to 1.5MB)
      if (pathname === '/api/upload' && request.method === 'POST') {
        const form = await request.formData();
        const file = form.get('file');
        if (!file || typeof file === 'string') return json({ error: 'File tidak ditemukan' }, 400);
        const ext = (file.name.split('.').pop() || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase();
        const key = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const contentType = file.type || 'image/png';
        if (env.MEDIA) {
          await env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType } });
        } else {
          const buf = await file.arrayBuffer();
          if (buf.byteLength > 1_500_000) {
            return json({ error: 'Ukuran gambar maks 1.5MB (atau gunakan URL HTTPS langsung)' }, 400);
          }
          const bytes = new Uint8Array(buf);
          let binary = '';
          for (let i = 0; i < bytes.length; i += 8192) {
            binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
          }
          await db
            .prepare('INSERT INTO media_files (key, content_type, data_base64) VALUES (?, ?, ?)')
            .bind(key, contentType, btoa(binary))
            .run();
        }
        const publicUrl = `${url.origin}/media/${key}`;
        return json({ ok: true, key, url: publicUrl });
      }

      // Queue endpoints
      if (pathname === '/api/queue' && request.method === 'GET') {
        const res = await db.prepare('SELECT * FROM queue ORDER BY id DESC LIMIT 50').all();
        return json({ items: res.results || [] });
      }

      const queueMatch = pathname.match(/^\/api\/queue\/(\d+)(?:\/(approve|publish))?$/);
      if (queueMatch) {
        const id = Number(queueMatch[1]);
        const action = queueMatch[2] || '';
        const item = await db.prepare('SELECT * FROM queue WHERE id = ?').bind(id).first();
        if (!item) return json({ error: 'Item tidak ditemukan' }, 404);

        if (request.method === 'PATCH' && !action) {
          const body = await request.json();
          const check = validatePostContent({
            accountRole: item.account_role,
            channelId: item.channel_id,
            posts: body.posts,
            mediaUrl: item.media_url,
          });
          if (!check.ok) return json({ error: check.errors.join('; ') }, 400);
          await db
            .prepare("UPDATE queue SET posts_json = ?, updated_at = datetime('now') WHERE id = ?")
            .bind(JSON.stringify(body.posts), id)
            .run();
          return json({ ok: true });
        }

        if (request.method === 'POST' && action === 'approve') {
          const scheduledFor = computeJitterTimestamp(new Date());
          await db
            .prepare("UPDATE queue SET status = 'APPROVED', scheduled_for = ?, updated_at = datetime('now') WHERE id = ?")
            .bind(scheduledFor, id)
            .run();
          await addAuditLog(db, 'INFO', 'APPROVED', item.account_role, `Queue #${id} dijadwalkan ${scheduledFor}`);
          return json({ ok: true, scheduledFor });
        }

        if (request.method === 'POST' && action === 'publish') {
          const res = await publishQueueItem(env, item, true);
          if (!res.ok) return json({ error: res.reason }, 400);
          return json(res);
        }

        if (request.method === 'DELETE' && !action) {
          if (item.status === 'PUBLISHED') return json({ error: 'Item sudah tayang' }, 400);
          await db.prepare('DELETE FROM queue WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }
      }

      // Projects endpoints (@mijdigital.my)
      if (pathname === '/api/projects' && request.method === 'GET') {
        const onlyPushed = url.searchParams.get('pushed') === '1';
        const whereClause = onlyPushed ? 'WHERE is_pushed = 1' : '';
        const res = await db
          .prepare(`SELECT * FROM projects ${whereClause} ORDER BY pushed_at DESC, id DESC LIMIT 100`)
          .all();
        return json({ items: res.results || [] });
      }
      if (pathname === '/api/projects' && request.method === 'POST') {
        const b = await request.json();
        if (!b.name || !b.client_type || !b.problem_solved || !b.solution_summary) {
          return json({ error: 'Nama project, jenis klien, masalah, dan solusi wajib diisi' }, 400);
        }
        const dup = await db
          .prepare('SELECT id FROM projects WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1')
          .bind(b.name)
          .first();
        if (dup) {
          return json({ error: `Project "${b.name}" sudah ada di list (#${dup.id}) — anti-dobel` }, 409);
        }
        const res = await db
          .prepare('INSERT INTO projects (name, client_type, problem_solved, solution_summary, result_metric, live_url, image_url) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(
            b.name.trim(),
            b.client_type.trim(),
            b.problem_solved.trim(),
            b.solution_summary.trim(),
            b.result_metric || '',
            b.live_url || 'https://mijdigital.my',
            b.image_url || ''
          )
          .run();
        return json({ ok: true, id: res.meta.last_row_id });
      }

      const projDraftMatch = pathname.match(/^\/api\/projects\/(\d+)\/draft$/);
      if (projDraftMatch && request.method === 'POST') {
        const proj = await db.prepare('SELECT * FROM projects WHERE id = ?').bind(Number(projDraftMatch[1])).first();
        if (!proj) return json({ error: 'Project tidak ditemukan' }, 404);
        if (proj.is_pushed) {
          return json({ error: `Project "${proj.name}" sudah di-push (${proj.pushed_at || ''}) dan terkunci anti-dobel.` }, 409);
        }
        const activeQ = await db
          .prepare("SELECT id, status FROM queue WHERE account_role = 'main' AND source_type = 'project' AND source_id = ? AND status IN ('DRAFT', 'APPROVED') LIMIT 1")
          .bind(proj.id)
          .first();
        if (activeQ) {
          return json({ error: `Project "${proj.name}" sudah ada di antrian (#${activeQ.id} - ${activeQ.status}).` }, 409);
        }
        const { posts, topicTag } = await generateMainProjectDraft(proj, env.GEMINI_API_KEY || '');
        const check = validatePostContent({
          accountRole: 'main',
          channelId: CHANNELS.main.channelId,
          posts,
          mediaUrl: proj.image_url || '',
        });
        if (!check.ok) return json({ error: check.errors.join('; ') }, 400);
        const scheduledFor = computeJitterTimestamp(new Date());
        const ins = await db
          .prepare('INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind('main', CHANNELS.main.channelId, 'project', proj.id, JSON.stringify(posts), topicTag || '', proj.image_url || '', 'APPROVED', scheduledFor)
          .run();
        await db.prepare('UPDATE projects SET used_count = used_count + 1 WHERE id = ?').bind(proj.id).run();
        return json({ ok: true, queueId: ins.meta.last_row_id, scheduledFor });
      }

      // Topics endpoints (@notabisnis_mij)
      if (pathname === '/api/topics' && request.method === 'GET') {
        const res = await db.prepare('SELECT * FROM topics ORDER BY id DESC LIMIT 100').all();
        return json({ items: res.results || [] });
      }
      if (pathname === '/api/topics' && request.method === 'POST') {
        const b = await request.json();
        if (!b.title || !b.angle) return json({ error: 'Judul dan sudut pandang wajib diisi' }, 400);
        const res = await db
          .prepare('INSERT INTO topics (pillar, title, angle, cta_path, cta_keyword) VALUES (?, ?, ?, ?, ?)')
          .bind(b.pillar || 'business_system', b.title, b.angle, b.cta_path || 'mijdigital.my/kira', b.cta_keyword || 'KIRA')
          .run();
        return json({ ok: true, id: res.meta.last_row_id });
      }

      const topicDraftMatch = pathname.match(/^\/api\/topics\/(\d+)\/draft$/);
      if (topicDraftMatch && request.method === 'POST') {
        const topic = await db.prepare('SELECT * FROM topics WHERE id = ?').bind(Number(topicDraftMatch[1])).first();
        if (!topic) return json({ error: 'Topik tidak ditemukan' }, 404);
        const modCta = topic.used_count % 2 === 0 ? 'DISKUSI' : 'RUJUKAN';
        const { posts, topicTag } = await generateSecondTopicDraft(topic, env.GEMINI_API_KEY || '', modCta);
        const ins = await db
          .prepare('INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind('second', CHANNELS.second.channelId, 'topic', topic.id, JSON.stringify(posts), topicTag || '', 'DRAFT')
          .run();
        await db
          .prepare("UPDATE topics SET used_count = used_count + 1, last_used_at = datetime('now') WHERE id = ?")
          .bind(topic.id)
          .run();
        return json({ ok: true, queueId: ins.meta.last_row_id });
      }

      // Audit logs & manual cron triggers
      if (pathname === '/api/seo/realtime' && request.method === 'GET') {
        const pillar = url.searchParams.get('pillar') || 'business_system';
        const q = url.searchParams.get('q');
        const seo = await getRealtimeSEOContext(pillar, q ? [q] : null);
        return json({ ok: true, pillar, ...seo });
      }
      if (pathname === '/api/logs' && request.method === 'GET') {
        const res = await db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 60').all();
        return json({ items: res.results || [] });
      }
      if (pathname === '/api/cron/generate' && request.method === 'POST') {
        const created = await runDailyGenerate(env);
        return json({ ok: true, created });
      }
      if (pathname === '/api/cron/tick' && request.method === 'POST') {
        const res = await runWorkerTick(env);
        return json({ ok: true, ...res });
      }

      return json({ error: 'Not Found' }, 404);
    } catch (err) {
      return json({ error: err.message || 'Internal Error' }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    if (event.cron === '0 22 * * *') {
      ctx.waitUntil(runDailyGenerate(env));
    } else {
      ctx.waitUntil(runWorkerTick(env));
    }
  },
};
