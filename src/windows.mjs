import { createRequire } from 'node:module'

const GWL_EXSTYLE = -20
const WS_EX_TRANSPARENT = 0x00000020
const WS_EX_TOOLWINDOW = 0x00000080
const WS_EX_APPWINDOW = 0x00040000
const WS_EX_LAYERED = 0x00080000
const WS_EX_NOACTIVATE = 0x08000000

// Skip IME popups, floating toolbars, non-activating HUDs and click-through overlays
// using only Win32 extended style flags, without inspecting window titles or processes.
export function skipWindowStyle(ex) {
  const flags = ex >>> 0
  const app = (flags & WS_EX_APPWINDOW) !== 0
  if (!app && (flags & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)) !== 0) return true
  if ((flags & (WS_EX_LAYERED | WS_EX_TRANSPARENT)) === (WS_EX_LAYERED | WS_EX_TRANSPARENT)) return true
  return false
}

// Per-monitor physical coordinates are converted once at the Electron boundary.
// Never ask for titles, text, executable paths or screenshots.
export function windowReader(screen, ffi = createRequire(import.meta.url)('koffi')) {
  const user = ffi.load('user32.dll')
  const dwm = ffi.load('dwmapi.dll')
  const foreground = user.func('void* __stdcall GetForegroundWindow()')
  const shell = user.func('void* __stdcall GetShellWindow()')
  const visible = user.func('int __stdcall IsWindowVisible(void *hwnd)')
  const iconic = user.func('int __stdcall IsIconic(void *hwnd)')
  const exists = user.func('int __stdcall IsWindow(void *hwnd)')
  const zoomed = user.func('int __stdcall IsZoomed(void *hwnd)')
  const exStyle = user.func('int32_t __stdcall GetWindowLongW(void *hwnd, int nIndex)')
  const owner = user.func('uint32_t __stdcall GetWindowThreadProcessId(void *hwnd, void *pid)')
  const rectangle = user.func('int __stdcall GetWindowRect(void *hwnd, void *rect)')
  const attribute = dwm.func(
    'int __stdcall DwmGetWindowAttribute(void *hwnd, uint32_t id, void *out, uint32_t bytes)',
  )
  const pid = Buffer.alloc(4),
    rect = Buffer.alloc(16)
  let previous = null,
    handles = new Map(),
    prior = new Map()
  function read(handle, own = false) {
    if (!handle) return null
    owner(handle, pid)
    // Opening our own control panel should not drop a pet from its resting place.
    if (pid.readUInt32LE() === process.pid) {
      if (!own) return null
      handle = previous
    }
    const desktop = shell()
    if (
      !handle ||
      (desktop && ffi.address(handle) === ffi.address(desktop)) ||
      !visible(handle) ||
      iconic(handle) ||
      (exStyle && skipWindowStyle(exStyle(handle, GWL_EXSTYLE)))
    )
      return null
    if (attribute(handle, 9, rect, 16) !== 0 && !rectangle(handle, rect)) return null
    const x = rect.readInt32LE(0),
      y = rect.readInt32LE(4)
    const bounds = screen.screenToDipRect(null, {
      x,
      y,
      width: rect.readInt32LE(8) - x,
      height: rect.readInt32LE(12) - y,
    })
    if (bounds.width < 220 || bounds.height < 140) return null
    if (own) previous = handle
    const id = String(ffi.address(handle))
    if (!own) handles.set(id, handle)
    return { id, ...bounds, maximized: !!zoomed(handle) }
  }
  const current = () => read(foreground(), true)
  // Check only a missing support, using the handle captured during enumeration.
  // Occlusion and changes of focus alone do not indicate a closed window.
  current.status = (id) => {
    const handle = handles.get(id) ?? prior.get(id)
    if (!handle) return 'unknown'
    if (!exists(handle)) return 'closed'
    return iconic(handle) ? 'minimized' : 'covered'
  }
  let enumerate
  current.list = () => {
    if (!enumerate) {
      ffi.proto('int __stdcall ClawdEnum(void *window, intptr_t data)')
      enumerate = user.func('int __stdcall EnumWindows(ClawdEnum *callback, intptr_t data)')
    }
    prior = handles
    handles = new Map()
    const out = [],
      flag = Buffer.alloc(4)
    enumerate((h) => {
      const r = read(h)
      if (r && (attribute(h, 14, flag, 4) !== 0 || !flag.readUInt32LE())) out.push(r)
      else if (r) handles.delete(r.id)
      return out.length < 12 ? 1 : 0
    }, 0)
    return out
  }
  return current
}

// Compare against the whole monitor including the taskbar, not its work area.
export function coversDisplay(rect, display) {
  return !!rect && ['x', 'y', 'width', 'height'].every((k) => Math.abs(rect[k] - display[k]) <= 2)
}
