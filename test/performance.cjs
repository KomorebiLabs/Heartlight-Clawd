// Run with Electron in a private profile. The real pets and their saved plans
// stay out of the sample. PSS is available on Linux; working sets count shared pages.
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const output = path.resolve(process.env.CLAWD_TEST_DIR || 'test-output')
fs.mkdirSync(output, { recursive: true })
const home = fs.mkdtempSync(path.join(output, 'performance-'))
app.setPath('userData', home)
app.setPath('sessionData', home)
process.env.CLAUDE_CONFIG_DIR = path.join(home, 'mock-claude')
const setup = {
  count: 1,
  mode: 'free',
  plan: 'read_glasses',
  position: { cx: 130, bottom: 600 },
  companions: Array.from({ length: 4 }, (_, i) => ({
    plan: 'read_glasses',
    position: { cx: 370 + i * 240, bottom: 600 },
  })),
  roam: false,
  autoSleep: false,
  fullQuiet: false,
}
fs.writeFileSync(path.join(home, 'home.json'), JSON.stringify(setup))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const windows = () => BrowserWindow.getAllWindows()
const pets = () => windows().filter((w) => w.webContents.getURL().endsWith('pet.html'))
const pss = process.platform === 'linux'
function memory(m) {
  if (!pss) return m.memory.workingSetSize
  const report = fs.readFileSync('/proc/' + m.pid + '/smaps_rollup', 'utf8')
  return Number(report.match(/^Pss:\s+(\d+)/m)[1])
}
async function measure(count, stage) {
  const active = pets()
  if (active.length !== (stage === 'hidden' ? 0 : count)) throw Error('Unexpected visible pet count')
  const pids = new Set(active.map((w) => w.webContents.getOSProcessId()))
  await Promise.all(
    active.map(async (w) => {
      let status
      for (let retry = 0; retry < 30; retry++) {
        status = await w.webContents.executeJavaScript(`({
        visible:!document.hidden, width:document.querySelector("#art").naturalWidth,
        asset:document.querySelector("#art").src.split('/').pop()
      })`)
        if (w.isVisible() && status.visible && status.width > 0 && status.asset === 'read_glasses.gif')
          return
        await sleep(100)
      }
      throw Error('Reader not displayed ' + JSON.stringify([w.id, w.getBounds(), status]))
    }),
  )
  const cpu = process.cpuUsage()
  const samples = []
  const petSamples = []
  for (let i = 0; i < 3; i++) {
    await sleep(4000)
    let petKB = 0
    const kb = app.getAppMetrics().reduce((sum, m) => {
      const size = memory(m)
      if (pids.has(m.pid)) petKB += size
      return sum + size
    }, 0)
    petSamples.push(Math.round(petKB / 1024))
    samples.push(Math.round(kb / 1024))
  }
  const delta = process.cpuUsage(cpu)
  console.log({
    count,
    stage,
    renderers: pids.size,
    petMiB: petSamples,
    mainCpuMs: Math.round((delta.user + delta.system) / 1000),
    [pss ? 'pssMiB' : 'sumWorkingSetMiB']: samples,
  })
}
async function run() {
  await import('../src/main.mjs')
  await app.whenReady()
  await sleep(1800)
  const set = (key, value) =>
    pets()[0].webContents.executeJavaScript(
      'window.desk.act("setting",' + JSON.stringify([key, value]) + ')',
    )
  for (const count of [1, 3, 5]) {
    await set('count', count)
    await sleep(6000)
    if (pets().length !== count) throw Error('Unexpected pet count')
    await measure(count, 'reading')
  }
  await set('mode', 'present')
  await sleep(12000)
  await measure(5, 'hidden')
  app.emit('second-instance')
  await sleep(1500)
  windows()
    .find((w) => w.webContents.getURL().endsWith('home.html'))
    ?.close()
  await sleep(2750)
  if (pets().filter((w) => w.isVisible()).length !== 5) throw Error('Failed to restore pets')
  await measure(5, 'resume')
  app.quit()
}
run().catch((error) => {
  console.error(error)
  app.exit(1)
})
