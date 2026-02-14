/**
 * Sound service using Web Audio API.
 * Generates tones programmatically -- no audio files needed.
 * Each function checks localStorage settings before playing.
 */

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      audioCtx = new AudioContext()
    }
    return audioCtx
  } catch {
    return null
  }
}

function isSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem('roboops_general_settings')
    if (!raw) return false
    const settings = JSON.parse(raw) as Record<string, unknown>
    return settings.soundAlerts === true
  } catch {
    return false
  }
}

function playTone(
  frequency: number,
  duration: number,
  type: OscillatorType = 'sine',
  gain = 0.15,
): void {
  if (!isSoundEnabled()) return
  const ctx = getAudioContext()
  if (!ctx) return

  const oscillator = ctx.createOscillator()
  const gainNode = ctx.createGain()

  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, ctx.currentTime)

  gainNode.gain.setValueAtTime(gain, ctx.currentTime)
  gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)

  oscillator.connect(gainNode)
  gainNode.connect(ctx.destination)

  oscillator.start(ctx.currentTime)
  oscillator.stop(ctx.currentTime + duration)
}

/** Short beep for new alerts */
export function playAlertSound(): void {
  if (!isSoundEnabled()) return
  const ctx = getAudioContext()
  if (!ctx) return

  // Two quick beeps
  const now = ctx.currentTime
  for (let i = 0; i < 2; i++) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(880, now + i * 0.15)
    gain.gain.setValueAtTime(0.1, now + i * 0.15)
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.1)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now + i * 0.15)
    osc.stop(now + i * 0.15 + 0.1)
  }
}

/** Urgent tone for Code Blue / emergency activation */
export function playEmergencySound(): void {
  if (!isSoundEnabled()) return
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  // Alternating hi-lo siren pattern
  const freqs = [880, 660, 880, 660]
  freqs.forEach((freq, i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(freq, now + i * 0.2)
    gain.gain.setValueAtTime(0.12, now + i * 0.2)
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.2 + 0.18)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now + i * 0.2)
    osc.stop(now + i * 0.2 + 0.2)
  })
}

/** Pleasant chime for task completion */
export function playSuccessSound(): void {
  // Rising triad: C5 → E5 → G5
  playTone(523.25, 0.15, 'sine', 0.12)
  setTimeout(() => playTone(659.25, 0.15, 'sine', 0.12), 120)
  setTimeout(() => playTone(783.99, 0.25, 'sine', 0.12), 240)
}

/** Soft ding for notifications */
export function playNotificationSound(): void {
  playTone(1046.5, 0.2, 'sine', 0.08)
}
