// Desktop app shell. Loads the built app from disk and keeps itself up to date
// from the GitHub releases of this repo (electron-updater).
const { app, BrowserWindow, ipcMain, nativeTheme, shell, dialog, Tray, Menu } = require('electron')
const path = require('node:path')
const { autoUpdater } = require('electron-updater')
const { scanSite, fontByName, siteWordmark, siteEntries } = require('./scan.cjs')
const tutorial = require('./tutorial.cjs')
const access = require('./access.cjs')
const social = require('./social.cjs')
const canva = require('./canva.cjs')

const isMac = process.platform === 'darwin'
let win
let tray = null
let keepRunning = false
let quitting = false
const framed = new Set()

function overlay(dark) {
  return { color: dark ? '#0A0A0A' : '#FFFFFF', symbolColor: dark ? '#F5F5F4' : '#0A0A0A', height: 60 }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0A0A0A' : '#FFFFFF',
    title: 'AI Business Hub',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 18, y: 18 } } : { titleBarOverlay: overlay(nativeTheme.shouldUseDarkColors) }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  win.once('ready-to-show', () => win.show())
  // Marketing AI: with scheduled posts, closing the window keeps the Hub running in the tray so they still go out.
  win.on('close', (e) => { if (keepRunning && !quitting && process.platform === 'win32') { e.preventDefault(); win.hide(); showTray() } })
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  // Links to websites open in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  // Visitor Pulse's Design preview shows the business's real website in a frame. Only for sites the owner
  // asked to preview, drop the headers that forbid showing them in a frame.
  win.webContents.session.webRequest.onHeadersReceived((d, cb) => {
    let headers = d.responseHeaders
    try {
      const h = new URL(d.url).hostname.replace(/^www\./, '')
      if (d.resourceType === 'subFrame' && framed.has(h)) {
        headers = {}
        for (const [k, v] of Object.entries(d.responseHeaders || {})) {
          const key = k.toLowerCase()
          if (key === 'x-frame-options') continue
          if (key === 'content-security-policy') { headers[k] = v.map((x) => x.split(';').filter((p) => !/^\s*frame-ancestors/i.test(p)).join(';')); continue }
          headers[k] = v
        }
      }
    } catch {}
    cb({ responseHeaders: headers })
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url) }
  })
}

// ---- Auto-update ----
const send = (status, extra = {}) => win && !win.isDestroyed() && win.webContents.send('update-status', { status, ...extra })
autoUpdater.autoDownload = true
autoUpdater.autoInstallOnAppQuit = true
autoUpdater.on('checking-for-update', () => send('checking'))
autoUpdater.on('update-available', (i) => send('downloading', { version: i.version }))
autoUpdater.on('update-not-available', () => send('latest'))
autoUpdater.on('download-progress', (p) => send('downloading', { percent: Math.round(p.percent) }))
autoUpdater.on('update-downloaded', (i) => send('ready', { version: i.version }))
autoUpdater.on('error', (e) => send('error', { message: String(e && e.message || e).slice(0, 200) }))
const check = () => { if (app.isPackaged) autoUpdater.checkForUpdates().catch(() => {}) }

ipcMain.handle('font:get', async (_e, name) => {
  try { return { ok: true, result: await fontByName(name) } } catch (err) { return { ok: false, error: String(err && err.message || err).slice(0, 200) } }
})
ipcMain.handle('site:wordmark', async (_e, url) => {
  try { return { ok: true, result: await siteWordmark(url) } } catch (err) { return { ok: false, error: String(err && err.message || err).slice(0, 200) } }
})
ipcMain.handle('site:entries', async (_e, url) => {
  try { return { ok: true, result: await siteEntries(url) } } catch (err) { return { ok: false, error: String(err && err.message || err).slice(0, 200) } }
})
// Visitor Pulse: let the Design preview show this website in a frame, and put the pop-up on it.
const hostOnly = (u) => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, '') } catch { return '' } }
ipcMain.handle('pulse:frame', (_e, url) => { const h = hostOnly(String(url || '')); if (h) framed.add(h); return { ok: !!h } })
ipcMain.handle('pulse:inject', async (e, o) => {
  const host = hostOnly(String(o && o.url || ''))
  if (!host || !framed.has(host)) return { ok: false, error: 'Not allowed' }
  const frames = e.sender.mainFrame.framesInSubtree.filter((f) => f !== e.sender.mainFrame && hostOnly(f.url) === host)
  for (const f of frames) { try { await f.executeJavaScript(String(o.code || '')) } catch {} }
  return { ok: true, result: frames.length }
})
ipcMain.handle('site:scan', async (e, url) => {
  const progress = (p) => { if (!e.sender.isDestroyed()) e.sender.send('site:progress', p) }
  try { return { ok: true, result: await scanSite(url, progress) } }
  catch (err) { return { ok: false, error: String(err && err.message || err).slice(0, 200) } }
})
// Tutorial AI: sign in as each type of user, read their pages, preview on the real site.
const safe = (fn) => async (...a) => { try { return { ok: true, result: await fn(...a) } } catch (err) { return { ok: false, error: String(err && err.message || err).slice(0, 200) } } }
ipcMain.handle('tai:login', safe((_e, o) => tutorial.login(o || {})))
ipcMain.handle('tai:forget', safe((_e, key) => tutorial.forget(key)))
ipcMain.handle('tai:scan', safe((e, o) => tutorial.scan(o || {}, (p) => { if (!e.sender.isDestroyed()) e.sender.send('tai:progress', p) })))
ipcMain.handle('tai:preview', safe((_e, o) => tutorial.preview(o || {})))
ipcMain.handle('tai:pick', safe((_e, o) => tutorial.pick(o || {})))
ipcMain.handle('tai:folder', safe(() => tutorial.readFolder(win)))
// Shared sign-ins for every tool (passwords stay encrypted in here, never sent to the screens).
ipcMain.handle('access:probe', safe((_e, url) => access.probe(url)))
ipcMain.handle('access:start', safe((_e, o) => access.start(o || {})))
ipcMain.handle('access:answer', safe((_e, o) => access.answer(o || {})))
ipcMain.handle('access:setup', safe((_e, o) => access.setupAnswer(o || {})))
ipcMain.handle('access:back', safe((_e, o) => access.back(o || {})))
ipcMain.handle('access:manual', safe((_e, o) => access.manual(o || {})))
ipcMain.handle('access:cancel', safe((_e, key) => access.cancel(key)))
ipcMain.handle('access:read', safe((e, o) => access.read(o || {}, (p) => { if (!e.sender.isDestroyed()) e.sender.send('access:progress', p) })))
ipcMain.handle('access:hints', safe(() => access.hints()))
ipcMain.handle('access:forget', safe((_e, key) => access.forget(key)))
ipcMain.handle('access:secure', safe(() => access.canEncrypt()))
// ---- Marketing AI ----
ipcMain.handle('social:status', safe((_e, o) => social.status(o || {})))
ipcMain.handle('social:connect', safe((_e, o) => social.connect(o || {})))
ipcMain.handle('social:target', safe((_e, o) => social.setTarget(o || {})))
ipcMain.handle('social:forget', safe((_e, o) => social.forget(o || {})))
ipcMain.handle('social:post', safe((_e, o) => social.post(o || {})))
ipcMain.handle('social:cancel', safe(() => social.cancelSignIn()))
ipcMain.handle('social:hasFile', safe((_e, o) => social.hasFile(o || {})))
ipcMain.handle('canva:status', safe((_e, o) => canva.status(o || {})))
ipcMain.handle('canva:connect', safe((_e, o) => canva.connect(o || {})))
ipcMain.handle('canva:forget', safe((_e, o) => canva.forget(o || {})))
ipcMain.handle('canva:designs', safe((_e, o) => canva.designs(o || {})))
ipcMain.handle('canva:export', safe((_e, o) => canva.exportPng(o || {})))
ipcMain.handle('canva:send', safe((_e, o) => canva.send(o || {})))
ipcMain.handle('canva:blank', safe((_e, o) => canva.blank(o || {})))
ipcMain.handle('mkt:video', safe(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Pick a video', properties: ['openFile'], filters: [{ name: 'Videos', extensions: ['mp4', 'mov', 'm4v', 'webm'] }] })
  if (r.canceled || !r.filePaths[0]) return null
  const fs = require('node:fs')
  return { path: r.filePaths[0], name: path.basename(r.filePaths[0]), size: fs.statSync(r.filePaths[0]).size }
}))
// A print-ready PDF of a flyer: the picture fills the page at its real paper size.
ipcMain.handle('mkt:pdf', safe(async (_e, o) => {
  const { image, wmm, hmm, name } = o || {}
  if (!/^data:image\/(png|jpeg);base64,/.test(String(image || ''))) throw new Error('No picture')
  const r = await dialog.showSaveDialog(win, { title: 'Save flyer as PDF', defaultPath: String(name || 'flyer.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
  if (r.canceled || !r.filePath) return null
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
  const html = `<html><head><style>@page{size:${Number(wmm)}mm ${Number(hmm)}mm;margin:0}html,body{margin:0}img{display:block;width:${Number(wmm)}mm;height:${Number(hmm)}mm}</style></head><body><img src="${image}"></body></html>`
  await w.loadURL('data:text/html;base64,' + Buffer.from(html).toString('base64'))
  const pdf = await w.webContents.printToPDF({ printBackground: true, pageSize: { width: Number(wmm) / 25.4, height: Number(hmm) / 25.4 }, margins: { marginType: 'none' } })
  w.destroy()
  require('node:fs').writeFileSync(r.filePath, pdf)
  shell.showItemInFolder(r.filePath)
  return r.filePath
}))
ipcMain.handle('bg:keep', (_e, on) => { keepRunning = !!on; if (!keepRunning && tray) { tray.destroy(); tray = null } return keepRunning })
function showTray() {
  if (tray) return
  tray = new Tray(path.join(__dirname, '..', 'build', 'icon.png'))
  tray.setToolTip('AI Business Hub is running, so your scheduled posts go out')
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open AI Business Hub', click: () => { win.show(); win.focus() } }, { type: 'separator' }, { label: 'Quit', click: () => { quitting = true; app.quit() } }]))
  tray.on('click', () => { win.show(); win.focus() })
}
app.on('before-quit', () => { quitting = true })

ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, packaged: app.isPackaged }))
ipcMain.handle('update:check', () => { if (!app.isPackaged) { send('latest'); return } check() })
ipcMain.handle('update:install', () => autoUpdater.quitAndInstall(false, true))
const HEX = /^#[\da-f]{6}$/i
ipcMain.handle('theme:set', (_e, dark, bar) => {
  const custom = bar && HEX.test(bar.color) && HEX.test(bar.symbol) ? bar : null
  if (win && !isMac) { try { win.setTitleBarOverlay(custom ? { color: custom.color, symbolColor: custom.symbol, height: 60 } : overlay(!!dark)) } catch {} }
  if (win) win.setBackgroundColor(custom ? custom.color : dark ? '#0A0A0A' : '#FFFFFF')
})

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('com.aibusinesshub.app')
    createWindow()
    setTimeout(check, 4000)
    setInterval(check, 60 * 60 * 1000)
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
  })
  app.on('window-all-closed', () => { if (!isMac) app.quit() })
}
