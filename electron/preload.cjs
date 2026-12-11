const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  setTheme: (dark, bar) => ipcRenderer.invoke('theme:set', dark, bar || null),
  scanWebsite: (url) => ipcRenderer.invoke('site:scan', url),
  onScanProgress: (cb) => {
    const l = (_e, p) => cb(p)
    ipcRenderer.on('site:progress', l)
    return () => ipcRenderer.removeListener('site:progress', l)
  },
  tutorial: {
    login: (o) => ipcRenderer.invoke('tai:login', o),
    forget: (key) => ipcRenderer.invoke('tai:forget', key),
    scan: (o) => ipcRenderer.invoke('tai:scan', o),
    preview: (o) => ipcRenderer.invoke('tai:preview', o),
    pick: (o) => ipcRenderer.invoke('tai:pick', o),
    readFolder: () => ipcRenderer.invoke('tai:folder'),
    onProgress: (cb) => {
      const l = (_e, p) => cb(p)
      ipcRenderer.on('tai:progress', l)
      return () => ipcRenderer.removeListener('tai:progress', l)
    },
  },
  onUpdate: (cb) => {
    const l = (_e, s) => cb(s)
    ipcRenderer.on('update-status', l)
    return () => ipcRenderer.removeListener('update-status', l)
  },
})
