import {
  createInitialContradictions,
  createInitialEvidence,
  createInitialWitnesses,
  DEFAULT_SETTINGS
} from './data.ts';
import type {
  ContradictionRule,
  EndingId,
  GameSettings,
  GameState,
  WitnessId,
  WitnessMemoryModel
} from './types.ts';

const STORAGE_STATE_KEY = 'memory_leak_11min_save_v1';
const STORAGE_SETTINGS_KEY = 'memory_leak_settings_v1';

export function createNewGameState(): GameState {
  return {
    started: false,
    playerX: 960,
    playerY: 560,
    witnesses: createInitialWitnesses(),
    evidence: createInitialEvidence(),
    contradictions: createInitialContradictions(),
    unlockedStatements: [],
    endingReached: null,
    elapsedSeconds: 0
  };
}

export function clampTrust(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function collectEvidence(state: GameState, evidenceId: string): {
  collectedNow: boolean;
  title: string;
} {
  const item = state.evidence[evidenceId];
  if (!item) {
    return { collectedNow: false, title: 'Unknown Evidence' };
  }
  if (item.collected) {
    return { collectedNow: false, title: item.title };
  }
  item.collected = true;
  return { collectedNow: true, title: item.title };
}

export function recordWitnessInterview(state: GameState, witnessId: WitnessId): void {
  const witness = state.witnesses[witnessId];
  if (!witness) return;
  witness.interviewed = true;
  if (!state.unlockedStatements.includes(witnessId)) {
    state.unlockedStatements.push(witnessId);
  }
}

export function appendConversation(
  witness: WitnessMemoryModel,
  speaker: string,
  text: string,
  mode: 'cinematic-voice' | 'deterministic-memory' | 'ollama-local' = 'cinematic-voice'
): void {
  witness.conversationHistory.push({
    speaker,
    text,
    mode,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  });
  if (witness.conversationHistory.length > 30) {
    witness.conversationHistory.shift();
  }
}

export function evaluateContradiction(
  state: GameState,
  witnessId: WitnessId,
  evidenceId: string
): {
  matched: boolean;
  alreadyDiscovered: boolean;
  rule?: ContradictionRule;
  message: string;
} {
  const witness = state.witnesses[witnessId];
  const evidence = state.evidence[evidenceId];

  if (!witness || !evidence) {
    return {
      matched: false,
      alreadyDiscovered: false,
      message: 'Select both a witness statement and a collected piece of evidence.'
    };
  }

  if (!evidence.collected) {
    return {
      matched: false,
      alreadyDiscovered: false,
      message: 'That evidence has not been collected yet.'
    };
  }

  if (!state.unlockedStatements.includes(witnessId)) {
    return {
      matched: false,
      alreadyDiscovered: false,
      message: `Speak with ${witness.name} first to record their statement.`
    };
  }

  const rule = Object.values(state.contradictions).find(
    (c) => c.witnessId === witnessId && c.requiredEvidenceId === evidenceId
  );

  if (!rule) {
    return {
      matched: false,
      alreadyDiscovered: false,
      message: `No direct contradiction between ${witness.name}'s account and "${evidence.title}".`
    };
  }

  if (rule.discovered) {
    return {
      matched: true,
      alreadyDiscovered: true,
      rule,
      message: `Contradiction already verified: ${rule.title}`
    };
  }

  rule.discovered = true;
  return {
    matched: true,
    alreadyDiscovered: false,
    rule,
    message: `CONTRADICTION VERIFIED: ${rule.title}`
  };
}

export function confrontWitnessWithContradiction(
  state: GameState,
  witnessId: WitnessId
): {
  success: boolean;
  response: string;
  secretRevealed: string | null;
} {
  const witness = state.witnesses[witnessId];
  const rule = Object.values(state.contradictions).find((c) => c.witnessId === witnessId);
  if (!witness || !rule || !rule.discovered) {
    return {
      success: false,
      response: 'Verify a contradiction against their statement in the Journal [Tab] first.',
      secretRevealed: null
    };
  }

  if (!witness.contradictionResolved) {
    witness.contradictionResolved = true;
    witness.trust = clampTrust(witness.trust + rule.trustDeltaOnConfront);
    witness.secrets.revealed = true;
    for (const line of witness.confrontationScript) {
      appendConversation(witness, line.speaker, line.text, 'cinematic-voice');
    }
    return {
      success: true,
      response: witness.confrontationScript[witness.confrontationScript.length - 1]?.text ?? witness.secrets.text,
      secretRevealed: witness.secrets.text
    };
  }

  return {
    success: true,
    response: witness.secrets.text,
    secretRevealed: witness.secrets.text
  };
}

export function getProgressSummary(state: GameState): {
  evidenceCollected: number;
  evidenceTotal: number;
  witnessesInterviewed: number;
  witnessesTotal: number;
  contradictionsFound: number;
  contradictionsTotal: number;
  averageTrust: number;
} {
  const evList = Object.values(state.evidence);
  const wList = Object.values(state.witnesses);
  const cList = Object.values(state.contradictions);

  const avgTrust = Math.round(wList.reduce((acc, w) => acc + w.trust, 0) / wList.length);

  return {
    evidenceCollected: evList.filter((e) => e.collected).length,
    evidenceTotal: evList.length,
    witnessesInterviewed: wList.filter((w) => w.interviewed).length,
    witnessesTotal: wList.length,
    contradictionsFound: cList.filter((c) => c.discovered).length,
    contradictionsTotal: cList.length,
    averageTrust: avgTrust
  };
}

export interface MissionStatus {
  number: number;
  title: string;
  objective: string;
  progressLabel: string;
  targetX: number;
  targetZ: number;
}

export function getCurrentMission(state: GameState): MissionStatus {
  if (!state.witnesses.vikram.interviewed || !state.evidence.ev_cctv_log.collected) {
    return {
      number: 1,
      title: 'MISSION 1 — THE LAST SIGNAL',
      objective: 'Investigate Kaveri Apartments (SW), interview Vikram & recover missing CCTV log.',
      progressLabel: `${Number(state.witnesses.vikram.interviewed) + Number(state.evidence.ev_cctv_log.collected)}/2`,
      targetX: -20,
      targetZ: 9
    };
  }
  if (!state.witnesses.kabir.interviewed) {
    return {
      number: 2,
      title: 'MISSION 2 — RAIN NEVER FORGETS',
      objective: 'Visit Ganesh Tea Stall on 12th Main (NW) and speak with Kabir.',
      progressLabel: '0/1',
      targetX: -20,
      targetZ: -7
    };
  }
  if (!state.witnesses.aria.interviewed || !state.evidence.ev_sim_card.collected) {
    return {
      number: 3,
      title: 'MISSION 3 — THE SILENT PLATFORM',
      objective: "Investigate Namma Metro Indiranagar (N), speak with Aria & recover Aanya's SIM.",
      progressLabel: `${Number(state.witnesses.aria.interviewed) + Number(state.evidence.ev_sim_card.collected)}/2`,
      targetX: 0,
      targetZ: -10
    };
  }
  if (!state.evidence.ev_delivery_receipt.collected) {
    return {
      number: 4,
      title: "MISSION 4 — THE RIDER'S MEMORY",
      objective: 'Recover Encrypted Parcel Receipt #409 & dashcam clue in 12th Main Alley (NW).',
      progressLabel: '0/1',
      targetX: -18,
      targetZ: -7
    };
  }
  if (
    !state.witnesses.julian.interviewed ||
    !state.evidence.ev_toll_tag.collected ||
    !state.witnesses.meera.interviewed ||
    !state.evidence.ev_triage_band.collected
  ) {
    const done =
      Number(state.witnesses.julian.interviewed) +
      Number(state.evidence.ev_toll_tag.collected) +
      Number(state.witnesses.meera.interviewed) +
      Number(state.evidence.ev_triage_band.collected);
    return {
      number: 5,
      title: 'MISSION 5 — THE MEMORY CORPORATION',
      objective: "Investigate Veridian Systems (SE) & St. Martha's Trauma (NE) for Julian & Dr. Meera.",
      progressLabel: `${done}/4`,
      targetX: 17,
      targetZ: 10
    };
  }
  return {
    number: 6,
    title: 'MISSION 6 — THE ELEVENTH MINUTE',
    objective: 'Verify 3+ contradictions in Journal [Tab], then reconstruct the truth at the Case Table.',
    progressLabel: `${Object.values(state.contradictions).filter((c) => c.discovered).length}/5`,
    targetX: 0,
    targetZ: 0.6
  };
}

export function determineEnding(
  state: GameState,
  choice: 'publish_truth' | 'corporate_purge' | 'release_unverified'
): {
  endingId: EndingId;
  title: string;
  subtitle: string;
  summary: string;
  socialImpactNote: string;
} {
  const summary = getProgressSummary(state);
  const julianResolved = state.contradictions.con_julian.discovered;
  const meeraResolved = state.contradictions.con_meera.discovered;

  if (choice === 'publish_truth') {
    if (summary.contradictionsFound >= 3 && (julianResolved || meeraResolved)) {
      state.endingReached = 'unsealed_story';
      return {
        endingId: 'unsealed_story',
        title: 'ENDING I: THE LAST 11 MINUTES UNSEALED',
        subtitle: 'Aanya Rao Safe — Veridian Cover-Up Exposed',
        summary:
          "You reconstructed the missing 11 minutes from 23:31 to 23:42: Vikram's bribed CCTV wipe, Kabir's midnight parcel handoff, Julian's 12th Main dashcam ping, and Dr. Meera's secret triage in Observation Room 2. Aanya Rao emerges safely from St. Martha's Hospital as her Press Drive exposé goes live across Bengaluru.",
        socialImpactNote:
          'Patient human investigation and cross-verified physical evidence defeated corporate intimidation and missing-footage manipulation.'
      };
    }
    state.endingReached = 'incomplete_file';
    return {
      endingId: 'incomplete_file',
      title: 'ENDING III: INCOMPLETE FILE',
      subtitle: 'Insufficient Contradictions — Story Buried',
      summary:
        'You filed the report before resolving at least 3 contradictions (including Dr. Meera or Julian). Veridian’s legal team discredited the timeline, and Aanya remained in hiding without public protection.',
      socialImpactNote:
        'Partial timelines leave room for doubt. Always verify contradictions before publishing.'
    };
  }

  if (choice === 'corporate_purge') {
    state.endingReached = 'buried_in_rain';
    return {
      endingId: 'buried_in_rain',
      title: 'ENDING II: BURIED IN THE RAIN',
      subtitle: 'Corporate Settlement — Truth Silenced',
      summary:
        'You accepted Julian Mercer’s "corporate security" narrative and sealed the case file. The Press Drive was handed back to Veridian Systems, Vikram lost his job as a scapegoat, and Bengaluru never learned what happened in those 11 minutes.',
      socialImpactNote:
        'Choosing convenience and corporate authority over primary evidence silences truth and accountability.'
    };
  }

  state.endingReached = 'incomplete_file';
  return {
    endingId: 'incomplete_file',
    title: 'ENDING III: FRACTURED TIMELINE',
    subtitle: 'Unverified Statements Leaked',
    summary:
      'You leaked raw, conflicting witness statements without verifying the physical evidence. Public confusion erupted across Bengaluru while Julian’s fixers quietly scrubbed the remaining leads.',
    socialImpactNote:
      'Raw unverified claims amplify confusion rather than delivering justice.'
  };
}

export function saveGameState(state: GameState): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadGameState(): GameState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !parsed.witnesses || !parsed.evidence || !parsed.contradictions) {
      return null;
    }
    // Ensure saved state matches current 5 witnesses
    if (!parsed.witnesses.aria || !parsed.witnesses.vikram || !parsed.witnesses.meera) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedGameState(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(STORAGE_STATE_KEY);
  } catch {
    // Ignore
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore
  }
}

export function loadSettings(): GameSettings {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
