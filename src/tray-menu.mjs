import { modes, plans } from './presence.mjs'
import { toys } from './playground.mjs'
import { gatherings } from './gatherings.mjs'

export function buildTrayMenu({ Menu, company, active, pets, counts, action, openPanel, visible, quit }) {
  const p = company.prefs
  const life = active().life
  const run = (label, name, value) => ({ label, click: () => action(name, value) })
  const check = (label, key) => ({
    label,
    type: 'checkbox',
    checked: p[key],
    click: () => action('setting', [key, !p[key]]),
  })
  return Menu.buildFromTemplate([
    { label: '打开小屋  ·  ' + life.prefs.name, click: openPanel },
    run('✨ 听一句暖心话', 'careNow'),
    { type: 'separator' },
    {
      label: '桌宠数量',
      submenu: counts.map((n) => ({
        type: 'radio',
        label: n + ' 只',
        checked: p.count === n,
        click: () => action('setting', ['count', n]),
      })),
    },
    {
      label: '陪伴方式',
      submenu: Object.entries(modes).map(([id, label]) => ({
        type: 'radio',
        label,
        checked: id === p.mode,
        click: () => action('setting', ['mode', id]),
      })),
    },
    {
      label: '单独安排 · ' + life.prefs.name,
      submenu: Object.entries(plans).map(([id, label]) => ({
        type: 'radio',
        label,
        checked: id === life.prefs.plan,
        click: () => action('setting', ['plan', id]),
      })),
    },
    {
      label: '桌面游乐场',
      submenu: [
        ...Object.entries(toys).map(([id, label]) => run(label, 'activity', id)),
        { type: 'separator' },
        ...Object.entries(gatherings).map(([id, [label]]) => run(label, 'activity', id)),
        { type: 'separator' },
        run('结束活动', 'activity', 'stop'),
      ],
    },
    { label: '一起玩', enabled: p.count > 1, click: () => action('invite') },
    run('喂点好吃的', 'feed'),
    run('来一首', 'music'),
    run('随机变身', 'surprise'),
    run(life.asleep ? '睡醒啦' : '打个盹', 'nap'),
    { type: 'separator' },
    check('陪敲分身（Bongo 工位）', 'bongoEnabled'),
    check('键鼠穿透', 'pass'),
    check('暂停自主活动', 'paused'),
    check('显示家具', 'decor'),
    check('重力与抛接', 'gravity'),
    check('自由散步', 'roam'),
    check('迷你模式', 'mini'),
    check('保持置顶', 'top'),
    check('关闭气泡与声音', 'quiet'),
    { type: 'separator' },
    { label: !pets.hidden ? '暂时隐藏' : '显示桌宠', click: () => visible(pets.hidden) },
    run('回到主屏', 'reset'),
    { label: '退出', click: quit },
  ])
}
