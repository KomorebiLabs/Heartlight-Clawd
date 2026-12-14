import { winner } from './temper.mjs'
import { gatherings, causes, Friendships } from './gatherings.mjs'
import { Relay, toys } from './playground.mjs'
import { replies } from './stories.mjs'
import { duets, chooseDuet } from './duets.mjs'
import { isFridayAfternoon } from './care.mjs'
import { Invitation, proposer } from './invitation.mjs'
export const scenes = Object.values(duets)

function available(a, now, manual) {
  const l = a.life
  return (
    !a.drag &&
    (manual || a.duet || !(now < a.socialAfter)) &&
    !a.body.seat &&
    !l.prefs.nap &&
    (manual || a.duet || !l.prefs.plan) &&
    !l.asleep &&
    !l.sessions.size &&
    (!a.body.motion || a.body.motion.type === 'walk') &&
    (manual || !(l.reaction?.until > now))
  )
}
export class Social {
  constructor(now, random = Math.random, records, journal) {
    this.journal = journal
    this.friends = new Friendships(records)
    this.groupAt = now + 48000
    this.change = 0
    this.next = now + 12500
    this.random = random
    this.lastReply = -Infinity
    this.index = Math.floor(random() * scenes.length)
    this.round = 0
  }
  stop(now, finished = false) {
    if (!this.pair) return
    if (finished)
      for (const a of this.pair) {
        const mate = this.pair.find((b) => b !== a)
        const text = mate
          ? '和' + mate.life.prefs.name + (this.pair.length > 2 ? '等伙伴' : '') + ' · ' + this.title
          : this.title
        a.life.mind.play(this.kind, now, text)
        if (this.title === '争一争') a.life.mind.shift({ mood: -16 })
        if (this.title === '和好如初') a.life.mind.shift({ mood: 10 })
        if (this.title === '早餐分享') a.life.mind.shift({ hunger: -18 })
        if (this.title === '安静陪伴') a.life.mind.shift({ energy: 15 })
      }
    if (finished && this.pair.length > 1) {
      this.friends.remember(this.pair, this.kind, this.title)
      this.change++
    }
    if (finished) this.journal?.activity(now, this.pair, this.title, this.pair[0].duet.id, this.friends)
    this.request = this.relay = this.kind = this.title = null
    for (const a of this.pair) {
      if (a.body.motion?.type === 'walk') a.body.motion = null
      a.duet = null
      a.life.next = now + 3000 + this.random() * 6000
    }
    this.pair = null
    this.next = now + ((60000 + this.random() * 40000) * 2) / (this.level || 2)
  }
  invite(actors, p, now, host = null, target = null) {
    if (actors.length < 2 || p.focusEnd || (!host && (!p.social || now < this.next))) return false
    this.level = p.activityLevel
    if (!target) this.next = now + 8500
    const pairs = []
    const sorted = (target ? [host, target] : [...actors]).sort((a, b) => a.body.b.x - b.body.b.x)
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i],
        b = sorted[i + 1]
      if (host && host !== a && host !== b) continue
      if (!available(a, now, host) || !available(b, now, host)) continue
      if (!host && !proposer(a, b, this.friends, now)) continue
      if (a.body.area.x !== b.body.area.x || a.body.area.y !== b.body.area.y) continue
      if (Math.abs(a.body.b.y - b.body.b.y) > 24) continue
      if ((!p.roam || p.mini) && b.body.b.x - a.body.b.x > 310) continue
      pairs.push([a, b])
    }
    if (!pairs.length) return false
    if (target) this.stop(now)
    const pending =
      pairs.find(([a, b]) => this.friends.get(a, b)?.next) ||
      (!host && this.round % 2 === 0 && pairs.find(([a, b]) => this.friends.get(a, b)?.sequel))
    const familiar =
      !host &&
      this.round % 3 === 1 &&
      pairs.find(
        ([a, b]) => this.friends.companion(a, actors) === b || this.friends.companion(b, actors) === a,
      )
    if (!pending && !host && this.round % 3 === 2) {
      const lead = pairs[0][0],
        mind = lead.life.mind
      const kind = isFridayAfternoon(now)
        ? 'friday'
        : mind.trait === 'imp'
          ? 'prank'
          : p.autoToys && winner(mind.m.toys)
      if (
        kind &&
        pairs[0].every((a) => !a.life.routine?.theme && !a.life.mind.need) &&
        this.friends.willing(lead, pairs[0][1]) &&
        this.friends.willing(pairs[0][1], lead) &&
        this.gather(kind, actors, p, now, lead)
      ) {
        this.round++
        return true
      }
    }
    const preferred = pairs
      .slice()
      .sort(([a, b], [c, d]) => this.friends.priority(c, d) - this.friends.priority(a, b))[0]
    pairs.sort(
      (x, y) =>
        Math.max(...y.map((a) => a.life.mind.m.social)) - Math.max(...x.map((a) => a.life.mind.m.social)),
    )
    this.pair = pending || familiar || (this.round % 3 === 2 ? preferred : pairs[this.round % pairs.length])
    this.round++
    const [a, b] = this.pair
    const record = this.friends.get(a, b)
    this.title = chooseDuet(this.pair, record, this.index++)
    this.scene = duets[this.title]
    // Keep the same roles across a move, a quarrel or a restart.
    const leader =
      record?.next === this.title
        ? record.initiator
        : record?.sequel === this.title
          ? record.lead
          : undefined
    if (leader === b.id) this.pair.reverse()
    this.start = null
    this.lastPhase = null
    for (const member of this.pair) {
      member.body.motion = null
      if (!member.life.routine?.theme) member.life.routine = null
    }
    if (!host) {
      const asker = proposer(a, b, this.friends, now)
      const guest = asker === a ? b : a
      // The legacy fast pace goes straight to a mutually welcome duet.
      if (
        p.pace !== 4 ||
        guest.life.routine ||
        guest.life.mind.need ||
        !this.friends.willing(guest, asker)
      ) {
        this.request = new Invitation(asker, guest, this.title, now)
        return true
      }
    }
    this.meet(p, target && actors)
    this.advance(now, p)
    return true
  }
  meet(p, obstacles) {
    const [a, b] = [...this.pair].sort((a, b) => a.body.b.x - b.body.b.x)
    for (const member of this.pair) {
      member.life.reaction = member.life.routine = null
      member.duet = { id: 'idle', text: '' }
    }
    if (p.roam && !p.mini) {
      const gap = Math.round((a.body.b.height - 64) * 0.96)
      const distance = b.body.b.x - a.body.b.x
      const blocked =
        obstacles &&
        obstacles.some(
          (m) =>
            m.body.b.x > a.body.b.x && m.body.b.x < b.body.b.x && Math.abs(m.body.b.y - a.body.b.y) < gap,
        )
      if (distance > gap + 20 && !blocked) {
        const delta = (distance - gap) / 2
        a.body.walk(a.body.b.x + delta, Math.max(110, delta / 3))
        b.body.walk(b.body.b.x - delta, Math.max(110, delta / 3))
      }
    }
  }
  gather(kind, actors, p, now, host, manual = false) {
    const toy = Object.hasOwn(toys, kind)
    if (!toy && !Object.hasOwn(gatherings, kind)) return false
    if (this.pair || p.focusEnd || !available(host, now, manual)) return false
    if (!manual && host.life.mind.need && kind !== 'picnic' && kind !== 'comfort') return false
    const { area, b } = host.body
    const others = actors.filter(
      (a) =>
        a !== host &&
        available(a, now, manual) &&
        (manual || (!a.life.mind.need && this.friends.willing(a, host))) &&
        (manual || !a.view?.theme || a.view.until <= now) &&
        a.body.area.x === area.x &&
        a.body.area.y === area.y &&
        (toy || Math.abs(a.body.b.y - b.y) < 40),
    )
    others.sort((a, b) => Math.abs(a.body.b.x - b.x) - Math.abs(b.body.b.x - b.x))
    if (kind === 'comfort' || kind === 'race') {
      others.sort((a, b) => this.friends.score(host, b) - this.friends.score(host, a))
    }
    if (!toy && !others.length) return false
    if (kind === 'queue' && (!p.roam || p.mini)) return false
    const group = [host, ...others]
    if (kind === 'prank' && !manual) [group[0], group[1]] = [group[1], group[0]]
    this.pair = group
    this.kind = kind
    this.title = toys[kind] || gatherings[kind][0]
    this.level = p.activityLevel
    this.groupAt = now + (85000 * 2) / p.activityLevel
    this.start = now
    this.phase = -1
    for (const a of group) {
      a.life.reaction = a.life.routine = a.body.motion = null
      a.duet = { id: 'idle', text: '' }
    }
    if (toy) this.relay = new Relay(kind, group, now, this.journal)
    this.advance(now, p)
    return true
  }
  // Read the previous visible frame, so the triggering action always gets screen time.
  respond(actors, p, now) {
    if (this.pair || !p.social || now < this.groupAt) return
    for (const host of actors) {
      const view = host.view
      const kind = causes[view?.id]
      if (!kind || !view.story || view.until - now > (p.pace === 4 ? 1200 : 0) || now - view.until > 1200)
        continue
      if (Object.hasOwn(toys, kind) && !p.autoToys) continue
      if (this.gather(kind, actors, p, now, host)) return
    }
  }
  attention(actors, p, now, host) {
    if (!p.social || this.pair || now < this.jealousUntil) return
    const friend = actors.find(
      (a) =>
        a !== host &&
        available(a, now, false) &&
        Math.abs(a.body.b.x - host.body.b.x) < 480 &&
        Math.abs(a.body.b.y - host.body.b.y) < 150,
    )
    if (!friend) return
    friend.life.show('emo_jealous', '还有我呢？', now, 3800)
    friend.waitForPat = now + 9000
    this.jealousUntil = now + 30000
  }
  smellSnack(actors, p, now, host) {
    if (!p.social || this.pair || now < this.lastReply + 12000) return
    const guest = actors.find(
      (a) =>
        a !== host &&
        a.life.mind.trait === 'foodie' &&
        available(a, now, false) &&
        !a.life.routine &&
        !a.body.motion &&
        a.body.area.id === host.body.area.id &&
        Math.abs(a.body.b.x - host.body.b.x) < 520 &&
        Math.abs(a.body.b.y - host.body.b.y) < 90,
    )
    if (!guest) return
    this.lastReply = now
    guest.life.show('emo_pretty_please', '闻到香味了！', now, 5200)
  }
  observe(actors, p, now) {
    if (!p.social || p.focusEnd || actors.length < 2 || this.pair) return
    for (const actor of actors) {
      if (actor.observed && actor.life.routine?.id !== actor.observed) actor.observed = null
      if (!actor.view.story || actor.observed === actor.view.id) continue
      const reaction = replies[actor.view.id]
      if (!reaction || now < this.lastReply + 12000) continue
      if (causes[actor.view.id] && now >= this.groupAt) continue
      // A neighbour may be busy when the action starts. Leave the invitation
      // open while it is visible, and only mark an actual reply as seen.
      if (now < actor.checkFriendAt) continue
      actor.checkFriendAt = now + 1200
      const nearby = actors.filter(
        (a) =>
          a !== actor &&
          !a.duet &&
          a.view.id === 'idle' &&
          available(a, now, false) &&
          a.body.area.id === actor.body.area.id &&
          Math.abs(a.body.b.x - actor.body.b.x) < 520 &&
          Math.abs(a.body.b.y - actor.body.b.y) < 240,
      )
      const score = (a) =>
        this.friends.priority(actor, a) + (a.life.mind.habit.theme === actor.view.theme ? 6 : 0)
      const friend = nearby.sort((a, b) => score(b) - score(a))[0]
      if (!friend) continue
      actor.observed = actor.view.id
      this.lastReply = now
      if (friend.life.mind.trait === 'foodie' && actor.view.theme === '餐点') {
        friend.life.show('emo_pretty_please', '给我留一口！', now, 6000)
      } else if (friend.life.mind.trait === 'shy') friend.life.show('emo_shy', '', now, 6000)
      else friend.life.show(reaction[0], reaction[1], now, 5000)
      friend.view = friend.life.reaction
    }
  }
  groupStep(now, p) {
    if (this.relay) {
      if (!this.relay.advance(now)) this.stop(now, true)
      return
    }
    const phase = Math.floor((now - this.start) / Math.max(4100, Math.min(14000, p.pace * 440)))
    if (this.phase === phase) return
    this.phase = phase
    const [title, beats] = gatherings[this.kind]
    if (!beats[phase]) return this.stop(now, true)
    const [speaker, text, ...ids] = beats[phase]
    const group = this.pair
    group.forEach((a, i) => {
      a.duet = {
        id: ids[Math.min(i, ids.length - 1)],
        text: i === speaker % group.length ? text : '',
        pair: true,
        activity: title,
      }
    })
    if (phase === 1 && this.kind === 'queue' && p.roam && !p.mini) {
      const left = Math.min(...group.map((a) => a.body.b.x - a.body.range.min))
      const right = Math.min(...group.map((a) => a.body.range.max - a.body.b.x))
      const step = left > right ? -Math.min(left, 235) : Math.min(right, 235)
      for (const a of group) a.body.walk(a.body.b.x + step, Math.abs(step) / 4)
    }
    if (phase === 2 && this.kind === 'prank' && p.roam && !p.mini) {
      const [a, b] = group
      a.body.walk(a.body.b.x + (a.body.b.x > b.body.b.x ? 100 : -100), 135)
    }
  }
  advance(now, p) {
    if (!this.pair) return
    if (
      p.focusEnd ||
      this.pair.some((a) => !available(a, now, false)) ||
      (!this.relay && this.pair.some((a) => Math.abs(a.body.b.y - this.pair[0].body.b.y) > 40))
    )
      return this.stop(now)
    if (this.kind) return this.groupStep(now, p)
    if (this.request) {
      if (!p.social) return this.stop(now)
      const result = this.request.advance(now, this.friends)
      if (!result) return
      if (result === 'declined') {
        this.request.guest.socialAfter = now + 60000
        return this.stop(now)
      }
      this.request = null
      this.meet(p)
    }
    if (this.pair.some((a) => a.body.motion)) {
      for (const a of this.pair) a.duet = { id: a.body.motion ? 'roam' : 'idle', text: '' }
      return
    }
    this.start ??= now
    const phase = Math.floor((now - this.start) / Math.max(4400, Math.min(14000, p.pace * 440)))
    if (phase === this.lastPhase) return
    this.lastPhase = phase
    const beat = this.scene[phase]
    if (!beat) return this.stop(now, true)
    this.pair.forEach((a, i) => {
      a.duet = { id: beat[i], text: phase % 2 === i ? beat[2] : '', pair: true, activity: this.title }
    })
  }
}
