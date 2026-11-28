const { app, BrowserWindow, globalShortcut } = require('electron')

const EXAM_URL = process.env.VEXAM_URL || 'http://localhost'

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

  win.on('close', (e) => {
    if (!app.isQuitting) e.preventDefault()
  })
}

app.whenReady().then(createWindow)

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})
