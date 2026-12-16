const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('desk', {
  act: (name, value) => ipcRenderer.invoke('action', name, value),
  onState: (callback) => ipcRenderer.on('state', (_, state) => callback(state)),
  onLook: (callback) => ipcRenderer.on('look', (_, x, y, hit) => callback(x, y, hit)),
  onBongoInput: (callback) => ipcRenderer.on('bongo-input', (_, ev) => callback(ev)),
  gesture: (name, grip) => ipcRenderer.send('gesture', name, grip),
})
