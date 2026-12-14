// Electron exercise with a disposable home. No native window inspection.
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const output = path.resolve(process.env.CLAWD_TEST_DIR || 'test-output')
fs.mkdirSync(output, { recursive: true })
const dir = fs.mkdtempSync(path.join(output, 'renderers-'))
app.setPath('userData', dir)
app.setPath('sessionData', dir)
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'mock-claude')
fs.writeFileSync(
  path.join(dir, 'home.json'),
  JSON.stringify({ count: 5, mode: 'free', social: false, roam: false, autoSleep: false, perch: false }),
)
const windows = () =>
  BrowserWindow.getAllWindows()
    .filter((w) => w.webContents.getURL().endsWith('/pet.html'))
    .sort((a, b) => a.id - b.id)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function ready(count) {
  for (let n = 0; n < 100; n++) {
    const pets = windows()
    if (pets.length === count && pets.every((w) => w.isVisible() && !w.webContents.isLoading())) return pets
    await sleep(100)
  }
  throw Error('Timed out loading ' + count + ' pets')
}
const processes = (wins) => new Set(wins.map((w) => w.webContents.getOSProcessId())).size
async function run() {
  await import('../src/main.mjs')
  await app.whenReady()
  const first = await ready(5)
  assert.equal(processes(first), 1)
  for (const win of first) {
    assert.equal(win.isFocusable(), false)
    assert.equal(await win.webContents.executeJavaScript('typeof window.desk.act'), 'function')
  }
  assert.equal(await first[0].webContents.executeJavaScript("!!window.open('home.html','other')"), false)
  const play = ['read_glasses', 'life_apple_crunch', 'desk_typing', 'tea_sip', 'dev_rubber_duck']
  await Promise.all(
    first.map((w, i) => w.webContents.executeJavaScript("window.desk.act('play','" + play[i] + "')")),
  )
  await sleep(400)
  for (const [i, w] of first.entries()) {
    const displayed = await w.webContents.executeJavaScript('document.querySelector("#art").src')
    assert.ok(displayed.endsWith('/' + play[i] + '.gif'), displayed)
  }
  const set = (n) =>
    first[0].webContents.executeJavaScript("window.desk.act('setting',['count'," + n + '])')
  await set(1)
  await ready(1)
  for (const n of [5, 1, 4, 2, 5]) await set(n)
  const next = await ready(5)
  assert.equal(processes(next), 1)
  // A denied popup must still leave the new member with a working window.
  await set(4)
  await ready(4)
  first[0].webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  await set(5)
  const mixed = await ready(5)
  assert.equal(processes(mixed), 2)
  assert.equal(await mixed[4].webContents.executeJavaScript('typeof window.desk.act'), 'function')
  // Inject only a lifecycle notification; never kill a renderer process.
  mixed[1].webContents.emit('render-process-gone', {}, { reason: 'crashed' })
  const recovered = await ready(5)
  assert.ok(mixed.every((w) => w.isDestroyed()))
  assert.equal(processes(recovered), 5)
  await recovered[3].webContents.executeJavaScript("window.desk.act('tap','head')")
  console.log('PASS shared startup, independent actions, resize churn, blocked popup and isolated recovery')
  app.quit()
}
run().catch((error) => {
  console.error(error)
  app.quit()
  process.exitCode = 1
})
