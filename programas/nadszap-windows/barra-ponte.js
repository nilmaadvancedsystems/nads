const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('barra', {
  agir: acao => ipcRenderer.send('barra', acao),
  selo: url => ipcRenderer.send('selo', url),
  aoMudar: f => ipcRenderer.on('estado', (_e, d) => f(d)),
  aoContar: f => ipcRenderer.on('contar', (_e, n) => f(n)),
});
