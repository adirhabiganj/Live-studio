const { app, BrowserWindow, Menu, session, desktopCapturer, shell } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const DIST_DIR = path.join(__dirname, 'dist');
const CONFIG_FILE = () => path.join(app.getPath('userData'), 'studio-config.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

let mainWindow = null;
let configWindow = null;
let localServer = null;
let localBaseUrl = null;
let activeRemoteUrl = null;

function readSavedConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_FILE(), 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function writeSavedConfig(data) {
  try {
    fs.mkdirSync(path.dirname(CONFIG_FILE()), { recursive: true });
    fs.writeFileSync(CONFIG_FILE(), JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

function normalizeHttpUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    return null;
  }
  return null;
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function startLocalStaticServer() {
  return new Promise((resolve) => {
    if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
      resolve(null);
      return;
    }

    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);

      // Built-in desktop Server Connection settings page
      if (pathname === '/__wls_config' && req.method === 'GET') {
        const current = activeRemoteUrl || '';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Studio Server Settings</title>
  <style>
    body { margin:0; padding:24px; font-family:Segoe UI, system-ui, sans-serif; background:#0B0E14; color:#F1F5F9; }
    h1 { margin:0 0 8px; font-size:16px; }
    p { margin:0 0 14px; font-size:12px; color:#94A3B8; line-height:1.5; }
    input { width:100%; box-sizing:border-box; padding:10px 12px; border-radius:6px; border:1px solid #334155; background:#111622; color:#fff; font-size:13px; margin-bottom:14px; }
    .row { display:flex; gap:8px; justify-content:flex-end; }
    button { padding:8px 14px; border-radius:6px; border:none; font-size:12px; font-weight:600; cursor:pointer; }
    .primary { background:#3B82F6; color:#fff; }
    .secondary { background:#1E293B; color:#E2E8F0; }
  </style>
</head>
<body>
  <h1>Server Connection</h1>
  <p>Leave blank to use the built-in offline Windows Live Studio engine, or enter a published Studio Server URL (https://...) for remote Android cameras and cloud RTMP relay.</p>
  <form method="POST" action="/__wls_config">
    <input type="url" name="url" placeholder="https://your-studio-server.example.com" value="${current.replace(/"/g, '&quot;')}" />
    <div class="row">
      <button type="submit" name="action" value="local" class="secondary">Use Built-in Studio</button>
      <button type="submit" name="action" value="save" class="primary">Save &amp; Open</button>
    </div>
  </form>
</body>
</html>`);
        return;
      }

      if (pathname === '/__wls_config' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          const params = new URLSearchParams(body);
          const action = params.get('action');
          const nextUrl = action === 'local' ? null : normalizeHttpUrl(params.get('url') || '');
          activeRemoteUrl = nextUrl;
          writeSavedConfig({ remoteServerUrl: nextUrl });
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<!doctype html><html><body style="background:#0B0E14;color:#F1F5F9;font-family:Segoe UI,sans-serif;padding:24px;font-size:13px;">Updated! You may close this window.</body></html>');
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.loadURL(activeRemoteUrl || localBaseUrl);
          }
          if (configWindow && !configWindow.isDestroyed()) {
            configWindow.close();
          }
        });
        return;
      }

      // Offline-safe API responses so bundled UI loads with zero errors
      if (pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          appUrl: localBaseUrl || 'http://127.0.0.1',
          ffmpegAvailable: false,
          youtubeOAuthConfigured: false,
          facebookOAuthConfigured: false,
          turnConfigured: false,
          standaloneDesktop: true,
        });
        return;
      }
      if (pathname === '/api/ice-servers') {
        sendJson(res, 200, {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
          customIceServers: [],
          envTurnConfigured: false,
        });
        return;
      }
      if (pathname === '/api/devices') {
        sendJson(res, 200, { devices: [] });
        return;
      }
      if (pathname === '/api/invites') {
        sendJson(res, 200, { invites: [], appUrl: localBaseUrl || '' });
        return;
      }
      if (pathname === '/api/history') {
        sendJson(res, 200, { history: [] });
        return;
      }
      if (pathname === '/api/auth/status') {
        sendJson(res, 200, {
          youtube: { connected: false, destinations: [] },
          facebook: { connected: false, destinations: [] },
        });
        return;
      }
      if (pathname === '/api/project') {
        sendJson(res, 200, { project: null });
        return;
      }
      if (pathname.startsWith('/api/')) {
        sendJson(res, 503, {
          ok: false,
          error: 'This feature requires a connected Studio Server (Server → Connect Remote Server URL).',
        });
        return;
      }

      // Static file resolution with path traversal guard
      const safeRelative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      let filePath = path.resolve(DIST_DIR, safeRelative);
      if (!filePath.startsWith(DIST_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        // SPA fallback for /mobile, /guest, etc.
        filePath = path.join(DIST_DIR, 'index.html');
      }

      try {
        const ext = path.extname(filePath).toLowerCase();
        const mime = MIME_TYPES[ext] || 'application/octet-stream';
        const data = fs.readFileSync(filePath);
        res.writeHead(200, { 'Content-Type': mime });
        res.end(data);
      } catch {
        res.writeHead(500);
        res.end('Failed to read application asset');
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        localServer = server;
        localBaseUrl = `http://127.0.0.1:${addr.port}`;
        resolve(localBaseUrl);
      } else {
        resolve(null);
      }
    });

    server.on('error', () => resolve(null));
  });
}

function buildErrorDataUrl(title, message) {
  const safeTitle = String(title).replace(/[<>]/g, '');
  const safeMessage = String(message).replace(/[<>]/g, '');
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    body { margin:0; height:100vh; display:flex; align-items:center; justify-content:center; background:#0B0E14; color:#F1F5F9; font-family:Segoe UI, system-ui, sans-serif; }
    .card { max-width:460px; background:#111622; border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:24px; }
    h1 { margin:0 0 8px; font-size:18px; }
    p { margin:0 0 18px; font-size:13px; color:#94A3B8; line-height:1.5; }
    .row { display:flex; gap:10px; flex-wrap:wrap; }
    a { display:inline-block; padding:9px 14px; border-radius:6px; text-decoration:none; font-size:12px; font-weight:600; background:#3B82F6; color:#fff; }
    a.sec { background:#1E293B; color:#E2E8F0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>${safeMessage}</p>
    <div class="row">
      ${localBaseUrl ? `<a href="${localBaseUrl}">Open Built-in Studio</a>` : ''}
      ${localBaseUrl ? `<a class="sec" href="${localBaseUrl}/__wls_config">Change Server URL</a>` : ''}
    </div>
  </div>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function openServerConfigWindow() {
  if (!localBaseUrl) return;
  if (configWindow && !configWindow.isDestroyed()) {
    configWindow.focus();
    return;
  }
  configWindow = new BrowserWindow({
    width: 480,
    height: 250,
    resizable: false,
    parent: mainWindow || undefined,
    modal: true,
    backgroundColor: '#0B0E14',
    title: 'Server Connection',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  configWindow.loadURL(`${localBaseUrl}/__wls_config`);
  configWindow.on('closed', () => {
    configWindow = null;
  });
}

function setupAppMenu() {
  const template = [
    {
      label: 'Studio',
      submenu: [
        {
          label: 'Reload Interface',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow && mainWindow.reload(),
        },
        {
          label: 'Toggle Full Screen',
          accelerator: 'F11',
          click: () => {
            if (mainWindow) mainWindow.setFullScreen(!mainWindow.isFullScreen());
          },
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit' },
      ],
    },
    {
      label: 'Server',
      submenu: [
        {
          label: 'Use Built-in Offline Studio',
          click: () => {
            activeRemoteUrl = null;
            writeSavedConfig({ remoteServerUrl: null });
            if (mainWindow && localBaseUrl) mainWindow.loadURL(localBaseUrl);
          },
        },
        {
          label: 'Connect Remote Server URL...',
          accelerator: 'CmdOrCtrl+Shift+U',
          click: openServerConfigWindow,
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'toggleDevTools', label: 'Developer Tools' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  await startLocalStaticServer();

  const saved = readSavedConfig();
  activeRemoteUrl =
    normalizeHttpUrl(process.env.WLS_SERVER_URL) ||
    normalizeHttpUrl(saved.remoteServerUrl) ||
    null;

  const initialUrl = activeRemoteUrl || localBaseUrl;

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#0B0E14',
    title: 'Windows Live Studio',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  setupAppMenu();

  const ses = session.defaultSession;
  const allowedPermissions = new Set([
    'media',
    'camera',
    'microphone',
    'display-capture',
    'fullscreen',
    'clipboard-read',
    'clipboard-sanitized-write',
  ]);

  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });

  if (typeof ses.setPermissionCheckHandler === 'function') {
    ses.setPermissionCheckHandler((_webContents, permission) => {
      return allowedPermissions.has(permission);
    });
  }

  // Support getDisplayMedia() natively in Electron
  if (typeof ses.setDisplayMediaRequestHandler === 'function') {
    ses.setDisplayMediaRequestHandler(
      async (_request, callback) => {
        try {
          const sources = await desktopCapturer.getSources({
            types: ['screen', 'window'],
          });
          if (sources.length > 0) {
            callback({ video: sources[0], audio: 'loopback' });
          } else {
            callback({});
          }
        } catch {
          callback({});
        }
      },
      { useSystemPicker: true },
    );
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const allowedOrigin = activeRemoteUrl || localBaseUrl || '';
    if (
      url.startsWith('https://accounts.google.com') ||
      url.startsWith('https://www.facebook.com') ||
      (allowedOrigin && url.startsWith(allowedOrigin))
    ) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Never leave the user on a silent blank screen if loading fails
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL && validatedURL.startsWith('data:')) return;
    if (activeRemoteUrl && localBaseUrl) {
      mainWindow.loadURL(
        buildErrorDataUrl(
          'Could not reach remote Studio Server',
          `Failed to load ${validatedURL} (${errorDescription}). You can open the built-in standalone Studio instead.`,
        ),
      );
    } else {
      mainWindow.loadURL(
        buildErrorDataUrl(
          'Windows Live Studio failed to load',
          `Error ${errorCode}: ${errorDescription}`,
        ),
      );
    }
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (localBaseUrl && details.reason !== 'clean-exit') {
      mainWindow.loadURL(
        buildErrorDataUrl(
          'Renderer interrupted',
          `Reason: ${details.reason}. Click below to reopen Windows Live Studio.`,
        ),
      );
    }
  });

  if (initialUrl) {
    mainWindow.loadURL(initialUrl);
  } else {
    mainWindow.loadURL(
      buildErrorDataUrl(
        'Application assets missing',
        'The bundled Studio UI (desktop/dist/index.html) was not found in this installer. Please rebuild the installer with npm run build first.',
      ),
    );
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  if (localServer) {
    try {
      localServer.close();
    } catch {
      // Ignore
    }
    localServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
