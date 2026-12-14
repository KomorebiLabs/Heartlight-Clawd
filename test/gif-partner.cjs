// Use existing project artwork as user-selected files, in a disposable Electron profile.
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const output = path.resolve(process.env.CLAWD_TEST_DIR || 'test-output')
fs.mkdirSync(output, { recursive: true })
const dir = fs.mkdtempSync(path.join(output, 'gif-'))
app.setPath('userData', dir)
app.setPath('sessionData', dir)
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'mock-claude')
fs.writeFileSync(
  path.join(dir, 'home.json'),
  JSON.stringify({ count: 1, mode: 'free', roam: false, social: false }),
)
const windows = (page) =>
  BrowserWindow.getAllWindows()
    .filter((w) => w.webContents.getURL().endsWith('/' + page + '.html'))
    .sort((a, b) => a.id - b.id)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function wait(check) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return
    await sleep(75)
  }
  throw Error('Timed out ' + check)
}
app.on('web-contents-created', (_, web) => {
  web.on('console-message', (_, details) => {
    if (details.level === 'error') console.error(details.message)
  })
})
async function run() {
  await import('../src/main.mjs')
  await app.whenReady()
  await wait(() => windows('pet')[0]?.isVisible())
  const primary = windows('pet')[0]
  await primary.webContents.executeJavaScript("window.desk.act('panel')")
  await wait(() => windows('home')[0]?.isVisible())
  const panel = windows('home')[0]
  const ui = (js) => panel.webContents.executeJavaScript(js)
  await wait(() =>
    ui(
      "document.querySelector('#gifSlot').options.length === 25 && document.querySelector('#member').options.length===1",
    ),
  )
  await ui(`document.querySelector('[data-tab=settings]').click()
    document.querySelector('#gifPanel').open=true
    window.input=document.querySelector('#gifFile')
    input.click=()=>{}
    window.choose=async (button, slot, b64)=>{
      const select=document.querySelector('#gifSlot')
      select.value=slot
      select.onchange()
      document.getElementById(button).click()
      const data=new DataTransfer()
      data.items.add(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],'user.gif',{type:'image/gif'}))
      input.files=data.files
      await input.onchange()
    };true`)
  const upload = (button, slot, id) => {
    const bytes = id
      ? fs.readFileSync(path.join(__dirname, '../assets/motion/' + id + '.gif'))
      : Buffer.from('not an image')
    return ui(
      'choose(' + [button, slot, bytes.toString('base64')].map((x) => JSON.stringify(x)).join(',') + ')',
    )
  }
  await upload('gifAdd', 'idle', null)
  assert.equal(windows('pet').length, 1)
  await upload('gifAdd', 'idle', 'tea_sip')
  await wait(() => windows('pet')[1]?.isVisible())
  const displayed = () =>
    windows('pet')[1].webContents.executeJavaScript(`(()=>{
    const image=document.querySelector('#art')
    return image.classList.contains('custom') && !image.hidden && image.naturalWidth && image.src
  })()`)
  await wait(displayed)
  const first = await displayed()
  assert.ok(first.includes('/partners/'))
  await wait(() => ui('document.querySelector("#gifPreview").naturalWidth > 0'))
  await ui("window.desk.act('setting',['plan','idle'])")
  await sleep(300)
  assert.equal(await displayed(), first)
  await upload('gifPick', 'work', 'desk_typing')
  await ui("window.desk.act('setting',['plan','desk_typing'])")
  await wait(async () => (await displayed()) && (await displayed()) !== first)
  const second = await displayed()
  await wait(() => ui('document.querySelector("#gifLive").textContent.includes("学习工作")'))
  await ui(`(async ()=>{
    const data = new DataTransfer()
    const bytes = Uint8Array.from(atob('${fs.readFileSync(path.join(__dirname, '../assets/motion/read_glasses.gif')).toString('base64')}'), c=>c.charCodeAt(0))
    for (const name of ['看书.gif','work.gif','unknown.gif'])
      data.items.add(new File([bytes],name,{type:'image/gif'}))
    const input=document.querySelector('#gifBatchFile')
    input.files=data.files
    await input.onchange()
  })()`)
  assert.match(await ui('document.querySelector("#gifNote").textContent'), /已补齐 1 项，跳过 2 项/)
  await ui("window.desk.act('setting',['plan','read_glasses'])")
  await wait(() => ui('document.querySelector("#gifLive").textContent.includes("看书")'))
  await wait(async () => (await displayed()) && ![first, second].includes(await displayed()))
  await ui(`const option=document.getElementById('gifSlot')
    option.value='read'
    option.onchange()
    document.getElementById('gifPanel').scrollIntoView()
    true`)
  const third = await displayed()
  await wait(() => ui('document.querySelector("#gifPreview").src === ' + JSON.stringify(third)))
  await upload('gifAppend', 'read', 'read_stack')
  await wait(() => ui("document.querySelector('#gifNext').textContent.includes('/ 2')"))
  await ui(`(async ()=>{
    const size = document.getElementById('gifScale'), gait=document.getElementById('gait')
    size.value='70'
    size.oninput()
    await size.onchange()
    gait.value='sway'
    await gait.onchange()
  })()`)
  const width = () =>
    windows('pet')[1].webContents.executeJavaScript('document.querySelector("#art").offsetWidth')
  await wait(async () => (await width()) === 78)
  assert.equal(await displayed(), third)
  await sleep(300)
  fs.writeFileSync(path.join(output, 'gif-panel.png'), (await panel.webContents.capturePage()).toPNG())
  await ui("document.getElementById('gifNext').click()")
  await wait(() =>
    ui(
      'document.querySelector("#gifPreview").src !== ' +
        JSON.stringify(third) +
        ' && document.querySelector("#gifPreview").naturalWidth>0',
    ),
  )
  const fourth = await ui('document.querySelector("#gifPreview").src')
  assert.equal(await displayed(), third)
  await ui("window.desk.act('setting',['plan','idle'])")
  await wait(async () => (await displayed()) === first)
  await ui("window.desk.act('setting',['plan','read_glasses'])")
  await wait(async () => (await displayed()) === fourth)
  await ui("document.querySelector('#gifRemove').click()")
  await wait(async () => (await displayed()) === third)
  await ui("document.querySelector('#gifClear').click()")
  await wait(async () => (await displayed()) === second)
  await ui("document.querySelector('[data-tab=home]').click()")
  await wait(() => ui('!document.querySelector("#gifPreview").hasAttribute("src")'))
  await ui("document.querySelector('[data-tab=settings]').click()")
  assert.equal(
    await primary.webContents.executeJavaScript("!!document.querySelector('#art.custom')"),
    false,
  )
  await ui("window.desk.act('setting',['count',1])")
  await ui("window.desk.act('setting',['count',2])")
  await wait(() => windows('pet')[1]?.isVisible())
  await ui("window.desk.act('select',1)")
  await ui("window.desk.act('setting',['plan','desk_typing'])")
  await wait(async () => (await displayed()) === second)
  await wait(
    () =>
      fs.existsSync(path.join(dir, 'partners')) && fs.readdirSync(path.join(dir, 'partners')).length === 4,
  )
  assert.equal(await width(), 78)
  assert.equal(await ui("document.getElementById('gait').value"), 'sway')
  await ui("document.querySelector('#gifReset').click()")
  await wait(async () => !(await displayed()))
  assert.equal(windows('pet').length, 2)
  console.log('PASS local GIF import, preview, batch matching, fallback, study, recall and reset')
  app.quit()
}
run().catch((error) => {
  console.error(error)
  app.exit(1)
})
