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
    .badge-fb_reels { background: #2563eb; color: #fff; }
    .badge-ig_reels { background: #ec4899; color: #fff; }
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
      <button class="nav-btn active" data-tab="analitik" onclick="switchTab('analitik')">Analytics</button>
      <button class="nav-btn" data-tab="projects" onclick="switchTab('projects')">Projects</button>
      <button class="nav-btn" data-tab="contents" onclick="switchTab('contents')">Content</button>
      <button class="nav-btn" data-tab="jadwal" onclick="switchTab('jadwal')">Schedule</button>
      <button class="nav-btn" data-tab="youtube" onclick="switchTab('youtube')">YouTube</button>
      <button class="nav-btn" data-tab="tiktok" onclick="switchTab('tiktok')">TikTok</button>
      <button class="nav-btn" data-tab="fb_reels" onclick="switchTab('fb_reels')">FB Reels</button>
      <button class="nav-btn" data-tab="instagram" onclick="switchTab('instagram')">Instagram</button>
      <button class="nav-btn" data-tab="chainasia" onclick="switchTab('chainasia')">ChainAsia IG</button>
      <button class="nav-btn" data-tab="chainasia_reels" onclick="switchTab('chainasia_reels')">ChainAsia Reels</button>
      <button class="nav-btn" data-tab="source" onclick="switchTab('source')">Source</button>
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
        <button class="nav-btn active" data-tab="analitik" onclick="switchTab('analitik')">Analytics</button>
        <button class="nav-btn" data-tab="projects" onclick="switchTab('projects')">Projects</button>
        <button class="nav-btn" data-tab="contents" onclick="switchTab('contents')">Content</button>
        <button class="nav-btn" data-tab="jadwal" onclick="switchTab('jadwal')">Schedule</button>
        <button class="nav-btn" data-tab="youtube" onclick="switchTab('youtube')">YouTube</button>
        <button class="nav-btn" data-tab="tiktok" onclick="switchTab('tiktok')">TikTok</button>
        <button class="nav-btn" data-tab="fb_reels" onclick="switchTab('fb_reels')">FB Reels</button>
        <button class="nav-btn" data-tab="instagram" onclick="switchTab('instagram')">Instagram</button>
        <button class="nav-btn" data-tab="chainasia" onclick="switchTab('chainasia')">ChainAsia IG</button>
        <button class="nav-btn" data-tab="chainasia_reels" onclick="switchTab('chainasia_reels')">ChainAsia Reels</button>
        <button class="nav-btn" data-tab="source" onclick="switchTab('source')">Source</button>
        <button class="nav-btn" data-tab="logs" onclick="switchTab('logs')">Logs</button>
      </div>

      <div id="tab-projects" class="hidden"></div>
      <div id="tab-contents" class="hidden"></div>
      <div id="tab-jadwal" class="hidden"></div>
      <div id="tab-analitik"></div>
      <div id="tab-youtube" class="hidden"></div>
      <div id="tab-tiktok" class="hidden"></div>
      <div id="tab-fb_reels" class="hidden"></div>
      <div id="tab-instagram" class="hidden"></div>
      <div id="tab-chainasia" class="hidden"></div>
      <div id="tab-chainasia_reels" class="hidden"></div>
      <div id="tab-source" class="hidden"></div>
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
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
        <label style="margin:0">Files (Photos &amp; Videos — klik + Add File untuk tambah berkali-kali)</label>
        <button type="button" class="secondary" onclick="document.getElementById('p-files').click()">+ Add File</button>
      </div>
      <input type="file" id="p-files" accept="image/*,video/*" multiple style="display:none" onchange="onProjectFilesSelected(this)" />
      <div style="display:flex;gap:6px;margin-top:6px">
        <input id="p-media-url-add" placeholder="Or paste HTTPS image/video URL..." style="margin:0" />
        <button type="button" class="secondary" onclick="addProjectMediaUrl()">+ Add URL</button>
      </div>
      <div id="p-media-list" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px"></div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">
        <label style="margin:0">Additional Labeled Links (Link Sumber, Link Video, Link Contoh, etc.)</label>
        <button type="button" class="secondary" onclick="addProjectLinkRow()">+ Add Link</button>
      </div>
      <div id="p-links-list" style="margin-top:6px;display:flex;flex-direction:column;gap:6px"></div>

      <div class="actions" style="justify-content:flex-end;margin-top:10px">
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
      <label>Content Information / Context (for AI Ideas & Captions)</label>
      <textarea id="c-desc" rows="3" placeholder="Describe what this content/media/link is about so AI processes it accurately..."></textarea>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
        <label style="margin:0">Files (Photos &amp; Videos — klik + Add File untuk tambah berkali-kali)</label>
        <button type="button" class="secondary" onclick="document.getElementById('c-files').click()">+ Add File</button>
      </div>
      <input type="file" id="c-files" accept="image/*,video/*" multiple style="display:none" onchange="onContentFilesSelected(this)" />
      <div style="display:flex;gap:6px;margin-top:6px">
        <input id="c-media-url-add" placeholder="Or paste HTTPS image/video URL..." style="margin:0" />
        <button type="button" class="secondary" onclick="addContentMediaUrl()">+ Add URL</button>
      </div>
      <div id="c-media-list" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px"></div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">
        <label style="margin:0">Labeled Links (Link Sumber, Link Video, Link Contoh, etc.)</label>
        <button type="button" class="secondary" onclick="addContentLinkRow()">+ Add Link</button>
      </div>
      <datalist id="link-label-presets">
        <option value="Link Sumber" />
        <option value="Link Video" />
        <option value="Link Contoh" />
        <option value="Link Demo" />
        <option value="Referensi" />
      </datalist>
      <div id="c-links-list" style="margin-top:6px;display:flex;flex-direction:column;gap:6px"></div>

      <div class="actions" style="justify-content:flex-end;margin-top:10px">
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

  <!-- Zernio Posts Popup Modal -->
  <div id="modal-zernio-posts" class="modal-backdrop hidden" onclick="if(event.target===this)closeModal('modal-zernio-posts')">
    <div class="modal-card" style="max-width:720px;max-height:85vh;overflow-y:auto">
      <div class="modal-head">
        <b id="zp-title">Zernio Top Posts</b>
        <button class="secondary" onclick="closeModal('modal-zernio-posts')">Close</button>
      </div>
      <div id="zp-meta" class="subtitle" style="margin-bottom:10px"></div>
      <div id="zp-body"></div>
      <div class="actions" style="justify-content:flex-end;margin-top:10px">
        <button class="secondary" onclick="closeModal('modal-zernio-posts')">Close</button>
      </div>
    </div>
  </div>

  <!-- Account Info Popup Modal -->
  <div id="modal-account-info" class="modal-backdrop hidden" onclick="if(event.target===this)closeModal('modal-account-info')">
    <div class="modal-card" style="max-width:600px;max-height:85vh;overflow-y:auto">
      <div class="modal-head">
        <b id="ai-title">Account Connection Info</b>
        <button class="secondary" onclick="closeModal('modal-account-info')">Close</button>
      </div>
      <div id="ai-body" style="font-size:0.84rem"></div>
      <div class="actions" style="justify-content:flex-end;margin-top:12px">
        <button class="secondary" onclick="closeModal('modal-account-info')">Close</button>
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

    let projectMediaDraft = [];

    function renderProjectMediaList() {
      const box = document.getElementById('p-media-list');
      if (!box) return;
      if (projectMediaDraft.length === 0) {
        box.innerHTML = '<div class="subtitle">No media attached yet.</div>';
        return;
      }
      box.innerHTML = projectMediaDraft.map((m, idx) => {
        const safeUrl = String(m.url || '').replace(/"/g, '&quot;');
        const preview = m.type === 'video'
          ? '<video src="' + safeUrl + '" style="width:110px;height:74px;object-fit:cover;border-radius:4px;background:#000" muted controls></video>'
          : '<img src="' + safeUrl + '" style="width:110px;height:74px;object-fit:cover;border-radius:4px" />';
        return '<div style="position:relative;border:1px solid var(--border);border-radius:6px;padding:4px;background:var(--surface-2)">' +
          preview +
          '<div style="font-size:0.68rem;color:var(--muted);max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (m.type === 'video' ? 'VIDEO' : 'IMG') + (m.name ? ' • ' + String(m.name).replace(/</g, '&lt;') : '') + '</div>' +
          '<button type="button" class="secondary" style="position:absolute;top:2px;right:2px;padding:1px 6px;font-size:0.7rem" onclick="removeProjectMedia(' + idx + ')">×</button>' +
        '</div>';
      }).join('');
    }

    function onProjectFilesSelected(input) {
      if (!input || !input.files || input.files.length === 0) return;
      for (let i = 0; i < input.files.length; i++) {
        const f = input.files[i];
        const isVid = f.type.startsWith('video/') || /\\.(mp4|mov|webm|m4v)$/i.test(f.name);
        projectMediaDraft.push({
          file: f,
          url: URL.createObjectURL(f),
          type: isVid ? 'video' : 'image',
          name: f.name,
        });
      }
      input.value = '';
      renderProjectMediaList();
    }

    function removeProjectMedia(idx) {
      projectMediaDraft.splice(idx, 1);
      renderProjectMediaList();
    }

    function addProjectMediaUrl() {
      const inp = document.getElementById('p-media-url-add');
      const u = (inp?.value || '').trim();
      if (!u) return;
      const isVid = /\\.(mp4|mov|webm|m4v)(\\?|$)/i.test(u);
      projectMediaDraft.push({ url: u, type: isVid ? 'video' : 'image', name: u.split('/').pop()?.slice(0, 24) || '' });
      inp.value = '';
      renderProjectMediaList();
    }

    function addProjectLinkRow(label = '', url = '') {
      const box = document.getElementById('p-links-list');
      if (!box) return;
      const row = document.createElement('div');
      row.className = 'p-link-row';
      row.style.cssText = 'display:grid;grid-template-columns:160px 1fr auto;gap:6px;align-items:center';
      row.innerHTML =
        '<input class="p-link-label" list="link-label-presets" placeholder="Nama Link (e.g. Link Sumber)" style="margin:0" value="' + String(label || '').replace(/"/g, '&quot;') + '" />' +
        '<input class="p-link-url" placeholder="https://..." style="margin:0" value="' + String(url || '').replace(/"/g, '&quot;') + '" />' +
        '<button type="button" class="secondary" onclick="this.parentElement.remove()">×</button>';
      box.appendChild(row);
    }

    function openNewProjectModal() {
      document.getElementById('mp-title').textContent = 'Add Project (@mijdigital.my)';
      document.getElementById('p-id').value = '';
      document.getElementById('p-name').value = '';
      document.getElementById('p-client').value = '';
      document.getElementById('p-problem').value = '';
      document.getElementById('p-solution').value = '';
      document.getElementById('p-metric').value = '';
      document.getElementById('p-url').value = 'https://mijdigital.my';
      document.getElementById('p-files').value = '';
      document.getElementById('p-media-url-add').value = '';
      projectMediaDraft = [];
      renderProjectMediaList();
      document.getElementById('p-links-list').innerHTML = '';
      addProjectLinkRow('Link Sumber', '');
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
      document.getElementById('p-files').value = '';
      document.getElementById('p-media-url-add').value = '';
      projectMediaDraft = Array.isArray(p.media_urls) ? p.media_urls.map(m => ({ ...m })) : [];
      if (projectMediaDraft.length === 0 && p.image_url) {
        projectMediaDraft.push({ url: p.image_url, type: /\\.(mp4|mov|webm|m4v)(\\?|$)/i.test(p.image_url) ? 'video' : 'image', name: '' });
      }
      renderProjectMediaList();
      const linksBox = document.getElementById('p-links-list');
      linksBox.innerHTML = '';
      const existingLinks = Array.isArray(p.links) ? p.links : [];
      if (existingLinks.length === 0) addProjectLinkRow('Link Sumber', '');
      else existingLinks.forEach(l => addProjectLinkRow(l.label || '', l.url || ''));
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
        if (tabs.includes('fb_reels')) tasks.push(loadFbReels());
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
      ['projects', 'contents', 'jadwal', 'analitik', 'youtube', 'tiktok', 'fb_reels', 'instagram', 'chainasia', 'chainasia_reels', 'source', 'logs'].forEach(t => {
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
        connectRealtime();
        await Promise.allSettled([loadPushedProjects(), loadContents(), loadCalendar(), loadAnalytics(status), loadYouTube(), loadTikTok(), loadFbReels(), loadInstagram(), loadChainAsia(), loadChainAsiaReels(), loadSource(), loadLogs()]);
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
        const mediaList = [];
        for (let i = 0; i < projectMediaDraft.length; i++) {
          const item = projectMediaDraft[i];
          if (item.file) {
            setLoading(true, 'Uploading project file ' + (i + 1) + '/' + projectMediaDraft.length + '...');
            const fd = new FormData();
            fd.append('file', item.file);
            const up = await api('/api/upload', { method: 'POST', body: fd });
            mediaList.push({ url: up.url, type: item.type, name: item.name });
          } else if (item.url) {
            mediaList.push({ url: item.url, type: item.type, name: item.name || '' });
          }
        }
        const pendingUrl = (document.getElementById('p-media-url-add')?.value || '').trim();
        if (pendingUrl) {
          const isVid = /\\.(mp4|mov|webm|m4v)(\\?|$)/i.test(pendingUrl);
          mediaList.push({ url: pendingUrl, type: isVid ? 'video' : 'image', name: '' });
        }
        const links = [];
        document.querySelectorAll('#p-links-list .p-link-row').forEach(row => {
          const label = row.querySelector('.p-link-label')?.value?.trim() || 'Link';
          const url = row.querySelector('.p-link-url')?.value?.trim() || '';
          if (url) links.push({ label, url });
        });
        const primaryImage = (mediaList.find(m => m.type === 'image')?.url || mediaList[0]?.url || '');
        const payload = {
          name: document.getElementById('p-name').value,
          client_type: document.getElementById('p-client').value,
          problem_solved: document.getElementById('p-problem').value,
          solution_summary: document.getElementById('p-solution').value,
          result_metric: document.getElementById('p-metric').value,
          live_url: document.getElementById('p-url').value,
          image_url: primaryImage,
          media_urls: mediaList,
          links,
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

    let contentMediaDraft = [];

    function renderContentMediaList() {
      const box = document.getElementById('c-media-list');
      if (!box) return;
      if (contentMediaDraft.length === 0) {
        box.innerHTML = '<div class="subtitle">No media attached yet.</div>';
        return;
      }
      box.innerHTML = contentMediaDraft.map((m, idx) => {
        const safeUrl = String(m.url || '').replace(/"/g, '&quot;');
        const preview = m.type === 'video'
          ? '<video src="' + safeUrl + '" style="width:110px;height:74px;object-fit:cover;border-radius:4px;background:#000" muted controls></video>'
          : '<img src="' + safeUrl + '" style="width:110px;height:74px;object-fit:cover;border-radius:4px" />';
        return '<div style="position:relative;border:1px solid var(--border);border-radius:6px;padding:4px;background:var(--surface-2)">' +
          preview +
          '<div style="font-size:0.68rem;color:var(--muted);max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (m.type === 'video' ? 'VIDEO' : 'IMG') + (m.name ? ' • ' + String(m.name).replace(/</g, '&lt;') : '') + '</div>' +
          '<button type="button" class="secondary" style="position:absolute;top:2px;right:2px;padding:1px 6px;font-size:0.7rem" onclick="removeContentMedia(' + idx + ')">×</button>' +
        '</div>';
      }).join('');
    }

    function onContentFilesSelected(input) {
      if (!input || !input.files || input.files.length === 0) return;
      for (let i = 0; i < input.files.length; i++) {
        const f = input.files[i];
        const isVid = f.type.startsWith('video/') || /\\.(mp4|mov|webm|m4v)$/i.test(f.name);
        contentMediaDraft.push({
          file: f,
          url: URL.createObjectURL(f),
          type: isVid ? 'video' : 'image',
          name: f.name,
        });
      }
      input.value = '';
      renderContentMediaList();
    }

    function removeContentMedia(idx) {
      contentMediaDraft.splice(idx, 1);
      renderContentMediaList();
    }

    function addContentMediaUrl() {
      const inp = document.getElementById('c-media-url-add');
      const u = (inp?.value || '').trim();
      if (!u) return;
      const isVid = /\\.(mp4|mov|webm|m4v)(\\?|$)/i.test(u);
      contentMediaDraft.push({ url: u, type: isVid ? 'video' : 'image', name: u.split('/').pop()?.slice(0, 24) || '' });
      inp.value = '';
      renderContentMediaList();
    }

    function addContentLinkRow(label = '', url = '') {
      const box = document.getElementById('c-links-list');
      if (!box) return;
      const row = document.createElement('div');
      row.className = 'c-link-row';
      row.style.cssText = 'display:grid;grid-template-columns:160px 1fr auto;gap:6px;align-items:center';
      row.innerHTML =
        '<input class="c-link-label" list="link-label-presets" placeholder="Nama Link (e.g. Link Sumber)" style="margin:0" value="' + String(label || '').replace(/"/g, '&quot;') + '" />' +
        '<input class="c-link-url" placeholder="https://..." style="margin:0" value="' + String(url || '').replace(/"/g, '&quot;') + '" />' +
        '<button type="button" class="secondary" onclick="this.parentElement.remove()">×</button>';
      box.appendChild(row);
    }

    function openNewContentModal() {
      document.getElementById('mc-title').textContent = 'Add Content (Multi File/Video & Links)';
      document.getElementById('c-id').value = '';
      document.getElementById('c-title').value = '';
      document.getElementById('c-cat').value = 'business_system';
      document.getElementById('c-desc').value = '';
      document.getElementById('c-files').value = '';
      document.getElementById('c-media-url-add').value = '';
      contentMediaDraft = [];
      renderContentMediaList();
      document.getElementById('c-links-list').innerHTML = '';
      addContentLinkRow('Link Sumber', '');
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
      document.getElementById('c-files').value = '';
      document.getElementById('c-media-url-add').value = '';
      contentMediaDraft = Array.isArray(c.media_urls) ? c.media_urls.map(m => ({ ...m })) : [];
      if (contentMediaDraft.length === 0 && c.image_url) {
        contentMediaDraft.push({ url: c.image_url, type: /\\.(mp4|mov|webm|m4v)(\\?|$)/i.test(c.image_url) ? 'video' : 'image', name: '' });
      }
      renderContentMediaList();
      const linksBox = document.getElementById('c-links-list');
      linksBox.innerHTML = '';
      const existingLinks = Array.isArray(c.links) ? c.links : [];
      if (existingLinks.length === 0) addContentLinkRow('Link Sumber', '');
      else existingLinks.forEach(l => addContentLinkRow(l.label || '', l.url || ''));
      openModal('modal-content');
    }

    async function loadContents() {
      const data = await api('/api/contents');
      const items = data.items || [];
      contentsCache = items;
      const toolbar = \`
        <div class="card toolbar">
          <div>
            <b>Content Bank (Photos, Videos &amp; Links)</b>
            <span class="subtitle" style="margin-left:8px">Total: <b>\${items.length}</b> (Diproses AI untuk ide &amp; postingan)</span>
          </div>
          <button onclick="openNewContentModal()">Add</button>
        </div>
      \`;
      document.getElementById('tab-contents').innerHTML = toolbar + (items.length === 0
        ? '<div class="card">No content yet. Click <b>Add</b> above.</div>'
        : '<div class="queue-grid">' + items.map(c => {
            const mediaList = Array.isArray(c.media_urls) && c.media_urls.length > 0
              ? c.media_urls
              : (c.image_url ? [{ url: c.image_url, type: /\\.(mp4|mov|webm|m4v)(\\?|$)/i.test(c.image_url) ? 'video' : 'image' }] : []);
            const mediaHtml = mediaList.length === 0 ? '' : '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">' + mediaList.map(m =>
              m.type === 'video'
                ? '<video class="preview" src="' + m.url + '" controls muted style="max-height:160px;width:auto;max-width:100%;border-radius:6px;background:#000"></video>'
                : '<img class="preview" src="' + m.url + '" style="max-height:160px;width:auto;max-width:100%;object-fit:cover" />'
            ).join('') + '</div>';
            const linksList = Array.isArray(c.links) ? c.links : [];
            const linksHtml = linksList.length === 0 ? '' : '<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">' + linksList.map(l =>
              '<a href="' + String(l.url).replace(/"/g, '&quot;') + '" target="_blank" class="badge badge-INFO" style="text-decoration:none"><b>' + String(l.label || 'Link').replace(/</g, '&lt;') + ':</b>&nbsp;' + String(l.url).slice(0, 34).replace(/</g, '&lt;') + '</a>'
            ).join('') + '</div>';
            return \`
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <b>#\${c.id} \${String(c.title).replace(/</g, '&lt;')}</b>
                  <div class="actions">
                    <span class="badge badge-INFO">Used: \${c.used_count}</span>
                    <button class="secondary" onclick="openEditContentModal(\${c.id})">Edit</button>
                    <button class="secondary" onclick="deleteContent(\${c.id})">Delete</button>
                  </div>
                </div>
                <div class="subtitle" style="margin:4px 0">\${c.category} • \${String(c.description).replace(/</g, '&lt;')}</div>
                \${linksHtml}
                \${mediaHtml}
              </div>
            \`;
          }).join('') + '</div>');
    }

    async function saveContent() {
      const editId = document.getElementById('c-id').value;
      const btn = document.getElementById('c-save-btn');
      btn.disabled = true;
      setLoading(true, 'Saving content...');
      try {
        const mediaList = [];
        for (let i = 0; i < contentMediaDraft.length; i++) {
          const item = contentMediaDraft[i];
          if (item.file) {
            setLoading(true, 'Uploading file ' + (i + 1) + '/' + contentMediaDraft.length + '...');
            const fd = new FormData();
            fd.append('file', item.file);
            const up = await api('/api/upload', { method: 'POST', body: fd });
            mediaList.push({ url: up.url, type: item.type, name: item.name });
          } else if (item.url) {
            mediaList.push({ url: item.url, type: item.type, name: item.name || '' });
          }
        }
        const pendingUrl = (document.getElementById('c-media-url-add')?.value || '').trim();
        if (pendingUrl) {
          const isVid = /\\.(mp4|mov|webm|m4v)(\\?|$)/i.test(pendingUrl);
          mediaList.push({ url: pendingUrl, type: isVid ? 'video' : 'image', name: '' });
        }
        const links = [];
        document.querySelectorAll('#c-links-list .c-link-row').forEach(row => {
          const label = row.querySelector('.c-link-label')?.value?.trim() || 'Link';
          const url = row.querySelector('.c-link-url')?.value?.trim() || '';
          if (url) links.push({ label, url });
        });
        const primaryImage = (mediaList.find(m => m.type === 'image')?.url || mediaList[0]?.url || '');
        const payload = {
          title: document.getElementById('c-title').value,
          category: document.getElementById('c-cat').value,
          description: document.getElementById('c-desc').value,
          image_url: primaryImage,
          media_urls: mediaList,
          links,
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

    let analyticsZernioCardsMap = {};
    let analyticsConnMap = {};
    let lastStatusDataCache = null;

    function openZernioPostsModal(key) {
      const card = analyticsZernioCardsMap[key];
      if (!card) return;
      document.getElementById('zp-title').textContent = card.handle + ' — Top Posts (' + card.platform + ')';
      const t = card.totals || {};
      document.getElementById('zp-meta').textContent =
        card.publishedPosts + ' published • Views: ' + t.views + ' • Impr: ' + t.impressions + ' • Reach: ' + t.reach + ' • Likes: ' + t.likes + ' • Shares: ' + t.shares + ' • Saves: ' + t.saves + (card.avgWatchSec ? ' • Avg Watch: ' + card.avgWatchSec + 's' : '');
      const posts = card.topPosts || [];
      document.getElementById('zp-body').innerHTML = posts.length === 0
        ? '<div class="subtitle">No Zernio post data available for this account yet.</div>'
        : posts.map((p, idx) => {
            const dt = p.publishedAt ? new Date(p.publishedAt).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur' }) : '-';
            const linkBtn = p.url ? ' <a href="' + String(p.url).replace(/"/g, '&quot;') + '" target="_blank" style="font-size:0.75rem">Open ↗</a>' : '';
            return \`
              <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:0.82rem">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <span><b>#\${idx + 1}</b> \${String(p.hook || '(No caption)').replace(/</g, '&lt;')}\${linkBtn}</span>
                  <span class="subtitle" style="white-space:nowrap">Score: <b>\${p.score}</b></span>
                </div>
                <div class="subtitle" style="margin-top:3px">Views: <b>\${p.views}</b> • Impr: \${p.impressions} • Reach: \${p.reach} • Likes: \${p.likes} • Comments: \${p.comments} • Shares: \${p.shares} • Saves: \${p.saves} • \${dt} MYT</div>
              </div>
            \`;
          }).join('');
      openModal('modal-zernio-posts');
    }

    function openAccountInfoModal(role) {
      const info = analyticsConnMap[role];
      if (!info) return;
      document.getElementById('ai-title').textContent = info.handle + ' (' + role + ')';
      const esc = (v) => String(v || '-').replace(/</g, '&lt;');
      const zExp = info.zernioTokenExpiresAt ? new Date(info.zernioTokenExpiresAt).toLocaleDateString('en-GB') : '-';
      document.getElementById('ai-body').innerHTML = \`
        <div style="display:grid;grid-template-columns:140px 1fr;gap:6px 10px;line-height:1.45">
          <span class="subtitle">Name / Service</span><b>\${esc(info.name)} (\${esc(info.service)})</b>
          <span class="subtitle">Buffer Channel ID</span><code>\${esc(info.channelId)}</code>
          <span class="subtitle">Buffer Token Env</span><span><code>\${esc(info.bufferTokenEnv)}</code> <span class="badge \${info.bufferApiStatus === 'ACTIVE' ? 'badge-SENT' : 'badge-ERROR'}">\${esc(info.bufferApiStatus || 'UNKNOWN')}</span>\${info.bufferApiDetail && info.bufferApiStatus !== 'ACTIVE' ? ' <small style="color:var(--danger)">(' + esc(info.bufferApiDetail) + ')</small>' : ''}</span>
          <span class="subtitle">Buffer Email</span><b>\${esc(info.bufferEmail || '-')}</b>
          <span class="subtitle">Buffer Name</span><span>\${esc(info.bufferName || '-')}</span>
          <span class="subtitle">Zernio Status</span><b>\${info.zernioConnected ? '<span style="color:var(--danger)">analytic on (zernio)</span>' : 'Not connected'}</b>
          \${info.zernioConnected ? \`
            <span class="subtitle">Zernio Token Env</span><span><code>\${esc(info.zernioTokenEnv)}</code> <span class="badge \${info.zernioApiStatus === 'ACTIVE' ? 'badge-SENT' : 'badge-ERROR'}">\${esc(info.zernioApiStatus || 'UNKNOWN')}</span></span>
            <span class="subtitle">Zernio Account ID</span><code>\${esc(info.zernioAccountId)}</code>
            <span class="subtitle">Zernio Owner</span><b>\${esc(info.zernioOwnerName || '-')}</b>
            <span class="subtitle">Connected Username</span><span>@\${esc(info.zernioUsername || '-')} (\${esc(info.zernioDisplayName || '-')})</span>
            <span class="subtitle">Platform User</span><span>\${esc(info.zernioPlatformUser || '-')}</span>
            <span class="subtitle">Followers / Exp</span><span>\${info.zernioFollowers ?? '-'} • Exp: \${zExp}</span>
          \` : ''}
        </div>
      \`;
      openModal('modal-account-info');
    }

    async function loadAnalytics(statusData, forceRefresh = false) {
      if (statusData) lastStatusDataCache = statusData;
      const useStatus = statusData || lastStatusDataCache || {};
      const ym = calYear + '-' + String(calMonth + 1).padStart(2, '0');
      const an = await api('/api/analytics?month=' + ym + (forceRefresh ? '&refresh=1' : ''));
      const statusMap = {};
      for (const a of (useStatus?.accounts || [])) statusMap[a.role] = a;
      analyticsConnMap = an.accountConnections || {};
      analyticsZernioCardsMap = {};
      for (const c of (an.zernioCards || [])) analyticsZernioCardsMap[c.key] = c;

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
          <div class="card" style="cursor:pointer" onclick="openAccountInfoModal('\${a.role}')" title="Click to view Buffer, Zernio, & account connection details">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
              <div><span class="badge badge-\${a.role}">\${a.handle}</span> \${connBadge}</div>
              <span class="subtitle">Today: <b>\${st.publishedToday || 0}/\${st.maxPerDay || 1}</b></span>
            </div>
            <div class="subtitle" style="margin-top:4px">\${st.description || ''}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px">
              <span class="subtitle">Sent: <b>\${a.published}</b> • Scheduled: <b>\${a.scheduled}</b> • Errors: <b>\${a.failed}</b></span>
              <span class="subtitle" style="font-size:0.72rem;color:var(--primary)">Account Info ↗</span>
            </div>
          </div>
        \`;
      }).join('') + '</div>';

      const zernioRoles = new Set(an.zernioConnectedRoles || []);
      const maxPubAcc = Math.max(1, ...(an.perAccount || []).map(a => a.published || 0));
      const accPubBars = (an.perAccount || []).map(a => {
        const wPub = Math.round(((a.published || 0) / maxPubAcc) * 100);
        const zernioTag = zernioRoles.has(a.role)
          ? '<span style="color:var(--danger);font-weight:600;font-size:0.72rem;margin-left:6px">analytic on (zernio)</span>'
          : '';
        return \`
          <div style="margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:2px">
              <span><b>\${a.handle}</b>\${zernioTag}</span><span class="subtitle">\${a.published || 0} published</span>
            </div>
            <div style="display:flex;height:10px;background:var(--surface-2);border-radius:4px;overflow:hidden">
              <div style="width:\${wPub}%;background:var(--success)" title="Published: \${a.published || 0}"></div>
            </div>
          </div>
        \`;
      }).join('');

      const maxSchAcc = Math.max(1, ...(an.perAccount || []).map(a => (a.scheduled || 0) + (a.failed || 0)));
      const accSchBars = (an.perAccount || []).map(a => {
        const wSch = Math.round(((a.scheduled || 0) / maxSchAcc) * 100);
        const wErr = Math.round(((a.failed || 0) / maxSchAcc) * 100);
        return \`
          <div style="margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:2px">
              <b>\${a.handle}</b><span class="subtitle">\${a.scheduled || 0} scheduled\${a.failed ? ' • ' + a.failed + ' errors' : ''}</span>
            </div>
            <div style="display:flex;height:10px;background:var(--surface-2);border-radius:4px;overflow:hidden">
              <div style="width:\${wSch}%;background:var(--primary)" title="Scheduled: \${a.scheduled || 0}"></div>
              <div style="width:\${wErr}%;background:var(--danger)" title="Errors: \${a.failed || 0}"></div>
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

      const zCards = an.zernioCards || [];
      const zCardsHtml = zCards.length === 0
        ? '<div class="subtitle">No Zernio analytics data synced yet.</div>'
        : '<div class="grid-2">' + zCards.map(c => {
            const t = c.totals || {};
            const ch = c.dailyChart || [];
            const maxV = Math.max(1, ...ch.map(d => d.views || 0));
            const miniBars = ch.length === 0
              ? '<div class="subtitle" style="font-size:0.72rem">No daily chart data yet</div>'
              : '<div style="display:flex;align-items:flex-end;gap:4px;height:52px;margin-top:8px;padding-top:4px">' + ch.map(d => {
                  const h = d.views > 0 ? Math.max(5, Math.round((d.views / maxV) * 42)) : 3;
                  return '<div style="flex:1;min-width:6px;display:flex;flex-direction:column;align-items:center" title="' + d.date + ': ' + d.views + ' views/impr (' + d.posts + ' posts)"><div style="width:100%;max-width:16px;height:' + h + 'px;background:#ef4444;border-radius:3px 3px 0 0;opacity:0.85"></div></div>';
                }).join('') + '</div><div style="display:flex;justify-content:space-between;font-size:0.68rem;color:var(--muted);margin-top:2px"><span>' + ch[0].date.slice(5) + '</span><span>Last ' + ch.length + ' days</span><span>' + ch[ch.length - 1].date.slice(5) + '</span></div>';
            return \`
              <div class="card" style="background:var(--surface-2);margin:0;cursor:pointer" onclick="openZernioPostsModal('\${c.key}')" title="Click to view post list in popup">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <div><b>\${c.handle}</b> <span class="subtitle">(\${c.publishedPosts} published)</span></div>
                  <span style="color:var(--danger);font-size:0.72rem;font-weight:600">\${c.platform} • View Posts ↗</span>
                </div>
                <div class="subtitle" style="margin-top:4px">
                  Reach: <b>\${t.reach}</b> • Views: <b>\${t.views}</b> • Impressions: <b>\${t.impressions}</b><br/>
                  Likes: <b>\${t.likes}</b> • Comments: <b>\${t.comments}</b> • Saves: <b>\${t.saves}</b> • Shares: <b>\${t.shares}</b>\${c.avgWatchSec ? ' • Watch: <b>' + c.avgWatchSec + 's</b>' : ''}
                </div>
                \${miniBars}
              </div>
            \`;
          }).join('') + '</div>';

      const fbSplit = an.fbPostVsReels || [];
      const maxFbSplit = Math.max(1, ...fbSplit.map(d => Math.max(d.postCount || 0, d.reelsCount || 0)));
      const fbSplitChart = fbSplit.length === 0
        ? '<div class="subtitle">No FB Post or FB Reels data this month yet.</div>'
        : '<div style="display:flex;align-items:flex-end;gap:10px;height:130px;padding-top:12px;overflow-x:auto">' + fbSplit.map(d => {
            const hp = d.postCount > 0 ? Math.max(8, Math.round((d.postCount / maxFbSplit) * 90)) : 2;
            const hr = d.reelsCount > 0 ? Math.max(8, Math.round((d.reelsCount / maxFbSplit) * 90)) : 2;
            return \`
              <div style="display:flex;flex-direction:column;align-items:center;min-width:34px" title="\${d.date}: \${d.postCount} Post, \${d.reelsCount} Reels">
                <div style="font-size:0.68rem;color:var(--muted)">\${d.postCount}/\${d.reelsCount}</div>
                <div style="display:flex;align-items:flex-end;gap:3px;height:95px">
                  <div style="width:12px;height:\${hp}px;background:#64748b;border-radius:3px 3px 0 0" title="FB Post: \${d.postCount}"></div>
                  <div style="width:12px;height:\${hr}px;background:#2563eb;border-radius:3px 3px 0 0" title="FB Reels: \${d.reelsCount}"></div>
                </div>
                <div style="font-size:0.68rem;color:var(--muted);margin-top:3px">\${d.date.slice(8)}</div>
              </div>
            \`;
          }).join('') + '</div>';
      const fbSplitCard = '<div class="card" style="background:var(--surface-2);margin:0"><b>FB Page: Feed Post vs Reels (' + ym + ')</b><div class="subtitle" style="margin-bottom:6px">Gray: FB Post (fb_main) • Blue: FB Reels (fb_reels)</div>' + fbSplitChart + '</div>';

      const igSplit = an.igPostVsReels || [];
      const maxIgSplit = Math.max(1, ...igSplit.map(d => Math.max(d.postCount || 0, d.reelsCount || 0)));
      const igSplitChart = igSplit.length === 0
        ? '<div class="subtitle">No IG Photo or IG Reels data this month yet.</div>'
        : '<div style="display:flex;align-items:flex-end;gap:10px;height:130px;padding-top:12px;overflow-x:auto">' + igSplit.map(d => {
            const hp = d.postCount > 0 ? Math.max(8, Math.round((d.postCount / maxIgSplit) * 90)) : 2;
            const hr = d.reelsCount > 0 ? Math.max(8, Math.round((d.reelsCount / maxIgSplit) * 90)) : 2;
            return \`
              <div style="display:flex;flex-direction:column;align-items:center;min-width:34px" title="\${d.date}: \${d.postCount} Photo, \${d.reelsCount} Reels">
                <div style="font-size:0.68rem;color:var(--muted)">\${d.postCount}/\${d.reelsCount}</div>
                <div style="display:flex;align-items:flex-end;gap:3px;height:95px">
                  <div style="width:12px;height:\${hp}px;background:#64748b;border-radius:3px 3px 0 0" title="IG Photo/Carousel: \${d.postCount}"></div>
                  <div style="width:12px;height:\${hr}px;background:#ec4899;border-radius:3px 3px 0 0" title="IG Reels: \${d.reelsCount}"></div>
                </div>
                <div style="font-size:0.68rem;color:var(--muted);margin-top:3px">\${d.date.slice(8)}</div>
              </div>
            \`;
          }).join('') + '</div>';
      const igSplitCard = '<div class="card" style="background:var(--surface-2);margin:0"><b>Instagram (@mijdigital2026): Photo/Carousel vs Reels (' + ym + ')</b><div class="subtitle" style="margin-bottom:6px">Gray: IG Photo/Carousel (ig_main) • Pink: IG Reels (ig_reels)</div>' + igSplitChart + '</div>';

      const combinedZernioCard = '<div class="card"><div style="margin-bottom:8px"><b>Zernio Live Analytics (All Connected Accounts)</b><div class="subtitle">Live data from Zernio API (with SQLite fallback on timeout). Click any card to view its post list.</div></div>' + zCardsHtml + '<div class="grid-2" style="margin-top:12px">' + fbSplitCard + igSplitCard + '</div></div>';

      const connList = Object.values(an.accountConnections || {});
      const bufGroups = {};
      const zerGroups = {};
      for (const c of connList) {
        const bKey = c.bufferEmail || c.bufferTokenEnv || 'unknown';
        if (!bufGroups[bKey]) bufGroups[bKey] = { email: c.bufferEmail || '-', id: c.bufferAccountId || '-', env: c.bufferTokenEnv || '-', status: c.bufferApiStatus || 'UNKNOWN', detail: c.bufferApiDetail || '', channels: {} };
        const chKey = c.channelId || c.role;
        if (!bufGroups[bKey].channels[chKey]) {
          bufGroups[bKey].channels[chKey] = { label: c.handle, roles: [c.role] };
        } else if (!bufGroups[bKey].channels[chKey].roles.includes(c.role)) {
          bufGroups[bKey].channels[chKey].roles.push(c.role);
        }
        if (c.zernioConnected) {
          const zKey = c.zernioTokenEnv + ':' + (c.zernioOwnerName || '-');
          if (!zerGroups[zKey]) zerGroups[zKey] = { owner: c.zernioOwnerName || '-', env: c.zernioTokenEnv || '-', status: c.zernioApiStatus || 'UNKNOWN', detail: c.zernioApiDetail || '', accounts: [] };
          if (!zerGroups[zKey].accounts.some(a => a.id === c.zernioAccountId)) {
            zerGroups[zKey].accounts.push({ id: c.zernioAccountId, platform: c.service, username: c.zernioUsername || c.handle, role: c.role });
          }
        }
      }
      const bufArr = Object.values(bufGroups).map(b => {
        const chList = Object.values(b.channels).map(ch => ch.label + ' (' + ch.roles.join(' + ') + ')');
        return { ...b, channelCount: Object.keys(b.channels).length, handles: chList };
      });
      const zerArr = Object.values(zerGroups);
      const maxBufCnt = Math.max(1, ...bufArr.map(b => b.channelCount));
      const maxZerCnt = Math.max(1, ...zerArr.map(z => z.accounts.length));

      const bufChartHtml = bufArr.map(b => {
        const w = Math.round((b.channelCount / maxBufCnt) * 100);
        const stBadge = b.status === 'ACTIVE'
          ? '<span class="badge badge-SENT">API ACTIVE</span>'
          : '<span class="badge badge-ERROR">API ' + b.status + '</span>';
        const errTip = b.status !== 'ACTIVE' && b.detail ? ' • <span style="color:var(--danger)">' + String(b.detail).replace(/</g, '&lt;') + '</span>' : '';
        return \`
          <div style="margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid var(--border);font-size:0.78rem">
            <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap">
              <span><b>\${b.email}</b> \${stBadge}</span>
              <span class="subtitle">\${b.channelCount}/3 channels • <code>\${b.env}</code></span>
            </div>
            <div style="height:8px;background:var(--surface);border-radius:4px;overflow:hidden;margin:4px 0">
              <div style="width:\${w}%;height:100%;background:\${b.status === 'ACTIVE' ? 'var(--primary)' : 'var(--danger)'}"></div>
            </div>
            <div class="subtitle" style="font-size:0.72rem">ID: <code>\${b.id}</code> • Used by: \${b.handles.join(', ')}\${errTip}</div>
          </div>
        \`;
      }).join('');

      const zerChartHtml = zerArr.map(z => {
        const w = Math.round((z.accounts.length / maxZerCnt) * 100);
        const stBadge = z.status === 'ACTIVE'
          ? '<span class="badge badge-SENT">API ACTIVE</span>'
          : '<span class="badge badge-ERROR">API ' + z.status + '</span>';
        const errTip = z.status !== 'ACTIVE' && z.detail ? ' • <span style="color:var(--danger)">' + String(z.detail).replace(/</g, '&lt;') + '</span>' : '';
        const accList = z.accounts.map(a => '@' + a.username + ' [' + a.platform + ' • <code>' + a.id + '</code>]').join('<br/>');
        return \`
          <div style="margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid var(--border);font-size:0.78rem">
            <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap">
              <span><b>Owner: \${z.owner}</b> \${stBadge}</span>
              <span class="subtitle">\${z.accounts.length} accounts • <code>\${z.env}</code></span>
            </div>
            <div style="height:8px;background:var(--surface);border-radius:4px;overflow:hidden;margin:4px 0">
              <div style="width:\${w}%;height:100%;background:\${z.status === 'ACTIVE' ? 'var(--danger)' : '#64748b'}"></div>
            </div>
            <div class="subtitle" style="font-size:0.72rem">\${accList}\${errTip}</div>
          </div>
        \`;
      }).join('');

      const accountsRegistryCard = '<div class="card"><b>Active Buffer & Zernio Accounts Registry (Email & ID)</b><div class="subtitle" style="margin-bottom:10px">Realtime overview of all Buffer emails, Zernio accounts, and API token status</div><div class="grid-2"><div class="card" style="background:var(--surface-2);margin:0"><b style="font-size:0.84rem">Buffer Accounts (' + bufArr.length + ' emails)</b><div style="margin-top:8px">' + bufChartHtml + '</div></div><div class="card" style="background:var(--surface-2);margin:0"><b style="font-size:0.84rem">Zernio Accounts (' + zerArr.length + ' API keys)</b><div style="margin-top:8px">' + zerChartHtml + '</div></div></div></div>';

      const escSeo = (v) => String(v || '-').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      const seo = an.seoArticles || { total: 0, syncedToContent: 0, lastPublishedDate: '-', nextOptimalHourMyt: 10, items: [] };
      const seoItemsHtml = (seo.items || []).length === 0
        ? '<div class="subtitle">No SEO articles published yet.</div>'
        : (seo.items || []).map(it => {
            const dt = it.published_at ? String(it.published_at).slice(0, 10) : '-';
            const auditBadge = it.audited_by_groq
              ? '<span class="badge badge-SENT" style="margin-left:6px">Groq Audit ' + (it.audit_score || '-') + '/100</span>'
              : '';
            return \`
              <div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface);margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                <div style="min-width:220px;flex:1">
                  <div style="font-size:0.82rem;font-weight:700"><a href="\${escSeo(it.url)}" target="_blank" style="color:var(--text)">\${escSeo(it.title)} ↗</a>\${auditBadge}</div>
                  <div class="subtitle" style="font-size:0.72rem">\${escSeo(it.category)} • <code>\${escSeo(it.primary_keyword || '-')}</code> • \${escSeo(it.read_time || '-')} • \${dt}</div>
                </div>
                <a href="\${escSeo(it.url)}" target="_blank" class="badge badge-SCHEDULED" style="text-decoration:none">mijdigital.my ↗</a>
              </div>
            \`;
          }).join('');

      const seoArticlesCard = '<div class="card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
          '<div><b>Autonomous SEO Articles Engine (<code>mijdigital.my/articles</code> • 24/7)</b><div class="subtitle">Gemini Writer → Groq 128K Auditor → Gemini Reviser • 1x/day MYT • Auto-sync to Content bank &amp; cPanel FTP</div></div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<span class="badge badge-SENT">Published: ' + (seo.total || 0) + '</span>' +
            '<span class="badge badge-SCHEDULED">Synced Content: ' + (seo.syncedToContent || 0) + '</span>' +
            '<span class="badge">Next Slot: ' + String(seo.nextOptimalHourMyt ?? 10).padStart(2, '0') + ':00 MYT</span>' +
          '</div>' +
        '</div>' +
        seoItemsHtml +
      '</div>';

      document.getElementById('tab-analitik').innerHTML =
        summaryHtml +
        accountCardsHtml +
        '<div class="grid-2">' +
          '<div class="card"><b>Published Posts per Account</b><div class="subtitle" style="margin-bottom:10px">Green: Published (Sent)</div>' + accPubBars + '</div>' +
          '<div class="card"><b>Scheduled Queue per Account</b><div class="subtitle" style="margin-bottom:10px">Blue: Scheduled • Red: Error</div>' + accSchBars + '</div>' +
        '</div>' +
        '<div class="card"><b>Daily Activity (' + ym + ')</b><div class="subtitle" style="margin-bottom:6px">Posts per date (MYT)</div>' + dayBars + '</div>' +
        seoArticlesCard +
        combinedZernioCard +
        accountsRegistryCard +
        '<div class="card subtitle">Buffer & Zernio API Note: Delivery state is synced from Buffer API, while Instagram, Facebook, TikTok, X, & Threads metrics are synced live from Zernio API.</div>';
    }

    function calcNextSlotLabel(slots, readyIdx, todayCount) {
      const now = new Date();
      const mytParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hour12: false }).format(now).split(':');
      const nowMin = Number(mytParts[0]) * 60 + Number(mytParts[1]);
      let rem = readyIdx;
      let dayOffset = 0;
      let idx = todayCount;
      while (true) {
        for (let i = idx; i < slots.length; i++) {
          const [hh, mm] = slots[i].split(':').map(Number);
          const slotMin = hh * 60 + mm;
          if (dayOffset === 0 && slotMin < nowMin) continue;
          if (rem === 0) {
            return (dayOffset === 0 ? 'Today ' : (dayOffset === 1 ? 'Tomorrow ' : '+' + dayOffset + 'd ')) + slots[i] + ' MYT';
          }
          rem--;
        }
        dayOffset++;
        idx = 0;
        if (dayOffset > 14) return slots[0] + ' MYT';
      }
    }

    async function loadFbReels() {
      try {
        const res = await api('/api/fb-reels');
        const ideas = res.ideas || [];
        const jobs = res.jobs || [];
        const fbSlots = ['08:35', '10:25', '12:15', '14:05', '15:55', '17:45', '19:35', '21:20'];
        const readyIds = jobs.filter(x => x.status === 'READY').sort((a, b) => a.id - b.id).map(x => x.id);
        const topCard = '<div class="card"><div class="row-between"><div><h3 style="margin:0">Facebook Page Reels Studio (MIJ Digital)</h3><div class="subtitle">Isolated Idea Producer + Poster • Target: ' + res.todayCount + '/' + res.maxPerDay + ' Reels today • READY Stock: <b>' + res.readyStock + '</b> • New Ideas: <b>' + res.newIdeas + '</b></div></div></div></div>';

        const jobsHtml = '<div class="card"><h3 style="margin-top:0">FB Reels Queue & Published (' + jobs.length + ')</h3>' + (jobs.length === 0 ? '<div class="subtitle">No FB Reels videos yet.</div>' : jobs.map(j => {
          const badgeCls = j.status === 'PUBLISHED' ? 'PUBLISHED' : (j.status === 'SCHEDULED' ? 'SCHEDULED' : (j.status === 'PUBLISH_FAILED' || j.status === 'FAILED' ? 'ERROR' : 'APPROVED'));
          const badge = '<span class="badge badge-' + badgeCls + '">' + j.status + '</span>';
          const timeMYT = j.updated_at ? new Date(j.updated_at + 'Z').toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur' }) : '';
          let schedLabel = '';
          if (j.status === 'READY') {
            const rIdx = readyIds.indexOf(j.id);
            schedLabel = ' • <b>Upload Schedule: ' + calcNextSlotLabel(fbSlots, rIdx >= 0 ? rIdx : 0, res.todayCount || 0) + '</b>';
          } else if (j.status === 'PUBLISHED' || j.status === 'SCHEDULED') {
            schedLabel = ' • <b>' + (j.status === 'PUBLISHED' ? 'Published' : 'Scheduled') + ': ' + timeMYT + '</b>';
          }
          const errHtml = j.error_message ? '<div style="color:var(--danger);font-size:0.8rem;margin-top:4px">' + String(j.error_message).replace(/</g, '&lt;') + '</div>' : '';
          return '<div class="card" style="background:var(--surface-2);margin-bottom:8px"><div class="row-between"><div><span class="badge badge-fb_reels">' + j.category + '</span> <b>' + String(j.header_sub || '').replace(/</g, '&lt;') + '</b> ' + badge + '<div class="subtitle">Pixabay: ' + (j.pixabay_video_id || '-') + ' • ' + Math.round(j.duration_sec) + 's • Created: ' + timeMYT + schedLabel + (j.fb_post_id ? ' • Buffer ID: ' + j.fb_post_id : '') + '</div></div><div class="actions"><a href="' + j.video_url + '" target="_blank"><button class="secondary">Watch</button></a></div></div>' + errHtml + '<div style="font-size:0.82rem;margin-top:6px;white-space:pre-wrap;color:var(--muted)">' + String(j.caption_text || '').replace(/</g, '&lt;') + '</div></div>';
        }).join('')) + '</div>';

        const ideasHtml = '<div class="card"><h3 style="margin-top:0">FB Reels Idea Pool (' + ideas.length + ')</h3>' + (ideas.length === 0 ? '<div class="subtitle">No ideas in queue yet.</div>' : ideas.map(i => '<div style="padding:8px 0;border-bottom:1px solid var(--border)"><span class="badge badge-INFO">' + i.status + '</span> <span class="badge badge-fb_reels">' + i.category + '</span> <b>' + String(i.header_sub || '').replace(/</g, '&lt;') + '</b></div>').join('')) + '</div>';

        document.getElementById('tab-fb_reels').innerHTML = topCard + jobsHtml + ideasHtml;
      } catch (e) {
        document.getElementById('tab-fb_reels').innerHTML = '<div class="card">Error loading FB Reels tab: ' + e.message + '</div>';
      }
    }

    async function loadYouTube() {
      try {
        const [ideasRes, jobsRes] = await Promise.all([api('/api/video/ideas'), api('/api/video/jobs')]);
        const ideas = ideasRes.items || [];
        const jobs = (jobsRes.items || []).filter(j => j.status !== 'TT_ONLY');
        const topCard = '<div class="card"><div class="row-between"><div><h3 style="margin:0">YouTube Shorts Studio (MIJ Digital)</h3><div class="subtitle">Isolated Video Engine (marketing-mij-video.service) • English Shorts • Real-Time SEO + Anti-Duplicate</div></div></div></div>';

        const jobsHtml = '<div class="card"><h3 style="margin-top:0">Rendered Videos & Shorts (' + jobs.length + ')</h3>' + (jobs.length === 0 ? '<div class="subtitle">No rendered videos yet.</div>' : jobs.map(j => {
          const badgeCls = j.status === 'PUBLISHED' ? 'PUBLISHED' : (j.status === 'SCHEDULED' ? 'SCHEDULED' : (j.status === 'PUBLISH_FAILED' || j.status === 'FAILED' ? 'ERROR' : 'APPROVED'));
          const badge = '<span class="badge badge-' + badgeCls + '">' + j.status + '</span>';
          const timeMYT = (j.updated_myt || j.created_myt || j.created_at || '') + ' MYT';
          const cleanErr = String(j.error_message || '').replace(/^Buffer createPost gagal:\s*/i, '');
          const errHtml = cleanErr ? '<div style="color:#dc2626;font-size:0.78rem;margin-top:4px">' + cleanErr.replace(/</g, '&lt;') + '</div>' : '';
          const schedInfo = j.status === 'READY'
            ? ' • <b>Upload Schedule: 20:00 MYT</b>'
            : (j.status === 'SCHEDULED'
                ? ' • <b>Scheduled Upload: ' + (j.scheduled_for || (j.style_id === 'b9-whiteboard-long' ? (String(j.created_myt || '').slice(0, 10) + ' 20:00 MYT (Buffer)') : 'Buffer Queue')) + '</b>'
                : (j.status === 'PUBLISHED' ? ' • <b>Published: ' + timeMYT + '</b>' : ''));
          return '<div class="card" style="background:var(--surface-2);margin-bottom:8px"><div class="row-between"><div><b>' + j.title.replace(/</g, '&lt;') + '</b> ' + badge + '<div class="subtitle">Style: ' + j.style_id + ' • ' + Math.round(j.duration_sec) + 's • Created: ' + (j.created_myt || j.created_at || '') + ' MYT' + schedInfo + (j.youtube_post_id ? ' • Buffer ID: ' + j.youtube_post_id : '') + '</div></div><div class="actions"><a href="' + j.watch_url + '" target="_blank"><button class="secondary">Watch</button></a></div></div>' + errHtml + '<div style="font-size:0.82rem;margin-top:6px;white-space:pre-wrap;color:var(--muted)">' + (j.caption_text || '').replace(/</g, '&lt;') + '</div></div>';
        }).join('')) + '</div>';

        const ideasHtml = '<div class="card"><h3 style="margin-top:0">Organic SEO Video Ideas (' + ideas.length + ')</h3>' + (ideas.length === 0 ? '<div class="subtitle">No ideas yet.</div>' : ideas.map(i => '<div style="padding:8px 0;border-bottom:1px solid var(--border)"><div class="row-between"><b>' + i.title.replace(/</g, '&lt;') + '</b><span class="badge">' + i.style_id + ' · ' + i.status + '</span></div><div class="subtitle">' + (i.created_myt || i.created_at || '') + ' MYT • SEO: ' + (i.seo_keyword || '-') + ' • ' + (i.layman_analogy || '').replace(/</g, '&lt;') + '</div></div>').join('')) + '</div>';

        document.getElementById('tab-youtube').innerHTML = topCard + jobsHtml + ideasHtml;
      } catch (e) {
        document.getElementById('tab-youtube').innerHTML = '<div class="card">Error loading YouTube tab: ' + e.message + '</div>';
      }
    }

    async function loadSource() {
      try {
        const res = await api('/api/video/generated-images');
        const genImgs = res.items || [];
        const topCard = '<div class="card"><div class="row-between"><div><h3 style="margin:0">Source — Generated Images (' + genImgs.length + ')</h3><div class="subtitle">Semua file gambar hasil generate AI tersimpan permanen di disk • Diurutkan dari terbaru</div></div><button class="secondary" onclick="loadSource()">Refresh</button></div></div>';
        const tableHtml = '<div class="card">' + (genImgs.length === 0 ? '<div class="subtitle">Belum ada gambar hasil generate.</div>' : '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.84rem"><thead><tr style="text-align:left;border-bottom:1px solid var(--border);color:var(--muted)"><th style="padding:8px 6px">Tanggal (MYT)</th><th style="padding:8px 6px">Nama File</th><th style="padding:8px 6px">Tipe</th><th style="padding:8px 6px">Ukuran</th><th style="padding:8px 6px;text-align:right">Aksi</th></tr></thead><tbody>' + genImgs.map(im => '<tr style="border-bottom:1px solid var(--border)"><td style="padding:8px 6px;white-space:nowrap;color:var(--muted)">' + im.dateMYT + '</td><td style="padding:8px 6px;font-family:monospace">' + im.filename.replace(/</g, '&lt;') + '</td><td style="padding:8px 6px"><span class="badge">' + im.kind + '</span></td><td style="padding:8px 6px;color:var(--muted)">' + im.sizeKB + ' KB</td><td style="padding:8px 6px;text-align:right"><a href="' + im.url + '" target="_blank"><button class="secondary" style="padding:4px 10px;font-size:0.78rem">Lihat</button></a></td></tr>').join('') + '</tbody></table></div>') + '</div>';
        document.getElementById('tab-source').innerHTML = topCard + tableHtml;
      } catch (e) {
        document.getElementById('tab-source').innerHTML = '<div class="card">Error loading Source tab: ' + e.message + '</div>';
      }
    }

    async function loadTikTok() {
      try {
        const [ideasRes, jobsRes] = await Promise.all([api('/api/video/ideas'), api('/api/video/jobs')]);
        const ideas = (ideasRes.items || []).filter(i => i.style_id !== 'b9-whiteboard-long');
        const jobs = (jobsRes.items || []).filter(j => j.style_id !== 'b9-whiteboard-long' && j.tiktok_status !== 'SKIPPED_LONG' && j.tiktok_status !== 'SKIPPED_YT_ONLY');
        const topCard = '<div class="card"><div class="row-between"><div><h3 style="margin:0">TikTok Studio (MIJ Digital)</h3><div class="subtitle">MoneyPrinterTurbo (Pixabay HD + Groq) • B2B Soft-Hook • Status: <b style="color:#16a34a">ACTIVE (Auto-Post 3x/hari)</b></div></div></div></div>';

        const jobsHtml = '<div class="card"><h3 style="margin-top:0">TikTok Video Queue (' + jobs.length + ')</h3>' + (jobs.length === 0 ? '<div class="subtitle">No TikTok videos yet.</div>' : jobs.map(j => {
          const ttSt = j.tiktok_status || (j.tiktok_post_id ? 'PUBLISHED' : 'NOT_SENT');
          const badgeCls = ttSt === 'PUBLISHED' ? 'PUBLISHED' : (ttSt === 'SCHEDULED' ? 'SCHEDULED' : (ttSt === 'PUBLISH_FAILED' ? 'ERROR' : 'APPROVED'));
          const badge = '<span class="badge badge-' + badgeCls + '">' + ttSt + '</span>';
          const timeMYT = (j.updated_myt || j.created_myt || j.created_at || '') + ' MYT';
          const ttSched = (ttSt === 'READY' || ttSt === 'NOT_SENT')
            ? ' • <b>Upload Schedule: 09:00 / 12:00 / 15:00 / 18:00 / 21:00 MYT</b>'
            : (ttSt === 'SCHEDULED'
                ? ' • <b>Scheduled Upload: Buffer Queue</b>'
                : (ttSt === 'PUBLISHED' ? ' • <b>Published: ' + timeMYT + '</b>' : ''));
          return '<div class="card" style="background:var(--surface-2);margin-bottom:8px"><div class="row-between"><div><b>' + j.title.replace(/</g, '&lt;') + '</b> ' + badge + '<div class="subtitle">Engine: ' + j.style_id + ' • ' + Math.round(j.duration_sec) + 's • Created: ' + (j.created_myt || j.created_at || '') + ' MYT' + ttSched + (j.tiktok_post_id ? ' • Buffer TT ID: ' + j.tiktok_post_id : '') + '</div></div><div class="actions"><a href="' + j.watch_url + '" target="_blank"><button class="secondary">Watch</button></a></div></div><div style="font-size:0.82rem;margin-top:6px;white-space:pre-wrap;color:var(--muted)">' + (j.caption_text || '').replace(/</g, '&lt;') + '</div></div>';
        }).join('')) + '</div>';

        const ideasHtml = '<div class="card"><h3 style="margin-top:0">TikTok B2B Soft-Hook Ideas (' + ideas.length + ')</h3>' + (ideas.length === 0 ? '<div class="subtitle">No ideas yet.</div>' : ideas.map(i => '<div style="padding:8px 0;border-bottom:1px solid var(--border)"><div class="row-between"><b>' + i.title.replace(/</g, '&lt;') + '</b><span class="badge">' + i.style_id + ' · ' + i.status + '</span></div><div class="subtitle">' + (i.created_myt || i.created_at || '') + ' MYT • SEO: ' + (i.seo_keyword || '-') + ' • ' + (i.layman_analogy || '').replace(/</g, '&lt;') + '</div></div>').join('')) + '</div>';

        document.getElementById('tab-tiktok').innerHTML = topCard + jobsHtml + ideasHtml;
      } catch (e) {
        document.getElementById('tab-tiktok').innerHTML = '<div class="card">Error loading TikTok tab: ' + e.message + '</div>';
      }
    }

    async function generateIgPost(publishNow = false) {
      const topic = document.getElementById('ig-topic')?.value?.trim() || '';
      const engine = document.getElementById('ig-engine')?.value || 'carousel-factory';
      const postType = document.getElementById('ig-type')?.value || 'carousel';
      const themeStyle = document.getElementById('ig-theme')?.value || '';
      setLoading(true, 'Generating Instagram ' + (postType === 'photo' ? 'Photo' : 'Slide Carousel') + ' (' + engine + ')...');
      try {
        const res = await api('/api/ig/generate', {
          method: 'POST',
          body: JSON.stringify({ engine, postType, topic, themeStyle, publishNow })
        });
        toast('IG ' + res.postType + ' created (' + res.slideCount + ' images)!');
        await loadInstagram();
      } catch (e) {
        toast('IG error: ' + e.message);
      } finally {
        setLoading(false);
      }
    }

    async function generateIgNews(publishNow = false) {
      setLoading(true, 'Fetching top Malaysia Tech News & rendering Carousel...');
      try {
        const res = await api('/api/ig/news/generate', {
          method: 'POST',
          body: JSON.stringify({ publishNow, skipDuplicateCheck: true })
        });
        toast('News Carousel created (' + (res.slideCount || 5) + ' slides): ' + (res.title || ''));
        await loadInstagram();
      } catch (e) {
        toast('News IG error: ' + e.message);
      } finally {
        setLoading(false);
      }
    }

    async function publishIgJob(jobId) {
      setLoading(true, 'Publishing IG Job #' + jobId + ' to Buffer...');
      try {
        const res = await api('/api/ig/publish', {
          method: 'POST',
          body: JSON.stringify({ jobId })
        });
        toast('Published to Instagram (@mijdigital2026)! Buffer ID: ' + (res.bufferPostId || '-'));
        await loadInstagram();
      } catch (e) {
        toast('Publish error: ' + e.message);
      } finally {
        setLoading(false);
      }
    }

    async function loadInstagram() {
      try {
        const [jobsRes, ideasRes] = await Promise.all([api('/api/ig/jobs'), api('/api/ig/ideas')]);
        const jobs = (jobsRes.items || []).filter(j => j.status !== 'TT_ONLY');
        const ideas = ideasRes.items || [];
        const errCount = jobs.filter(j => j.status === 'PUBLISH_FAILED' || j.status === 'FAILED').length;
        const topCard = \`
          <div class="card toolbar">
            <div>
              <b>Instagram Engine Logs (MIJ & ChainAsia)</b>
              <span class="subtitle" style="margin-left:8px">Total: <b>\${jobs.length}</b> • Errors: <b>\${errCount}</b> (Visuals available in Calendar)</span>
            </div>
          </div>
        \`;
        const jobsHtml = jobs.length === 0
          ? '<div class="card subtitle">No Instagram posts logged yet.</div>'
          : jobs.map(j => {
              const isErr = j.status === 'PUBLISH_FAILED' || j.status === 'FAILED';
              const isSent = j.status === 'PUBLISHED';
              const badgeCls = isErr ? 'ERROR' : (isSent ? 'SENT' : (j.status === 'SCHEDULED' ? 'SCHEDULED' : 'INFO'));
              const roleLabel = j.account_role === 'ig_chainasia' ? '@chainasiaconnect.co.id' : '@mijdigital2026';
              const errLine = j.error_message ? '<div style="color:#dc2626;font-size:0.76rem;margin-top:3px">Error: ' + String(j.error_message).replace(/</g, '&lt;') + '</div>' : '';
              const metricsLine = (j.reach || j.views || j.likes || j.saves || j.traffic_score)
                ? \` • Reach: \${j.reach || 0} • Views: \${j.views || 0} • Likes: \${j.likes || 0} • Saves: \${j.saves || 0} • Score: \${j.traffic_score || 0}\`
                : '';
              return \`
                <div class="card \${isErr ? 'log-error' : ''}" style="margin-bottom:6px;padding:8px 10px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
                    <div>
                      <span class="badge badge-\${badgeCls}">\${j.status}</span>
                      <b style="margin-left:6px">\${String(j.title || '').replace(/</g, '&lt;')}</b>
                      <span class="subtitle">(\${roleLabel} • \${String(j.post_type || '').toUpperCase()})</span>
                    </div>
                    <span class="subtitle">\${j.updated_myt || j.created_myt || ''} MYT</span>
                  </div>
                  <div class="subtitle" style="margin-top:4px">Theme: \${j.theme_style || '-'}\${j.scheduled_for ? ' • <b>Upload Schedule: ' + j.scheduled_for + '</b>' : ''}\${j.buffer_post_id ? ' • Buffer: ' + j.buffer_post_id : ''}\${metricsLine}</div>
                  \${errLine}
                </div>
              \`;
            }).join('');
        const ideasHtml = '<div class="card" style="margin-top:10px"><h3 style="margin-top:0">Instagram Ideas (' + ideas.length + ')</h3>' + (ideas.length === 0
          ? '<div class="subtitle">No ideas yet.</div>'
          : ideas.map(i => '<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><div class="row-between"><span><span class="badge">' + (i.account_role === 'ig_chainasia' ? 'ChainAsia' : 'MIJ') + '</span> <b>' + (i.theme || '').replace(/</g, '&lt;') + '</b></span><span class="badge">' + i.post_type + ' · ' + i.status + '</span></div><div class="subtitle">' + (i.hook || '').replace(/</g, '&lt;') + '</div></div>').join('')) + '</div>';
        document.getElementById('tab-instagram').innerHTML = topCard + jobsHtml + ideasHtml;
      } catch (e) {
        document.getElementById('tab-instagram').innerHTML = '<div class="card">Error loading Instagram tab: ' + e.message + '</div>';
      }
    }

    async function generateCaPost(publishNow = false) {
      const topic = document.getElementById('ca-topic')?.value?.trim() || '';
      const engine = document.getElementById('ca-engine')?.value || 'carousel-factory';
      const postType = document.getElementById('ca-type')?.value || 'carousel';
      setLoading(true, 'Generating ChainAsia IG...');
      try {
        const res = await api('/api/chainasia/generate', {
          method: 'POST',
          body: JSON.stringify({ engine, postType, topic, themeStyle: 'emerald-ink', publishNow })
        });
        toast('ChainAsia IG created (' + res.slideCount + ' slides)!');
        await loadChainAsia();
      } catch (e) { toast('ChainAsia error: ' + e.message); }
      finally { setLoading(false); }
    }

    async function generateCaResearch(publishNow = false) {
      setLoading(true, 'Checking Google Alert (research international)...');
      try {
        const res = await api('/api/chainasia/news/generate', { method: 'POST', body: JSON.stringify({ publishNow, skipDuplicateCheck: true }) });
        toast('Research Carousel created: ' + (res.title || ''));
        await loadChainAsia();
      } catch (e) { toast('Research Alert: ' + e.message); }
      finally { setLoading(false); }
    }

    async function publishCaJob(jobId) {
      setLoading(true, 'Publishing ChainAsia Job #' + jobId + '...');
      try {
        const res = await api('/api/chainasia/publish', { method: 'POST', body: JSON.stringify({ jobId }) });
        toast('Published to @chainasiaconnect.co.id! Buffer: ' + (res.bufferPostId || '-'));
        await loadChainAsia();
      } catch (e) { toast('Publish error: ' + e.message); }
      finally { setLoading(false); }
    }

    async function loadChainAsiaReels() {
      const el = document.getElementById('tab-chainasia_reels');
      if (!el) return;
      const res = await api('/api/chainasia-reels/jobs');
      const items = res.items || [];
      const readyList = items.filter(j => j.status === 'READY');
      const slots = ['09:45', '15:30', '21:15'];
      const nowMYT = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
      const postedToday = items.filter(j => ['PUBLISHED', 'SCHEDULED'].includes(j.status) && String(j.updated_myt || '').startsWith(nowMYT)).length;
      const readyCount = readyList.length;
      const pubCount = items.filter(j => j.status === 'PUBLISHED').length;
      const schCount = items.filter(j => j.status === 'SCHEDULED').length;
      const failCount = items.filter(j => j.status === 'PUBLISH_FAILED').length;

      const listHtml = items.length === 0
        ? '<div class="subtitle">No ChainAsia IG Reels jobs yet.</div>'
        : items.map(j => {
            const badge = '<span class="badge badge-' + (j.status === 'PUBLISHED' ? 'SENT' : (j.status === 'PUBLISH_FAILED' ? 'ERROR' : 'SCHEDULED')) + '">' + j.status + '</span>';
            const readyIdx = j.status === 'READY' ? readyList.slice().reverse().findIndex(x => x.id === j.id) : -1;
            const schedLabel = readyIdx >= 0 ? ' • <b>Next Slot: ' + calcNextSlotLabel(slots, readyIdx, postedToday) + '</b>' : '';
            const errHtml = j.error_message ? '<div style="color:var(--danger);font-size:0.78rem;margin-top:4px">' + String(j.error_message).replace(/</g, '&lt;') + '</div>' : '';
            return '<div class="card" style="background:var(--surface-2);margin-bottom:8px"><div class="row-between"><div><span class="badge badge-ig_chainasia">' + String(j.category || '-').replace(/</g, '&lt;') + '</span> <b>' + String(j.header_sub || '').replace(/</g, '&lt;') + '</b> ' + badge + '<div class="subtitle">#' + j.id + ' • ' + String(j.header_top || '').replace(/</g, '&lt;') + ' • Created: ' + (j.created_myt || '-') + ' MYT' + schedLabel + (j.ig_post_id ? ' • Buffer: ' + j.ig_post_id : '') + '</div></div><div class="actions">' + (j.video_url ? '<a href="' + j.video_url + '" target="_blank"><button class="secondary">Watch</button></a>' : '') + '</div></div>' + errHtml + '<div style="font-size:0.82rem;margin-top:6px;white-space:pre-wrap;color:var(--muted)">' + String(j.caption_text || '').replace(/</g, '&lt;') + '</div></div>';
          }).join('');

      el.innerHTML =
        '<div class="card"><div class="row-between"><div><b>ChainAsia IG Reels Queue (@chainasiaconnect.co.id)</b><div class="subtitle">3x/day (09:45, 15:30, 21:15 MYT) • Total: ' + items.length + ' • READY: <b>' + readyCount + '</b> • SCHEDULED: <b>' + schCount + '</b> • PUBLISHED: <b>' + pubCount + '</b> • FAILED: <b>' + failCount + '</b></div></div><button class="secondary" onclick="loadChainAsiaReels()">Refresh</button></div></div>' +
        '<div class="card">' + listHtml + '</div>';
    }

    async function loadChainAsia() {
      try {
        const [jobsRes, ideasRes] = await Promise.all([api('/api/chainasia/jobs'), api('/api/chainasia/ideas')]);
        const jobs = (jobsRes.items || []).filter(j => j.status !== 'TT_ONLY');
        const ideas = ideasRes.items || [];
        const errCount = jobs.filter(j => j.status === 'PUBLISH_FAILED' || j.status === 'FAILED').length;
        const topCard = \`
          <div class="card toolbar">
            <div>
              <b>ChainAsia IG Engine Logs (@chainasiaconnect.co.id)</b>
              <span class="subtitle" style="margin-left:8px">Total: <b>\${jobs.length}</b> • Errors: <b>\${errCount}</b> (Visuals available in Calendar)</span>
            </div>
          </div>
        \`;
        const jobsHtml = jobs.length === 0
          ? '<div class="card subtitle">No ChainAsia IG posts logged yet.</div>'
          : jobs.map(j => {
              const isErr = j.status === 'PUBLISH_FAILED' || j.status === 'FAILED';
              const isSent = j.status === 'PUBLISHED';
              const badgeCls = isErr ? 'ERROR' : (isSent ? 'SENT' : (j.status === 'SCHEDULED' ? 'SCHEDULED' : 'INFO'));
              const errLine = j.error_message ? '<div style="color:#dc2626;font-size:0.76rem;margin-top:3px">Error: ' + String(j.error_message).replace(/</g, '&lt;') + '</div>' : '';
              return \`
                <div class="card \${isErr ? 'log-error' : ''}" style="margin-bottom:6px;padding:8px 10px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
                    <div>
                      <span class="badge badge-\${badgeCls}">\${j.status}</span>
                      <b style="margin-left:6px">\${String(j.title || '').replace(/</g, '&lt;')}</b>
                      <span class="subtitle">(@chainasiaconnect.co.id • \${String(j.post_type || '').toUpperCase()})</span>
                    </div>
                    <span class="subtitle">\${j.updated_myt || j.created_myt || ''} MYT</span>
                  </div>
                  <div class="subtitle" style="margin-top:4px">Theme: \${j.theme_style || '-'}\${j.scheduled_for ? ' • <b>Upload Schedule: ' + j.scheduled_for + '</b>' : ''}\${j.buffer_post_id ? ' • Buffer: ' + j.buffer_post_id : ''}</div>
                  \${errLine}
                </div>
              \`;
            }).join('');
        const ideasHtml = '<div class="card" style="margin-top:10px"><h3 style="margin-top:0">ChainAsia Ideas (' + ideas.length + ')</h3>' + (ideas.length === 0 ? '<div class="subtitle">No ideas yet.</div>' : ideas.map(i => '<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><div class="row-between"><b>' + (i.theme || '').replace(/</g, '&lt;') + '</b><span class="badge">' + i.post_type + ' · ' + i.status + '</span></div></div>').join('')) + '</div>';
        document.getElementById('tab-chainasia').innerHTML = topCard + jobsHtml + ideasHtml;
      } catch (e) {
        document.getElementById('tab-chainasia').innerHTML = '<div class="card">Error loading ChainAsia IG tab: ' + e.message + '</div>';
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
