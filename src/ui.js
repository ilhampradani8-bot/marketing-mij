export function renderAdminHTML() {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MIJ Digital — Threads Engine</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #111827;
      --surface-2: #1e293b;
      --border: #283548;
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
      line-height: 1.4;
      font-size: 13.5px;
    }
    .hidden { display: none !important; }
    .login-box { max-width: 360px; margin: 90px auto; padding: 0 16px; }

    /* Layout Shell Fullwidth */
    .shell { display: flex; min-height: 100vh; width: 100%; }
    .sidebar {
      width: 210px; flex-shrink: 0; background: var(--surface); border-right: 1px solid var(--border);
      padding: 14px 10px; display: flex; flex-direction: column; gap: 6px;
      position: sticky; top: 0; height: 100vh; z-index: 40;
    }
    .sidebar.collapsed { display: none; }
    .main-wrap { flex: 1; min-width: 0; width: 100%; padding: 12px 18px; }

    header {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
      gap: 10px; padding-bottom: 10px; border-bottom: 1px solid var(--border); margin-bottom: 12px;
    }
    .head-left { display: flex; align-items: center; gap: 10px; }
    h1 { margin: 0; font-size: 1.05rem; font-weight: 700; }
    .subtitle { font-size: 0.78rem; color: var(--muted); }

    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px;
    }
    .badge {
      display: inline-block; padding: 2px 7px; border-radius: 5px; font-size: 0.72rem; font-weight: 600;
    }
    .badge-main { background: #1d4ed8; color: #fff; }
    .badge-second { background: #7c3aed; color: #fff; }
    .badge-DRAFT { background: #475569; color: #fff; }
    .badge-APPROVED { background: #d97706; color: #fff; }
    .badge-PUBLISHED { background: #059669; color: #fff; }
    .badge-FAILED { background: #dc2626; color: #fff; }

    /* Navigation Tabs & Sidebar Buttons */
    .tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
    .nav-btn {
      background: var(--surface); color: var(--muted); border: 1px solid var(--border);
      padding: 6px 12px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 0.82rem;
      text-align: left;
    }
    .nav-btn.active { background: var(--primary); color: #fff; border-color: var(--primary); }
    .sidebar .nav-btn { width: 100%; border: none; background: transparent; padding: 8px 10px; }
    .sidebar .nav-btn.active { background: var(--primary); color: #fff; }

    button {
      background: var(--primary); color: #fff; border: none; padding: 6px 12px;
      border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 0.8rem;
      white-space: nowrap;
    }
    button:hover { background: var(--primary-hover); }
    button.secondary { background: var(--surface-2); border: 1px solid var(--border); color: var(--text); }
    button.success { background: var(--success); }
    button.warning { background: var(--warning); color: #111827; }
    button.danger { background: var(--danger); }
    .burger-btn { padding: 5px 10px; font-size: 1rem; line-height: 1; }

    input, textarea, select {
      width: 100%; background: var(--surface-2); color: var(--text); border: 1px solid var(--border);
      border-radius: 6px; padding: 7px 10px; font-size: 0.84rem; margin-top: 3px; margin-bottom: 8px;
      font-family: inherit;
    }
    label { font-size: 0.76rem; color: var(--muted); font-weight: 600; display: block; }

    .queue-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 10px; }
    .queue-item {
      background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .queue-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
    .post-box {
      background: var(--surface-2); border: 1px solid var(--border); border-radius: 6px;
      padding: 7px 9px; margin-bottom: 6px; white-space: pre-wrap; font-size: 0.82rem;
    }
    .actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .toolbar {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      flex-wrap: wrap; margin-bottom: 10px;
    }
    img.preview { max-width: 100%; max-height: 140px; border-radius: 6px; border: 1px solid var(--border); margin: 6px 0; display: block; object-fit: cover; }

    /* Popup Modal */
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(2, 6, 23, 0.78);
      display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 100;
    }
    .modal-card {
      width: 100%; max-width: 540px; max-height: 90vh; overflow-y: auto;
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 16px;
    }
    .modal-head {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;
      padding-bottom: 8px; border-bottom: 1px solid var(--border);
    }

    .toast {
      position: fixed; bottom: 16px; right: 16px; background: var(--surface-2); color: #fff;
      border: 1px solid var(--primary); padding: 8px 14px; border-radius: 6px; z-index: 200; font-size: 0.82rem;
    }

    @media (max-width: 768px) {
      .sidebar {
        position: fixed; left: 0; top: 0; bottom: 0; box-shadow: 4px 0 24px rgba(0,0,0,0.6);
      }
      .queue-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div id="login-view" class="login-box hidden">
    <div class="card">
      <h1 style="margin-bottom:4px">MIJ Digital Admin</h1>
      <p class="subtitle" style="margin-bottom:12px">Threads Engine (2 Akun)</p>
      <label>Password</label>
      <input type="password" id="login-password" placeholder="Masukkan password..." />
      <button style="width:100%" onclick="doLogin()">Masuk</button>
    </div>
  </div>

  <div id="app-view" class="shell hidden">
    <aside id="sidebar" class="sidebar collapsed">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px 10px;border-bottom:1px solid var(--border);margin-bottom:6px">
        <b style="font-size:0.9rem">MIJ Menu</b>
        <button class="secondary burger-btn" onclick="toggleSidebar()">×</button>
      </div>
      <button class="nav-btn active" data-tab="queue" onclick="switchTab('queue')">Antrian</button>
      <button class="nav-btn" data-tab="projects" onclick="switchTab('projects')">Project</button>
      <button class="nav-btn" data-tab="topics" onclick="switchTab('topics')">Topik</button>
      <button class="nav-btn" data-tab="logs" onclick="switchTab('logs')">Log</button>
    </aside>

    <div class="main-wrap">
      <header>
        <div class="head-left">
          <button id="burger-btn" class="secondary burger-btn hidden" onclick="toggleSidebar()">☰</button>
          <div>
            <h1>MIJ Digital — Threads Engine</h1>
            <div class="subtitle" id="myt-clock">Memuat...</div>
          </div>
        </div>
        <div class="actions">
          <button id="mode-toggle-btn" class="secondary" onclick="toggleNavMode()">Sidebar</button>
          <button class="secondary" onclick="triggerGenerate()">Generate</button>
          <button class="warning" onclick="triggerTick()">Jalankan</button>
          <button class="secondary" onclick="logout()">Keluar</button>
        </div>
      </header>

      <div class="grid-2" id="stats-grid"></div>

      <div id="top-tabs" class="tabs">
        <button class="nav-btn active" data-tab="queue" onclick="switchTab('queue')">Antrian</button>
        <button class="nav-btn" data-tab="projects" onclick="switchTab('projects')">Project</button>
        <button class="nav-btn" data-tab="topics" onclick="switchTab('topics')">Topik</button>
        <button class="nav-btn" data-tab="logs" onclick="switchTab('logs')">Log</button>
      </div>

      <div id="tab-queue"></div>
      <div id="tab-projects" class="hidden"></div>
      <div id="tab-topics" class="hidden"></div>
      <div id="tab-logs" class="hidden"></div>
    </div>
  </div>

  <!-- Modal Tambah Project -->
  <div id="modal-project" class="modal-backdrop hidden" onclick="if(event.target===this)closeModal('modal-project')">
    <div class="modal-card">
      <div class="modal-head">
        <b>Tambah Project (@mijdigital.my)</b>
        <button class="secondary" onclick="closeModal('modal-project')">Tutup</button>
      </div>
      <div class="grid-2" style="margin-bottom:0">
        <div><label>Nama Project</label><input id="p-name" placeholder="Sistem Booking Klinik..." /></div>
        <div><label>Jenis Klien</label><input id="p-client" placeholder="Klinik / UKM" /></div>
      </div>
      <label>Masalah Klien</label>
      <input id="p-problem" placeholder="Booking manual via WhatsApp bertindih..." />
      <label>Solusi Dibina</label>
      <input id="p-solution" placeholder="Sistem web automatik + dashboard rekod" />
      <div class="grid-2" style="margin-bottom:0">
        <div><label>Impak / Metrik</label><input id="p-metric" placeholder="Jimat 15 jam/minggu" /></div>
        <div><label>Live URL</label><input id="p-url" value="https://mijdigital.my" /></div>
      </div>
      <label>Upload Foto / Screenshot</label>
      <input type="file" id="p-file" accept="image/*" />
      <label>Atau URL Foto HTTPS</label>
      <input id="p-image" placeholder="https://..." />
      <div class="actions" style="justify-content:flex-end;margin-top:6px">
        <button class="secondary" onclick="closeModal('modal-project')">Batal</button>
        <button onclick="createProject()">Simpan</button>
      </div>
    </div>
  </div>

  <!-- Modal Tambah Topik -->
  <div id="modal-topic" class="modal-backdrop hidden" onclick="if(event.target===this)closeModal('modal-topic')">
    <div class="modal-card">
      <div class="modal-head">
        <b>Tambah Topik (@notabisnis_mij)</b>
        <button class="secondary" onclick="closeModal('modal-topic')">Tutup</button>
      </div>
      <div class="grid-2" style="margin-bottom:0">
        <div>
          <label>Pilar</label>
          <select id="t-pillar">
            <option value="business_system">Business System (mijdigital.my/kira)</option>
            <option value="corporate">Corporate (mijdigital.my/semak)</option>
            <option value="personal">Personal (mijdigital.my/skor)</option>
          </select>
        </div>
        <div><label>Keyword CTA</label><input id="t-kw" value="KIRA" /></div>
      </div>
      <label>Judul Topik</label>
      <input id="t-title" placeholder="Bahaya Simpan Data Pelanggan di HP Staf" />
      <label>Sudut Pandang</label>
      <textarea id="t-angle" rows="3" placeholder="Kerugian bisnis jika masih manual..."></textarea>
      <div class="actions" style="justify-content:flex-end;margin-top:6px">
        <button class="secondary" onclick="closeModal('modal-topic')">Batal</button>
        <button onclick="createTopic()">Simpan</button>
      </div>
    </div>
  </div>

  <div id="toast" class="toast hidden"></div>

  <script>
    const TOKEN_KEY = 'mij_admin_token';
    const MODE_KEY = 'mij_nav_mode';
    let currentTab = 'queue';

    function getToken() { return localStorage.getItem(TOKEN_KEY) || ''; }
    function toast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      setTimeout(() => el.classList.add('hidden'), 3000);
    }

    function applyNavMode(mode) {
      const isSidebar = mode === 'sidebar';
      document.getElementById('top-tabs').classList.toggle('hidden', isSidebar);
      document.getElementById('burger-btn').classList.toggle('hidden', !isSidebar);
      document.getElementById('sidebar').classList.toggle('collapsed', !isSidebar || window.innerWidth <= 768);
      document.getElementById('mode-toggle-btn').textContent = isSidebar ? 'Tab' : 'Sidebar';
      localStorage.setItem(MODE_KEY, mode);
    }

    function toggleNavMode() {
      const cur = localStorage.getItem(MODE_KEY) || 'tab';
      applyNavMode(cur === 'tab' ? 'sidebar' : 'tab');
    }

    function toggleSidebar() {
      document.getElementById('sidebar').classList.toggle('collapsed');
    }

    function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
    function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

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
      } catch (e) { toast(e.message); }
    }

    function logout() {
      localStorage.removeItem(TOKEN_KEY);
      location.reload();
    }

    function switchTab(name) {
      currentTab = name;
      ['queue', 'projects', 'topics', 'logs'].forEach(t => {
        document.getElementById('tab-' + t).classList.toggle('hidden', t !== name);
      });
      document.querySelectorAll('.nav-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-tab') === name);
      });
      if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.add('collapsed');
      }
    }

    async function initApp() {
      try {
        const status = await api('/api/status');
        document.getElementById('login-view').classList.add('hidden');
        document.getElementById('app-view').classList.remove('hidden');
        applyNavMode(localStorage.getItem(MODE_KEY) || 'tab');
        document.getElementById('myt-clock').textContent = status.mytNow + ' • 2 Akun Threads';

        document.getElementById('stats-grid').innerHTML = status.accounts.map(a => \`
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="badge badge-\${a.role}">\${a.handle}</span>
              <span class="subtitle">Hari ini: <b>\${a.publishedToday}/\${a.maxPerDay}</b> • Draft: <b>\${a.draftCount}</b> • Approved: <b>\${a.approvedCount}</b></span>
            </div>
            <div class="subtitle" style="margin-top:4px">\${a.description}</div>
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
        el.innerHTML = '<div class="card">Belum ada antrian.</div>';
        return;
      }
      el.innerHTML = '<div class="queue-grid">' + data.items.map(item => {
        const posts = JSON.parse(item.posts_json || '[]');
        const canEdit = item.status === 'DRAFT' || item.status === 'APPROVED';
        return \`
          <div class="queue-item">
            <div>
              <div class="queue-head">
                <div>
                  <span class="badge badge-\${item.account_role}">\${item.account_role === 'main' ? '@mijdigital.my' : '@notabisnis_mij'}</span>
                  <span class="badge badge-\${item.status}">\${item.status}</span>
                  <span class="subtitle">#\${item.id}</span>
                </div>
                <span class="subtitle">\${item.scheduled_for ? item.scheduled_for.slice(0,16).replace('T',' ') : (item.published_at ? item.published_at.slice(0,16).replace('T',' ') : '')}</span>
              </div>
              \${item.media_url ? '<img class="preview" src="' + item.media_url + '" />' : ''}
              \${posts.map((p, idx) => canEdit
                ? \`<textarea id="post-\${item.id}-\${idx}" rows="2">\${p}</textarea>\`
                : \`<div class="post-box">\${p}</div>\`
              ).join('')}
              \${item.error_message ? '<div style="color:#fca5a5;font-size:0.78rem">' + item.error_message + '</div>' : ''}
            </div>
            <div class="actions">
              \${canEdit ? \`<button class="secondary" onclick="saveQueueEdit(\${item.id}, \${posts.length})">Simpan</button>\` : ''}
              \${item.status === 'DRAFT' ? \`<button class="success" onclick="approveItem(\${item.id})">Approve</button>\` : ''}
              \${item.status === 'APPROVED' ? \`<button class="warning" onclick="publishNow(\${item.id})">Publish</button>\` : ''}
              \${item.status !== 'PUBLISHED' ? \`<button class="danger" onclick="deleteQueue(\${item.id})">Hapus</button>\` : ''}
            </div>
          </div>
        \`;
      }).join('') + '</div>';
    }

    async function saveQueueEdit(id, count) {
      const posts = [];
      for (let i = 0; i < count; i++) posts.push(document.getElementById('post-' + id + '-' + i).value);
      await api('/api/queue/' + id, { method: 'PATCH', body: JSON.stringify({ posts }) });
      toast('Tersimpan');
      loadQueue();
    }

    async function approveItem(id) {
      await api('/api/queue/' + id + '/approve', { method: 'POST' });
      toast('Approved');
      initApp();
    }

    async function publishNow(id) {
      try {
        const res = await api('/api/queue/' + id + '/publish', { method: 'POST' });
        toast('Published: ' + res.bufferPostId);
        initApp();
      } catch (e) { toast(e.message); }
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
      const toolbar = \`
        <div class="card toolbar">
          <div>
            <b>List Project (@mijdigital.my)</b>
            <span class="subtitle" style="margin-left:8px">Total: <b>\${items.length}</b> • Belum: <b>\${unpushedCount}</b> • Sudah: <b>\${pushedCount}</b></span>
          </div>
          <button onclick="openModal('modal-project')">Tambah</button>
        </div>
      \`;
      document.getElementById('tab-projects').innerHTML = toolbar + (items.length === 0
        ? '<div class="card">Belum ada project. Klik <b>Tambah</b> di kanan atas.</div>'
        : '<div class="queue-grid">' + items.map(p => {
          let statusBadge = '<span class="badge badge-APPROVED">Belum</span>';
          let actionHtml = \`<button onclick="draftFromProject(\${p.id})">Jadwalkan</button>\`;
          if (p.is_pushed) {
            statusBadge = '<span class="badge badge-PUBLISHED">Sudah' + (p.pushed_at ? ' • ' + p.pushed_at.slice(0, 10) : '') + '</span>';
            actionHtml = '<span class="subtitle">Terkunci (Anti-Dobel)</span>';
          } else if (p.queue_status === 'DRAFT' || p.queue_status === 'APPROVED') {
            statusBadge = '<span class="badge badge-DRAFT">Antrian (' + p.queue_status + ')</span>';
            actionHtml = '<span class="subtitle">Menunggu di Antrian</span>';
          }
          return \`
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <b>#\${p.id} \${p.name}</b>
                \${statusBadge}
              </div>
              <div class="subtitle" style="margin:4px 0">\${p.client_type} • \${p.problem_solved}</div>
              \${p.image_url ? '<img class="preview" src="' + p.image_url + '" />' : ''}
              <div style="margin-top:8px">\${actionHtml}</div>
            </div>
          \`;
        }).join('') + '</div>');
    }

    async function createProject() {
      try {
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
        closeModal('modal-project');
        toast('Project & Draft dibuat');
        initApp();
      } catch (e) { toast(e.message); }
    }

    async function draftFromProject(id) {
      try {
        await api('/api/projects/' + id + '/draft', { method: 'POST' });
        toast('Dijadwalkan ke Antrian');
        initApp();
      } catch (e) { toast(e.message); }
    }

    async function loadTopics() {
      const data = await api('/api/topics');
      const items = data.items || [];
      const toolbar = \`
        <div class="card toolbar">
          <div><b>Bank Topik (@notabisnis_mij)</b> <span class="subtitle" style="margin-left:8px">Total: <b>\${items.length}</b></span></div>
          <button onclick="openModal('modal-topic')">Tambah</button>
        </div>
      \`;
      document.getElementById('tab-topics').innerHTML = toolbar + '<div class="queue-grid">' + items.map(t => \`
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <b>\${t.title}</b>
            <span class="subtitle">\${t.cta_keyword}</span>
          </div>
          <div class="subtitle" style="margin:6px 0">\${t.angle}</div>
          <button onclick="draftFromTopic(\${t.id})">Draft</button>
        </div>
      \`).join('') + '</div>';
    }

    async function createTopic() {
      try {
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
        closeModal('modal-topic');
        toast('Topik ditambahkan');
        loadTopics();
      } catch (e) { toast(e.message); }
    }

    async function draftFromTopic(id) {
      await api('/api/topics/' + id + '/draft', { method: 'POST' });
      toast('Draft dibuat');
      initApp();
    }

    async function loadLogs() {
      const data = await api('/api/logs');
      document.getElementById('tab-logs').innerHTML = data.items.map(l => \`
        <div class="card" style="margin-bottom:6px;padding:7px 10px">
          <span class="subtitle">\${l.created_at}</span> • <b>[\${l.level}]</b> \${l.action} \${l.account_role ? '(' + l.account_role + ')' : ''} — \${l.detail}
        </div>
      \`).join('');
    }

    async function triggerGenerate() {
      const res = await api('/api/cron/generate', { method: 'POST' });
      toast('Generated ' + res.created + ' item');
      initApp();
    }

    async function triggerTick() {
      const res = await api('/api/cron/tick', { method: 'POST' });
      toast(res.published + ' published, ' + res.skipped + ' menunggu');
      initApp();
    }

    initApp();
  </script>
</body>
</html>`;
}
