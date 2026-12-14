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
