export type WitnessId = 'aria' | 'vikram' | 'meera' | 'kabir' | 'julian';

export type EndingId = 'unsealed_story' | 'buried_in_rain' | 'incomplete_file';

export interface DialogueLine {
  voiceId: string;
  speaker: string;
  speakerKind: 'witness' | 'investigator';
  text: string;
  cameraShot: 'ots_witness' | 'ots_investigator' | 'closeup_witness';
}

export interface ConversationEntry {
  speaker: string;
  text: string;
  mode: 'cinematic-voice' | 'deterministic-memory' | 'ollama-local';
  timestamp: string;
}

export interface WitnessMemoryModel {
  id: WitnessId;
  name: string;
  role: string;
  locationLabel: string;
  colorHex: string;
  x: number;
  y: number;
  identity: string;
  personality: string;
  knownFacts: string[];
  unknownFacts: string[];
  memories: {
    claimId: string;
    summary: string;
    timestampClaim: string;
    statement: string;
  };
  secrets: {
    text: string;
    revealed: boolean;
  };
  knowledgeBoundaries: string[];
  trust: number; // 0 to 100
  interviewed: boolean;
  contradictionResolved: boolean;
  conversationHistory: ConversationEntry[];
  reactionToEvidence: Record<string, string>;
  cinematicScript: DialogueLine[];
  confrontationScript: DialogueLine[];
}

export interface EvidenceItem {
  id: string;
  title: string;
  zone: string;
  shortDesc: string;
  detail: string;
  forensicTag: string;
  x: number;
  y: number;
  collected: boolean;
}

export interface ContradictionRule {
  id: string;
  witnessId: WitnessId;
  title: string;
  claimSummary: string;
  requiredEvidenceId: string;
  supportingWitnessId?: WitnessId;
  explanation: string;
  trustDeltaOnConfront: number;
  discovered: boolean;
}

export type GraphicsPreset = 'low' | 'medium' | 'high';
export type ControlMode = 'auto' | 'mobile' | 'desktop';

export interface GameSettings {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  voiceVolume: number; // 0..1
  narrationVolume: number; // 0..1
  muted: boolean;
  ambientEnabled: boolean;
  sfxEnabled: boolean;
  showPerfPanel: boolean;
  highQuality: boolean;
  graphicsPreset: GraphicsPreset;
  controlMode: ControlMode;
  useOllamaDev: boolean;
  ollamaModel: string;
}

export interface GameState {
  started: boolean;
  playerX: number;
  playerY: number;
  witnesses: Record<WitnessId, WitnessMemoryModel>;
  evidence: Record<string, EvidenceItem>;
  contradictions: Record<string, ContradictionRule>;
  unlockedStatements: WitnessId[];
  endingReached: EndingId | null;
  elapsedSeconds: number;
}
