export function renderAdminHTML() {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MIJ Digital — Threads Marketing Engine</title>
  <style>
    :root {
      --bg: #0f172a;
      --surface: #1e293b;
      --surface-2: #0b1220;
      --border: #334155;
      --text: #f8fafc;
      --muted: #94a3b8;
      --primary: #3b82f6;
      --primary-hover: #2563eb;
      --success: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1120px; margin: 0 auto; padding: 20px; }
    header {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
      gap: 12px; padding-bottom: 16px; border-bottom: 1px solid var(--border); margin-bottom: 20px;
    }
    h1 { margin: 0; font-size: 1.25rem; font-weight: 700; }
    .subtitle { font-size: 0.85rem; color: var(--muted); }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; margin-bottom: 20px; }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 16px;
    }
    .badge {
      display: inline-block; padding: 3px 8px; border-radius: 6px; font-size: 0.75rem; font-weight: 600;
    }
    .badge-main { background: #1d4ed8; color: #fff; }
    .badge-second { background: #7c3aed; color: #fff; }
    .badge-DRAFT { background: #475569; color: #fff; }
    .badge-APPROVED { background: #d97706; color: #fff; }
    .badge-PUBLISHED { background: #059669; color: #fff; }
    .badge-FAILED { background: #dc2626; color: #fff; }
    .badge-REJECTED { background: #334155; color: #94a3b8; }
    .tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
    .tab-btn {
      background: var(--surface); color: var(--muted); border: 1px solid var(--border);
      padding: 8px 14px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 0.9rem;
    }
    .tab-btn.active { background: var(--primary); color: #fff; border-color: var(--primary); }
    button {
      background: var(--primary); color: #fff; border: none; padding: 8px 14px;
      border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 0.85rem;
    }
    button:hover { background: var(--primary-hover); }
    button.secondary { background: var(--surface-2); border: 1px solid var(--border); color: var(--text); }
    button.success { background: var(--success); }
    button.warning { background: var(--warning); color: #111827; }
    button.danger { background: var(--danger); }
    input, textarea, select {
      width: 100%; background: var(--surface-2); color: var(--text); border: 1px solid var(--border);
      border-radius: 8px; padding: 9px 12px; font-size: 0.9rem; margin-top: 4px; margin-bottom: 12px;
      font-family: inherit;
    }
    label { font-size: 0.82rem; color: var(--muted); font-weight: 600; }
    .queue-item {
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px;
      padding: 16px; margin-bottom: 14px;
    }
    .queue-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .post-box {
      background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px;
      padding: 10px; margin-bottom: 8px; white-space: pre-wrap; font-size: 0.9rem;
    }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
    .hidden { display: none !important; }
    img.preview { max-width: 240px; max-height: 180px; border-radius: 8px; border: 1px solid var(--border); margin: 8px 0; display: block; }
    .login-box { max-width: 380px; margin: 80px auto; }
    .toast {
      position: fixed; bottom: 20px; right: 20px; background: #1e293b; color: #fff;
      border: 1px solid var(--primary); padding: 10px 16px; border-radius: 8px; z-index: 999;
      font-size: 0.88rem;
    }
  </style>
</head>
<body>
  <div id="login-view" class="container login-box hidden">
    <div class="card">
      <h1 style="margin-bottom:6px">MIJ Digital Admin</h1>
      <p class="subtitle" style="margin-bottom:16px">Threads Marketing Engine (2 Akun)</p>
      <label>Password Admin</label>
      <input type="password" id="login-password" placeholder="Masukkan password admin..." />
      <button style="width:100%" onclick="doLogin()">Masuk</button>
    </div>
  </div>

  <div id="app-view" class="container hidden">
    <header>
      <div>
        <h1>MIJ Digital — Threads Marketing Engine</h1>
        <div class="subtitle" id="myt-clock">Memuat status...</div>
      </div>
      <div class="actions" style="margin-top:0">
        <button class="secondary" onclick="triggerGenerate()">+ Generate Drafts</button>
        <button class="warning" onclick="triggerTick()">Jalankan Worker Tick</button>
        <button class="secondary" onclick="logout()">Keluar</button>
      </div>
    </header>

    <div class="grid-2" id="stats-grid"></div>

    <div class="tabs">
      <button class="tab-btn active" onclick="switchTab('queue', this)">Antrian & Kurasi</button>
      <button class="tab-btn" onclick="switchTab('projects', this)">Project & Foto (@mijdigital.my)</button>
      <button class="tab-btn" onclick="switchTab('topics', this)">Bank Topik (@notabisnis_mij)</button>
      <button class="tab-btn" onclick="switchTab('logs', this)">Log Audit</button>
    </div>

    <div id="tab-queue"></div>

    <div id="tab-projects" class="hidden">
      <div class="card" style="margin-bottom:16px">
        <h3 style="margin-top:0">Tambah Project Baru (Untuk @mijdigital.my)</h3>
        <div class="grid-2" style="margin-bottom:0">
          <div>
            <label>Nama Project</label>
            <input id="p-name" placeholder="Contoh: Sistem Booking Klinik As-Salam" />
          </div>
          <div>
            <label>Jenis Klien</label>
            <input id="p-client" placeholder="Contoh: Klinik Kesihatan / UKM" />
          </div>
        </div>
        <label>Masalah Klien Sebelumnya</label>
        <input id="p-problem" placeholder="Contoh: Booking manual via WhatsApp sering bertindih & rekod hilang" />
        <label>Solusi yang Dibina</label>
        <input id="p-solution" placeholder="Contoh: Sistem tempahan web automatik + notifikasi WhatsApp & dashboard rekod" />
        <div class="grid-2" style="margin-bottom:0">
          <div>
            <label>Impak / Metrik (Opsional)</label>
            <input id="p-metric" placeholder="Contoh: Jimat 15 jam/minggu kerja staf" />
          </div>
          <div>
            <label>Live URL (Opsional)</label>
            <input id="p-url" value="https://mijdigital.my" />
          </div>
        </div>
        <label>Upload Foto / Screenshot Project (Opsional, masuk ke R2)</label>
        <input type="file" id="p-file" accept="image/*" />
        <label>Atau URL Foto HTTPS Langsung</label>
        <input id="p-image" placeholder="https://..." />
        <button onclick="createProject()">Simpan Project & Buat Draft Berwibawa</button>
      </div>
      <div id="projects-list"></div>
    </div>

    <div id="tab-topics" class="hidden">
      <div class="card" style="margin-bottom:16px">
        <h3 style="margin-top:0">Tambah Topik Promosi & Edukasi (@notabisnis_mij)</h3>
        <div class="grid-2" style="margin-bottom:0">
          <div>
            <label>Pilar Produk</label>
            <select id="t-pillar">
              <option value="business_system">Business System (mijdigital.my/kira)</option>
              <option value="corporate">Corporate Branding (mijdigital.my/semak)</option>
              <option value="personal">Personal Branding (mijdigital.my/skor)</option>
            </select>
          </div>
          <div>
            <label>Kata Kunci CTA</label>
            <input id="t-kw" value="KIRA" />
          </div>
        </div>
        <label>Judul Topik</label>
        <input id="t-title" placeholder="Contoh: Bahaya Simpan Data Pelanggan di HP Staf" />
        <label>Sudut Pandang / Masalah</label>
        <textarea id="t-angle" rows="2" placeholder="Jelaskan kerugian bisnis jika masih manual..."></textarea>
        <button onclick="createTopic()">Simpan Topik</button>
      </div>
      <div id="topics-list"></div>
    </div>

    <div id="tab-logs" class="hidden"></div>
  </div>

  <div id="toast" class="toast hidden"></div>

  <script>
    const TOKEN_KEY = 'mij_admin_token';
    function getToken() { return localStorage.getItem(TOKEN_KEY) || ''; }
    function toast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      setTimeout(() => el.classList.add('hidden'), 3200);
    }

    async function api(path, opts = {}) {
      const headers = Object.assign({}, opts.headers || {});
      if (getToken()) headers['Authorization'] = 'Bearer ' + getToken();
      if (!(opts.body instanceof FormData) && opts.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
      const res = await fetch(path, Object.assign({}, opts, { headers }));
      if (res.status === 401) {
        document.getElementById('app-view').classList.add('hidden');
        document.getElementById('login-view').classList.remove('hidden');
        throw new Error('Unauthorized');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request gagal');
      return data;
    }

    async function doLogin() {
      const pw = document.getElementById('login-password').value;
      try {
        const res = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pw }),
        });
        const data = await res.json();
        if (!res.ok) return toast(data.error || 'Password salah');
        localStorage.setItem(TOKEN_KEY, data.token);
        initApp();
      } catch (e) {
        toast(e.message);
      }
    }

    function logout() {
      localStorage.removeItem(TOKEN_KEY);
      location.reload();
    }

    function switchTab(name, btn) {
      ['queue', 'projects', 'topics', 'logs'].forEach(t => {
        document.getElementById('tab-' + t).classList.toggle('hidden', t !== name);
      });
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
    }

    async function initApp() {
      try {
        const status = await api('/api/status');
        document.getElementById('login-view').classList.add('hidden');
        document.getElementById('app-view').classList.remove('hidden');
        document.getElementById('myt-clock').textContent = 'Waktu Server: ' + status.mytNow + ' | Whitelist: 2 Akun Threads Saja';

        document.getElementById('stats-grid').innerHTML = status.accounts.map(a => \`
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="badge badge-\${a.role}">\${a.handle}</span>
              <span class="subtitle">Kuota Hari Ini: <b>\${a.publishedToday}/\${a.maxPerDay}</b></span>
            </div>
            <div style="margin-top:8px;font-size:0.88rem;color:var(--muted)">\${a.description}</div>
            <div style="margin-top:6px;font-size:0.8rem">Draft: <b>\${a.draftCount}</b> | Approved: <b>\${a.approvedCount}</b></div>
          </div>
        \`).join('');

        await Promise.all([loadQueue(), loadProjects(), loadTopics(), loadLogs()]);
      } catch (e) {
        if (e.message !== 'Unauthorized') toast(e.message);
      }
    }

    async function loadQueue() {
      const data = await api('/api/queue');
      const el = document.getElementById('tab-queue');
      if (!data.items.length) {
        el.innerHTML = '<div class="card">Belum ada antrian. Klik <b>+ Generate Drafts</b> atau tambah Project.</div>';
        return;
      }
      el.innerHTML = data.items.map(item => {
        const posts = JSON.parse(item.posts_json || '[]');
        const canEdit = item.status === 'DRAFT' || item.status === 'APPROVED';
        return \`
          <div class="queue-item">
            <div class="queue-head">
              <div>
                <span class="badge badge-\${item.account_role}">\${item.account_role === 'main' ? '@mijdigital.my' : '@notabisnis_mij'}</span>
                <span class="badge badge-\${item.status}">\${item.status}</span>
                <span class="subtitle" style="margin-left:6px">#\${item.id} • \${item.source_type}</span>
              </div>
              <span class="subtitle">\${item.scheduled_for ? 'Jadwal: ' + item.scheduled_for : (item.published_at ? 'Tayang: ' + item.published_at : item.created_at)}</span>
            </div>
            \${item.media_url ? '<img class="preview" src="' + item.media_url + '" />' : ''}
            \${posts.map((p, idx) => canEdit
              ? \`<textarea id="post-\${item.id}-\${idx}" rows="3">\${p}</textarea>\`
              : \`<div class="post-box">\${p}</div>\`
            ).join('')}
            \${item.error_message ? '<div style="color:#fca5a5;font-size:0.82rem">Error: ' + item.error_message + '</div>' : ''}
            <div class="actions">
              \${canEdit ? \`<button class="secondary" onclick="saveQueueEdit(\${item.id}, \${posts.length})">Simpan Edit</button>\` : ''}
              \${item.status === 'DRAFT' ? \`<button class="success" onclick="approveItem(\${item.id})">Approve (Auto Jitter)</button>\` : ''}
              \${item.status === 'APPROVED' ? \`<button class="warning" onclick="publishNow(\${item.id})">Publish Sekarang</button>\` : ''}
              \${item.status !== 'PUBLISHED' ? \`<button class="danger" onclick="deleteQueue(\${item.id})">Hapus</button>\` : ''}
            </div>
          </div>
        \`;
      }).join('');
    }

    async function saveQueueEdit(id, count) {
      const posts = [];
      for (let i = 0; i < count; i++) {
        posts.push(document.getElementById('post-' + id + '-' + i).value);
      }
      await api('/api/queue/' + id, { method: 'PATCH', body: JSON.stringify({ posts }) });
      toast('Edit disimpan');
      loadQueue();
    }

    async function approveItem(id) {
      await api('/api/queue/' + id + '/approve', { method: 'POST' });
      toast('Approved dengan jadwal random jitter');
      initApp();
    }

    async function publishNow(id) {
      try {
        const res = await api('/api/queue/' + id + '/publish', { method: 'POST' });
        toast('Berhasil tayang! Buffer ID: ' + res.bufferPostId);
        initApp();
      } catch (e) {
        toast(e.message);
      }
    }

    async function deleteQueue(id) {
      await api('/api/queue/' + id, { method: 'DELETE' });
      toast('Dihapus');
      initApp();
    }

    async function loadProjects() {
      const data = await api('/api/projects');
      const items = data.items || [];
      const pushedCount = items.filter(p => p.is_pushed).length;
      const unpushedCount = items.length - pushedCount;
      const summary = \`
        <div class="card" style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <b>List Project (@mijdigital.my) — Tersimpan Permanen (Anti-Dobel)</b>
          <span class="subtitle">Total: <b>\${items.length}</b> • Belum di-Push: <b>\${unpushedCount}</b> • Sudah di-Push: <b>\${pushedCount}</b></span>
        </div>
      \`;
      document.getElementById('projects-list').innerHTML = summary + (items.length === 0
        ? '<div class="card">Belum ada project. Tambahkan project pertama di form atas.</div>'
        : items.map(p => {
          let statusBadge = '<span class="badge badge-APPROVED">Belum di-Push</span>';
          let actionHtml = \`<button onclick="draftFromProject(\${p.id})">Jadwalkan ke Antrian (@mijdigital.my)</button>\`;
          if (p.is_pushed) {
            statusBadge = '<span class="badge badge-PUBLISHED">Sudah di-Push' + (p.pushed_at ? ' • ' + p.pushed_at.slice(0, 10) : '') + '</span>';
            actionHtml = '<span class="subtitle">Terkunci (Sudah tayang, tidak dijadwalkan lagi)</span>';
          } else if (p.queue_status === 'DRAFT' || p.queue_status === 'APPROVED') {
            statusBadge = '<span class="badge badge-DRAFT">Di Antrian (' + p.queue_status + ')</span>';
            actionHtml = '<span class="subtitle">Sedang menunggu di tab Antrian & Kurasi</span>';
          }
          return \`
          <div class="card" style="margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <div><b>#\${p.id} \${p.name}</b> <span class="subtitle">(\${p.client_type})</span></div>
              \${statusBadge}
            </div>
            <div class="subtitle" style="margin:6px 0">Masalah: \${p.problem_solved} | Solusi: \${p.solution_summary}</div>
            \${p.image_url ? '<img class="preview" src="' + p.image_url + '" />' : ''}
            <div style="margin-top:8px">\${actionHtml}</div>
          </div>
        \`;
        }).join(''));
    }

    async function createProject() {
      let imageUrl = document.getElementById('p-image').value.trim();
      const fileInput = document.getElementById('p-file');
      if (fileInput.files.length > 0) {
        const fd = new FormData();
        fd.append('file', fileInput.files[0]);
        const up = await api('/api/upload', { method: 'POST', body: fd });
        imageUrl = up.url;
      }
      const created = await api('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('p-name').value,
          client_type: document.getElementById('p-client').value,
          problem_solved: document.getElementById('p-problem').value,
          solution_summary: document.getElementById('p-solution').value,
          result_metric: document.getElementById('p-metric').value,
          live_url: document.getElementById('p-url').value,
          image_url: imageUrl,
        }),
      });
      await api('/api/projects/' + created.id + '/draft', { method: 'POST' });
      toast('Project disimpan & draft dibuat!');
      initApp();
    }

    async function draftFromProject(id) {
      await api('/api/projects/' + id + '/draft', { method: 'POST' });
      toast('Draft studi kasus @mijdigital.my dibuat!');
      initApp();
    }

    async function loadTopics() {
      const data = await api('/api/topics');
      document.getElementById('topics-list').innerHTML = data.items.map(t => \`
        <div class="card" style="margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b>\${t.title}</b>
            <span class="subtitle">\${t.pillar} • CTA: \${t.cta_path} (\${t.cta_keyword})</span>
          </div>
          <div class="subtitle" style="margin:6px 0">\${t.angle}</div>
          <button onclick="draftFromTopic(\${t.id})">Buat Draft (@notabisnis_mij)</button>
        </div>
      \`).join('');
    }

    async function createTopic() {
      const pillar = document.getElementById('t-pillar').value;
      const ctaMap = { business_system: 'mijdigital.my/kira', corporate: 'mijdigital.my/semak', personal: 'mijdigital.my/skor' };
      await api('/api/topics', {
        method: 'POST',
        body: JSON.stringify({
          pillar,
          title: document.getElementById('t-title').value,
          angle: document.getElementById('t-angle').value,
          cta_path: ctaMap[pillar],
          cta_keyword: document.getElementById('t-kw').value,
        }),
      });
      toast('Topik ditambahkan');
      loadTopics();
    }

    async function draftFromTopic(id) {
      await api('/api/topics/' + id + '/draft', { method: 'POST' });
      toast('Draft @notabisnis_mij dibuat!');
      initApp();
    }

    async function loadLogs() {
      const data = await api('/api/logs');
      document.getElementById('tab-logs').innerHTML = data.items.map(l => \`
        <div class="card" style="margin-bottom:8px;padding:10px 14px">
          <span class="subtitle">\${l.created_at}</span> • <b>[\${l.level}]</b> \${l.action} \${l.account_role ? '(' + l.account_role + ')' : ''} — \${l.detail}
        </div>
      \`).join('');
    }

    async function triggerGenerate() {
      const res = await api('/api/cron/generate', { method: 'POST' });
      toast('Generated ' + res.created + ' draft baru');
      initApp();
    }

    async function triggerTick() {
      const res = await api('/api/cron/tick', { method: 'POST' });
      toast('Worker tick: ' + res.published + ' published, ' + res.skipped + ' menunggu');
      initApp();
    }

    initApp();
  </script>
</body>
</html>`;
}
