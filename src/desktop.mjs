import { app, dialog, globalShortcut } from 'electron'
import fs from 'node:fs'
import { readBackup } from './preferences.mjs'

export function shortcuts(enabled, action, show) {
  globalShortcut.unregisterAll()
  if (!enabled) return true
  const commands = {
    H: show,
    R: () => action('reset'),
    P: () => action('toggle', 'paused'),
    M: () => action('cycle'),
    T: () => action('toggle', 'pass'),
  }
  for (const [key, fn] of Object.entries(commands)) {
    if (!globalShortcut.register('Control+Alt+Shift+' + key, fn)) {
      globalShortcut.unregisterAll()
      return false
    }
  }
  return true
}
const login = { path: process.execPath, args: app.isPackaged ? [] : [app.getAppPath()] }
export function loginSetting(enabled) {
  if (process.platform !== 'win32') return false
  if (enabled !== undefined)
    app.setLoginItemSettings({ ...login, name: 'KomorebiClawd', openAtLogin: enabled })
  return app.getLoginItemSettings(login).openAtLogin
}
export async function backup(panel, company, catalog, restore, savePath, gifs) {
  const filters = [{ name: '裹着心的光存档', extensions: ['json'] }]
  if (!restore) {
    const { filePath } = await dialog.showSaveDialog(panel, {
      filters,
      defaultPath: 'Komorebi-backup.json',
    })
    if (!filePath) return
    const home = company.snapshot()
    const json = JSON.stringify({ format: 'komorebi-clawd-v1', home }, null, 2)
    const { total, missing } = await gifs.transfer(home, filePath, false)
    fs.writeFileSync(filePath, json)
    if (!total) return '已导出记忆和布局。'
    return (
      '已导出存档，动图保存在旁边的 partners 文件夹。' +
      (missing ? '其中 ' + missing + ' 张无法复制。' : '')
    )
  }
  const { filePaths } = await dialog.showOpenDialog(panel, { filters, properties: ['openFile'] })
  if (!filePaths.length) return
  const home = readBackup(fs.readFileSync(filePaths[0], 'utf8'), catalog)
  const { response } = await dialog.showMessageBox(panel, {
    message: '恢复此存档并重新启动？',
    detail: '将先在存档目录备份当前资料。快捷键和 Claude 联动需要重新开启。',
    buttons: ['取消', '恢复'],
    defaultId: 0,
    cancelId: 0,
  })
  if (!response) return
  const { missing } = await gifs.transfer(home, filePaths[0], true)
  if (missing) {
    const result = await dialog.showMessageBox(panel, {
      message: '有 ' + missing + ' 张动图缺失或损坏，仍要恢复吗？',
      detail: '可以先取消，补齐存档旁的 partners 文件夹。继续恢复会自动改用可用的外观。',
      buttons: ['取消', '继续恢复'],
      defaultId: 0,
      cancelId: 0,
    })
    if (!result.response) return
  }
  fs.writeFileSync(savePath + '.' + Date.now() + '.bak', JSON.stringify(company.snapshot()))
  return home
}
