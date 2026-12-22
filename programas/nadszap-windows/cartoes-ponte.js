const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('app', {
  aoDesenhar: f => ipcRenderer.on('desenhar', (_e, d) => f(d)),
  agir: p => ipcRenderer.invoke('agir', p),
  altura: h => ipcRenderer.send('altura', h),
});
