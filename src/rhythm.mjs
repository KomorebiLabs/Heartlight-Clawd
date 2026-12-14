// The selected pace is a minimum, not a metronome. Let a quiet occupation
// last longer than the gesture that introduces or ends it.
const lingering = new Set([
  'desk_typing',
  'desk_think',
  'dev_laptop_front',
  'dev_docs_scroll',
  'dev_refactor',
  'dev_pair_program',
  'dev_pomodoro',
  'dev_bug_hunt',
  'dev_step_debug',
  'code_thinking',
  'read_glasses',
  'read_doze',
  'life_bed_sleep',
  'life_paint_easel',
  'life_fishing',
  'life_crossword',
  'life_jigsaw',
  'life_knit_scarf',
  'sea_telescope',
  'sea_fireplace',
  'emo_daydream',
  'emo_meditate',
  'vibe_headphones',
  'guitar_chill',
])
const length = { 工作: 1.35, 休息: 1.5, 手作: 1.4, 音乐: 1.25, 家务: 1.2, 餐点: 1.15 }

export function duration(beat, ms, pace, random, mind) {
  if (pace === 4) return Math.ceil(4000 / ms) * ms
  const quiet = lingering.has(beat.id)
  let scale = quiet ? 2.65 : beat.id.startsWith('emo_') ? 1 : length[beat.theme] || 1
  if (mind) {
    if (mind.habit.favorites?.includes(beat.story) || (quiet && mind.habit.theme === beat.theme))
      scale += 0.65
    if (quiet && beat.theme === '休息' && mind.m.energy < 35) scale += 0.8
    if (mind.need && beat.theme !== mind.need) scale = Math.min(1.2, scale)
  }
  const goal = pace * 1000 * (scale + random() * 0.35)
  return Math.ceil(goal / ms) * ms
}

export function intermission(p, random, trait) {
  if (p.pace === 4) return ((12000 + random() * 11000) * 2) / p.activityLevel
  const seconds = 12 + Math.min(45, p.pace) * (0.35 + random() ** 2 * 1.5)
  const pause = trait === 'lazy' ? 1.65 : trait === 'shy' ? 1.3 : trait === 'imp' ? 0.8 : 1
  return (seconds * 2000 * pause) / p.activityLevel
}
