// Preload em CommonJS: exigido quando a janela roda com sandbox ativado.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  readData: () => ipcRenderer.invoke('data:read'),
  writeItems: (payload) => ipcRenderer.invoke('items:write', payload),
  writeHistory: (history) => ipcRenderer.invoke('history:write', history),
  openDataFolder: () => ipcRenderer.invoke('data:open-folder'),
});
