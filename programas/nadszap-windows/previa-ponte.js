const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('previa', { aoDesenhar: f => ipcRenderer.on('previa', (_e, d) => f(d)), fazer: acao => ipcRenderer.send('previa', acao) });
