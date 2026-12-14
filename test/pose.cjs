// Isolated Electron window with the real preload, artwork and renderer.
// Freeze the automatic dip midway so a drag always interrupts the same frame.
const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const output = path.resolve(process.env.CLAWD_TEST_DIR || 'test-output')
fs.mkdirSync(output, { recursive: true })
const profile = fs.mkdtempSync(path.join(output, 'pose-'))
app.setPath('userData', profile)
app.setPath('sessionData', profile)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const src = path.join(__dirname, '../src')
async function run() {
  await app.whenReady()
  ipcMain.handle('action', () => {})
  const win = new BrowserWindow({
    width: 210,
    height: 176,
    frame: false,
    transparent: true,
    focusable: false,
    webPreferences: { preload: path.join(src, 'preload.cjs'), sandbox: true, contextIsolation: true },
  })
  const web = win.webContents
  const errors = []
  web.on('console-message', (_, details) => {
    if (details.level === 'error') errors.push(details.message)
  })
  await win.loadFile(path.join(src, 'pet.html'))
  const js = (code) => web.executeJavaScript(code)
  async function wait(code) {
    for (let i = 0; i < 100; i++) {
      if (await js(code)) return
      await sleep(30)
    }
    throw Error('Timeout ' + code)
  }
  const send = (id, extra = {}, state = {}) => {
    const basic = ['idle', 'roam', 'drag'].includes(id)
    web.send('state', {
      layout: { size: 112, top: 64 },
      prefs: {},
      member: 2,
      facing: 1,
      view: { id, asset: basic ? 'assets/' + id + '.svg' : 'assets/motion/' + id + '.gif', ...extra },
      ...state,
    })
  }
  await wait('!document.hidden')
  await js(`window.art=document.getElementById('art')
    window.rect=()=>JSON.stringify(document.querySelector('#actor').getBoundingClientRect())
    window.sprite=()=>document.querySelector('#art')
    window.dips=()=>document.querySelector('#pose').getAnimations()
    window.previous=()=>document.getElementById('outgoing')
    window.pauseDip=false
    const originalAnimate=Element.prototype.animate
    Element.prototype.animate=function(frames,opts){
      const a=originalAnimate.call(this,frames,opts)
      if(window.pauseDip && opts.fill==='forwards'){a.pause();a.currentTime=opts.duration*0.8}
      if(window.pauseFade && (this.id==='outgoing'||this.id==='art')){
        a.pause();a.currentTime=opts.duration/2
      }
      if(window.freezePickup && this.id==='pose'){a.pause();a.currentTime=opts.duration*.35}
      return a
    }
    true`)
  send('read_glasses')
  await wait('sprite().naturalWidth>0')
  const before = await js('rect()')
  // Keep a decode pending longer than the old transition. The visible pose
  // stays neutral. A cancelled decoder cannot replace a more recent gesture.
  await js(`window.originalDecode=Image.prototype.decode
    Image.prototype.decode=function(){
      return new Promise(done=>{window.resumeDecode=done})
    };true`)
  send('desk_typing')
  await wait('!!window.resumeDecode')
  await sleep(200)
  assert.ok(await js('!dips().length && sprite().src.endsWith("read_glasses.gif")'))
  send('drag')
  await wait('sprite().src.endsWith("drag.svg")')
  await js('Image.prototype.decode=window.originalDecode;window.resumeDecode()')
  await sleep(180)
  assert.ok(await js('sprite().src.endsWith("drag.svg") && !previous()'))
  send('read_glasses', { story: '午后读书' })
  await wait('sprite().src.endsWith("read_glasses.gif") && !previous() && !dips().length')
  await js('window.pauseFade=true;window.pauseDip=true')
  send('read_doze', { story: '午后读书' })
  await wait('dips().some(a=>a.playState==="paused")')
  assert.equal(await js('dips()[0].effect.getTiming().duration'), 110)
  await js('window.pauseDip=false;dips()[0].finish()')
  await wait('previous() && sprite().src.endsWith("read_doze.gif")')
  assert.equal(await js('document.querySelectorAll("#art").length'), 1)
  assert.ok(await js('previous().src.endsWith("read_glasses.gif") && previous().naturalWidth>0'))
  assert.ok(await js('[sprite(),previous()].every(el=>{const o=+getComputedStyle(el).opacity;return o>0&&o<1})'))
  await js('window.old=previous();window.pauseFade=false;window.freezePickup=true')
  send('drag', { grip: { x: 0.75, y: 0.625 } })
  await wait('sprite().src.endsWith("drag.svg") && dips().some(a=>a.playState==="paused")')
  assert.ok(await js('!previous() && !window.old.hasAttribute("src") && !sprite().getAnimations().length'))
  assert.equal(await js('rect()'), before)
  // Compute the grip from both the animated art and its fixed outer frame.
  assert.ok(await js(`(()=>{
    const a=document.querySelector('#actor').getBoundingClientRect(),b=sprite().getBoundingClientRect()
    return Math.abs(a.x+.75*a.width-b.x-.75*b.width)<.1 && Math.abs(a.y+.625*a.height-b.y-.625*b.height)<.1
  })()`))
  send('drag')
  await wait('!dips().length && !document.querySelector("#pose").style.transformOrigin')
  send('emo_relieved', { serial: 1, landing: true })
  await wait('sprite().src.endsWith("emo_relieved.gif") && dips().some(a=>a.playState==="paused")')
  assert.ok(await js('!document.getElementById("actor").classList.contains("jump")'))
  await js('window.freezePickup=false')
  send('read_glasses')
  await wait('sprite().src.endsWith("read_glasses.gif") && !previous() && !dips().length')
  await js('window.pauseDip=true')
  send('life_apple_crunch', { story: '点心' })
  await wait('dips().some(a=>a.playState==="paused")')
  assert.equal(await js('rect()'), before)
  assert.ok(await js('sprite().src.endsWith("read_glasses.gif") && sprite().naturalWidth>0'))
  send('drag')
  await wait('sprite().src.endsWith("drag.svg") && sprite().naturalWidth>0')
  await sleep(350)
  assert.ok(await js('sprite().src.endsWith("drag.svg") && dips().length===0'))
  assert.equal(await js('rect()'), before)
  send('roam', {}, { facing: -1 })
  await wait('getComputedStyle(sprite()).transform.startsWith("matrix(-1")')
  send('idle', {}, { impact: 900 })
  await wait('sprite().hidden && !sprite().hasAttribute("src")')
  assert.equal(await js('rect()'), before)
  await js('window.pauseDip=false')
  send('desk_typing')
  await wait('sprite().src.endsWith("desk_typing.gif") && sprite().naturalWidth>0')
  await wait('dips().length===0')
  assert.equal(await js('getComputedStyle(sprite()).transform'), 'none')
  await js('window.saved=sprite();true')
  send('desk_typing', { serial: 10 })
  await wait('document.getElementById("actor").classList.contains("jump")')
  assert.ok(await js('window.saved===sprite()'))
  assert.equal(await js('rect()'), before)
  send('idle', {}, { still: true })
  await wait('!document.getElementById("still").hidden')
  assert.equal(await js('document.getAnimations().length'), 0)
  assert.equal(await js('document.querySelectorAll("#art").length'), 1)
  send('read_glasses')
  await wait('sprite().src.endsWith("read_glasses.gif") && sprite().naturalWidth>0')
  await js('window.pauseDip=true')
  send('desk_typing', { theme: '工作' })
  await wait('dips().some(a=>a.playState==="paused")')
  assert.equal(await js('dips()[0].effect.getTiming().duration'), 165)
  win.hide()
  await wait('document.hidden && !sprite().hasAttribute("src")')
  send('life_apple_crunch')
  await sleep(100)
  assert.ok(await js('!sprite().hasAttribute("src")'))
  win.showInactive()
  await wait(
    '!document.hidden && sprite().src.endsWith("life_apple_crunch.gif") && sprite().naturalWidth>0',
  )
  assert.equal(await js('rect()'), before)
  assert.deepEqual(errors, [])
  console.log('PASS pose at device scale', await js('devicePixelRatio'))
  app.quit()
}
run().catch((e) => {
  console.error(e)
  app.exit(1)
})
