// Reserve the two actors on the existing social clock. Only an idle pet
// can ask. The other may finish the last few seconds of its own story.
export function proposer(a, b, friends, now) {
  const busy = (m) => m.life.routine?.theme && m.life.routine.until > now
  for (const m of [a, b]) {
    if (busy(m) && (m.life.routine.more || m.life.routine.until - now > 8000)) return
  }
  const ready = (m, other) => !busy(m) && !m.life.mind.need && friends.willing(m, other)
  if (ready(a, b) && (!ready(b, a) || a.life.mind.m.social >= b.life.mind.m.social)) return a
  if (ready(b, a)) return b
}

function reply(guest, host, friends, title) {
  const { need } = guest.life.mind
  if (need === '休息') return ['emo_yawn', '有点困，晚点吧。']
  if (need === '餐点' && title !== '早餐分享') return ['life_cookie_jar', '让我先吃一口。']
  if (!friends.willing(guest, host)) return ['emo_shy', '我先在旁边看看。']
}

const openings = {
  换台电脑试试: '借你的电脑跑一下？',
  一键开工: '装好啦，试一下？',
  先给一只试用: '一起找个试用员？',
  第一封用户来信: '小黄鸭回信啦！',
  小黄鸭验收: '一起跑遍测试？',
  和好如初: '一起吃块饼干？',
  星空之约: '去看星星吗？',
}
export class Invitation {
  constructor(host, guest, title, now) {
    this.host = host
    this.guest = guest
    this.title = title
    this.phase = 'ask'
    this.until = now + 2400
    const beat = guest.life.routine
    this.finishing = beat?.theme && beat.until > now ? beat : null
    host.duet = { id: 'emo_nihao', text: openings[title] || '一起玩一会儿？', activity: '邀请 · ' + title }
    guest.duet = this.finishing || { id: 'idle', text: '' }
  }
  advance(now, friends) {
    if (now < this.until) return
    if (this.phase === 'declined' || this.phase === 'accepted') return this.phase
    const { host, guest, title, finishing } = this
    host.duet = { id: 'idle', text: '', activity: '等待回应' }
    if (finishing?.until > now) {
      this.phase = 'waiting'
      this.until = finishing.until
      guest.duet = { ...finishing, text: finishing.theme === '工作' ? '等我存个档。' : '等我一下呀。' }
      return
    }
    const refusal = reply(guest, host, friends, title)
    this.phase = refusal ? 'declined' : 'accepted'
    this.until = now + 2600
    const [id, text] = refusal || ['emo_high_five', finishing ? '忙完啦，走！' : '好呀，一起！']
    guest.duet = { id, text, activity: refusal ? '婉拒邀请' : '接受邀请' }
  }
}
