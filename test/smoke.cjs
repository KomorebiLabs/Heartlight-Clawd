// Electron integration test. Its home, Claude config and snapshots stay under the test output.
const { app, BrowserWindow, clipboard } = require('electron')
const { execFile } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const output = path.resolve(process.env.CLAWD_TEST_DIR || 'test-output')
fs.mkdirSync(output, { recursive: true })
const home = fs.mkdtempSync(path.join(output, 'profile-'))
app.setPath('userData', home)
app.setPath('sessionData', home)
let copied
clipboard.writeText = (text) => {
  copied = text
}
process.env.CLAUDE_CONFIG_DIR = path.join(home, 'mock-claude')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const errors = []
app.on('web-contents-created', (_, web) => {
  web.on('console-message', (_, details) => {
    if (details.level === 'error') {
      errors.push(details.message)
      console.error(details)
    }
  })
  web.on('did-fail-load', (_, code, reason) => {
    errors.push(reason)
    console.error(code, reason)
  })
})
const wait = async (fn) => {
  for (let count = 0; count < 100; count++) {
    if (await fn()) return
    await sleep(100)
  }
  throw new Error('Timed out: ' + fn)
}
const snap = async (w, name) => {
  await sleep(280)
  const file = path.join(output, name + '.png')
  fs.writeFileSync(file, (await w.webContents.capturePage()).toPNG())
}
async function run() {
  await import('../src/main.mjs')
  await app.whenReady()
  const find = (page) =>
    BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith(page + '.html'))
  const allPets = () =>
    BrowserWindow.getAllWindows()
      .filter((w) => w.webContents.getURL().endsWith('pet.html'))
      .sort((a, b) => a.id - b.id)
  await wait(
    () => allPets().length === 2 && allPets().every((w) => w.isVisible() && !w.webContents.isLoading()),
  )
  assert.equal(find('home'), undefined)
  const [pet, pal] = allPets()
  await pal.webContents.executeJavaScript("window.desk.act('tap','hand')")
  await pet.webContents.executeJavaScript("window.desk.act('panel')")
  await wait(() => find('home')?.isVisible())
  const panel = find('home')
  const ui = (js) => panel.webContents.executeJavaScript(js)
  const actor = (js) => pet.webContents.executeJavaScript(js)
  const click = (sel) => ui('document.querySelector(' + JSON.stringify(sel) + ').click()')
  const act = (name, value) =>
    ui('window.desk.act(' + JSON.stringify(name) + ',' + JSON.stringify(value) + ')')
  await wait(() => ui('!!document.querySelector("#scene svg")'))
  assert.equal((await act('catalog')).length, 440)
  console.log('Loaded', panel.getBounds(), pet.getBounds())
  await snap(panel, 'home')
  await snap(pet, 'hello')
  await click('[data-act=feed]')
  await wait(() => actor('document.querySelector("#art").naturalWidth>0'))
  await snap(pet, 'snack')
  await click('#openJournal')
  assert.equal(await ui('document.querySelectorAll("#actions img[src]").length'), 0)
  await wait(() =>
    ui('document.querySelector("#memoryArt").naturalWidth>0 && !!document.querySelector(".pin")'),
  )
  await click('.pin')
  await wait(() => ui('document.querySelector(".pin").textContent==="★"'))
  await click('[data-book=pins]')
  assert.equal(await ui('document.querySelectorAll(".moment").length'), 1)
  await click('[data-book=stamps]')
  assert.equal(await ui('document.querySelectorAll(".stamp.earned").length'), 1)
  await click('[data-book=days]')
  await click('#returnJournal')
  assert.equal(await ui('document.querySelectorAll("#actions img[src]").length'), 4)
  assert.equal(await ui('document.querySelector("#memoryArt").hasAttribute("src")'), false)
  await click('[data-tab=gallery]')
  await snap(panel, 'gallery')
  assert.equal(await ui('document.querySelectorAll(".tile").length'), 12)
  await click('.star')
  await click('#stars')
  assert.equal(await ui('document.querySelectorAll(".tile").length'), 1)
  await click('.tile')
  await click('[data-tab=settings]')
  await act('setting', ['autoSleep', false])
  await act('setting', ['count', 5])
  await wait(() => allPets().length === 5 && allPets().every((w) => !w.webContents.isLoading()))
  await act('select', 1)
  await act('setting', ['name', '布蕾'])
  await act('setting', ['hat', 'halo'])
  await act('setting', ['count', 1])
  assert.equal(allPets().length, 1)
  await act('setting', ['count', 2])
  await wait(() => allPets().length === 2 && allPets().every((w) => !w.webContents.isLoading()))
  await act('invite')
  await wait(() => allPets()[1].webContents.executeJavaScript('!document.getElementById("talk").hidden'))
  await snap(pet, 'pair-a')
  await snap(allPets()[1], 'pair-b')
  await click('[data-hat=wizard-hat]')
  await snap(panel, 'settings')
  await snap(pet, 'hat')
  await click('[data-tab=company]')
  await click('[data-mode=study]')
  await wait(() => actor('document.getElementById("art").src.endsWith("dev_laptop_front.gif")'))
  await click('[data-mode=rest]')
  await wait(() => actor('document.getElementById("actor").style.width==="86px"'))
  await click('[data-mode=free]')
  await wait(() => actor('document.getElementById("actor").style.width==="112px"'))
  await click('#pantry summary')
  await click('[data-snack=life_apple_crunch]')
  await wait(() => actor('document.getElementById("art").src.endsWith("life_apple_crunch.gif")'))
  await click('#friends button')
  await wait(() => ui('!document.getElementById("stopActivity").disabled'))
  await click('[data-group=stop]')
  await click('#pantry summary')
  await act('select', 1)
  await act('feed', 'life_cake_strawberry')
  await act('select', 0)
  await click('#openJournal')
  await wait(() =>
    ui(
      'document.querySelectorAll("#journalWho option").length===3 && document.querySelector("#memoryArt").naturalWidth>0',
    ),
  )
  await snap(panel, 'journal')
  await ui(
    'document.querySelector("#journalWho").value="1";document.querySelector("#journalWho").dispatchEvent(new Event("change"))',
  )
  assert.equal(await ui('document.querySelector("#memoryBy").textContent'), '布蕾')
  await click('[data-tab=company]')
  await ui(
    "document.getElementById('plan').value='life_paint_easel';document.getElementById('plan').dispatchEvent(new Event('change'))",
  )
  await wait(() => actor('document.getElementById("art").src.endsWith("life_paint_easel.gif")'))
  await click('[data-group=picnic]')
  await wait(() => ui('document.getElementById("feedback").textContent.includes("河边野餐")'))
  await click('[data-group=stop]')
  for (const kind of ['plane', 'balloon', 'ball']) {
    await click('[data-group=' + kind + ']')
    await wait(() => find('toy')?.isVisible())
    const w = find('toy')
    await wait(() =>
      w.webContents.executeJavaScript(
        'document.images[0].naturalWidth>0 && document.images[0].src.endsWith("' + kind + '.svg")',
      ),
    )
    const x = w.getBounds().x
    await sleep(850)
    assert.notEqual(w.getBounds().x, x)
    if (kind === 'ball') {
      await snap(panel, 'company')
      await w.webContents.executeJavaScript('window.desk.gesture("start")')
      await sleep(100)
      const holding = w.getBounds()
      await sleep(140)
      assert.deepEqual(w.getBounds(), holding)
      await w.webContents.executeJavaScript('window.desk.gesture("end")')
      await sleep(250)
      assert.notDeepEqual(w.getBounds(), holding)
    }
    await click('[data-group=stop]')
    await wait(() => !find('toy'))
  }
  await wait(() => actor('document.getElementById("art").src.endsWith("life_paint_easel.gif")'))
  await act('setting', ['plan', ''])
  await click('[data-mode=auto]')
  await click('[data-tab=settings]')
  await click('[data-key=mini]')
  assert.equal(pet.getBounds().height, 140)
  await click('[data-key=mini]')
  await click('[data-tab=company]')
  await act('setting', ['trait', 'scholar'])
  await click('#inspect summary')
  await ui('document.getElementById("stats").scrollIntoView()')
  await wait(() => ui('document.getElementById("stats").textContent.includes("学霸")'))
  await snap(panel, 'inspect')
  await click('[data-tab=settings]')
  await act('setting', ['size', 80])
  assert.equal(pet.getBounds().height, 144)
  await act('setting', ['size', 112])
  await act('setting', ['pace', 45])
  await act('setting', ['pass', true])
  await act('setting', ['pass', false])
  await click('#build')
  await wait(() => ui('document.getElementById("map").offsetWidth>200'))
  const draw = async (kind, x, y, x2, y2) => {
    await click('[data-tool=' + kind + ']')
    const box = await ui('document.querySelector("#map").getBoundingClientRect().toJSON()')
    const send = (type, s, t) =>
      panel.webContents.sendInputEvent({
        type,
        x: Math.round(box.x + box.width * s),
        y: Math.round(box.y + box.height * t),
        button: 'left',
        clickCount: 1,
      })
    send('mouseDown', x, y)
    send('mouseMove', x2, y2)
    send('mouseUp', x2, y2)
    await sleep(100)
  }
  await draw('zone', 0.08, 0.1, 0.92, 0.94)
  await draw('floor', 0.15, 0.65, 0.75, 0.65)
  await draw('avoid', 0.68, 0.16, 0.86, 0.45)
  await draw('bed', 0.3, 0.55, 0.3, 0.55)
  await draw('pot', 0.51, 0.54, 0.51, 0.54)
  await draw('swing', 0.75, 0.83, 0.75, 0.83)
  await click('#saveRoom')
  await wait(() => find('decor')?.isVisible())
  await wait(() =>
    find('decor').webContents.executeJavaScript(
      'document.images.length===3&&Array.from(document.images).every(i=>i.naturalWidth>0)',
    ),
  )
  await snap(panel, 'layout')
  await snap(find('decor'), 'decor')
  await click('#back')
  await click('[data-tab=company]')
  await click('#pantry summary')
  await ui('document.getElementById("pantry").scrollIntoView({block:"end"})')
  await snap(panel, 'companions')
  await wait(() => ui('document.querySelectorAll("[data-place]").length===3'))
  await sleep(850)
  await click('[data-place=swing]')
  await wait(() => actor('document.getElementById("art").src.endsWith("emo_happy_skip.gif")'))
  await wait(() =>
    find('decor').webContents.executeJavaScript(
      'document.querySelector(".seat").getAnimations().length===1',
    ),
  )
  await click('[data-tab=settings]')
  await act('setting', ['mode', 'present'])
  await wait(() => !panel.isVisible() && !pet.isVisible() && !find('decor'))
  await act('setting', ['mode', 'free'])
  await actor('window.desk.act("panel")')
  await wait(() => pet.isVisible() && panel.isVisible())
  await act('setting', ['rooms', {}])
  await act('reset')
  await wait(() => !find('decor'))
  await click('#demo')
  await wait(() => actor('document.querySelector("#art").src.endsWith("code_thinking.gif")'))
  await click('#end')
  const privateConfig = path.join(home, 'claude-session.json')
  assert.equal(fs.existsSync(privateConfig), false)
  await act('link', true)
  assert.ok(copied.includes(privateConfig))
  const hook = JSON.parse(fs.readFileSync(privateConfig)).hooks.PreToolUse[0].hooks[0]
  await new Promise((resolve, reject) => {
    const [shell, args] =
      process.platform === 'win32'
        ? ['powershell.exe', ['-NoProfile', '-Command', hook.command]]
        : ['sh', ['-c', hook.command]]
    const child = execFile(shell, args, (err) => (err ? reject(err) : resolve()))
    child.stdin.end(
      JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 'demo-hook', tool_name: 'Write' }),
    )
  })
  await wait(() => actor('document.querySelector("#art").src.endsWith("desk_typing.gif")'))
  await act('link', false)
  assert.equal(fs.existsSync(privateConfig), false)
  await click('[data-tab=arcade]')
  await click('#jump')
  await snap(panel, 'runner')
  await wait(() => ui('document.getElementById("record").textContent!=="最高分 0"'))
  await click('[data-tab=home]')
  const reply = await act('chat', '我好累')
  assert.match(reply, /陪你/)
  await click('#focus')
  await wait(() => ui('document.getElementById("focus").textContent==="结束"'))
  await click('#focus')
  await actor('window.desk.gesture("start")')
  await wait(() => actor('document.querySelector("#art").src.endsWith("drag.svg")'))
  await actor('window.desk.gesture("end")')
  await wait(() => {
    const state = JSON.parse(fs.readFileSync(path.join(home, 'home.json')))
    return state.high > 0 && state.focusEnd === 0 && state.pace === 45
  })
  const saved = JSON.parse(fs.readFileSync(path.join(home, 'home.json')))
  assert.equal(saved.count, 2)
  assert.equal(saved.companions[0].name, '布蕾')
  assert.equal(saved.companions[0].hat, 'halo')
  assert.ok(saved.companions[0].bond > 0)
  assert.equal(saved.hat, 'wizard-hat')
  assert.equal(saved.favorites.length, 1)
  assert.equal(saved.journal.pins.length, 1)
  assert.ok(!JSON.stringify(saved.journal).includes('我好累'))
  assert.ok(saved.high > 0)
  assert.equal(saved.focusEnd, 0)
  await act('setting', ['plan', 'read_glasses'])
  await act('setting', ['mode', 'present'])
  await sleep(11000)
  await wait(() => allPets().length === 0)
  await act('setting', ['mode', 'free'])
  await wait(() => allPets().length === 2 && allPets().every((w) => w.isVisible()))
  const restored = allPets()[0].webContents
  await wait(() =>
    restored.executeJavaScript(
      'document.getElementById("art").src.endsWith("read_glasses.gif") && document.getElementById("art").naturalWidth > 0',
    ),
  )
  await restored.executeJavaScript('window.desk.act("tap","head")')
  await wait(() =>
    restored.executeJavaScript('document.getElementById("actor").classList.contains("jump")'),
  )
  assert.equal(fs.existsSync(process.env.CLAUDE_CONFIG_DIR), false)
  assert.deepEqual(errors, [])
  console.log('PASS smoke', saved.high)
  app.quit()
}
setTimeout(() => {
  console.error('Smoke timeout')
  app.exit(1)
}, 75000).unref()
run().catch((error) => {
  console.error(error)
  app.exit(1)
})
