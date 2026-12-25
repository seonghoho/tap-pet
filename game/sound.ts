// Every sound is played from numbers, like the models: no audio files to download.
// A felt-soft music box for the island, small toy noises for everything else.

export type Sound =
  | 'tap' | 'pet' | 'feed' | 'play' | 'sleep' | 'wash'
  | 'count' | 'go' | 'jump' | 'catch' | 'gold' | 'miss' | 'storm' | 'finish' | 'cheer' | 'shutter' | 'note' | 'turn'
export type Tune = 'island' | 'round'

const TUNES: Record<Tune, { beat: number, chords: number[][], melody: (number | null)[], drums: boolean }> = {
  // Semitones from middle C.
  island: {
    beat: 0.36,
    chords: [[0, 7], [-3, 4], [5, 12], [7, 14]],
    melody: [
      16, null, 19, null, 24, null, 19, null, 16, null, 12, null, 14, 16, null, null,
      17, null, 21, null, 24, null, 21, null, 19, null, 14, null, 17, 16, 14, null,
    ],
    drums: false,
  },
  round: {
    beat: 0.19,
    chords: [[0, 7], [5, 12], [7, 14], [0, 7]],
    melody: [
      12, 16, 19, 16, 24, null, 19, null, 17, 21, 24, 21, 29, null, 24, null,
      19, 23, 26, 23, 31, null, 26, 23, 24, 19, 16, 19, 24, null, 12, null,
    ],
    drums: true,
  },
}

const frequency = (semitone: number) => 261.63 * 2 ** (semitone / 12)

export class SoundBox {
  private readonly out: GainNode
  private readonly musicOut: GainNode
  private noise: AudioBuffer | null = null
  private tune: Tune | null = null
  private nextNote = 0
  private position = 0

  constructor(private readonly context: BaseAudioContext) {
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.connect(context.destination)
    this.out = context.createGain()
    this.out.gain.value = 0.55
    this.out.connect(limiter)
    this.musicOut = context.createGain()
    this.musicOut.gain.value = 0.3
    this.musicOut.connect(limiter)
  }

  // `step` raises the pitch: a longer combo sings higher.
  play(sound: Sound, step = 0): void {
    const now = this.context.currentTime + 0.005
    const lift = Math.min(step, 14)
    const notes = (semitones: number[], gap: number, length: number, volume = 0.3) =>
      semitones.forEach((semitone, i) => this.bell(this.out, semitone, now + i * gap, length, volume))

    if (sound === 'tap') this.blip(560, 720, now, 0.06, 0.16)
    else if (sound === 'pet') {
      this.blip(620, 980, now, 0.09, 0.2)
      this.blip(760, 1180, now + 0.11, 0.12, 0.18)
    } else if (sound === 'feed') for (let i = 0; i < 5; i += 1) this.puff(now + i * 0.17, 0.07, 1400 + (i % 2) * 500, 0.4)
    else if (sound === 'play') for (let i = 0; i < 3; i += 1) this.blip(240, 520, now + i * 0.33, 0.16, 0.3)
    else if (sound === 'sleep') notes([12, 7, 4, 0], 0.26, 0.9, 0.2)
    else if (sound === 'wash') for (let i = 0; i < 8; i += 1) this.blip(420 + ((i * 137) % 480), 900 + ((i * 211) % 500), now + i * 0.12, 0.07, 0.16)
    else if (sound === 'count') this.bell(this.out, 12, now, 0.25, 0.35)
    else if (sound === 'go') notes([19, 24], 0.07, 0.5, 0.35)
    else if (sound === 'jump') this.blip(330, 620, now, 0.12, 0.14)
    else if (sound === 'catch') {
      this.bell(this.out, 12 + [0, 2, 4, 7, 9][lift % 5]! + Math.floor(lift / 5) * 12, now, 0.3, 0.32)
      this.puff(now, 0.05, 1800, 0.22)
    } else if (sound === 'gold') notes([12, 16, 19, 24, 28], 0.055, 0.5, 0.3)
    else if (sound === 'miss') this.blip(300, 170, now, 0.16, 0.14)
    else if (sound === 'storm') {
      this.puff(now, 0.45, 260, 0.7)
      this.blip(240, 90, now, 0.32, 0.25)
    } else if (sound === 'note') this.bell(this.out, [7, 12, 16, 19][step] ?? 12, now, 0.55, 0.42)
    else if (sound === 'turn') this.blip(700, 1050, now, 0.1, 0.16)
    else if (sound === 'shutter') {
      this.puff(now, 0.04, 3200, 0.5)
      this.puff(now + 0.09, 0.06, 2100, 0.45)
    } else if (sound === 'finish') notes([12, 12, 19, 16, 24], 0.13, 0.7, 0.32)
    else notes([12, 16, 19, 24, 19, 24, 28], 0.1, 0.8, 0.32)
  }

  setTune(tune: Tune | null): void {
    if (tune === this.tune) return
    this.tune = tune
    this.position = 0
    this.nextNote = this.context.currentTime + 0.15
  }

  // Writes the next stretch of music; called a few times a second.
  schedule(ahead = 0.6): void {
    if (!this.tune) return
    const { beat, chords, melody, drums } = TUNES[this.tune]
    const { currentTime } = this.context
    // After a pause, pick up from now instead of rushing through what was missed.
    if (this.nextNote < currentTime) this.nextNote = currentTime + 0.05
    while (this.nextNote < currentTime + ahead) {
      const i = this.position % melody.length
      const note = melody[i]
      const chord = chords[Math.floor(i / 8) % chords.length]!
      if (note !== null && note !== undefined) this.bell(this.musicOut, note, this.nextNote, beat * 3.5, 0.3)
      if (i % 4 === 0) this.bass(chord[(i / 4) % 2]! - 12, this.nextNote, beat * 3)
      if (drums && i % 2 === 1) this.puff(this.nextNote, 0.035, 6500, 0.16, this.musicOut)
      this.nextNote += beat
      this.position += 1
    }
  }

  private bell(out: AudioNode, semitone: number, at: number, length: number, volume: number): void {
    const base = frequency(semitone)
    this.tone(out, 'sine', base, base, at, length, volume)
    this.tone(out, 'sine', base * 3, base * 3, at, length * 0.35, volume * 0.16)
  }

  private bass(semitone: number, at: number, length: number): void {
    const base = frequency(semitone)
    this.tone(this.musicOut, 'triangle', base, base, at, length, 0.34)
  }

  private blip(from: number, to: number, at: number, length: number, volume: number): void {
    this.tone(this.out, 'triangle', from, to, at, length, volume)
  }

  private tone(out: AudioNode, type: OscillatorType, from: number, to: number, at: number, length: number, volume: number): void {
    const oscillator = this.context.createOscillator()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, at)
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, at + length)
    oscillator.connect(this.envelope(out, at, length, volume))
    oscillator.start(at)
    oscillator.stop(at + length + 0.02)
  }

  private puff(at: number, length: number, pitch: number, volume: number, out: AudioNode = this.out): void {
    const source = this.context.createBufferSource()
    source.buffer = this.noise ??= this.makeNoise()
    const filter = this.context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = pitch
    filter.Q.value = 0.9
    source.connect(filter)
    filter.connect(this.envelope(out, at, length, volume))
    source.start(at)
    source.stop(at + length + 0.02)
  }

  private envelope(out: AudioNode, at: number, length: number, volume: number): GainNode {
    const gain = this.context.createGain()
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(volume, at + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0006, at + length)
    gain.connect(out)

    return gain
  }

  private makeNoise(): AudioBuffer {
    const buffer = this.context.createBuffer(1, this.context.sampleRate / 2, this.context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1

    return buffer
  }
}
