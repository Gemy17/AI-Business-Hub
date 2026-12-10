const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  setTheme: (dark) => ipcRenderer.invoke('theme:set', dark),
  onUpdate: (cb) => {
    const l = (_e, s) => cb(s)
    ipcRenderer.on('update-status', l)
    return () => ipcRenderer.removeListener('update-status', l)
  },
})
