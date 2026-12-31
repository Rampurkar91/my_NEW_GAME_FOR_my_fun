export class AudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenTimer: number | null = null;
  private sirenPhase = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopSiren();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public startSiren(category: 'medical' | 'fire' | 'police' | 'disaster' = 'medical'): void {
    if (!this.enabled) return;
    if (this.sirenOsc) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = category === 'fire' ? 'sawtooth' : 'triangle';
    gain.gain.value = 0.045;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.sirenOsc = osc;
    this.sirenGain = gain;
    this.sirenPhase = 0;

    this.sirenTimer = window.setInterval(() => {
      if (!this.sirenOsc || !this.ctx) return;
      this.sirenPhase += 0.16;
      const base = category === 'police' ? 680 : category === 'fire' ? 460 : 560;
      const span = category === 'police' ? 320 : 240;
      const freq = base + Math.sin(this.sirenPhase) * span;
      this.sirenOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
    }, 60);
  }

  public stopSiren(): void {
    if (this.sirenTimer !== null) {
      clearInterval(this.sirenTimer);
      this.sirenTimer = null;
    }
    if (this.sirenOsc) {
      try {
        this.sirenOsc.stop();
        this.sirenOsc.disconnect();
      } catch {
        // ignore
      }
      this.sirenOsc = null;
    }
    if (this.sirenGain) {
      try {
        this.sirenGain.disconnect();
      } catch {
        // ignore
      }
      this.sirenGain = null;
    }
  }

  public playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', volume = 0.06): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
  }

  public playDoorToggle(opened: boolean): void {
    this.playTone(opened ? 320 : 210, 0.12, 'triangle', 0.05);
  }

  public playTriageStep(step: number): void {
    this.playTone(480 + step * 110, 0.14, 'sine', 0.06);
  }

  public playHospitalAdmit(): void {
    this.playTone(523.25, 0.15, 'sine', 0.07);
    setTimeout(() => this.playTone(659.25, 0.18, 'sine', 0.07), 110);
    setTimeout(() => this.playTone(783.99, 0.25, 'sine', 0.07), 220);
  }

  public playAlertChime(): void {
    this.playTone(880, 0.11, 'square', 0.04);
    setTimeout(() => this.playTone(660, 0.14, 'square', 0.04), 130);
  }

  public playAbilityBurst(): void {
    this.playTone(280, 0.16, 'sawtooth', 0.045);
  }

  public dispose(): void {
    this.stopSiren();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
