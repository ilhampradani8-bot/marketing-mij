export function renderAdminHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MIJ Digital — Social Automation Portal</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --surface-2: #f1f5f9;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #475569;
      --primary: #2563eb;
      --primary-hover: #1d4ed8;
      --success: #059669;
      --warning: #d97706;
      --danger: #dc2626;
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

    .shell { display: flex; min-height: 100vh; width: 100%; }
    .sidebar {
      width: 200px; flex-shrink: 0; background: var(--surface); border-right: 1px solid var(--border);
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
    h1 { margin: 0; font-size: 1.05rem; font-weight: 700; color: var(--text); }
    .subtitle { font-size: 0.78rem; color: var(--muted); }

    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .badge {
      display: inline-block; padding: 2px 7px; border-radius: 5px; font-size: 0.72rem; font-weight: 600;
    }
    .badge-main { background: #1d4ed8; color: #fff; }
    .badge-second { background: #7c3aed; color: #fff; }
    .badge-design { background: #0d9488; color: #fff; }
    .badge-x_main { background: #0f172a; color: #fff; }
    .badge-x_system { background: #334155; color: #fff; }
    .badge-fb_main { background: #64748b; color: #fff; }
    .badge-gbp_main { background: #0284c7; color: #fff; }
    .badge-PUBLISHED, .badge-SENT { background: #059669; color: #fff; }
    .badge-SENDING { background: #d97706; color: #fff; }
    .badge-ERROR { background: #dc2626; color: #fff; }
    .badge-INFO { background: #e2e8f0; color: #334155; }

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
    button:disabled { opacity: 0.55; cursor: not-allowed; }
    button.secondary { background: var(--surface-2); border: 1px solid var(--border); color: var(--text); }
    button.secondary:hover { background: #e2e8f0; }
    .burger-btn { padding: 5px 10px; font-size: 1rem; line-height: 1; }

    input, textarea, select {
      width: 100%; background: var(--surface); color: var(--text); border: 1px solid var(--border);
      border-radius: 6px; padding: 7px 10px; font-size: 0.84rem; margin-top: 3px; margin-bottom: 8px;
      font-family: inherit;
    }
    input:focus, textarea:focus, select:focus { outline: 2px solid #93c5fd; border-color: var(--primary); }
    label { font-size: 0.76rem; color: var(--muted); font-weight: 600; display: block; }

    .queue-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 10px; }
    .actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .toolbar {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      flex-wrap: wrap; margin-bottom: 10px;
    }
    img.preview { max-width: 100%; max-height: 140px; border-radius: 6px; border: 1px solid var(--border); margin: 6px 0; display: block; object-fit: cover; }

    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45);
      display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 100;
    }
    .modal-card {
      width: 100%; max-width: 540px; max-height: 90vh; overflow-y: auto;
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 16px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16);
    }
    .modal-head {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;
      padding-bottom: 8px; border-bottom: 1px solid var(--border);
    }

    .log-clickable { cursor: pointer; border-left: 3px solid var(--primary); }
    .log-clickable:hover { background: var(--surface-2); }
    .log-error { border-left: 3px solid var(--danger); background: #fef2f2; }

    .cal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
    .cal-head { text-align: center; font-size: 0.76rem; font-weight: 700; color: var(--muted); padding: 4px 0; }
    .cal-cell {
      background: var(--surface); border: 1px solid var(--border); border-radius: 6px;
      min-height: 98px; padding: 6px; display: flex; flex-direction: column; gap: 4px;
    }
    .cal-cell.empty { background: transparent; border-color: transparent; }
    .cal-cell.today { border: 2px solid var(--primary); }
    .cal-day { font-size: 0.78rem; font-weight: 700; color: var(--muted); }
    .cal-cell.today .cal-day { color: var(--primary); }
    .cal-item {
      font-size: 0.72rem; padding: 3px 5px; border-radius: 4px; cursor: pointer;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      background: var(--surface-2); border-left: 3px solid var(--primary); color: var(--text);
    }
    .cal-item.second { border-left-color: #7c3aed; }
    .cal-item.design { border-left-color: #0d9488; }
    .cal-item.x_main { border-left-color: #0f172a; }
    .cal-item.x_system { border-left-color: #334155; }
    .cal-item.fb_main { border-left-color: #64748b; }
    .cal-item.gbp_main { border-left-color: #0284c7; }
    .cal-item.PUBLISHED { border-left-color: var(--success); }
    .cal-item.FAILED { border-left-color: var(--danger); }

    .loading-bar {
      position: fixed; inset: 0; background: rgba(255, 255, 255, 0.72);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 10px; z-index: 300;
    }
    .spinner {
      width: 34px; height: 34px; border: 3px solid var(--border);
      border-top-color: var(--primary); border-radius: 50%;
      animation: spin 0.75s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .toast {
      position: fixed; bottom: 16px; right: 16px; background: #0f172a; color: #fff;
      padding: 8px 14px; border-radius: 6px; z-index: 250; font-size: 0.82rem;
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.2);
    }

    @media (max-width: 768px) {
      .sidebar {
        position: fixed; left: 0; top: 0; bottom: 0; box-shadow: 4px 0 24px rgba(0,0,0,0.12);
      }
      .queue-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div id="loading-overlay" class="loading-bar hidden">
    <div class="spinner"></div>
    <div id="loading-text" style="font-weight:600;color:var(--text)">Processing...</div>
  </div>

  <div id="login-view" class="login-box hidden">
    <div class="card">
      <h1 style="margin-bottom:4px">MIJ Digital Admin</h1>
      <p class="subtitle" style="margin-bottom:12px">Social Automation Portal</p>
      <label>Password</label>
      <input type="password" id="login-password" placeholder="Enter admin password..." />
      <button style="width:100%" onclick="doLogin()">Login</button>
    </div>
  </div>

  <div id="app-view" class="shell hidden">
    <aside id="sidebar" class="sidebar collapsed">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px 10px;border-bottom:1px solid var(--border);margin-bottom:6px">
        <b style="font-size:0.9rem">MIJ Menu</b>
        <button class="secondary burger-btn" onclick="toggleSidebar()">×</button>
      </div>
      <button class="nav-btn active" data-tab="projects" onclick="switchTab('projects')">Projects</button>
      <button class="nav-btn" data-tab="contents" onclick="switchTab('contents')">Content</button>
      <button class="nav-btn" data-tab="jadwal" onclick="switchTab('jadwal')">Schedule</button>
      <button class="nav-btn" data-tab="analitik" onclick="switchTab('analitik')">Analytics</button>
      <button class="nav-btn" data-tab="youtube" onclick="switchTab('youtube')">YouTube</button>
      <button class="nav-btn" data-tab="tiktok" onclick="switchTab('tiktok')">TikTok</button>
      <button class="nav-btn" data-tab="logs" onclick="switchTab('logs')">Logs</button>
    </aside>

    <div class="main-wrap">
      <header>
        <div class="head-left">
          <button id="burger-btn" class="secondary burger-btn hidden" onclick="toggleSidebar()">☰</button>
          <div>
            <h1>MIJ Digital — Social Automation</h1>
            <div class="subtitle" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span id="myt-clock">Loading...</span>
              <span id="realtime-badge" class="badge" style="background:#e2e8f0;color:#475569">● Connecting...</span>
            </div>
          </div>
        </div>
        <div class="actions">
          <button id="mode-toggle-btn" class="secondary" onclick="toggleNavMode()">Sidebar</button>
          <button onclick="openNewProjectModal()">Add</button>
          <button class="secondary" onclick="openModal('modal-topic')">Topic</button>
          <button class="secondary" onclick="logout()">Logout</button>
        </div>
      </header>

      <div id="top-tabs" class="tabs">
        <button class="nav-btn active" data-tab="projects" onclick="switchTab('projects')">Projects</button>
        <button class="nav-btn" data-tab="contents" onclick="switchTab('contents')">Content</button>
        <button class="nav-btn" data-tab="jadwal" onclick="switchTab('jadwal')">Schedule</button>
        <button class="nav-btn" data-tab="analitik" onclick="switchTab('analitik')">Analytics</button>
        <button class="nav-btn" data-tab="youtube" onclick="switchTab('youtube')">YouTube</button>
        <button class="nav-btn" data-tab="tiktok" onclick="switchTab('tiktok')">TikTok</button>
        <button class="nav-btn" data-tab="logs" onclick="switchTab('logs')">Logs</button>
      </div>

      <div id="tab-projects"></div>
      <div id="tab-contents" class="hidden"></div>
      <div id="tab-jadwal" class="hidden"></div>
      <div id="tab-analitik" class="hidden"></div>
      <div id="tab-youtube" class="hidden"></div>
      <div id="tab-tiktok" class="hidden"></div>
      <div id="tab-logs" class="hidden"></div>
    </div>
  </div>

  <!-- Add / Edit Project Modal -->
  <div id="modal-project" class="modal-backdrop hidden" onclick="if(event.target===this)closeModal('modal-project')">
    <div class="modal-card">
      <div class="modal-head">
        <b id="mp-title">Add Project (@mijdigital.my)</b>
        <button class="secondary" onclick="closeModal('modal-project')">Close</button>
      </div>
      <input type="hidden" id="p-id" value="" />
      <div class="grid-2" style="margin-bottom:0">
        <div><label>Project Name</label><input id="p-name" placeholder="e.g. Clinic Booking System" /></div>
        <div><label>Client Type</label><input id="p-client" placeholder="e.g. Clinic / SME" /></div>
      </div>
      <label>Client Problem</label>
      <input id="p-problem" placeholder="e.g. Manual WhatsApp bookings causing overlaps..." />
      <label>Solution Built</label>
      <input id="p-solution" placeholder="e.g. Custom web booking system + patient records" />
      <div class="grid-2" style="margin-bottom:0">
        <div><label>Impact / Metric</label><input id="p-metric" placeholder="e.g. Saved 15 hrs/week" /></div>
        <div><label>Live URL</label><input id="p-url" value="https://mijdigital.my" /></div>
      </div>
      <label>Upload Photo / Screenshot</label>
      <input type="file" id="p-file" accept="image/*" />
      <label>Or Direct HTTPS Image URL</label>
      <input id="p-image" placeholder="https://..." />
      <div class="actions" style="justify-content:flex-end;margin-top:6px">
        <button class="secondary" onclick="closeModal('modal-project')">Cancel</button>
        <button id="p-save-btn" onclick="saveProject()">Save</button>
      </div>
    </div>
  </div>

  <!-- Add Topic Modal -->
  <div id="modal-topic" class="modal-backdrop hidden" onclick="if(event.target===this)closeModal('modal-topic')">
    <div class="modal-card">
      <div class="modal-head">
        <b>Add Topic (Supporting Accounts)</b>
        <button class="secondary" onclick="closeModal('modal-topic')">Close</button>
      </div>
      <label>Pillar</label>
      <select id="t-pillar">
        <option value="business_system">Business System (Custom)</option>
        <option value="corporate">Corporate Branding (RM4,999)</option>
        <option value="personal">Personal Branding (RM999)</option>
      </select>
      <label>Topic Title</label>
      <input id="t-title" placeholder="e.g. Risk of Storing Client Data on Staff Phones" />
      <label>Angle / Pain Point</label>
      <textarea id="t-angle" rows="3" placeholder="Explain the operational cost of manual processes..."></textarea>
      <div class="actions" style="justify-content:flex-end;margin-top:6px">
        <button class="secondary" onclick="closeModal('modal-topic')">Cancel</button>
        <button onclick="createTopic()">Save</button>
      </div>
    </div>
  </div>

  <!-- Add / Edit Content Modal -->
  <div id="modal-content" class="modal-backdrop hidden" onclick="if(event.target===this)closeModal('modal-content')">
    <div class="modal-card">
      <div class="modal-head">
        <b id="mc-title">Add Content Photo</b>
        <button class="secondary" onclick="closeModal('modal-content')">Close</button>
      </div>
      <input type="hidden" id="c-id" value="" />
      <div class="grid-2" style="margin-bottom:0">
        <div><label>Title</label><input id="c-title" placeholder="e.g. Custom Clinic Dashboard UI" /></div>
        <div>
          <label>Category</label>
          <select id="c-cat">
            <option value="business_system">Business System</option>
            <option value="corporate">Corporate Web</option>
            <option value="personal">Personal Branding</option>
            <option value="general">General</option>
          </select>
        </div>
      </div>
      <label>Photo Information / Context</label>
      <textarea id="c-desc" rows="3" placeholder="Describe what this photo shows so AI writes an accurate post..."></textarea>
      <label>Upload Photo</label>
      <input type="file" id="c-file" accept="image/*" />
      <label>Or Direct HTTPS Image URL</label>
      <input id="c-image" placeholder="https://..." />
      <div class="actions" style="justify-content:flex-end;margin-top:6px">
        <button class="secondary" onclick="closeModal('modal-content')">Cancel</button>
        <button id="c-save-btn" onclick="saveContent()">Save</button>
      </div>
    </div>
  </div>

  <!-- Post Preview Modal -->
  <div id="modal-post-view" class="modal-backdrop hidden" onclick="if(event.target===this)closeModal('modal-post-view')">
    <div class="modal-card">
      <div class="modal-head">
        <b id="pv-title">Post Details</b>
        <button class="secondary" onclick="closeModal('modal-post-view')">Close</button>
      </div>
      <div id="pv-meta" class="subtitle" style="margin-bottom:8px"></div>
      <div id="pv-body"></div>
      <div class="actions" style="justify-content:flex-end;margin-top:8px">
        <button class="secondary" onclick="closeModal('modal-post-view')">Close</button>
      </div>
    </div>
  </div>

  <div id="toast" class="toast hidden"></div>

  <script>
    const TOKEN_KEY = 'mij_admin_token';
    const MODE_KEY = 'mij_nav_mode';
    let projectsCache = [];
    let contentsCache = [];

    function getToken() { return localStorage.getItem(TOKEN_KEY) || ''; }
    function toast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      setTimeout(() => el.classList.add('hidden'), 3200);
    }

    function setLoading(show, text = 'Processing...') {
      document.getElementById('loading-text').textContent = text;
      document.getElementById('loading-overlay').classList.toggle('hidden', !show);
    }

    function applyNavMode(mode) {
      const isSidebar = mode === 'sidebar';
      document.getElementById('top-tabs').classList.toggle('hidden', isSidebar);
      document.getElementById('burger-btn').classList.toggle('hidden', !isSidebar);
      document.getElementById('sidebar').classList.toggle('collapsed', !isSidebar || window.innerWidth <= 768);
      document.getElementById('mode-toggle-btn').textContent = isSidebar ? 'Tabs' : 'Sidebar';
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

    function openNewProjectModal() {
      document.getElementById('mp-title').textContent = 'Add Project (@mijdigital.my)';
      document.getElementById('p-id').value = '';
      document.getElementById('p-name').value = '';
      document.getElementById('p-client').value = '';
      document.getElementById('p-problem').value = '';
      document.getElementById('p-solution').value = '';
      document.getElementById('p-metric').value = '';
      document.getElementById('p-url').value = 'https://mijdigital.my';
      document.getElementById('p-image').value = '';
      document.getElementById('p-file').value = '';
      openModal('modal-project');
    }

    function openEditProjectModal(id) {
      const p = projectsCache.find(x => x.id === id);
      if (!p) return;
      document.getElementById('mp-title').textContent = 'Edit Project #' + p.id;
      document.getElementById('p-id').value = p.id;
      document.getElementById('p-name').value = p.name || '';
      document.getElementById('p-client').value = p.client_type || '';
      document.getElementById('p-problem').value = p.problem_solved || '';
      document.getElementById('p-solution').value = p.solution_summary || '';
      document.getElementById('p-metric').value = p.result_metric || '';
      document.getElementById('p-url').value = p.live_url || 'https://mijdigital.my';
      document.getElementById('p-image').value = p.image_url || '';
      document.getElementById('p-file').value = '';
      openModal('modal-project');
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
      if (!res.ok) throw new Error(data.error || 'Request failed');
      return data;
    }

    async function doLogin() {
      const pw = document.getElementById('login-password').value;
      setLoading(true, 'Signing in...');
      try {
        const res = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pw }),
        });
        const data = await res.json();
        if (!res.ok) return toast(data.error || 'Invalid password');
        localStorage.setItem(TOKEN_KEY, data.token);
        await initApp();
      } catch (e) { toast(e.message); }
      finally { setLoading(false); }
    }

    let realtimeSource = null;
    let pendingRealtimeTabs = new Set();
    let realtimeRefreshTimer = null;

    function setRealtimeBadge(state) {
      const el = document.getElementById('realtime-badge');
      if (!el) return;
      if (state === 'live') {
        el.textContent = '● Live (Realtime)';
        el.style.background = '#dcfce7';
        el.style.color = '#166534';
      } else if (state === 'offline') {
        el.textContent = '● Edge Cache (UTM Maintenance)';
        el.style.background = '#ffedd5';
        el.style.color = '#9a3412';
      } else if (state === 'reconnecting') {
        el.textContent = '● Reconnecting...';
        el.style.background = '#fef3c7';
        el.style.color = '#92400e';
      } else {
        el.textContent = '● Connecting...';
        el.style.background = '#e2e8f0';
        el.style.color = '#475569';
      }
    }

    async function flushRealtimeUpdates() {
      const tabs = Array.from(pendingRealtimeTabs);
      pendingRealtimeTabs.clear();
      if (tabs.length === 0) return;
      try {
        const tasks = [];
        if (tabs.includes('projects')) tasks.push(loadPushedProjects());
        if (tabs.includes('contents')) tasks.push(loadContents());
        if (tabs.includes('jadwal')) tasks.push(loadCalendar());
        if (tabs.includes('analitik')) {
          tasks.push(api('/api/status').then(s => loadAnalytics(s)));
        }
        if (tabs.includes('youtube')) tasks.push(loadYouTube());
        if (tabs.includes('tiktok')) tasks.push(loadTikTok());
        if (tabs.includes('logs')) tasks.push(loadLogs());
        await Promise.all(tasks);
      } catch (e) {
        console.warn('Realtime refresh error:', e);
      }
    }

    function connectRealtime() {
      if (realtimeSource) {
        realtimeSource.close();
        realtimeSource = null;
      }
      setRealtimeBadge('connecting');
      const token = getToken() || '';
      const url = '/api/events' + (token ? ('?token=' + encodeURIComponent(token)) : '');
      const es = new EventSource(url);
      realtimeSource = es;

      es.onopen = () => {
        setRealtimeBadge('live');
      };

      es.addEventListener('connected', (ev) => {
        setRealtimeBadge('live');
        try {
          const d = JSON.parse(ev.data || '{}');
          if (d.mytNow) {
            document.getElementById('myt-clock').textContent = d.mytNow + ' • UTM 24/7 Engine (8 Active Accounts incl. YT)';
          }
        } catch {}
      });

      es.addEventListener('change', (ev) => {
        try {
          const d = JSON.parse(ev.data || '{}');
          if (d.mytNow) {
            document.getElementById('myt-clock').textContent = d.mytNow + ' • UTM 24/7 Engine (8 Active Accounts incl. YT)';
          }
          (d.changed || []).forEach(t => pendingRealtimeTabs.add(t));
          if (realtimeRefreshTimer) clearTimeout(realtimeRefreshTimer);
          realtimeRefreshTimer = setTimeout(flushRealtimeUpdates, 150);
        } catch {}
      });

      es.addEventListener('utm_offline', (ev) => {
        setRealtimeBadge('offline');
        try {
          const d = JSON.parse(ev.data || '{}');
          if (d.syncedAt) {
            document.getElementById('myt-clock').textContent = 'Last Sync: ' + d.syncedAt + ' • Cloudflare Edge Cache';
          }
        } catch {}
      });

      es.onerror = () => {
        setRealtimeBadge('reconnecting');
      };
    }

    function logout() {
      if (realtimeSource) {
        realtimeSource.close();
        realtimeSource = null;
      }
      localStorage.removeItem(TOKEN_KEY);
      location.reload();
    }

    function switchTab(name) {
      ['projects', 'contents', 'jadwal', 'analitik', 'youtube', 'tiktok', 'logs'].forEach(t => {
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
      setLoading(true, 'Loading data...');
      try {
        const status = await api('/api/status');
        document.getElementById('login-view').classList.add('hidden');
        document.getElementById('app-view').classList.remove('hidden');
        applyNavMode(localStorage.getItem(MODE_KEY) || 'tab');
        document.getElementById('myt-clock').textContent = status.mytNow + ' • UTM 24/7 Engine (8 Active Accounts incl. YT)';
        await Promise.all([loadPushedProjects(), loadContents(), loadCalendar(), loadAnalytics(status), loadYouTube(), loadTikTok(), loadLogs()]);
        connectRealtime();
      } catch (e) {
        if (e.message !== 'Unauthorized') toast(e.message);
      } finally {
        setLoading(false);
      }
    }

    async function loadPushedProjects() {
      const data = await api('/api/projects');
      const items = data.items || [];
      projectsCache = items;
      const pushedCount = items.filter(p => p.is_pushed).length;
      const toolbar = \`
        <div class="card toolbar">
          <div>
            <b>Projects (@mijdigital.my)</b>
            <span class="subtitle" style="margin-left:8px">Total: <b>\${items.length}</b> • Published: <b>\${pushedCount}</b></span>
          </div>
          <button onclick="openNewProjectModal()">Add</button>
        </div>
      \`;
      document.getElementById('tab-projects').innerHTML = toolbar + (items.length === 0
        ? '<div class="card">No projects yet. Click <b>Add</b> above.</div>'
        : '<div class="queue-grid">' + items.map(p => {
          const badge = p.is_pushed
            ? '<span class="badge badge-PUBLISHED">Published' + (p.pushed_at ? ' • ' + p.pushed_at.slice(0, 10) : '') + '</span>'
            : '<span class="badge badge-SENDING">' + (p.queue_status || 'Scheduled') + '</span>';
          return \`
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <b>#\${p.id} \${p.name}</b>
                <div class="actions">
                  \${badge}
                  <button class="secondary" onclick="openEditProjectModal(\${p.id})">Edit</button>
                </div>
              </div>
              <div class="subtitle" style="margin:4px 0">\${p.client_type} • \${p.problem_solved}</div>
              \${p.image_url ? '<img class="preview" src="' + p.image_url + '" />' : ''}
            </div>
          \`;
        }).join('') + '</div>');
    }

    async function saveProject() {
      const editId = document.getElementById('p-id').value;
      const btn = document.getElementById('p-save-btn');
      btn.disabled = true;
      setLoading(true, editId ? 'Saving project changes...' : 'Uploading & scheduling AI draft...');
      try {
        let imageUrl = document.getElementById('p-image').value.trim();
        const fileInput = document.getElementById('p-file');
        if (fileInput.files.length > 0) {
          setLoading(true, 'Uploading project image...');
          const fd = new FormData();
          fd.append('file', fileInput.files[0]);
          const up = await api('/api/upload', { method: 'POST', body: fd });
          imageUrl = up.url;
        }
        const payload = {
          name: document.getElementById('p-name').value,
          client_type: document.getElementById('p-client').value,
          problem_solved: document.getElementById('p-problem').value,
          solution_summary: document.getElementById('p-solution').value,
          result_metric: document.getElementById('p-metric').value,
          live_url: document.getElementById('p-url').value,
          image_url: imageUrl,
        };
        if (editId) {
          await api('/api/projects/' + editId, { method: 'PATCH', body: JSON.stringify(payload) });
          toast('Project updated');
        } else {
          const created = await api('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
          setLoading(true, 'Generating AI draft...');
          await api('/api/projects/' + created.id + '/draft', { method: 'POST' });
          toast('Project saved & scheduled');
        }
        closeModal('modal-project');
        await initApp();
      } catch (e) {
        toast(e.message);
      } finally {
        btn.disabled = false;
        setLoading(false);
      }
    }

    function openNewContentModal() {
      document.getElementById('mc-title').textContent = 'Add Content Photo';
      document.getElementById('c-id').value = '';
      document.getElementById('c-title').value = '';
      document.getElementById('c-cat').value = 'business_system';
      document.getElementById('c-desc').value = '';
      document.getElementById('c-image').value = '';
      document.getElementById('c-file').value = '';
      openModal('modal-content');
    }

    function openEditContentModal(id) {
      const c = contentsCache.find(x => x.id === id);
      if (!c) return;
      document.getElementById('mc-title').textContent = 'Edit Content #' + c.id;
      document.getElementById('c-id').value = c.id;
      document.getElementById('c-title').value = c.title || '';
      document.getElementById('c-cat').value = c.category || 'general';
      document.getElementById('c-desc').value = c.description || '';
      document.getElementById('c-image').value = c.image_url || '';
      document.getElementById('c-file').value = '';
      openModal('modal-content');
    }

    async function loadContents() {
      const data = await api('/api/contents');
      const items = data.items || [];
      contentsCache = items;
      const toolbar = \`
        <div class="card toolbar">
          <div>
            <b>Content Bank (Photos & Info)</b>
            <span class="subtitle" style="margin-left:8px">Total: <b>\${items.length}</b> (Used automatically for Google Business & updates)</span>
          </div>
          <button onclick="openNewContentModal()">Add</button>
        </div>
      \`;
      document.getElementById('tab-contents').innerHTML = toolbar + (items.length === 0
        ? '<div class="card">No content photos yet. Click <b>Add</b> above.</div>'
        : '<div class="queue-grid">' + items.map(c => \`
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <b>#\${c.id} \${c.title}</b>
                <div class="actions">
                  <span class="badge badge-INFO">Used: \${c.used_count}</span>
                  <button class="secondary" onclick="openEditContentModal(\${c.id})">Edit</button>
                  <button class="secondary" onclick="deleteContent(\${c.id})">Delete</button>
                </div>
              </div>
              <div class="subtitle" style="margin:4px 0">\${c.category} • \${c.description}</div>
              \${c.image_url ? '<img class="preview" src="' + c.image_url + '" />' : ''}
            </div>
          \`).join('') + '</div>');
    }

    async function saveContent() {
      const editId = document.getElementById('c-id').value;
      const btn = document.getElementById('c-save-btn');
      btn.disabled = true;
      setLoading(true, 'Saving content...');
      try {
        let imageUrl = document.getElementById('c-image').value.trim();
        const fileInput = document.getElementById('c-file');
        if (fileInput.files.length > 0) {
          setLoading(true, 'Uploading photo...');
          const fd = new FormData();
          fd.append('file', fileInput.files[0]);
          const up = await api('/api/upload', { method: 'POST', body: fd });
          imageUrl = up.url;
        }
        const payload = {
          title: document.getElementById('c-title').value,
          category: document.getElementById('c-cat').value,
          description: document.getElementById('c-desc').value,
          image_url: imageUrl,
        };
        if (editId) {
          await api('/api/contents/' + editId, { method: 'PATCH', body: JSON.stringify(payload) });
          toast('Content updated');
        } else {
          await api('/api/contents', { method: 'POST', body: JSON.stringify(payload) });
          toast('Content saved');
        }
        closeModal('modal-content');
        await loadContents();
      } catch (e) { toast(e.message); }
      finally { btn.disabled = false; setLoading(false); }
    }

    async function deleteContent(id) {
      setLoading(true, 'Deleting...');
      try {
        await api('/api/contents/' + id, { method: 'DELETE' });
        toast('Deleted');
        await loadContents();
      } catch (e) { toast(e.message); }
      finally { setLoading(false); }
    }

    async function createTopic() {
      setLoading(true, 'Saving topic...');
      try {
        const pillar = document.getElementById('t-pillar').value;
        await api('/api/topics', {
          method: 'POST',
          body: JSON.stringify({
            pillar,
            title: document.getElementById('t-title').value,
            angle: document.getElementById('t-angle').value,
          }),
        });
        closeModal('modal-topic');
        toast('Topic added');
      } catch (e) { toast(e.message); }
      finally { setLoading(false); }
    }

    async function openPostView(queueId) {
      setLoading(true, 'Loading details...');
      try {
        const data = await api('/api/queue/' + queueId);
        const item = data.item;
        const posts = JSON.parse(item.posts_json || '[]');
        const handleMap = {
          main: '@mijdigital.my (Threads)',
          second: '@notabisnis_mij (Threads)',
          design: '@chainasiaconnect.co.id (Threads)',
          x_main: '@mijdigital_my (X)',
          x_system: '@systemmij (X)',
          fb_main: 'MIJ Digital (FB)',
          gbp_main: 'MIJ Digital ENT (GBP)',
          yt_main: 'MIJ Digital (YouTube Shorts)',
        };
        document.getElementById('pv-title').textContent =
          (handleMap[item.account_role] || item.account_role) + ' • #' + item.id;
        document.getElementById('pv-meta').textContent =
          'Status: ' + item.status +
          (item.topic_tag ? ' • Topic: ' + item.topic_tag : '') +
          (item.buffer_post_id ? ' • Buffer ID: ' + item.buffer_post_id : '') +
          (item.published_at ? ' • Sent: ' + item.published_at.slice(0, 16).replace('T', ' ') : '');
        document.getElementById('pv-body').innerHTML =
          (item.media_url ? '<img class="preview" src="' + item.media_url + '" />' : '') +
          posts.map((p, i) => '<div class="card" style="margin-bottom:8px;background:var(--surface-2)"><div class="subtitle" style="margin-bottom:4px">Post ' + (i + 1) + ' (' + p.length + ' chars)</div><div style="white-space:pre-wrap">' + p.replace(/</g, '&lt;') + '</div></div>').join('') +
          (item.error_message ? '<div style="color:#dc2626;font-size:0.8rem">Error: ' + item.error_message + '</div>' : '');
        openModal('modal-post-view');
      } catch (e) { toast(e.message); }
      finally { setLoading(false); }
    }

    let calYear = new Date().getFullYear();
    let calMonth = new Date().getMonth();

    function shiftMonth(delta) {
      calMonth += delta;
      if (calMonth < 0) { calMonth = 11; calYear--; }
      if (calMonth > 11) { calMonth = 0; calYear++; }
      loadCalendar();
    }

    async function loadCalendar() {
      const ym = calYear + '-' + String(calMonth + 1).padStart(2, '0');
      const data = await api('/api/calendar?month=' + ym);
      const byDate = {};
      for (const it of (data.items || [])) {
        if (!byDate[it.date]) byDate[it.date] = [];
        byDate[it.date].push(it);
      }

      const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      const firstDay = new Date(calYear, calMonth, 1).getDay();
      const offset = (firstDay + 6) % 7;
      const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
      const todayStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

      let cells = '';
      for (let i = 0; i < offset; i++) cells += '<div class="cal-cell empty"></div>';
      for (let d = 1; d <= daysInMonth; d++) {
        const ds = ym + '-' + String(d).padStart(2, '0');
        const list = byDate[ds] || [];
        const isToday = ds === todayStr ? 'today' : '';
        cells += '<div class="cal-cell ' + isToday + '"><div class="cal-day">' + d + '</div>' +
          list.map(x => {
            const safeTitle = String(x.title || '').replace(/</g, '&lt;');
            return '<div class="cal-item ' + x.account_role + ' ' + x.status + '" onclick="openPostView(' + x.id + ')" title="' + x.time + ' MYT • ' + safeTitle + '"><b>' + x.time + '</b> ' + safeTitle + '</div>';
          }).join('') + '</div>';
      }

      const dayHeaders = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(h => '<div class="cal-head">' + h + '</div>').join('');
      document.getElementById('tab-jadwal').innerHTML =
        '<div class="card toolbar">' +
          '<b>Schedule Calendar — ' + monthNames[calMonth] + ' ' + calYear + '</b>' +
          '<div class="actions"><button class="secondary" onclick="shiftMonth(-1)">&lt;</button><button class="secondary" onclick="shiftMonth(1)">&gt;</button></div>' +
        '</div>' +
        '<div class="cal-grid">' + dayHeaders + cells + '</div>';
    }

    async function loadAnalytics(statusData) {
      const ym = calYear + '-' + String(calMonth + 1).padStart(2, '0');
      const an = await api('/api/analytics?month=' + ym);
      const statusMap = {};
      for (const a of (statusData?.accounts || [])) statusMap[a.role] = a;

      const summaryHtml = \`
        <div class="grid-2" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">
          <div class="card"><div class="subtitle">Sent</div><div style="font-size:1.4rem;font-weight:700;color:var(--success)">\${an.totals.published}</div></div>
          <div class="card"><div class="subtitle">Scheduled</div><div style="font-size:1.4rem;font-weight:700;color:var(--primary)">\${an.totals.scheduled}</div></div>
          <div class="card"><div class="subtitle">Buffer Errors</div><div style="font-size:1.4rem;font-weight:700;color:var(--danger)">\${an.totals.failed}</div></div>
          <div class="card"><div class="subtitle">Projects Published</div><div style="font-size:1.4rem;font-weight:700">\${an.totals.pushedProjects}/\${an.totals.projects}</div></div>
        </div>
      \`;

      const accountCardsHtml = '<div class="grid-2">' + (an.perAccount || []).map(a => {
        const st = statusMap[a.role] || {};
        const connBadge = a.isDisconnected === true
          ? '<span class="badge badge-ERROR">Disconnected</span>'
          : (a.isDisconnected === false ? '<span class="badge badge-SENT">Connected</span>' : '');
        return \`
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
              <div><span class="badge badge-\${a.role}">\${a.handle}</span> \${connBadge}</div>
              <span class="subtitle">Today: <b>\${st.publishedToday || 0}/\${st.maxPerDay || 1}</b></span>
            </div>
            <div class="subtitle" style="margin-top:4px">\${st.description || ''}</div>
            <div class="subtitle" style="margin-top:4px">Sent: <b>\${a.published}</b> • Scheduled: <b>\${a.scheduled}</b> • Errors: <b>\${a.failed}</b></div>
          </div>
        \`;
      }).join('') + '</div>';

      const maxAcc = Math.max(1, ...(an.perAccount || []).map(a => a.published + a.scheduled + a.failed));
      const accBars = (an.perAccount || []).map(a => {
        const total = a.published + a.scheduled + a.failed;
        const wPub = Math.round((a.published / maxAcc) * 100);
        const wSch = Math.round((a.scheduled / maxAcc) * 100);
        const wErr = Math.round((a.failed / maxAcc) * 100);
        return \`
          <div style="margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:2px">
              <b>\${a.handle}</b><span class="subtitle">\${total} posts</span>
            </div>
            <div style="display:flex;height:12px;background:var(--surface-2);border-radius:4px;overflow:hidden">
              <div style="width:\${wPub}%;background:var(--success)" title="Sent: \${a.published}"></div>
              <div style="width:\${wSch}%;background:var(--primary)" title="Scheduled: \${a.scheduled}"></div>
              <div style="width:\${wErr}%;background:var(--danger)" title="Errors: \${a.failed}"></div>
            </div>
          </div>
        \`;
      }).join('');

      const days = an.byDay || [];
      const maxDay = Math.max(1, ...days.map(d => d.published + d.scheduled + d.failed));
      const dayBars = days.length === 0
        ? '<div class="subtitle">No activity recorded for ' + ym + '.</div>'
        : '<div style="display:flex;align-items:flex-end;gap:6px;height:130px;padding-top:12px;overflow-x:auto">' + days.map(d => {
            const total = d.published + d.scheduled + d.failed;
            const h = Math.max(8, Math.round((total / maxDay) * 95));
            const color = d.failed > 0 && d.published === 0 ? 'var(--danger)' : (d.published > 0 ? 'var(--success)' : 'var(--primary)');
            return \`
              <div style="display:flex;flex-direction:column;align-items:center;min-width:28px" title="\${d.date}: \${d.published} sent, \${d.scheduled} scheduled, \${d.failed} errors">
                <div style="font-size:0.7rem;color:var(--muted)">\${total}</div>
                <div style="width:18px;height:\${h}px;background:\${color};border-radius:4px 4px 0 0"></div>
                <div style="font-size:0.68rem;color:var(--muted);margin-top:3px">\${d.date.slice(8)}</div>
              </div>
            \`;
          }).join('') + '</div>';

      document.getElementById('tab-analitik').innerHTML =
        summaryHtml +
        accountCardsHtml +
        '<div class="grid-2">' +
          '<div class="card"><b>Posts per Account</b><div class="subtitle" style="margin-bottom:10px">Green: Sent • Blue: Scheduled • Red: Error</div>' + accBars + '</div>' +
          '<div class="card"><b>Daily Activity (' + ym + ')</b><div class="subtitle" style="margin-bottom:6px">Posts per date (MYT)</div>' + dayBars + '</div>' +
        '</div>' +
        '<div class="card subtitle">Buffer API Note: Account connection status, delivery state (SENT/ERROR), and timestamps are synced live from Buffer API. Post views/likes require the <code>insights:read</code> scope.</div>';
    }

    async function loadYouTube() {
      try {
        const [ideasRes, jobsRes] = await Promise.all([api('/api/video/ideas'), api('/api/video/jobs')]);
        const ideas = ideasRes.items || [];
        const jobs = jobsRes.items || [];
        const topCard = '<div class="card"><div class="row-between"><div><h3 style="margin:0">YouTube Shorts Studio (MIJ Digital)</h3><div class="subtitle">Isolated Video Engine (marketing-mij-video.service) • English Shorts • Real-Time SEO + Anti-Duplicate</div></div></div></div>';

        const jobsHtml = '<div class="card"><h3 style="margin-top:0">Rendered Videos & Shorts (' + jobs.length + ')</h3>' + (jobs.length === 0 ? '<div class="subtitle">No rendered videos yet.</div>' : jobs.map(j => {
          const badgeCls = j.status === 'PUBLISHED' ? 'PUBLISHED' : (j.status === 'SCHEDULED' ? 'SCHEDULED' : (j.status === 'PUBLISH_FAILED' || j.status === 'FAILED' ? 'ERROR' : 'APPROVED'));
          const badge = '<span class="badge badge-' + badgeCls + '">' + j.status + '</span>';
          const timeMYT = (j.updated_myt || j.created_myt || j.created_at || '') + ' MYT';
          const cleanErr = String(j.error_message || '').replace(/^Buffer createPost gagal:\s*/i, '');
          const errHtml = cleanErr ? '<div style="color:#dc2626;font-size:0.78rem;margin-top:4px">' + cleanErr.replace(/</g, '&lt;') + '</div>' : '';
          return '<div class="card" style="background:var(--surface-2);margin-bottom:8px"><div class="row-between"><div><b>' + j.title.replace(/</g, '&lt;') + '</b> ' + badge + '<div class="subtitle">Style: ' + j.style_id + ' • ' + Math.round(j.duration_sec) + 's • ' + timeMYT + (j.youtube_post_id ? ' • Buffer ID: ' + j.youtube_post_id : '') + '</div></div><div class="actions"><a href="' + j.watch_url + '" target="_blank"><button class="secondary">Watch</button></a></div></div>' + errHtml + '<div style="font-size:0.82rem;margin-top:6px;white-space:pre-wrap;color:var(--muted)">' + (j.caption_text || '').replace(/</g, '&lt;') + '</div></div>';
        }).join('')) + '</div>';

        const ideasHtml = '<div class="card"><h3 style="margin-top:0">Organic SEO Video Ideas (' + ideas.length + ')</h3>' + (ideas.length === 0 ? '<div class="subtitle">No ideas yet.</div>' : ideas.map(i => '<div style="padding:8px 0;border-bottom:1px solid var(--border)"><div class="row-between"><b>' + i.title.replace(/</g, '&lt;') + '</b><span class="badge">' + i.style_id + ' · ' + i.status + '</span></div><div class="subtitle">' + (i.created_myt || i.created_at || '') + ' MYT • SEO: ' + (i.seo_keyword || '-') + ' • ' + (i.layman_analogy || '').replace(/</g, '&lt;') + '</div></div>').join('')) + '</div>';

        document.getElementById('tab-youtube').innerHTML = topCard + jobsHtml + ideasHtml;
      } catch (e) {
        document.getElementById('tab-youtube').innerHTML = '<div class="card">Error loading YouTube tab: ' + e.message + '</div>';
      }
    }

    async function loadTikTok() {
      try {
        const [ideasRes, jobsRes] = await Promise.all([api('/api/video/ideas'), api('/api/video/jobs')]);
        const ideas = ideasRes.items || [];
        const jobs = jobsRes.items || [];
        const topCard = '<div class="card"><div class="row-between"><div><h3 style="margin:0">TikTok Studio (MIJ Digital)</h3><div class="subtitle">MoneyPrinterTurbo (Pixabay HD + Groq) • B2B Soft-Hook • Status: <b style="color:#16a34a">ACTIVE (Auto-Post 3x/hari)</b></div></div></div></div>';

        const jobsHtml = '<div class="card"><h3 style="margin-top:0">TikTok Video Queue (' + jobs.length + ')</h3>' + (jobs.length === 0 ? '<div class="subtitle">No TikTok videos yet.</div>' : jobs.map(j => {
          const ttSt = j.tiktok_status || (j.tiktok_post_id ? 'PUBLISHED' : 'NOT_SENT');
          const badgeCls = ttSt === 'PUBLISHED' ? 'PUBLISHED' : (ttSt === 'SCHEDULED' ? 'SCHEDULED' : (ttSt === 'PUBLISH_FAILED' ? 'ERROR' : 'APPROVED'));
          const badge = '<span class="badge badge-' + badgeCls + '">' + ttSt + '</span>';
          const timeMYT = (j.updated_myt || j.created_myt || j.created_at || '') + ' MYT';
          return '<div class="card" style="background:var(--surface-2);margin-bottom:8px"><div class="row-between"><div><b>' + j.title.replace(/</g, '&lt;') + '</b> ' + badge + '<div class="subtitle">Engine: ' + j.style_id + ' • ' + Math.round(j.duration_sec) + 's • ' + timeMYT + (j.tiktok_post_id ? ' • Buffer TT ID: ' + j.tiktok_post_id : '') + '</div></div><div class="actions"><a href="' + j.watch_url + '" target="_blank"><button class="secondary">Watch</button></a></div></div><div style="font-size:0.82rem;margin-top:6px;white-space:pre-wrap;color:var(--muted)">' + (j.caption_text || '').replace(/</g, '&lt;') + '</div></div>';
        }).join('')) + '</div>';

        const ideasHtml = '<div class="card"><h3 style="margin-top:0">TikTok B2B Soft-Hook Ideas (' + ideas.length + ')</h3>' + (ideas.length === 0 ? '<div class="subtitle">No ideas yet.</div>' : ideas.map(i => '<div style="padding:8px 0;border-bottom:1px solid var(--border)"><div class="row-between"><b>' + i.title.replace(/</g, '&lt;') + '</b><span class="badge">' + i.style_id + ' · ' + i.status + '</span></div><div class="subtitle">' + (i.created_myt || i.created_at || '') + ' MYT • SEO: ' + (i.seo_keyword || '-') + ' • ' + (i.layman_analogy || '').replace(/</g, '&lt;') + '</div></div>').join('')) + '</div>';

        document.getElementById('tab-tiktok').innerHTML = topCard + jobsHtml + ideasHtml;
      } catch (e) {
        document.getElementById('tab-tiktok').innerHTML = '<div class="card">Error loading TikTok tab: ' + e.message + '</div>';
      }
    }

    async function loadLogs() {
      const data = await api('/api/logs');
      const items = data.items || [];
      const errCount = items.filter(l => l.level === 'ERROR' || l.buffer_status === 'error').length;
      const header = '<div class="card toolbar"><div><b>System & Buffer Logs</b> <span class="subtitle" style="margin-left:8px">Errors: <b>' + errCount + '</b> (Click any post log to preview)</span></div></div>';
      document.getElementById('tab-logs').innerHTML = header + items.map(l => {
        const isErr = l.level === 'ERROR' || l.buffer_status === 'error';
        const isSent = l.buffer_status === 'sent';
        const isSending = l.buffer_status === 'sending';
        let badgeCls = isErr ? 'ERROR' : (isSent ? 'SENT' : (isSending ? 'SENDING' : 'INFO'));
        let badgeTxt = isErr ? 'ERROR' : (isSent ? 'SENT' : (isSending ? 'SENDING' : l.level));
        const clickable = l.queue_id ? 'log-clickable' : '';
        const errCls = isErr ? 'log-error' : '';
        const clickAttr = l.queue_id ? 'onclick="openPostView(' + l.queue_id + ')"' : '';
        const errLine = l.queue_error ? '<div style="color:#dc2626;font-size:0.76rem;margin-top:3px">Error: ' + l.queue_error + '</div>' : '';
        return \`
        <div class="card \${clickable} \${errCls}" style="margin-bottom:6px;padding:8px 10px" \${clickAttr}>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
            <div>
              <span class="badge badge-\${badgeCls}">\${badgeTxt}</span>
              <b style="margin-left:6px">\${l.action}</b> \${l.account_role ? '<span class="subtitle">(' + l.account_role + ')</span>' : ''}
            </div>
            <span class="subtitle">\${l.time_myt || l.created_at}\${l.queue_id ? ' • View ↗' : ''}</span>
          </div>
          <div class="subtitle" style="margin-top:4px">\${l.detail}</div>
          \${errLine}
        </div>
      \`;
      }).join('');
    }

    initApp();
  </script>
</body>
</html>`;
}
