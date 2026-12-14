// A short original chiptune, scheduled on the audio clock so motion never drives a timer.
const notes = [
  0,
  4,
  7,
  12,
  11,
  7,
  4,
  null,
  2,
  5,
  9,
  12,
  14,
  9,
  7,
  null,
  4,
  7,
  12,
  16,
  14,
  12,
  7,
  4,
  2,
  5,
  4,
  2,
  0,
  null,
  0,
  null,
]
let playing, serial
export function soundtrack(view, prefs) {
  const next = view.music && prefs.sound && !prefs.quiet ? view.serial : null
  if (next === serial) return
  serial = next
  if (playing) {
    playing.close()
    playing = null
  }
  if (!next) return
  const audio = (playing = new AudioContext())
  const beat = 0.25
  function pluck(note, t, bass) {
    const voice = audio.createOscillator(),
      envelope = audio.createGain()
    voice.type = bass ? 'triangle' : 'square'
    voice.frequency.value = 261.63 * 2 ** (note / 12)
    const level = envelope.gain
    level.setValueAtTime(0, t)
    level.linearRampToValueAtTime(bass ? 0.08 : 0.025, t + 0.008)
    level.exponentialRampToValueAtTime(0.0001, t + (bass ? 0.4 : 0.225))
    voice.connect(envelope).connect(audio.destination)
    voice.start(t)
    voice.stop(t + 0.41)
  }
  const start = audio.currentTime + 0.08
  for (let i = 0; i < 64; i++) {
    const pitch = notes[i % 32]
    if (pitch !== null) pluck(pitch, start + i * beat, false)
    if (i % 2 === 0) pluck([-12, -17, -19, -12][Math.floor(i / 8) % 4], start + i * beat, true)
  }
}

// Gentle, zero-asset Web Audio cues for key Vibe Coding moments (respects sound & quiet settings).
export function playCue(kind, prefs) {
  if (!kind || !prefs?.sound || prefs.quiet || typeof AudioContext !== 'function') return
  const sneki = prefs.persona === 'sneki'
  const pattern =
    kind === 'permission'
      ? sneki
        ? [
            [783.99, 0, 0.12, 'triangle', 0.035],
            [1046.5, 0.12, 0.16, 'sine', 0.036],
          ]
        : [
            [659.25, 0, 0.14, 'sine', 0.04],
            [880.0, 0.14, 0.18, 'sine', 0.04],
          ]
      : kind === 'done'
        ? sneki
          ? [
              [587.33, 0, 0.12, 'triangle', 0.032],
              [783.99, 0.09, 0.14, 'triangle', 0.032],
              [1046.5, 0.18, 0.22, 'sine', 0.032],
            ]
          : [
              [523.25, 0, 0.16, 'triangle', 0.036],
              [783.99, 0.12, 0.24, 'triangle', 0.036],
            ]
        : null
  if (!pattern) return
  const audio = new AudioContext()
  const base = audio.currentTime + 0.02
  for (const [freq, offset, dur, type, peak] of pattern) {
    const osc = audio.createOscillator(),
      gain = audio.createGain()
    osc.type = type
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, base + offset)
    gain.gain.linearRampToValueAtTime(peak, base + offset + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, base + offset + dur)
    osc.connect(gain).connect(audio.destination)
    osc.start(base + offset)
    osc.stop(base + offset + dur + 0.02)
  }
  setTimeout(() => audio.close().catch(() => {}), 520)
}
