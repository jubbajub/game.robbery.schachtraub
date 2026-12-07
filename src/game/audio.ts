class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        now + duration
      );
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private noise(duration: number, volume: number, cutoff = 900, delay = 0): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  public step(onLadder: boolean): void {
    if (onLadder) {
      this.tone(240, 170, 0.035, 'triangle', 0.045);
    } else {
      this.tone(110, 70, 0.03, 'square', 0.02);
    }
  }

  public pickupBag(): void {
    this.tone(330, 440, 0.07, 'square', 0.07, 0);
    this.tone(440, 660, 0.09, 'square', 0.07, 0.06);
  }

  public pickupTool(): void {
    this.tone(520, 780, 0.06, 'triangle', 0.09, 0);
    this.tone(780, 1040, 0.08, 'triangle', 0.08, 0.05);
  }

  public dropBag(): void {
    this.tone(280, 110, 0.1, 'triangle', 0.08);
  }

  public bagLand(): void {
    this.noise(0.08, 0.09, 450);
    this.tone(120, 55, 0.09, 'sine', 0.08);
  }

  public bankBag(combo: number): void {
    const pitchBoost = Math.min(combo, 6) * 40;
    this.tone(523 + pitchBoost, 523 + pitchBoost, 0.07, 'square', 0.08, 0);
    this.tone(659 + pitchBoost, 659 + pitchBoost, 0.07, 'square', 0.08, 0.07);
    this.tone(784 + pitchBoost, 1046 + pitchBoost, 0.16, 'square', 0.09, 0.14);
  }

  public swingPickaxe(): void {
    this.noise(0.07, 0.08, 1800);
    this.tone(340, 140, 0.07, 'sawtooth', 0.05);
  }

  public breakRock(): void {
    this.noise(0.18, 0.16, 700);
    this.tone(160, 45, 0.16, 'square', 0.09);
    this.tone(240, 80, 0.12, 'triangle', 0.07, 0.04);
  }

  public guardAlert(): void {
    // Classic police whistle double chirp
    this.tone(1180, 1480, 0.08, 'triangle', 0.065, 0);
    this.tone(1480, 1280, 0.09, 'triangle', 0.06, 0.09);
  }

  public guardStun(): void {
    this.noise(0.09, 0.12, 900);
    this.tone(420, 130, 0.16, 'sawtooth', 0.09, 0);
    this.tone(620, 310, 0.11, 'square', 0.06, 0.12);
    this.tone(540, 270, 0.11, 'square', 0.05, 0.22);
  }

  public playerHit(): void {
    this.noise(0.18, 0.14, 600);
    this.tone(420, 160, 0.18, 'sawtooth', 0.1, 0);
    this.tone(280, 95, 0.22, 'sawtooth', 0.1, 0.16);
    this.tone(160, 55, 0.32, 'square', 0.09, 0.34);
  }

  public startGame(): void {
    const notes = [330, 392, 523, 659];
    notes.forEach((n, i) => {
      this.tone(n, n, 0.08, 'square', 0.07, i * 0.075);
    });
  }

  public levelClear(): void {
    const melody = [523, 659, 784, 659, 1046];
    const times = [0, 0.1, 0.2, 0.32, 0.42];
    const durs = [0.09, 0.09, 0.1, 0.09, 0.28];
    melody.forEach((n, i) => {
      this.tone(n, n, durs[i], 'square', 0.085, times[i]);
    });
  }

  public gameOver(): void {
    const notes = [392, 349, 311, 261];
    notes.forEach((n, i) => {
      this.tone(n, n * 0.94, 0.22, 'sawtooth', 0.08, i * 0.21);
    });
  }
}

export const arcadeAudio = new ArcadeAudio();
