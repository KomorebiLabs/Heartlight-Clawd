import { followups, milestones } from './duets.mjs'
// [speaker, speech, lead, partner, guest, ...]. Extra spectators share the last role.
export const gatherings = {
  vibe: [
    '氛围编程夜',
    [
      [0, '一句话做个小工具？', 'dev_ai_chat', 'dev_kanban', 'dev_docs_scroll'],
      [1, '先看改动，再跑测试。', 'dev_pair_program', 'dev_test_suite', 'dev_git_graph'],
      [0, '它把按钮写没了…', 'dev_bug_hunt', 'dev_ctrl_z', 'dev_rubber_duck'],
      [1, '补个测试，搞定！', 'dev_patch_crack', 'code_passed', 'dev_lgtm'],
    ],
  ],
  deploy: [
    '周五要上线吗',
    [
      [0, '就改一行。', 'dev_refactor', 'code_deadline', 'dev_todo'],
      [1, '等等，构建还没完。', 'code_coffee', 'dev_compile_bar', 'dev_log_scroll'],
      [0, '留到周一吧！', 'dev_ctrl_s', 'code_offwork', 'code_bye'],
    ],
  ],
  picnic: [
    '河边野餐',
    [
      [0, '嘘，有鱼！', 'life_fishing', 'emo_awe', 'picnic_basket'],
      [1, '钓到啦！', 'life_goldfish', 'emo_joy_burst', 'chef_arrives'],
      [2, '我来煮汤。', 'cook_veggies', 'life_carrot_pull', 'stir_soup'],
      [0, '每人都有份～', 'life_noodle_slurp', 'life_dumpling_steam', 'life_sushi_belt', 'tea_sip'],
      [1, '吃饱了…', 'read_doze', 'emo_yawn', 'life_bed_sleep'],
    ],
  ],
  party: [
    '海湾舞会',
    [
      [0, '听，鼓点。', 'life_drums', 'emo_awe', 'turn_around'],
      [1, '跟着我！', 'dj_deck', 'emo_victory_dance', 'vibe_nod'],
      [
        2,
        '一起跳！',
        'rock_jump',
        'sport_ballet',
        'emo_victory_dance',
        'sport_headspin',
        'emo_hyper_bounce',
      ],
      [0, '你也来啦！', 'sea_party_popper', 'emo_high_five', 'emo_joy_burst'],
    ],
  ],
  comfort: [
    '借你肩膀',
    [
      [1, '我坐这儿好吗？', 'emo_gloom', 'emo_comfort', 'emo_shy'],
      [1, '喝点热的。', 'emo_self_hug', 'sea_hot_cocoa', 'life_knit_scarf'],
      [0, '好多啦。', 'emo_relieved', 'emo_high_five', 'emo_blow_kiss'],
    ],
  ],
  prank: [
    '午睡奇袭',
    [
      [0, '嘘…', 'emo_mischief', 'read_doze', 'emo_shy'],
      [0, '哇！', 'sea_ghost_sheet', 'emo_shock_jump', 'emo_awe'],
      [1, '别跑！', 'emo_panic_circles', 'emo_furious_stomp', 'emo_giggle'],
      [0, '分你一块？', 'life_cookie_jar', 'emo_laugh_roll', 'emo_high_five'],
    ],
  ],
  race: [
    '友谊赛',
    [
      [1, '比一比？', 'sport_warmup', 'sport_squats', 'sport_pom_poms'],
      [2, '三、二、一！', 'sport_sprint_start', 'sport_hurdles', 'sport_pom_poms'],
      [0, '险胜！', 'sport_finish_line', 'emo_awkward', 'emo_awe'],
      [1, '下回再来！', 'emo_high_five', 'emo_determined', 'sea_party_popper'],
    ],
  ],
  queue: [
    '排队散步',
    [
      [0, '小队出发！', 'emo_nihao', 'emo_high_five', 'emo_happy_skip'],
      [0, '', 'roam', 'roam', 'roam'],
      [1, '这儿风景好。', 'life_photo_polaroid', 'emo_smug_shades', 'emo_wink'],
    ],
  ],
}
export const causes = {
  dev_ai_chat: 'vibe',
  code_deadline: 'deploy',
  life_fishing: 'picnic',
  emo_lonely: 'comfort',
  emo_sob_fountain: 'comfort',
  emo_gloom: 'comfort',
  emo_victory_dance: 'party',
  dj_deck: 'party',
  read_doze: 'prank',
  sport_warmup: 'race',
  soccer_keepy: 'ball',
  soccer_header: 'ball',
  sport_ball_spin: 'ball',
  sport_dodgeball: 'ball',
  life_origami_crane: 'plane',
  life_kite: 'plane',
  dev_ship_it: 'plane',
  sea_valentine_balloon: 'balloon',
  sea_birthday_candles: 'balloon',
  sea_party_popper: 'balloon',
}
const key = (a, b) => [a.id, b.id].sort().join('-')
export class Friendships {
  constructor(records = {}) {
    this.records = records
  }
  get(a, b) {
    return this.records[key(a, b)]
  }
  willing(a, b) {
    return a.life.mind.trait !== 'shy' || a.life.mind.m.social >= 60 || this.score(a, b) >= 2
  }
  priority(a, b) {
    const record = this.get(a, b)
    return (record?.next ? 12 : 0) + Math.min(5, record?.times || 0)
  }
  score(a, b) {
    return this.records[key(a, b)]?.times || 0
  }
  // Equal shared history (e.g. everyone joined a party) doesn't pick a
  // favourite by array order. Recompute only for invitations, walks and UI.
  companion(a, actors) {
    let best,
      high = 2
    for (const b of actors) {
      if (a === b) continue
      const times = this.score(a, b)
      if (times > high) {
        best = b
        high = times
      } else if (times === high) best = undefined
    }
    return best
  }
  label(a, b) {
    const r = this.records[key(a, b)]
    if (!r) return '初相识'
    if (r.next === '和好如初') return '闹别扭'
    if (r.matches >= 2 && r.matches * 2 >= r.times) return '老对手'
    return r.times >= 5 ? '好朋友' : '玩伴'
  }
  remember(group, kind, title) {
    group.forEach((a, i) => {
      for (const b of group.slice(i + 1)) {
        const record = (this.records[key(a, b)] ??= { times: 0, matches: 0 })
        record.times++
        if (milestones.includes(title)) record.chapter = milestones.indexOf(title) + 1
        record.recent = [title, ...(record.recent || []).slice(0, 2)]
        if (record.sequel === title) {
          delete record.sequel
          delete record.lead
        }
        // A group adventure belongs to everyone, but only the two main
        // speakers make plans for a duet. Preserve an unfinished promise.
        if (followups[title] && !record.sequel && i === 0 && b === group[1]) {
          record.sequel = followups[title]
          record.lead = a.id
        }
        if (kind === 'race' && a === group[0] && b === group[1]) {
          record.matches++
          if (record.matches === 2 && !record.sequel) record.sequel = '赛后合影'
        }
        if (title === '争一争') record.next = '和好如初'
        if (title === '和好如初') {
          delete record.next
          delete record.initiator
        }
        if (['ball', 'plane', 'balloon'].includes(kind) && i === 0 && b === group[1]) {
          record.games = (record.games || 0) + 1
          const imp = [a, b].find((m) => m.life.mind.trait === 'imp')
          if (!record.next && record.games % 2 === 0 && imp) {
            record.next = '争一争'
            record.initiator = imp.id
          }
        }
      }
    })
  }
}
