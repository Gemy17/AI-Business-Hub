const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  setTheme: (dark, bar) => ipcRenderer.invoke('theme:set', dark, bar || null),
  scanWebsite: (url) => ipcRenderer.invoke('site:scan', url),
  getFont: (name) => ipcRenderer.invoke('font:get', name),
  siteWordmark: (url) => ipcRenderer.invoke('site:wordmark', url),
  siteEntries: (url) => ipcRenderer.invoke('site:entries', url),
  pulseFrame: (url) => ipcRenderer.invoke('pulse:frame', url),
  pulseInject: (url, code) => ipcRenderer.invoke('pulse:inject', { url, code }),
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
  access: {
    probe: (url) => ipcRenderer.invoke('access:probe', url),
    start: (o) => ipcRenderer.invoke('access:start', o),
    answer: (o) => ipcRenderer.invoke('access:answer', o),
    setup: (o) => ipcRenderer.invoke('access:setup', o),
    back: (o) => ipcRenderer.invoke('access:back', o),
    manual: (o) => ipcRenderer.invoke('access:manual', o),
    cancel: (key) => ipcRenderer.invoke('access:cancel', key),
    hints: () => ipcRenderer.invoke('access:hints'),
    forget: (key) => ipcRenderer.invoke('access:forget', key),
    secure: () => ipcRenderer.invoke('access:secure'),
    read: (o) => ipcRenderer.invoke('access:read', o),
    onProgress: (cb) => {
      const l = (_e, p) => cb(p)
      ipcRenderer.on('access:progress', l)
      return () => ipcRenderer.removeListener('access:progress', l)
    },
  },
  marketing: {
    status: (o) => ipcRenderer.invoke('social:status', o),
    connect: (o) => ipcRenderer.invoke('social:connect', o),
    setTarget: (o) => ipcRenderer.invoke('social:target', o),
    forget: (o) => ipcRenderer.invoke('social:forget', o),
    post: (o) => ipcRenderer.invoke('social:post', o),
    cancel: () => ipcRenderer.invoke('social:cancel'),
    hasFile: (o) => ipcRenderer.invoke('social:hasFile', o),
    pickVideo: () => ipcRenderer.invoke('mkt:video'),
    pdf: (o) => ipcRenderer.invoke('mkt:pdf', o),
    keepRunning: (on) => ipcRenderer.invoke('bg:keep', on),
  },
  canva: {
    status: (o) => ipcRenderer.invoke('canva:status', o),
    connect: (o) => ipcRenderer.invoke('canva:connect', o),
    forget: (o) => ipcRenderer.invoke('canva:forget', o),
    designs: (o) => ipcRenderer.invoke('canva:designs', o),
    exportPng: (o) => ipcRenderer.invoke('canva:export', o),
    send: (o) => ipcRenderer.invoke('canva:send', o),
    blank: (o) => ipcRenderer.invoke('canva:blank', o),
  },
  onUpdate: (cb) => {
    const l = (_e, s) => cb(s)
    ipcRenderer.on('update-status', l)
    return () => ipcRenderer.removeListener('update-status', l)
  },
})
