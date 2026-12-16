// Real Electron smoke test for the independent Bongo Clawd workstation renderer.
const { app, BrowserWindow, ipcMain } = require('electron')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')

const output = path.resolve(process.env.CLAWD_TEST_DIR || 'test-output')
fs.mkdirSync(output, { recursive: true })
const dir = fs.mkdtempSync(path.join(output, 'bongo-'))
app.setPath('userData', dir)
app.setPath('sessionData', dir)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

app.whenReady().then(async () => {
  const errors = []
  let readyFired = false
  ipcMain.handle('action', (_, name) => {
    if (name === 'bongoReady') readyFired = true
    if (name === 'bongoStats') return { total: 42, perMinute: 120 }
    return null
  })

  const win = new BrowserWindow({
    width: 300,
    height: 255,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: {
      preload: path.resolve('src/preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })
  win.webContents.on('console-message', (_, level, message) => {
    if (level >= 2) errors.push(message)
  })
  win.webContents.on('did-fail-load', (_, code, desc) => {
    errors.push(`did-fail-load ${code}: ${desc}`)
  })

  await win.loadFile(path.resolve('src/bongo.html'))
  for (let i = 0; i < 60 && !readyFired; i += 1) await sleep(50)
  assert.equal(readyFired, true, 'bongoReady action did not fire')

  win.webContents.send('state', {
    scale: 110,
    zoom: 1.1,
    accessory: 'cat-headphones',
    mirrored: true,
    stats: true,
    clickFade: true,
    translucent: false,
    bubbleLines: true,
    sleepEnabled: true,
    tuning: {
      freq: 'gentle',
      mood: 'cool',
      busyFx: false,
      idleEvents: false,
      sleepEnabled: false,
      sleepSeconds: 180,
    },
    night: false,
    paused: false,
    supported: true,
  })
  await sleep(150)

  win.webContents.send('bongo-input', { type: 'key', code: 'KeyA', down: true })
  await sleep(60)
  const pressedState = await win.webContents.executeJavaScript(`(() => {
    const svg = document.querySelector('#clawd-scene');
    const keyA = svg && svg.querySelector('#key-KeyA');
    const cat = svg && svg.querySelector('#cat-headphones-front');
    const glasses = svg && svg.querySelector('#clawd-sunglasses');
    const root = document.getElementById('clawd-desktop');
    const stage = document.getElementById('bongo-stage');
    const stats = document.querySelector('[data-statistics]');
    const total = document.querySelector('[data-statistics-total]')?.textContent;
    return {
      hasSvg: !!svg,
      keyDown: !!(keyA && keyA.classList.contains('is-down')),
      catShown: !!(cat && cat.getAttribute('display') !== 'none'),
      coolLocked: !!(glasses && glasses.getAttribute('display') === 'inline' && root.dataset.cool === 'locked'),
      mirrored: root.classList.contains('is-mirrored'),
      zoom: stage.style.getPropertyValue('--zoom'),
      statsVisible: !stats.hidden,
      total,
    };
  })()`)
  assert.equal(pressedState.hasSvg, true)
  assert.equal(pressedState.keyDown, true)
  assert.equal(pressedState.catShown, true)
  assert.equal(pressedState.coolLocked, true)
  assert.equal(pressedState.mirrored, true)
  assert.equal(pressedState.zoom, '1.1')
  assert.equal(pressedState.statsVisible, true)
  assert.equal(pressedState.total, '42')

  // Verify clicking the workstation turns it translucent and calm mode removes sunglasses & blocks busy
  win.webContents.send('state', {
    scale: 110,
    zoom: 1.1,
    accessory: 'cat-headphones',
    mirrored: false,
    stats: false,
    clickFade: true,
    translucent: false,
    bubbleLines: true,
    sleepEnabled: false,
    tuning: {
      freq: 'rare',
      mood: 'calm',
      busyFx: false,
      idleEvents: false,
      sleepEnabled: false,
      sleepSeconds: 300,
    },
    night: false,
    paused: false,
    supported: true,
  })
  await sleep(120)
  const calmAndFade = await win.webContents.executeJavaScript(`(() => {
    const root = document.getElementById('clawd-desktop');
    const scene = root.querySelector('.scene');
    const glasses = document.querySelector('#clawd-sunglasses');
    scene.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, clientX: 80, clientY: 80, bubbles: true }));
    const fadedOnDown = root.classList.contains('is-translucent');
    window.dispatchEvent(new PointerEvent('pointerup', { button: 0, pointerId: 1, clientX: 80, clientY: 80, bubbles: true }));
    const fadedAfterTap = root.classList.contains('is-translucent');
    return {
      glassesHidden: !glasses || glasses.getAttribute('display') === 'none',
      fadedOnDown,
      fadedAfterTap,
      busy: root.dataset.busy || '0',
    };
  })()`)
  assert.equal(calmAndFade.glassesHidden, true)
  assert.equal(calmAndFade.fadedOnDown, true)
  assert.equal(calmAndFade.fadedAfterTap, true)
  assert.equal(calmAndFade.busy, '0')

  win.webContents.send('bongo-input', { type: 'key', code: 'KeyA', down: false })
  await sleep(160)
  const released = await win.webContents.executeJavaScript(
    `document.querySelector('#key-KeyA')?.classList.contains('is-down')`,
  )
  assert.equal(released, false)
  assert.deepEqual(errors, [])

  win.destroy()
  try {
    fs.rmSync(dir, { recursive: true, force: true })
  } catch {}
  console.log('BONGO_ELECTRON_PASS')
  app.exit(0)
}).catch((err) => {
  console.error(err)
  app.exit(1)
})
