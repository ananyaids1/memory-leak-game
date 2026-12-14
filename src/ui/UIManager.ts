import { audioEngine } from '../game/audio.ts';
import { getSystemTelemetry, runRealCpuBenchmark, type BenchmarkResult } from '../game/benchmark.ts';
import {
  appendConversation,
  clearSavedGameState,
  confrontWitnessWithContradiction,
  createNewGameState,
  determineEnding,
  evaluateContradiction,
  getCurrentMission,
  getProgressSummary,
  loadGameState,
  loadSettings,
  recordWitnessInterview,
  saveGameState,
  saveSettings
} from '../game/engine.ts';
import { getWitnessPortraitSvg } from '../game/portraits.ts';
import type { DialogueLine, GameSettings, GameState, WitnessId } from '../game/types.ts';

interface WorldCallbacks {
  onStartNewGame: () => void;
  onContinueGame: () => void;
  onReturnTitle: () => void;
  onRestartChapter: () => void;
  onInteract: () => void;
  onTouchMove: (x: number, y: number, sprint: boolean, crouch?: boolean, jump?: boolean) => void;
  onSetDialogueShot: (shot: 'ots_witness' | 'ots_investigator' | 'closeup_witness') => void;
  onSetIntroScene: (stageIdx: number) => void;
  onFastTravel: (x: number, z: number) => void;
}

type ModalKind = 'none' | 'dialogue' | 'journal' | 'map' | 'pause' | 'settings' | 'decision' | 'ending' | 'controls';

class UIManager {
  private root: HTMLElement | null = null;
  private state: GameState = createNewGameState();
  private settings: GameSettings = loadSettings();
  private modal: ModalKind = 'none';
  private worldCallbacks: WorldCallbacks | null = null;

  private activeWitnessId: WitnessId | null = null;
  private activeScript: DialogueLine[] = [];
  private activeLineIndex = 0;
  private activeDialoguePaused = false;
  private activeDialogueFinished = false;
  private isConfrontationScene = false;
  private onDialogueClose: (() => void) | null = null;

  private journalTab: 'evidence' | 'witnesses' | 'contradictions' = 'contradictions';
  private selectedWitnessForMatch: WitnessId | null = null;
  private selectedEvidenceForMatch: string | null = null;
  private matchFeedback = '';

  private interactPromptText: string | null = null;
  private toastText: string | null = null;
  private toastTimer: number | null = null;

  private liveFps = 60;
  private liveFrameMs = 16.6;
  private loadTimeMs = 0;
  private lastBenchmark: BenchmarkResult | null = null;

  private endingData: ReturnType<typeof determineEnding> | null = null;

  public mount(root: HTMLElement): void {
    this.root = root;
    this.applyControlMode();
    window.addEventListener('resize', () => this.applyControlMode());
    window.addEventListener('orientationchange', () => this.applyControlMode());
  }

  public applyControlMode(): void {
    if (typeof document === 'undefined') return;
    const mode = this.settings.controlMode ?? 'auto';
    const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const hasTouch = 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
    const narrow = window.innerWidth <= 960;
    const isMobile = mode === 'mobile' || (mode === 'auto' && (uaMobile || coarse || hasTouch || narrow));
    document.body.classList.toggle('mobile-controls', isMobile);
  }

  public getState(): GameState {
    return this.state;
  }

  public getSettings(): GameSettings {
    return this.settings;
  }

  public isModalOpen(): boolean {
    return this.modal !== 'none';
  }

  public bindWorldCallbacks(callbacks: WorldCallbacks): void {
    this.worldCallbacks = callbacks;
  }

  public showLoadingScreen(message: string): void {
    if (!this.root) return;
    this.root.innerHTML = `
      <div class="modal-backdrop ui-interactive" style="background: rgba(5, 7, 17, 0.92);">
        <div class="modal-panel" style="max-width: 480px; padding: 28px; text-align: center;">
          <div class="badge badge-cyan" style="margin-bottom: 10px;">INITIALIZING 3D ENGINE</div>
          <h2 style="margin: 6px 0 12px; color: #00f5d4; letter-spacing: 0.14em;">MEMORY LEAK</h2>
          <p style="color: #cbd5e1; font-size: 14px; margin: 0;">${this.escape(message)}</p>
        </div>
      </div>
    `;
  }

  public setLoadTimeMs(ms: number): void {
    this.loadTimeMs = ms;
  }

  public updateWorldClock(timeStr: string, weatherStr: string): void {
    const c = document.getElementById('hud-clock');
    const w = document.getElementById('hud-weather');
    if (c && c.textContent !== `${timeStr} BLR`) c.textContent = `${timeStr} BLR`;
    if (w && w.textContent !== weatherStr) w.textContent = weatherStr;
  }

  public updateStamina(pct: number): void {
    const el = document.getElementById('stamina-fill');
    if (el) el.style.width = `${pct}%`;
  }

  public updatePerfStats(fps: number, frameMs: number): void {
    this.liveFps = fps;
    this.liveFrameMs = frameMs;
    if (this.settings.showPerfPanel && this.modal === 'none') {
      const fpsEl = document.getElementById('perf-fps');
      const msEl = document.getElementById('perf-ms');
      if (fpsEl) fpsEl.textContent = `${this.liveFps} FPS`;
      if (msEl) msEl.textContent = `${this.liveFrameMs} ms`;
    }
  }

  public togglePerfPanel(): void {
    this.settings.showPerfPanel = !this.settings.showPerfPanel;
    saveSettings(this.settings);
    this.renderFacility();
  }

  public setInteractPrompt(text: string | null): void {
    if (this.interactPromptText === text) return;
    this.interactPromptText = text;
    this.renderInteractPromptSlot();
  }

  private renderInteractPromptSlot(): void {
    const el = document.getElementById('interact-prompt-slot');
    if (!el) return;
    if (this.interactPromptText && this.modal === 'none') {
      el.innerHTML = `<button id="btn-interact-prompt" class="interact-prompt ui-interactive" type="button"><span class="key-badge">E</span><span>${this.escape(this.interactPromptText)}</span></button>`;
      document.getElementById('btn-interact-prompt')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.worldCallbacks?.onInteract();
      });
    } else {
      el.innerHTML = '';
    }
  }

  public showToast(msg: string): void {
    this.toastText = msg;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.renderToastSlot();
    this.toastTimer = window.setTimeout(() => {
      this.toastText = null;
      this.renderToastSlot();
    }, 3200);
  }

  private renderToastSlot(): void {
    const el = document.getElementById('toast-slot');
    if (!el) return;
    el.innerHTML = this.toastText ? `<div class="toast">${this.escape(this.toastText)}</div>` : '';
  }

  public showBootIntro(onDone: () => void): void {
    if (!this.root) return;
    let finished = false;
    let idx = 0;
    let fallbackTimer: number | null = null;

    const scenes = [
      {
        id: 'slide_1',
        chapter: 'SLIDE 1/5 // THE MYSTERY',
        text: 'Every city hides a secret. Behind its crowded streets and glowing windows, something is always waiting to be discovered. But some secrets are never meant to be uncovered.',
        durationMs: 13000
      },
      {
        id: 'slide_2',
        chapter: 'SLIDE 2/5 // THE DISCOVERY',
        text: 'It started with a strange signal. Files disappeared, memories became fragmented, and people began forgetting things that had happened only moments before. Nobody could explain what was going wrong.',
        durationMs: 14000
      },
      {
        id: 'slide_3',
        chapter: 'SLIDE 3/5 // THE INVESTIGATION',
        text: 'One investigator refused to ignore the truth. Following the fragments, he discovered that the missing memories were connected to something much bigger. Every clue led him closer to the fracture.',
        durationMs: 14000
      },
      {
        id: 'slide_4',
        chapter: 'SLIDE 4/5 // THE FRACTURE',
        text: 'Reality was beginning to break apart. What appeared to be a simple memory leak was hiding a dangerous secret. The deeper he investigated, the harder it became to distinguish memories from reality.',
        durationMs: 14000
      },
      {
        id: 'slide_5',
        chapter: 'SLIDE 5/5 // THE BEGINNING',
        text: 'Now there is no turning back. The truth is buried somewhere inside the fracture, and only one person can uncover it. The investigation begins now.',
        durationMs: 12000
      }
    ];

    const clearFallbackTimer = () => {
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      clearFallbackTimer();
      audioEngine.stopVoice();
      this.worldCallbacks?.onSetIntroScene(4);
      onDone();
    };

    const renderSlide = (slideIndex: number) => {
      if (!this.root || finished) return;
      if (slideIndex < idx && slideIndex !== 0) return;
      idx = slideIndex;
      const cur = scenes[idx];
      if (!cur) {
        finish();
        return;
      }
      clearFallbackTimer();
      // Generous stall guard so normal MP3 playback drives slide transitions cleanly
      fallbackTimer = window.setTimeout(() => {
        if (finished || idx !== slideIndex) return;
        if (slideIndex + 1 < scenes.length) {
          renderSlide(slideIndex + 1);
        } else {
          finish();
        }
      }, cur.durationMs + 9000);

      this.worldCallbacks?.onSetIntroScene(idx);
      this.root.innerHTML = `
        <div class="sf-intro-wrap ui-interactive">
          <div class="sf-smoke"></div>
          <div style="position: relative; z-index: 2; max-width: 780px; text-align: center;">
            <div class="badge badge-amber" style="margin-bottom: 10px; letter-spacing: 0.22em;">${cur.chapter}</div>
            ${idx >= 4 ? `<h1 class="sf-metallic-title">MEMORY LEAK</h1><div style="font-size: 13px; letter-spacing: 0.34em; color: #f59e0b; margin: 4px 0 14px;">THE FRACTURED MIND</div>` : ''}
            <p style="font-size: clamp(18px, 2.3vw, 23px); color: #fef3c7; line-height: 1.5; min-height: 76px; margin: 8px 0 22px; font-weight: 600; text-shadow: 0 2px 14px rgba(0,0,0,0.95);">
              "${this.escape(cur.text)}"
            </p>
            <button id="btn-boot-skip" class="btn" type="button" style="opacity: 0.85;">Skip Intro</button>
          </div>
        </div>
      `;
      document.getElementById('btn-boot-skip')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        finish();
      });
    };

    // Clean initial START screen so browser audio & music unlock on one tap
    this.worldCallbacks?.onSetIntroScene(4);
    this.root.innerHTML = `
      <div class="sf-intro-wrap ui-interactive" style="justify-content: center;">
        <div class="sf-smoke"></div>
        <div style="position: relative; z-index: 2; text-align: center; max-width: 640px;">
          <div class="badge badge-amber" style="margin-bottom: 12px; letter-spacing: 0.22em;">BENGALURU // 2042</div>
          <h1 class="sf-metallic-title">MEMORY LEAK</h1>
          <div style="font-size: 14px; letter-spacing: 0.36em; color: #f59e0b; margin: 6px 0 28px;">THE FRACTURED MIND</div>
          <button id="btn-boot-start" class="btn btn-primary" type="button" style="padding: 14px 44px; font-size: 16px; letter-spacing: 0.18em;">
            START
          </button>
        </div>
      </div>
    `;

    document.getElementById('btn-boot-start')?.addEventListener('click', () => {
      audioEngine.init(this.settings);
      audioEngine.playUiClick();
      audioEngine.playMusic('Title');
      renderSlide(0);
      audioEngine.enqueueNarration(
        scenes.map((s, i) => ({
          voiceId: s.id,
          text: s.text,
          onStart: () => {
            if (finished) return;
            renderSlide(i);
          },
          onDone: () => {
            if (finished) return;
            if (i >= scenes.length - 1) {
              setTimeout(finish, 450);
            }
          }
        }))
      );
    });
  }

  public showTitleScreen(): void {
    if (!this.root) return;
    this.modal = 'none';
    const saved = loadGameState();
    const hasSave = Boolean(saved && saved.started && !saved.endingReached);

    this.root.innerHTML = `
      <div class="title-screen-wrap ui-interactive">
        <div>
          <span class="badge badge-amber">BENGALURU, INDIA // 2042</span>
        </div>
        <h1 class="title-logo">MEMORY LEAK</h1>
        <div class="title-sub">THE FRACTURED MIND</div>
        <p class="title-tagline">
          <em>"Some memories are manufactured. Some truths are buried."</em><br/>
          Reconstruct the missing eleven minutes in a sunlit & dynamic Bengaluru open-world investigation.
        </p>
        <div class="title-menu-list">
          ${
            hasSave
              ? `<button id="btn-continue" class="menu-item-btn primary">PLAY (Continue)</button>`
              : ''
          }
          <button id="btn-new-game" class="menu-item-btn ${hasSave ? '' : 'primary'}">${hasSave ? 'New Investigation' : 'PLAY'}</button>
          <button id="btn-title-story" class="menu-item-btn">Story & Missions</button>
          <button id="btn-title-settings" class="menu-item-btn">Settings & Sound</button>
          <button id="btn-title-replay-intro" class="menu-item-btn">Replay Intro</button>
          <button id="btn-title-controls" class="menu-item-btn">Controls & Credits</button>
        </div>
        <div style="margin-top: 22px; font-size: 11px; color: #cbd5e1; font-family: var(--font-mono);">
          WASD / Joystick: Move • Shift: Sprint • C: Crouch • E: Interact • M: Map • Tab: Journal
        </div>
      </div>
    `;

    document.getElementById('btn-new-game')?.addEventListener('click', () => {
      audioEngine.init(this.settings);
      audioEngine.resetNarrationHistory();
      audioEngine.playUiClick();
      audioEngine.playMusic('Title');
      clearSavedGameState();
      this.state = createNewGameState();
      this.worldCallbacks?.onStartNewGame();
    });

    document.getElementById('btn-continue')?.addEventListener('click', () => {
      audioEngine.init(this.settings);
      audioEngine.playUiClick();
      if (saved) {
        this.state = saved;
      }
      this.worldCallbacks?.onContinueGame();
    });

    document.getElementById('btn-title-story')?.addEventListener('click', () => {
      audioEngine.init(this.settings);
      audioEngine.playUiClick();
      this.showTitleSubModal('story');
    });

    document.getElementById('btn-title-replay-intro')?.addEventListener('click', () => {
      audioEngine.init(this.settings);
      audioEngine.resetNarrationHistory();
      audioEngine.playUiClick();
      this.showBootIntro(() => this.showTitleScreen());
    });

    document.getElementById('btn-title-controls')?.addEventListener('click', () => {
      audioEngine.init(this.settings);
      audioEngine.playUiClick();
      this.showTitleSubModal('controls');
    });

    document.getElementById('btn-title-settings')?.addEventListener('click', () => {
      audioEngine.init(this.settings);
      audioEngine.playUiClick();
      this.showTitleSubModal('settings');
    });
  }

  private showTitleSubModal(kind: 'controls' | 'settings' | 'story'): void {
    if (!this.root) return;
    if (kind === 'story') {
      this.root.innerHTML = `
        <div class="modal-backdrop ui-interactive">
          <div class="modal-panel" style="max-width: 720px;">
            <div class="modal-header">
              <h2 class="modal-title">Story & 6 Investigation Missions</h2>
              <button id="btn-back-title" class="btn" type="button">Back</button>
            </div>
            <div class="modal-body">
              <p class="card-sub" style="margin-bottom: 12px;">
                Investigative journalist <strong>Aanya Rao</strong> vanished in Indiranagar, Bengaluru (2042). Eleven minutes of CCTV footage (23:31–23:42) were erased.
              </p>
              <div class="grid-2">
                <div class="card"><div class="card-title">1. The Last Signal</div><p class="card-sub">Kaveri Apartments: Vikram & DVR log.</p></div>
                <div class="card"><div class="card-title">2. Rain Never Forgets</div><p class="card-sub">Ganesh Tea Stall: Witness Kabir.</p></div>
                <div class="card"><div class="card-title">3. The Silent Platform</div><p class="card-sub">Indiranagar Metro: Aria & SIM Card.</p></div>
                <div class="card"><div class="card-title">4. The Rider's Memory</div><p class="card-sub">12th Main Alley: Parcel Receipt #409.</p></div>
                <div class="card"><div class="card-title">5. The Memory Corporation</div><p class="card-sub">Veridian Office & St. Martha's Hospital.</p></div>
                <div class="card"><div class="card-title">6. The Eleventh Minute</div><p class="card-sub">Central Case Table: Final Verdict.</p></div>
              </div>
            </div>
          </div>
        </div>
      `;
      document.getElementById('btn-back-title')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.showTitleScreen();
      });
      return;
    }
    if (kind === 'controls') {
      this.root.innerHTML = `
        <div class="modal-backdrop ui-interactive">
          <div class="modal-panel" style="max-width: 680px;">
            <div class="modal-header">
              <h2 class="modal-title">3D Investigation Controls & Guide</h2>
              <button id="btn-back-title" class="btn">Back</button>
            </div>
            <div class="modal-body">
              <div class="grid-2">
                <div class="card">
                  <div class="card-title">Desktop 3D Controls</div>
                  <p class="card-sub">
                    <strong>WASD / Arrow Keys</strong>: Move 3D Investigator<br/>
                    <strong>Mouse Drag</strong>: Orbit 3D Camera<br/>
                    <strong>Mouse Wheel</strong>: Zoom Camera<br/>
                    <strong>Shift</strong>: Sprint<br/>
                    <strong>E</strong>: Collect Evidence / Interview Witness / Console<br/>
                    <strong>Tab</strong>: Open Evidence Journal & Contradiction Analyzer<br/>
                    <strong>F3</strong>: Toggle Intel CPU Performance Panel<br/>
                    <strong>Esc</strong>: Pause Menu
                  </p>
                </div>
                <div class="card">
                  <div class="card-title">How to Solve the Case</div>
                  <p class="card-sub">
                    1. Explore all 6 3D wings of Sector 7 and scan glowing evidence crystals.<br/>
                    2. Interview all 5 3D witnesses and record their memory claims.<br/>
                    3. Open the <strong>Contradiction Analyzer [Tab]</strong> to pair conflicting statements with forensic evidence.<br/>
                    4. Confront witnesses with verified contradictions to unlock their secrets.<br/>
                    5. Access the <strong>Central Truth Console</strong> to deliver your final verdict.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      document.getElementById('btn-back-title')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.showTitleScreen();
      });
      return;
    }

    this.renderSettingsModal(() => this.showTitleScreen());
  }

  public showOpeningSequence(
    steps: Array<{ voiceId: string; title: string; text: string }>,
    onComplete: () => void
  ): void {
    if (!this.root) return;
    let index = 0;
    let completed = false;

    const finish = () => {
      if (completed) return;
      completed = true;
      audioEngine.stopVoice();
      onComplete();
    };

    const renderStep = () => {
      if (!this.root || completed) return;
      const step = steps[index];
      if (!step) {
        finish();
        return;
      }
      this.root.innerHTML = `
        <div class="modal-backdrop ui-interactive" style="background: rgba(4, 6, 14, 0.86);">
          <div class="modal-panel" style="max-width: 780px; padding: 36px; text-align: center;">
            <div class="badge badge-amber" style="margin-bottom: 14px;">${this.escape(step.title)}</div>
            <p style="font-size: 21px; line-height: 1.65; color: #f8fafc; min-height: 74px; margin: 12px 0 26px;">
              "${this.escape(step.text)}"
            </p>
            <div style="display: flex; justify-content: center; gap: 12px;">
              <button id="btn-open-next" class="btn btn-primary" type="button">${index >= steps.length - 1 ? 'Begin Investigation' : 'Next'}</button>
              <button id="btn-open-skip" class="btn" type="button">Skip Intro</button>
            </div>
          </div>
        </div>
      `;
      audioEngine.playVoice(step.voiceId, step.text, 'witness', () => {
        if (completed) return;
        if (index < steps.length - 1) {
          index += 1;
          renderStep();
        }
      });

      document.getElementById('btn-open-next')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        if (index >= steps.length - 1) {
          finish();
        } else {
          index += 1;
          renderStep();
        }
      });
      document.getElementById('btn-open-skip')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        finish();
      });
    };

    renderStep();
  }

  public showFacilityHUD(): void {
    this.modal = 'none';
    this.renderFacility();
  }

  public refreshHUD(): void {
    if (this.modal === 'none') {
      this.renderFacility();
    }
  }

  public toggleJournal(): void {
    if (this.modal === 'journal') {
      this.modal = 'none';
      this.renderFacility();
    } else if (this.modal === 'none') {
      this.modal = 'journal';
      this.renderFacility();
    }
  }

  public toggleCityMap(): void {
    if (this.modal === 'map') {
      this.modal = 'none';
      this.renderFacility();
    } else if (this.modal === 'none') {
      this.modal = 'map';
      this.renderFacility();
    }
  }

  public updateMinimap(playerX: number, playerZ: number, playerYaw: number): void {
    const canvas = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 2.6;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, w, h);

    // Road grid relative to player
    const toMapX = (wx: number) => cx + (wx - playerX) * scale;
    const toMapY = (wz: number) => cy + (wz - playerZ) * scale;

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, toMapY(-5.2) - 6, w, 12); // Indiranagar 12th Main
    ctx.fillRect(toMapX(-5.5) - 6, 0, 12, h); // Cross road

    // Evidence markers (cyan)
    for (const ev of Object.values(this.state.evidence)) {
      if (ev.collected) continue;
      const ex = (ev.x - 960) / 30;
      const ez = (ev.y - 560) / 30;
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.arc(toMapX(ex), toMapY(ez), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Witness markers (emerald/amber)
    for (const wit of Object.values(this.state.witnesses)) {
      const wx = (wit.x - 960) / 30;
      const wz = (wit.y - 560) / 30;
      ctx.fillStyle = wit.interviewed ? '#10b981' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(toMapX(wx), toMapY(wz), 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Current Mission Target beacon
    const mission = getCurrentMission(this.state);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toMapX(mission.targetX), toMapY(mission.targetZ), 7, 0, Math.PI * 2);
    ctx.stroke();

    // Player direction arrow at center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  public handleEscapeKey(): void {
    if (this.modal === 'pause') {
      this.modal = 'none';
      this.renderFacility();
    } else if (this.modal === 'settings') {
      this.modal = 'pause';
      this.renderFacility();
    } else if (this.modal === 'journal' || this.modal === 'decision' || this.modal === 'map') {
      if (this.modal === 'decision') audioEngine.playMusic('Sector');
      this.modal = 'none';
      this.renderFacility();
    } else if (this.modal === 'dialogue') {
      this.closeDialogue();
    } else if (this.modal === 'none') {
      this.modal = 'pause';
      this.renderFacility();
    }
  }

  public openDialogue(witnessId: WitnessId, onClose: () => void): void {
    const w = this.state.witnesses[witnessId];
    if (!w) return;
    const wasInterviewed = w.interviewed;
    recordWitnessInterview(this.state, witnessId);

    const rule = Object.values(this.state.contradictions).find((c) => c.witnessId === witnessId);
    const shouldConfront = Boolean(rule?.discovered && !w.contradictionResolved);

    this.activeWitnessId = witnessId;
    this.isConfrontationScene = shouldConfront;
    if (shouldConfront) {
      this.activeScript = w.confrontationScript;
    } else if (wasInterviewed) {
      // Avoid repeating the entire 4-line conversation on re-interaction
      const summaryLine = w.contradictionResolved
        ? w.confrontationScript[w.confrontationScript.length - 1]
        : w.cinematicScript[2] ?? w.cinematicScript[0];
      this.activeScript = summaryLine ? [summaryLine] : w.cinematicScript;
    } else {
      this.activeScript = w.cinematicScript;
    }
    this.activeLineIndex = 0;
    this.activeDialoguePaused = false;
    this.activeDialogueFinished = false;
    this.onDialogueClose = onClose;
    this.modal = 'dialogue';

    if (shouldConfront) {
      confrontWitnessWithContradiction(this.state, witnessId);
    } else if (!wasInterviewed) {
      for (const line of w.cinematicScript) {
        appendConversation(w, line.speaker, line.text, 'cinematic-voice');
      }
    }
    saveGameState(this.state);
    this.playCurrentDialogueLine();
  }

  private playCurrentDialogueLine(): void {
    if (this.modal !== 'dialogue' || !this.activeWitnessId) return;
    const line = this.activeScript[this.activeLineIndex];
    if (!line) {
      this.activeDialogueFinished = true;
      this.renderFacility();
      return;
    }

    this.worldCallbacks?.onSetDialogueShot(line.cameraShot);
    this.renderFacility();

    audioEngine.playVoice(line.voiceId, line.text, line.speakerKind, () => {
      if (this.modal !== 'dialogue' || this.activeDialoguePaused || this.activeDialogueFinished) return;
      if (this.activeLineIndex < this.activeScript.length - 1) {
        this.activeLineIndex += 1;
        this.playCurrentDialogueLine();
      } else {
        this.activeDialogueFinished = true;
        this.renderFacility();
      }
    });
  }

  private closeDialogue(): void {
    audioEngine.stopVoice();
    this.modal = 'none';
    this.activeWitnessId = null;
    this.activeScript = [];
    const cb = this.onDialogueClose;
    this.onDialogueClose = null;
    this.renderFacility();
    cb?.();
  }

  public openDecisionModal(): void {
    this.modal = 'decision';
    this.renderFacility();
  }

  private renderFacility(): void {
    if (!this.root) return;
    const summary = getProgressSummary(this.state);
    const mission = getCurrentMission(this.state);

    const hudHtml = `
      <div class="hud-top">
        <div class="hud-card ui-interactive" style="max-width: 590px;">
          <div>
            <div class="hud-title" style="color:var(--amber);">INVESTIGATOR INV-04 • ${this.escape(mission.title)} [${mission.progressLabel}]</div>
            <div style="font-size: 11px; color: #e2e8f0; margin-top: 2px;">${this.escape(mission.objective)}</div>
            <div class="stamina-bar-wrap"><div id="stamina-fill" class="stamina-bar-fill" style="width:100%"></div></div>
          </div>
          <span class="hud-stat">Evidence: <span>${summary.evidenceCollected}/${summary.evidenceTotal}</span></span>
          <span class="hud-stat">Witnesses: <span>${summary.witnessesInterviewed}/${summary.witnessesTotal}</span></span>
          <span class="hud-stat">Contradictions: <span>${summary.contradictionsFound}/${summary.contradictionsTotal}</span></span>
        </div>
        <div class="hud-actions ui-interactive" style="align-items: center;">
          <div class="hud-card" style="padding: 6px 12px; gap: 10px;">
            <span class="hud-stat"><span id="hud-clock">10:30 BLR</span></span>
            <span class="hud-stat"><span id="hud-weather">Sunny • 27°C</span></span>
            <span class="hud-stat">Trust: <span>${summary.averageTrust}%</span></span>
          </div>
          <button id="hud-btn-map" class="btn" type="button">Map [M]</button>
          <button id="hud-btn-journal" class="btn btn-primary" type="button">Journal [Tab]</button>
          <button id="hud-btn-touch" class="btn" type="button">Pad</button>
          <button id="hud-btn-mute" class="btn" type="button">${this.settings.muted ? 'Unmute' : 'Mute'}</button>
          <button id="hud-btn-perf" class="btn" type="button">Perf [F3]</button>
          <button id="hud-btn-pause" class="btn" type="button">Pause [Esc]</button>
        </div>
      </div>
      ${this.settings.showPerfPanel ? this.renderPerfPanelHtml() : ''}
      <div id="toast-slot">${this.toastText ? `<div class="toast">${this.escape(this.toastText)}</div>` : ''}</div>
      <div id="interact-prompt-slot"></div>
      <div class="minimap-wrap">
        <div class="minimap-ring">
          <canvas id="minimap-canvas" width="136" height="136"></canvas>
        </div>
        <div class="minimap-label">INDIRANAGAR 12TH MAIN</div>
      </div>
      <div class="hud-equip">
        <strong>Forensic Scanner v4.2</strong>
        <span>WASD Move • Shift Run • C Crouch • E Interact • M Map</span>
      </div>
      ${this.renderTouchControlsHtml()}
    `;

    let modalHtml = '';
    if (this.modal === 'dialogue') modalHtml = this.renderDialogueHtml();
    else if (this.modal === 'journal') modalHtml = this.renderJournalHtml();
    else if (this.modal === 'map') modalHtml = this.renderCityMapHtml();
    else if (this.modal === 'pause') modalHtml = this.renderPauseHtml();
    else if (this.modal === 'decision') modalHtml = this.renderDecisionHtml();
    else if (this.modal === 'ending') modalHtml = this.renderEndingHtml();

    this.root.innerHTML = hudHtml + modalHtml;

    if (this.modal === 'settings') {
      this.renderSettingsModal(() => {
        this.modal = 'pause';
        this.renderFacility();
      });
      return;
    }

    this.attachFacilityListeners();
    this.renderInteractPromptSlot();
  }

  private renderPerfPanelHtml(): string {
    const tel = getSystemTelemetry();
    const bench = this.lastBenchmark;
    return `
      <div class="perf-panel ui-interactive">
        <div style="color: var(--emerald); font-weight: 700; margin-bottom: 8px; letter-spacing: 0.08em;">
          INTEL CPU & BROWSER TELEMETRY
        </div>
        <div class="perf-row"><span>Measured FPS:</span><strong id="perf-fps">${this.liveFps} FPS</strong></div>
        <div class="perf-row"><span>Frame Time:</span><strong id="perf-ms">${this.liveFrameMs} ms</strong></div>
        <div class="perf-row"><span>3D Asset Load:</span><strong>${this.loadTimeMs} ms</strong></div>
        <div class="perf-row"><span>Logical CPU Threads:</span><strong>${tel.cores}</strong></div>
        <div class="perf-row"><span>Device Memory:</span><strong>${tel.deviceMemoryGb} GB</strong></div>
        <div class="perf-row"><span>JS Heap Used:</span><strong>${tel.jsHeapUsedMb !== null ? `${tel.jsHeapUsedMb} MB` : 'N/A'}</strong></div>
        <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(148,163,184,0.2);">
          <button id="btn-run-bench" class="btn btn-primary" style="width: 100%; font-size: 11px; padding: 6px;">
            Run Real CPU Workload Benchmark
          </button>
          ${
            bench
              ? `<div style="margin-top: 7px; color: #cbd5e1; line-height: 1.4;">
                  Executed <strong>${bench.iterations.toLocaleString()}</strong> FNV-1a memory-integrity hashes in <strong>${bench.elapsedMs} ms</strong> (${bench.opsPerSec.toLocaleString()} ops/s).
                </div>`
              : `<div style="margin-top: 6px; color: #94a3b8; font-size: 10px;">
                  Measures real local CPU execution time for memory-hash verification & deterministic AI state checks.
                </div>`
          }
        </div>
      </div>
    `;
  }

  private renderTouchControlsHtml(): string {
    return `
      <div class="touch-controls">
        <div id="joystick-base" class="joystick-base" aria-label="Move Joystick">
          <div id="joystick-knob" class="joystick-knob"></div>
        </div>
        <div class="touch-action-group">
          <button id="touch-jump" class="touch-action-btn" type="button">JUMP</button>
          <button id="touch-crouch" class="touch-action-btn" type="button">CROUCH</button>
          <button id="touch-sprint" class="touch-action-btn" type="button">RUN</button>
          <button id="touch-interact" class="touch-action-btn" type="button">INTERACT</button>
        </div>
      </div>
    `;
  }

  private renderDialogueHtml(): string {
    if (!this.activeWitnessId) return '';
    const w = this.state.witnesses[this.activeWitnessId];
    const line = this.activeScript[this.activeLineIndex];
    const isInvestigator = line?.speakerKind === 'investigator';

    return `
      <div class="dialogue-stage ui-interactive">
        <div class="dialogue-container">
          <div class="dialogue-portrait">${getWitnessPortraitSvg(w.id)}</div>
          <div class="dialogue-box">
            <div class="dialogue-header">
              <div>
                <span class="npc-name" style="color: ${isInvestigator ? '#fbbf24' : 'var(--cyan)'}">
                  ${this.escape(line ? line.speaker : w.name)}
                </span>
                <span class="npc-role">
                  ${isInvestigator ? 'Lead Investigator' : `${this.escape(w.role)} • ${this.escape(w.locationLabel)}`}
                  ${this.isConfrontationScene ? ' • CONFRONTATION' : ''}
                </span>
              </div>
              <div>
                <span class="trust-pill">Trust: ${w.trust}/100 ${w.contradictionResolved ? '• TRUTH UNCOVERED' : ''}</span>
                <div class="trust-bar-wrap"><div class="trust-bar-fill" style="width:${w.trust}%"></div></div>
              </div>
            </div>
            <div class="dialogue-meta">
              Line ${Math.min(this.activeLineIndex + 1, this.activeScript.length)} of ${this.activeScript.length} •
              ${this.activeDialoguePaused ? 'PAUSED' : this.activeDialogueFinished ? 'CONVERSATION COMPLETE' : 'PLAYING ENGLISH VOICE'}
            </div>
            <div class="dialogue-text" style="font-size: 17px;">
              "${this.escape(line ? line.text : w.memories.statement)}"
            </div>
            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
              <button id="dlg-pause" class="btn" type="button">${this.activeDialoguePaused ? 'Resume' : 'Pause'}</button>
              <button id="dlg-replay" class="btn" type="button">Replay Line</button>
              <button id="dlg-skip" class="btn btn-primary" type="button">
                ${this.activeLineIndex < this.activeScript.length - 1 ? 'Next Line' : 'Finish'}
              </button>
              <button id="dlg-close" class="btn btn-danger" type="button">Close [Esc]</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderJournalHtml(): string {
    const evList = Object.values(this.state.evidence);
    const wList = Object.values(this.state.witnesses);
    const cList = Object.values(this.state.contradictions);

    let body = '';
    if (this.journalTab === 'evidence') {
      body = `
        <div class="grid-2">
          ${evList
            .map(
              (ev) => `
            <div class="card ${ev.collected ? 'verified' : ''}">
              <span class="badge ${ev.collected ? 'badge-emerald' : 'badge-amber'}">
                ${ev.collected ? ev.forensicTag : 'UNCOLLECTED'}
              </span>
              <h3 class="card-title">${ev.collected ? this.escape(ev.title) : '??? [Unscanned Signal]'}</h3>
              <p class="card-sub">${
                ev.collected
                  ? `${this.escape(ev.detail)}<br/><span style="color:var(--cyan)">Zone: ${this.escape(ev.zone)}</span>`
                  : `Located in: ${this.escape(ev.zone)}. Explore the facility and press [E] to scan.`
              }</p>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    } else if (this.journalTab === 'witnesses') {
      body = `
        <div class="grid-2">
          ${wList
            .map(
              (w) => `
            <div class="card ${w.contradictionResolved ? 'verified' : ''}">
              <span class="badge badge-cyan">Trust: ${w.trust}/100</span>
              <h3 class="card-title">${this.escape(w.name)} — ${this.escape(w.role)}</h3>
              <p class="card-sub">
                <strong>Personality:</strong> ${this.escape(w.personality)}<br/>
                <strong>Claimed Memory:</strong> ${
                  w.interviewed ? this.escape(w.memories.statement) : '<em>Not yet interviewed.</em>'
                }<br/>
                <strong>Secret:</strong> ${
                  w.secrets.revealed ? `<span style="color:var(--emerald)">${this.escape(w.secrets.text)}</span>` : '<em>Locked — verify contradiction & confront witness.</em>'
                }
              </p>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    } else {
      const interviewed = wList.filter((w) => w.interviewed);
      const collected = evList.filter((e) => e.collected);

      body = `
        <p style="font-size: 13px; color: #cbd5e1; margin-top: 0;">
          Select a <strong>Witness Memory Claim</strong> and pair it with a contradicting piece of <strong>Forensic Evidence</strong>, then click <strong>Verify Contradiction</strong>.
        </p>
        <div class="grid-2" style="margin-bottom: 14px;">
          <div>
            <div style="font-size: 12px; color: var(--cyan); margin-bottom: 6px; font-weight: 700;">1. WITNESS CLAIMS (${interviewed.length}/5)</div>
            ${
              interviewed.length === 0
                ? `<div class="card"><p class="card-sub">Interview witnesses in the facility first.</p></div>`
                : interviewed
                    .map(
                      (w) => `
                  <div class="card ${this.selectedWitnessForMatch === w.id ? 'selected' : ''}" data-match-w="${w.id}" style="cursor:pointer; margin-bottom: 8px;">
                    <div class="card-title">${this.escape(w.name)} (${w.memories.timestampClaim})</div>
                    <p class="card-sub">${this.escape(w.memories.summary)}</p>
                  </div>`
                    )
                    .join('')
            }
          </div>
          <div>
            <div style="font-size: 12px; color: var(--emerald); margin-bottom: 6px; font-weight: 700;">2. COLLECTED EVIDENCE (${collected.length}/6)</div>
            ${
              collected.length === 0
                ? `<div class="card"><p class="card-sub">Scan glowing evidence shards in Sector 7 first.</p></div>`
                : collected
                    .map(
                      (ev) => `
                  <div class="card ${this.selectedEvidenceForMatch === ev.id ? 'selected' : ''}" data-match-e="${ev.id}" style="cursor:pointer; margin-bottom: 8px;">
                    <div class="card-title">${this.escape(ev.title)}</div>
                    <p class="card-sub">${this.escape(ev.shortDesc)}</p>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px;">
          <button id="btn-verify-contradiction" class="btn btn-primary">Verify Contradiction</button>
          <span style="font-size: 13px; color: var(--amber);">${this.escape(this.matchFeedback)}</span>
        </div>
        <div style="font-size: 12px; color: var(--cyan); font-weight: 700; margin-bottom: 6px;">VERIFIED CONTRADICTIONS</div>
        <div class="grid-2">
          ${cList
            .filter((c) => c.discovered)
            .map(
              (c) => `
            <div class="card verified">
              <span class="badge badge-emerald">VERIFIED</span>
              <h3 class="card-title">${this.escape(c.title)}</h3>
              <p class="card-sub">${this.escape(c.explanation)}</p>
            </div>`
            )
            .join('') || `<div class="card"><p class="card-sub">No contradictions verified yet.</p></div>`}
        </div>
      `;
    }

    return `
      <div class="modal-backdrop ui-interactive">
        <div class="modal-panel">
          <div class="modal-header">
            <h2 class="modal-title">Forensic Evidence Journal</h2>
            <button id="btn-close-journal" class="btn">Close [Tab]</button>
          </div>
          <div class="modal-body">
            <div class="tab-row">
              <button class="btn ${this.journalTab === 'contradictions' ? 'btn-primary' : ''}" data-jtab="contradictions">Contradiction Analyzer</button>
              <button class="btn ${this.journalTab === 'evidence' ? 'btn-primary' : ''}" data-jtab="evidence">Evidence (${evList.filter((e) => e.collected).length}/${evList.length})</button>
              <button class="btn ${this.journalTab === 'witnesses' ? 'btn-primary' : ''}" data-jtab="witnesses">Witness Memory Models</button>
            </div>
            ${body}
          </div>
        </div>
      </div>
    `;
  }

  private renderCityMapHtml(): string {
    const locations = [
      { id: 'case', name: 'Central Case Table (Rooftop)', desc: 'Reconstruct the 11 minutes & submit your final verdict.', x: 0, z: 3.5, tag: 'MISSION 6' },
      { id: 'apt', name: 'Kaveri Apartments — Gate 1', desc: 'Security Guard Vikram & CCTV DVR Gatehouse.', x: -18, z: 8, tag: 'MISSION 1' },
      { id: 'tea', name: 'Ganesh Tea Stall — 12th Main', desc: 'Delivery Rider Kabir & Parcel Receipt #409.', x: -18, z: -6, tag: 'MISSION 2 / 4' },
      { id: 'metro', name: 'Namma Metro — Indiranagar', desc: "Aria & Aanya's Backup SIM Card.", x: 0, z: -8, tag: 'MISSION 3' },
      { id: 'office', name: 'Veridian Systems Corporate Office', desc: 'Executive Julian Mercer & FASTag Dashcam Ping.', x: 16, z: 8, tag: 'MISSION 5' },
      { id: 'hosp', name: "St. Martha's Trauma Wing", desc: 'Dr. Meera & Torn Hospital Triage Wristband.', x: 16, z: -6, tag: 'MISSION 5 / 6' }
    ];

    return `
      <div class="modal-backdrop ui-interactive">
        <div class="modal-panel" style="max-width: 820px;">
          <div class="modal-header">
            <h2 class="modal-title">Bengaluru 2042 — Indiranagar District Map</h2>
            <button id="btn-close-map" class="btn" type="button">Close [M]</button>
          </div>
          <div class="modal-body">
            <p style="font-size: 13px; color: #cbd5e1; margin-top: 0;">
              Select any connected district location below to <strong>Fast Travel</strong> directly there:
            </p>
            <div class="grid-2">
              ${locations
                .map(
                  (loc) => `
                <div class="card">
                  <span class="badge badge-cyan">${loc.tag}</span>
                  <h3 class="card-title">${this.escape(loc.name)}</h3>
                  <p class="card-sub" style="margin-bottom: 10px;">${this.escape(loc.desc)}</p>
                  <button class="btn btn-primary" data-travel-x="${loc.x}" data-travel-z="${loc.z}" type="button" style="width: 100%;">
                    Fast Travel Here
                  </button>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderPauseHtml(): string {
    return `
      <div class="modal-backdrop ui-interactive">
        <div class="modal-panel" style="max-width: 460px;">
          <div class="modal-header">
            <h2 class="modal-title">Investigation Paused</h2>
          </div>
          <div class="modal-body" style="display: flex; flex-direction: column; gap: 10px;">
            <button id="pause-resume" class="btn btn-primary">Resume Investigation</button>
            <button id="pause-settings" class="btn">Settings & Audio / Ollama</button>
            <button id="pause-restart" class="btn btn-amber">Restart Chapter</button>
            <button id="pause-title" class="btn btn-danger">Return to Title Screen</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderDecisionHtml(): string {
    const s = getProgressSummary(this.state);
    return `
      <div class="modal-backdrop ui-interactive">
        <div class="modal-panel" style="max-width: 780px;">
          <div class="modal-header">
            <h2 class="modal-title">Central Case Table — Final Verdict</h2>
            <button id="btn-close-decision" class="btn" type="button">Back to Investigation</button>
          </div>
          <div class="modal-body">
            <p style="font-size: 14px; color: #cbd5e1; margin-top: 0;">
              Case Readiness: <strong>${s.evidenceCollected}/${s.evidenceTotal}</strong> Evidence •
              <strong>${s.witnessesInterviewed}/${s.witnessesTotal}</strong> Witnesses •
              <strong>${s.contradictionsFound}/${s.contradictionsTotal}</strong> Verified Contradictions
            </p>
            <div class="grid-2">
              <div class="card verified">
                <span class="badge badge-emerald">EVIDENCE-BASED VERDICT</span>
                <h3 class="card-title">1. Publish the Last 11 Minutes</h3>
                <p class="card-sub">Submit your reconstructed timeline to the Press Guild & Police Oversight. Requires at least 3 verified contradictions (including Dr. Meera or Julian) to protect Aanya Rao.</p>
                <button id="dec-truth" class="btn btn-primary" type="button" style="margin-top: 10px; width: 100%;">Publish Verified Report</button>
              </div>
              <div class="card">
                <span class="badge badge-amber">CORPORATE SETTLEMENT</span>
                <h3 class="card-title">2. Seal File for Veridian</h3>
                <p class="card-sub">Accept Julian Mercer’s account and return the Press Drive to Veridian Systems quietly.</p>
                <button id="dec-purge" class="btn btn-danger" type="button" style="margin-top: 10px; width: 100%;">Seal Case File</button>
              </div>
              <div class="card">
                <span class="badge badge-cyan">UNVERIFIED LEAK</span>
                <h3 class="card-title">3. Release Raw Statements</h3>
                <p class="card-sub">Dump all conflicting witness accounts to social feeds without verifying the physical evidence.</p>
                <button id="dec-leak" class="btn btn-amber" type="button" style="margin-top: 10px; width: 100%;">Leak Unverified Timeline</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderEndingHtml(): string {
    if (!this.endingData) return '';
    const s = getProgressSummary(this.state);
    return `
      <div class="modal-backdrop ui-interactive">
        <div class="modal-panel" style="max-width: 720px;">
          <div class="modal-header">
            <h2 class="modal-title">${this.escape(this.endingData.title)}</h2>
          </div>
          <div class="modal-body">
            <div class="badge badge-cyan" style="margin-bottom: 10px;">${this.escape(this.endingData.subtitle)}</div>
            <p style="font-size: 15px; line-height: 1.6; color: #f8fafc;">${this.escape(this.endingData.summary)}</p>
            <div class="card verified" style="margin: 16px 0;">
              <div class="card-title">Social Impact — Humanity XP: Open Innovation</div>
              <p class="card-sub">${this.escape(this.endingData.socialImpactNote)}</p>
            </div>
            <div style="font-family: var(--font-mono); font-size: 12px; color: var(--text-muted);">
              Final Metrics: ${s.evidenceCollected}/${s.evidenceTotal} Evidence • ${s.contradictionsFound}/${s.contradictionsTotal} Contradictions • Avg Trust ${s.averageTrust}%
            </div>
          </div>
          <div class="modal-footer">
            <button id="end-replay" class="btn btn-primary">Play Again</button>
            <button id="end-title" class="btn">Title Screen</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderSettingsModal(onClose: () => void): void {
    if (!this.root) return;
    this.root.innerHTML = `
      <div class="modal-backdrop ui-interactive">
        <div class="modal-panel" style="max-width: 540px;">
          <div class="modal-header">
            <h2 class="modal-title">Settings & Local AI Options</h2>
            <button id="set-close" class="btn">Done</button>
          </div>
          <div class="modal-body" style="display: flex; flex-direction: column; gap: 14px;">
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Master Volume (${Math.round(this.settings.masterVolume * 100)}%)</span>
              <input id="set-vol" type="range" min="0" max="1" step="0.05" value="${this.settings.masterVolume}" />
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Music Volume (${Math.round((this.settings.musicVolume ?? 0.55) * 100)}%)</span>
              <input id="set-mvol" type="range" min="0" max="1" step="0.05" value="${this.settings.musicVolume ?? 0.55}" />
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>SFX Volume (${Math.round((this.settings.sfxVolume ?? 0.75) * 100)}%)</span>
              <input id="set-svol" type="range" min="0" max="1" step="0.05" value="${this.settings.sfxVolume ?? 0.75}" />
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Voice Volume (${Math.round((this.settings.voiceVolume ?? 0.95) * 100)}%)</span>
              <input id="set-vvol" type="range" min="0" max="1" step="0.05" value="${this.settings.voiceVolume ?? 0.95}" />
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Mute All Audio</span>
              <input id="set-mute" type="checkbox" ${this.settings.muted ? 'checked' : ''} />
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Background Music</span>
              <input id="set-amb" type="checkbox" ${this.settings.ambientEnabled ? 'checked' : ''} />
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Sound Effects (SFX)</span>
              <input id="set-sfx" type="checkbox" ${this.settings.sfxEnabled ? 'checked' : ''} />
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Show Intel CPU Telemetry Panel [F3]</span>
              <input id="set-perf" type="checkbox" ${this.settings.showPerfPanel ? 'checked' : ''} />
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Controls Mode</span>
              <select id="set-ctrl-mode" style="background:#0f172a; color:#e2e8f0; border:1px solid #334155; padding:4px 8px; border-radius:6px;">
                <option value="auto" ${!this.settings.controlMode || this.settings.controlMode === 'auto' ? 'selected' : ''}>Auto Detect</option>
                <option value="mobile" ${this.settings.controlMode === 'mobile' ? 'selected' : ''}>Mobile Touch Joystick</option>
                <option value="desktop" ${this.settings.controlMode === 'desktop' ? 'selected' : ''}>Desktop KB + Mouse</option>
              </select>
            </label>
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Graphics Quality Preset</span>
              <select id="set-preset" style="background:#0f172a; color:#e2e8f0; border:1px solid #334155; padding:4px 8px; border-radius:6px;">
                <option value="low" ${this.settings.graphicsPreset === 'low' ? 'selected' : ''}>Low (Battery / Integrated)</option>
                <option value="medium" ${!this.settings.graphicsPreset || this.settings.graphicsPreset === 'medium' ? 'selected' : ''}>Medium (Balanced)</option>
                <option value="high" ${this.settings.graphicsPreset === 'high' ? 'selected' : ''}>High (Ultra Shadows & Rain)</option>
              </select>
            </label>
            <div class="card">
              <label style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span>Optional Local Ollama (Dev Only)</span>
                <input id="set-ollama" type="checkbox" ${this.settings.useOllamaDev ? 'checked' : ''} />
              </label>
              <input id="set-ollama-model" type="text" value="${this.escape(this.settings.ollamaModel)}"
                style="width: 100%; padding: 6px 8px; background: #070b18; border: 1px solid #334155; color: #e2e8f0; border-radius: 6px;" />
              <p class="card-sub" style="margin-top: 6px;">
                Default is deterministic local memory logic (works offline & on GitHub Pages). If Ollama runs on localhost:11434 during local dev, enabling this augments witness phrasing.
              </p>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('set-vol')?.addEventListener('input', (e) => {
      this.settings.masterVolume = Number((e.target as HTMLInputElement).value);
      audioEngine.updateSettings(this.settings);
      saveSettings(this.settings);
    });
    document.getElementById('set-mvol')?.addEventListener('input', (e) => {
      this.settings.musicVolume = Number((e.target as HTMLInputElement).value);
      audioEngine.updateSettings(this.settings);
      saveSettings(this.settings);
    });
    document.getElementById('set-svol')?.addEventListener('input', (e) => {
      this.settings.sfxVolume = Number((e.target as HTMLInputElement).value);
      audioEngine.updateSettings(this.settings);
      saveSettings(this.settings);
    });
    document.getElementById('set-vvol')?.addEventListener('input', (e) => {
      this.settings.voiceVolume = Number((e.target as HTMLInputElement).value);
      audioEngine.updateSettings(this.settings);
      saveSettings(this.settings);
    });
    document.getElementById('set-mute')?.addEventListener('change', (e) => {
      this.settings.muted = (e.target as HTMLInputElement).checked;
      audioEngine.updateSettings(this.settings);
      saveSettings(this.settings);
    });
    document.getElementById('set-amb')?.addEventListener('change', (e) => {
      this.settings.ambientEnabled = (e.target as HTMLInputElement).checked;
      audioEngine.updateSettings(this.settings);
      saveSettings(this.settings);
    });
    document.getElementById('set-sfx')?.addEventListener('change', (e) => {
      this.settings.sfxEnabled = (e.target as HTMLInputElement).checked;
      saveSettings(this.settings);
    });
    document.getElementById('set-perf')?.addEventListener('change', (e) => {
      this.settings.showPerfPanel = (e.target as HTMLInputElement).checked;
      saveSettings(this.settings);
    });
    document.getElementById('set-ctrl-mode')?.addEventListener('change', (e) => {
      this.settings.controlMode = (e.target as HTMLSelectElement).value as 'auto' | 'mobile' | 'desktop';
      saveSettings(this.settings);
      this.applyControlMode();
    });
    document.getElementById('set-preset')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as 'low' | 'medium' | 'high';
      this.settings.graphicsPreset = val;
      this.settings.highQuality = val !== 'low';
      saveSettings(this.settings);
    });
    document.getElementById('set-ollama')?.addEventListener('change', (e) => {
      this.settings.useOllamaDev = (e.target as HTMLInputElement).checked;
      saveSettings(this.settings);
    });
    document.getElementById('set-ollama-model')?.addEventListener('input', (e) => {
      this.settings.ollamaModel = (e.target as HTMLInputElement).value;
      saveSettings(this.settings);
    });
    document.getElementById('set-close')?.addEventListener('click', () => {
      audioEngine.playUiClick();
      onClose();
    });
  }

  private attachFacilityListeners(): void {
    document.getElementById('hud-btn-map')?.addEventListener('click', () => {
      audioEngine.playUiClick();
      this.toggleCityMap();
    });
    document.getElementById('hud-btn-journal')?.addEventListener('click', () => {
      audioEngine.playUiClick();
      this.toggleJournal();
    });
    document.getElementById('hud-btn-touch')?.addEventListener('click', () => {
      audioEngine.playUiClick();
      const isCurrentlyMobile = document.body.classList.contains('mobile-controls');
      this.settings.controlMode = isCurrentlyMobile ? 'desktop' : 'mobile';
      saveSettings(this.settings);
      this.applyControlMode();
    });
    document.getElementById('hud-btn-mute')?.addEventListener('click', () => {
      this.settings.muted = !this.settings.muted;
      audioEngine.updateSettings(this.settings);
      saveSettings(this.settings);
      this.renderFacility();
    });
    document.getElementById('hud-btn-perf')?.addEventListener('click', () => {
      audioEngine.playUiClick();
      this.togglePerfPanel();
    });
    document.getElementById('hud-btn-pause')?.addEventListener('click', () => {
      audioEngine.playUiClick();
      this.modal = 'pause';
      this.renderFacility();
    });
    document.getElementById('btn-run-bench')?.addEventListener('click', () => {
      audioEngine.playUiClick();
      this.lastBenchmark = runRealCpuBenchmark(150000);
      this.renderFacility();
    });

    // Virtual Analog Joystick & Touch Buttons
    const joyBase = document.getElementById('joystick-base');
    const joyKnob = document.getElementById('joystick-knob');
    const sprintBtn = document.getElementById('touch-sprint');
    const crouchBtn = document.getElementById('touch-crouch');
    let touchSprint = false;
    let touchCrouch = false;
    let joyPointerId: number | null = null;
    let joyVec = { x: 0, y: 0 };

    const updateJoystick = (clientX: number, clientY: number) => {
      if (!joyBase || !joyKnob) return;
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.36;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      joyVec = { x: dx / maxR, y: dy / maxR };
      this.worldCallbacks?.onTouchMove(joyVec.x, joyVec.y, touchSprint, touchCrouch);
    };

    const resetJoystick = () => {
      joyPointerId = null;
      joyVec = { x: 0, y: 0 };
      if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
      this.worldCallbacks?.onTouchMove(0, 0, touchSprint, touchCrouch);
    };

    joyBase?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      joyPointerId = e.pointerId;
      joyBase.setPointerCapture(e.pointerId);
      updateJoystick(e.clientX, e.clientY);
    });
    joyBase?.addEventListener('pointermove', (e) => {
      if (joyPointerId !== e.pointerId) return;
      e.stopPropagation();
      updateJoystick(e.clientX, e.clientY);
    });
    joyBase?.addEventListener('pointerup', (e) => {
      if (joyPointerId !== e.pointerId) return;
      e.stopPropagation();
      resetJoystick();
    });
    joyBase?.addEventListener('pointercancel', () => resetJoystick());

    crouchBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      touchCrouch = !touchCrouch;
      if (touchCrouch) touchSprint = false;
      crouchBtn.classList.toggle('active', touchCrouch);
      sprintBtn?.classList.toggle('active', touchSprint);
      this.worldCallbacks?.onTouchMove(joyVec.x, joyVec.y, touchSprint, touchCrouch);
    });
    sprintBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      touchSprint = !touchSprint;
      if (touchSprint) touchCrouch = false;
      sprintBtn.classList.toggle('active', touchSprint);
      crouchBtn?.classList.toggle('active', touchCrouch);
      this.worldCallbacks?.onTouchMove(joyVec.x, joyVec.y, touchSprint, touchCrouch);
    });
    document.getElementById('touch-jump')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.worldCallbacks?.onTouchMove(joyVec.x, joyVec.y, touchSprint, touchCrouch, true);
    });
    document.getElementById('touch-interact')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.worldCallbacks?.onInteract();
    });

    // Dialogue listeners (automatic cinematic playback controls)
    if (this.modal === 'dialogue' && this.activeWitnessId) {
      document.getElementById('dlg-pause')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.activeDialoguePaused = !this.activeDialoguePaused;
        if (this.activeDialoguePaused) {
          audioEngine.pauseVoice();
        } else {
          audioEngine.resumeVoice();
        }
        this.renderFacility();
      });
      document.getElementById('dlg-replay')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.activeDialoguePaused = false;
        this.activeDialogueFinished = false;
        this.playCurrentDialogueLine();
      });
      document.getElementById('dlg-skip')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.activeDialoguePaused = false;
        if (this.activeLineIndex < this.activeScript.length - 1) {
          this.activeLineIndex += 1;
          this.playCurrentDialogueLine();
        } else {
          this.closeDialogue();
        }
      });
      document.getElementById('dlg-close')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.closeDialogue();
      });
    }

    // Journal listeners
    if (this.modal === 'journal') {
      document.getElementById('btn-close-journal')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.modal = 'none';
        this.renderFacility();
      });
      document.querySelectorAll<HTMLElement>('[data-jtab]').forEach((el) => {
        el.addEventListener('click', () => {
          audioEngine.playUiClick();
          this.journalTab = el.dataset.jtab as 'evidence' | 'witnesses' | 'contradictions';
          this.renderFacility();
        });
      });
      document.querySelectorAll<HTMLElement>('[data-match-w]').forEach((el) => {
        el.addEventListener('click', () => {
          this.selectedWitnessForMatch = el.dataset.matchW as WitnessId;
          this.renderFacility();
        });
      });
      document.querySelectorAll<HTMLElement>('[data-match-e]').forEach((el) => {
        el.addEventListener('click', () => {
          this.selectedEvidenceForMatch = el.dataset.matchE!;
          this.renderFacility();
        });
      });
      document.getElementById('btn-verify-contradiction')?.addEventListener('click', () => {
        if (!this.selectedWitnessForMatch || !this.selectedEvidenceForMatch) {
          audioEngine.playError();
          this.matchFeedback = 'Select one Witness Claim and one Evidence item first.';
          this.renderFacility();
          return;
        }
        const res = evaluateContradiction(this.state, this.selectedWitnessForMatch, this.selectedEvidenceForMatch);
        this.matchFeedback = res.message;
        if (res.matched) {
          audioEngine.playContradictionSuccess();
          saveGameState(this.state);
          this.root?.classList.remove('glitch-active');
          void this.root?.offsetWidth;
          this.root?.classList.add('glitch-active');
        } else {
          audioEngine.playError();
        }
        this.renderFacility();
      });
    }

    // City Map listeners
    if (this.modal === 'map') {
      document.getElementById('btn-close-map')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.modal = 'none';
        this.renderFacility();
      });
      document.querySelectorAll<HTMLElement>('[data-travel-x]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tx = Number(btn.dataset.travelX);
          const tz = Number(btn.dataset.travelZ);
          audioEngine.playAutoHorn();
          this.modal = 'none';
          this.worldCallbacks?.onFastTravel(tx, tz);
          this.renderFacility();
        });
      });
    }

    // Pause listeners
    if (this.modal === 'pause') {
      document.getElementById('pause-resume')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.modal = 'none';
        this.renderFacility();
      });
      document.getElementById('pause-settings')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.modal = 'settings';
        this.renderFacility();
      });
      document.getElementById('pause-restart')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        clearSavedGameState();
        this.state = createNewGameState();
        this.modal = 'none';
        this.worldCallbacks?.onRestartChapter();
      });
      document.getElementById('pause-title')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        saveGameState(this.state);
        this.modal = 'none';
        this.worldCallbacks?.onReturnTitle();
      });
    }

    // Decision listeners
    if (this.modal === 'decision') {
      document.getElementById('btn-close-decision')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        audioEngine.playMusic('Sector');
        this.modal = 'none';
        this.renderFacility();
      });
      const triggerEnding = (choice: 'publish_truth' | 'corporate_purge' | 'release_unverified') => {
        audioEngine.playVerdict();
        audioEngine.playMusic('Victory', false);
        this.endingData = determineEnding(this.state, choice);
        saveGameState(this.state);
        this.modal = 'ending';
        this.renderFacility();
      };
      document.getElementById('dec-truth')?.addEventListener('click', () => triggerEnding('publish_truth'));
      document.getElementById('dec-purge')?.addEventListener('click', () => triggerEnding('corporate_purge'));
      document.getElementById('dec-leak')?.addEventListener('click', () => triggerEnding('release_unverified'));
    }

    // Ending listeners
    if (this.modal === 'ending') {
      document.getElementById('end-replay')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        clearSavedGameState();
        this.state = createNewGameState();
        this.modal = 'none';
        this.worldCallbacks?.onRestartChapter();
      });
      document.getElementById('end-title')?.addEventListener('click', () => {
        audioEngine.playUiClick();
        this.modal = 'none';
        this.worldCallbacks?.onReturnTitle();
      });
    }
  }

  private escape(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

export const uiManager = new UIManager();
