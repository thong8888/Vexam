const { app, BrowserWindow, globalShortcut } = require('electron')
const fs = require('fs')
const path = require('path')

function loadConfig() {
  const candidates = [
    path.join(path.dirname(process.execPath), 'kiosk-config.json'),
    path.join(__dirname, 'kiosk-config.json'),
  ]
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'))
    } catch {}
  }
  return {}
}

const cfg = loadConfig()
const EXAM_URL = process.env.VEXAM_URL || cfg.examUrl || 'http://localhost'
const EXIT_SHORTCUT = process.env.VEXAM_EXIT_SHORTCUT || cfg.exitShortcut || 'Ctrl+Shift+Q'

function createWindow() {
  const win = new BrowserWindow({
    fullscreen: true,
    kiosk: true,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  })

  win.loadURL(EXAM_URL)

  // Block common escape shortcuts in kiosk mode
  const blocked = ['Alt+Tab', 'Alt+F4', 'Ctrl+W', 'Ctrl+R', 'F5', 'F11', 'F12']
  for (const key of blocked) {
    try { globalShortcut.register(key, () => {}) } catch {}
  }
  try {
    globalShortcut.register(EXIT_SHORTCUT, () => {
      app.isQuitting = true
      app.quit()
    })
  } catch {}

  win.on('close', (e) => {
    if (!app.isQuitting) e.preventDefault()
  })
}

app.whenReady().then(createWindow)

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})
