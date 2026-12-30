import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.join(__dirname, '..', '..');

// ---------------------------------------------------------------------------
// Persistência 100% local: um arquivo JSON na pasta de dados do usuário
// (%APPDATA%/Roleta de Itens/roleta-dados.json). Sem servidor, sem internet,
// sem módulos nativos.
// ---------------------------------------------------------------------------
const MAX_HISTORY = 20;
const DEFAULT_DATA = () => ({ version: 1, meta: { itemChancePercent: 50 }, items: {}, history: [] });
let DATA_FILE;
let data = DEFAULT_DATA();

function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

function sanitizeItems(obj) {
  const out = {};
  Object.entries(obj || {}).forEach(([name, q]) => {
    const n = String(name).trim();
    const qty = parseInt(q, 10);
    if (n && !isNaN(qty) && qty >= 0) out[n] = qty;
  });
  return out;
}

function sanitizeMeta(m) {
  const p = parseInt(m && m.itemChancePercent, 10);
  return { itemChancePercent: isNaN(p) ? 50 : clamp(p, 0, 100) };
}

function sanitizeHistory(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter(h => h && typeof h.label === 'string')
    .slice(0, MAX_HISTORY)
    .map(h => ({ label: h.label, isNone: !!h.isNone, time: String(h.time || '') }));
}

// Converte o formato antigo (itens.txt) para o novo
function parseLegacyTxt(raw) {
  const items = {};
  let icp = null, probItem = null, probNone = null;
  raw.split(/\r?\n/).forEach(line => {
    const t = line.trim();
    if (!t) return;
    const num = () => parseInt(t.split('=')[1], 10);
    if (t.startsWith('#itemChancePercent=')) { if (!isNaN(num())) icp = num(); return; }
    if (t.startsWith('#probItem=')) { if (!isNaN(num())) probItem = num(); return; }
    if (t.startsWith('#probNone=')) { if (!isNaN(num())) probNone = num(); return; }
    if (t.startsWith('#')) return;
    const idx = t.lastIndexOf(':');
    if (idx <= 0) return;
    items[t.slice(0, idx)] = t.slice(idx + 1);
  });
  if (icp === null && probItem && probNone) icp = Math.round(probItem / (probItem + probNone) * 100);
  return { meta: sanitizeMeta({ itemChancePercent: icp ?? 50 }), items: sanitizeItems(items) };
}

function writeDataFile() {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  if (fs.existsSync(DATA_FILE)) fs.copyFileSync(DATA_FILE, DATA_FILE + '.bak');
  fs.renameSync(tmp, DATA_FILE); // troca atômica: nunca deixa o arquivo pela metade
}

function loadDataFile() {
  DATA_FILE = path.join(app.getPath('userData'), 'roleta-dados.json');
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

  for (const file of [DATA_FILE, DATA_FILE + '.bak']) {
    if (!fs.existsSync(file)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
      data = {
        version: 1,
        meta: sanitizeMeta(parsed.meta),
        items: sanitizeItems(parsed.items),
        history: sanitizeHistory(parsed.history),
      };
      if (file !== DATA_FILE) { console.warn('[DADOS] arquivo principal inválido, restaurado do backup'); writeDataFile(); }
      console.log('[DADOS] carregado de', file);
      return;
    } catch (e) {
      console.warn('[DADOS] não foi possível ler', file, e.message);
    }
  }

  // Primeira execução: importa itens.txt antigo, se existir
  const legacyCandidates = [path.join(process.cwd(), 'itens.txt'), path.join(APP_ROOT, 'itens.txt')];
  const legacy = legacyCandidates.find(f => fs.existsSync(f));
  data = DEFAULT_DATA();
  if (legacy) {
    try {
      Object.assign(data, parseLegacyTxt(fs.readFileSync(legacy, 'utf-8')));
      console.log('[DADOS] itens importados de', legacy);
    } catch (e) { console.warn('[DADOS] falha ao importar', legacy, e.message); }
  }
  writeDataFile();
}

// ---------------------------------------------------------------------------
// Janela
// ---------------------------------------------------------------------------
async function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // O app nunca navega para fora: links externos vão para o navegador do sistema
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
  await win.loadFile(path.join(APP_ROOT, 'index.html'));
}

app.whenReady().then(() => {
  // Offline de verdade: nada nesta versão acessa a internet
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_pedido, responder) => responder({ cancel: true }),
  );
  try { loadDataFile(); } catch (e) { console.error('[DADOS] erro ao iniciar armazenamento', e); }
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ---------------------------------------------------------------------------
// IPC (usado por preload.cjs)
// ---------------------------------------------------------------------------
ipcMain.handle('data:read', () => {
  try { return { ok: true, ...data, dataFile: DATA_FILE }; }
  catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('items:write', (_evt, payload) => {
  try {
    data.items = sanitizeItems(payload && payload.items);
    data.meta = sanitizeMeta(payload && payload.meta);
    writeDataFile();
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('history:write', (_evt, history) => {
  try {
    data.history = sanitizeHistory(history);
    writeDataFile();
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('data:open-folder', () => shell.openPath(path.dirname(DATA_FILE)));
