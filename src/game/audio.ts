import type { GameSettings } from './types.ts';

export type MusicTrackName = 'Title' | 'Sector' | 'Airy' | 'Pulse' | 'Urgent' | 'Victory';

class CinematicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private settings: GameSettings | null = null;

  private currentTrack: MusicTrackName | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private currentVoice: HTMLAudioElement | null = null;
  private activeVoiceId: string | null = null;
  private voiceState: 'idle' | 'loading' | 'playing' | 'completed' = 'idle';
  private voiceGen = 0;
  private playedOnceIds = new Set<string>();
  private lastPlayedAt = new Map<string, number>();
  private voiceQueue: Array<{ voiceId: string; text: string; onStart?: () => void; onDone?: () => void }> = [];
  private isQueuePlaying = false;
  private voiceFallbackTimer: number | null = null;
  private fadeInterval: number | null = null;
  private scoreTimer: number | null = null;
  private scoreGain: GainNode | null = null;
  private unlocked = false;

  public init(settings: GameSettings): void {
    this.settings = settings;
    this.unlocked = true;
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = settings.muted ? 0 : settings.masterVolume * settings.sfxVolume;
        this.masterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.updateSettings(settings);
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    if (this.masterGain && this.ctx) {
      const targetSfx = settings.muted || !settings.sfxEnabled ? 0 : settings.masterVolume * settings.sfxVolume;
      this.masterGain.gain.setTargetAtTime(targetSfx, this.ctx.currentTime, 0.05);
    }
    if (this.currentAudio) {
      this.currentAudio.volume =
        settings.muted || !settings.ambientEnabled
          ? 0
          : Math.max(0, Math.min(1, settings.masterVolume * settings.musicVolume));
    }
    if (this.scoreGain && this.ctx) {
      const targetScore = settings.muted || !settings.ambientEnabled ? 0 : settings.masterVolume * settings.musicVolume * 0.25;
      this.scoreGain.gain.setTargetAtTime(targetScore, this.ctx.currentTime, 0.1);
    }
    if (this.currentVoice) {
      const nv = this.settings.narrationVolume ?? this.settings.voiceVolume ?? 0.95;
      this.currentVoice.volume = settings.muted ? 0 : Math.max(0, Math.min(1, settings.masterVolume * nv));
    }
  }

  public startCinematicScore(): void {
    if (!this.ctx || this.scoreTimer !== null) return;
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
      this.currentTrack = null;
    }
    this.scoreGain = this.ctx.createGain();
    const vol =
      !this.settings || this.settings.muted || !this.settings.ambientEnabled
        ? 0
        : this.settings.masterVolume * this.settings.musicVolume * 0.25;
    this.scoreGain.gain.value = vol;
    this.scoreGain.connect(this.ctx.destination);

    // Ominous D-minor cinematic piano & deep drone motif
    const notes = [146.83, 174.61, 220.0, 207.65, 146.83, 196.0, 174.61, 130.81];
    let step = 0;

    const playNote = () => {
      if (!this.ctx || !this.scoreGain || !this.settings || this.settings.muted || !this.settings.ambientEnabled) return;
      const now = this.ctx.currentTime;
      const freq = notes[step % notes.length];
      step += 1;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.45, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
      osc.connect(gain);
      gain.connect(this.scoreGain);
      osc.start(now);
      osc.stop(now + 2.2);

      // Deep sub-bass drone every 2 beats
      if (step % 2 === 1) {
        const sub = this.ctx.createOscillator();
        const subG = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(73.42, now);
        subG.gain.setValueAtTime(0.001, now);
        subG.gain.linearRampToValueAtTime(0.55, now + 0.4);
        subG.gain.exponentialRampToValueAtTime(0.001, now + 3.8);
        sub.connect(subG);
        subG.connect(this.scoreGain);
        sub.start(now);
        sub.stop(now + 3.9);
      }
    };

    playNote();
    this.scoreTimer = window.setInterval(playNote, 1950);
  }

  public stopCinematicScore(): void {
    if (this.scoreTimer !== null) {
      window.clearInterval(this.scoreTimer);
      this.scoreTimer = null;
    }
    if (this.scoreGain) {
      this.scoreGain.disconnect();
      this.scoreGain = null;
    }
  }

  public playMusic(track: MusicTrackName, loop = true): void {
    if (typeof window === 'undefined' || !this.unlocked) return;
    if (track === 'Title') {
      this.startCinematicScore();
      return;
    }
    this.stopCinematicScore();
    if (this.currentTrack === track && this.currentAudio) {
      this.updateSettings(this.settings!);
      return;
    }

    const oldAudio = this.currentAudio;
    this.currentTrack = track;

    const nextAudio = new Audio(`./audio/${track}.mp3`);
    nextAudio.loop = loop;
    nextAudio.volume = 0;

    const targetVol =
      !this.settings || this.settings.muted || !this.settings.ambientEnabled
        ? 0
        : Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.musicVolume));

    this.currentAudio = nextAudio;

    nextAudio
      .play()
      .then(() => {
        this.crossfade(oldAudio, nextAudio, targetVol);
      })
      .catch(() => {
        if (oldAudio) oldAudio.pause();
      });
  }

  private crossfade(oldAudio: HTMLAudioElement | null, newAudio: HTMLAudioElement, targetVol: number): void {
    if (this.fadeInterval) {
      window.clearInterval(this.fadeInterval);
      this.fadeInterval = null;
    }
    const steps = 20;
    let step = 0;
    const oldStart = oldAudio ? oldAudio.volume : 0;

    this.fadeInterval = window.setInterval(() => {
      step += 1;
      const t = step / steps;
      try {
        newAudio.volume = Math.max(0, Math.min(1, targetVol * t));
        if (oldAudio) {
          oldAudio.volume = Math.max(0, Math.min(1, oldStart * (1 - t)));
        }
      } catch {
        // Ignore
      }
      if (step >= steps) {
        if (this.fadeInterval) {
          window.clearInterval(this.fadeInterval);
          this.fadeInterval = null;
        }
        if (oldAudio) {
          oldAudio.pause();
          oldAudio.src = '';
        }
      }
    }, 45);
  }

  public resetNarrationHistory(): void {
    this.playedOnceIds.clear();
    this.lastPlayedAt.clear();
  }

  public getVoiceState(): 'idle' | 'loading' | 'playing' | 'completed' {
    return this.voiceState;
  }

  private stopCurrentVoiceOnly(): void {
    this.voiceGen += 1;
    if (this.voiceFallbackTimer) {
      window.clearTimeout(this.voiceFallbackTimer);
      this.voiceFallbackTimer = null;
    }
    this.activeVoiceId = null;
    if (this.currentVoice) {
      this.currentVoice.pause();
      this.currentVoice.src = '';
      this.currentVoice = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public playVoice(
    voiceId: string,
    fallbackText: string,
    speakerKind: 'witness' | 'investigator',
    onEnded: () => void,
    options?: { once?: boolean; cooldownMs?: number }
  ): void {
    const now = Date.now();
    if (options?.once && this.playedOnceIds.has(voiceId)) {
      onEnded();
      return;
    }
    if (options?.cooldownMs) {
      const prev = this.lastPlayedAt.get(voiceId) ?? 0;
      if (now - prev < options.cooldownMs) {
        onEnded();
        return;
      }
    }
    if (this.activeVoiceId === voiceId && this.currentVoice && !this.currentVoice.paused) {
      return;
    }

    // Stop only the currently playing clip — NEVER wipe this.voiceQueue here
    this.stopCurrentVoiceOnly();
    const myGen = this.voiceGen;
    this.activeVoiceId = voiceId;
    this.voiceState = 'loading';
    this.playedOnceIds.add(voiceId);
    this.lastPlayedAt.set(voiceId, now);

    if (typeof window === 'undefined') {
      this.voiceState = 'completed';
      onEnded();
      return;
    }

    const audio = new Audio(`./voices/${voiceId}.mp3`);
    const nv = this.settings?.narrationVolume ?? this.settings?.voiceVolume ?? 0.95;
    const vol =
      !this.settings || this.settings.muted
        ? 0
        : Math.max(0, Math.min(1, this.settings.masterVolume * nv));
    audio.volume = vol;
    this.currentVoice = audio;

    let finished = false;
    const finishOnce = () => {
      if (finished || myGen !== this.voiceGen) return;
      finished = true;
      this.voiceState = 'completed';
      if (this.currentVoice === audio) {
        this.currentVoice = null;
        this.activeVoiceId = null;
      }
      // Subtle 350ms natural pause after full sentence completes so nothing cuts off
      window.setTimeout(() => {
        if (myGen !== this.voiceGen) return;
        onEnded();
      }, 350);
    };

    audio.addEventListener('playing', () => {
      if (myGen === this.voiceGen) {
        this.voiceState = 'playing';
      }
    });
    audio.addEventListener('ended', finishOnce);
    audio.addEventListener('error', () => {
      if (finished || myGen !== this.voiceGen) return;
      this.playSpeechSynthesisFallback(fallbackText, speakerKind, finishOnce);
    });

    audio.play().catch(() => {
      if (finished || myGen !== this.voiceGen) return;
      this.playSpeechSynthesisFallback(fallbackText, speakerKind, finishOnce);
    });
  }

  public enqueueNarration(
    items: Array<{ voiceId: string; text: string; onStart?: () => void; onDone?: () => void }>
  ): void {
    this.stopVoice();
    this.voiceQueue = [...items];
    this.isQueuePlaying = true;
    this.processNextInQueue();
  }

  private processNextInQueue(): void {
    if (!this.isQueuePlaying || this.voiceQueue.length === 0) {
      this.isQueuePlaying = false;
      return;
    }
    const next = this.voiceQueue.shift()!;
    next.onStart?.();
    this.playVoice(
      next.voiceId,
      next.text,
      'investigator',
      () => {
        next.onDone?.();
        if (this.isQueuePlaying) {
          this.processNextInQueue();
        }
      },
      { once: false }
    );
  }

  private playSpeechSynthesisFallback(
    text: string,
    _speakerKind: 'witness' | 'investigator',
    onEnded: () => void
  ): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const voices = window.speechSynthesis.getVoices();
        const maleVoice = voices.find((v) =>
          /ryan|david|mark|daniel|guy|george|male/i.test(v.name) && /en/i.test(v.lang)
        );
        // Only speak via speechSynthesis if a male English voice is available — never fall back to a female voice
        if (maleVoice) {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = maleVoice.lang || 'en-GB';
          utter.voice = maleVoice;
          utter.pitch = 0.72;
          utter.rate = 0.85;
          utter.volume = this.settings?.muted ? 0 : (this.settings?.narrationVolume ?? 0.95);
          utter.onend = () => onEnded();
          utter.onerror = () => onEnded();
          window.speechSynthesis.speak(utter);
          return;
        }
      } catch {
        // Fall through to timer
      }
    }
    const ms = Math.max(4000, Math.min(12000, text.length * 65));
    this.voiceFallbackTimer = window.setTimeout(onEnded, ms);
  }

  public pauseVoice(): void {
    if (this.currentVoice && !this.currentVoice.paused) {
      this.currentVoice.pause();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
    }
  }

  public resumeVoice(): void {
    if (this.currentVoice && this.currentVoice.paused) {
      void this.currentVoice.play().catch(() => {});
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.resume();
    }
  }

  public stopVoice(): void {
    this.isQueuePlaying = false;
    this.voiceQueue = [];
    this.voiceState = 'idle';
    this.stopCurrentVoiceOnly();
  }

  public playTone(freq: number, duration = 0.11, type: OscillatorType = 'sine', volume = 0.14): void {
    if (!this.settings || this.settings.muted || !this.settings.sfxEnabled || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playSnowFootstep(): void {
    if (!this.settings || this.settings.muted || !this.settings.sfxEnabled || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const bufSize = Math.floor(this.ctx.sampleRate * 0.08);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100 + Math.random() * 350, now);
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
  }

  public playPickup(): void {
    this.playTone(587.33, 0.09, 'triangle', 0.16);
    setTimeout(() => this.playTone(880, 0.14, 'sine', 0.15), 75);
  }

  public playContradictionSuccess(): void {
    this.playTone(440, 0.08, 'sine', 0.16);
    setTimeout(() => this.playTone(554.37, 0.09, 'sine', 0.16), 80);
    setTimeout(() => this.playTone(659.25, 0.18, 'triangle', 0.18), 160);
  }

  public playDialogueBlip(): void {
    this.playTone(480, 0.05, 'triangle', 0.07);
  }

  public playVerdict(): void {
    this.playTone(329.63, 0.12, 'triangle', 0.18);
    setTimeout(() => this.playTone(440, 0.14, 'sine', 0.18), 110);
    setTimeout(() => this.playTone(659.25, 0.28, 'sine', 0.2), 220);
  }

  public playError(): void {
    this.playTone(190, 0.14, 'sawtooth', 0.12);
  }

  public playUiClick(): void {
    this.playTone(720, 0.045, 'sine', 0.08);
  }

  public playStaticGlitch(): void {
    this.playTone(110, 0.14, 'sawtooth', 0.08);
    setTimeout(() => this.playTone(220, 0.08, 'square', 0.05), 60);
  }

  public playMysteryPianoNote(freq = 293.66): void {
    this.playTone(freq, 0.65, 'triangle', 0.07);
  }

  public playAutoHorn(): void {
    this.playTone(392, 0.09, 'sawtooth', 0.05);
    setTimeout(() => this.playTone(392, 0.12, 'sawtooth', 0.05), 130);
  }
}

export const audioEngine = new CinematicAudioEngine();
