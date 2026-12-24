import { join } from 'node:path'

import { app, BrowserWindow, shell } from 'electron'

const WEB_PROTOCOLS = new Set(['http:', 'https:'])

export const createMainWindow = ({ hidden }: { hidden: boolean }): BrowserWindow => {
  const window = new BrowserWindow({
    title: 'Dojo',
    width: 1280,
    height: 800,
    // The 248px sidebar and the 360px chat must leave the lesson room to read.
    minWidth: 960,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    show: false,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      // Throttled, a window that never shows would stop its animation frames and timers.
      backgroundThrottling: !hidden,
    },
  })
  if (!hidden) window.once('ready-to-show', () => window.show())

  const devServerUrl = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']

  window.webContents.on('will-navigate', (event) => {
    if (devServerUrl !== undefined && isSameOrigin(event.url, devServerUrl)) return
    event.preventDefault()
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (devServerUrl !== undefined) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
  return window
}

const isWebUrl = (url: string): boolean => WEB_PROTOCOLS.has(URL.parse(url)?.protocol ?? '')

const isSameOrigin = (url: string, other: string): boolean =>
  URL.parse(url)?.origin === URL.parse(other)?.origin
