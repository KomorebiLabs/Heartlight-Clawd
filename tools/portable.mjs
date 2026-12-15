import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const runtime = path.resolve(process.argv[2] || path.join(root, 'node_modules/electron/dist'))
const target = path.resolve(process.argv[3] || path.join(root, 'dist/Clawd-Windows-x64'))
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const win = fs.existsSync(path.join(runtime, 'electron.exe'))
const binary = win ? 'electron.exe' : 'electron'
if (
  !fs.existsSync(path.join(runtime, binary)) ||
  fs.readFileSync(path.join(runtime, 'version'), 'utf8').trim() !== pkg.devDependencies.electron
)
  throw Error('Use extracted Electron ' + pkg.devDependencies.electron + ' for Windows or Linux')
if (fs.existsSync(target)) throw Error('Select a new output directory: ' + target)
fs.cpSync(runtime, target, { recursive: true })
fs.renameSync(path.join(target, binary), path.join(target, win ? 'Clawd.exe' : 'Clawd'))
fs.rmSync(path.join(target, 'resources/default_app.asar'), { force: true })
const app = path.join(target, 'resources/app')
fs.mkdirSync(app, { recursive: true })
for (const entry of [
  'package.json',
  'package-lock.json',
  'assets',
  'partners',
  'src',
  'vendor',
  'notices',
  'test',
  'tools',
  'preview',
  'README.md',
]) {
  const srcPath = path.join(root, entry)
  if (fs.existsSync(srcPath)) fs.cpSync(srcPath, path.join(app, entry), { recursive: true })
}
// Koffi ships several prebuilds. Keep only the target ABI and its MIT notice.
if (win) {
  const lib = path.join(root, 'node_modules/koffi')
  const dest = path.join(app, 'node_modules/koffi')
  for (const entry of ['index.js', 'package.json', 'LICENSE.txt', 'build/koffi/win32_x64']) {
    fs.cpSync(path.join(lib, entry), path.join(dest, entry), { recursive: true })
  }
}
fs.copyFileSync(path.join(root, 'README.md'), path.join(target, '使用说明.md'))
console.log('Packaged', pkg.version, 'in', target)
