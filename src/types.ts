export type GamePhase =
  | 'title'
  | 'playing'
  | 'rewinding'
  | 'launching'
  | 'escaped';

export type QualityPreset = 'balanced' | 'high' | 'ultra';

export type EchoColorKey = 'cyan' | 'amber' | 'emerald';

export type ActionEventType =
  | 'lever_b'
  | 'shutter_pad'
  | 'breaker_lever'
  | 'coolant_valve'
  | 'keypad_unlock'
  | 'clamp_pad'
  | 'launch_pod';

export interface EchoFrame {
  t: number; // loop elapsed time in seconds (0..60)
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  // Held states during this exact frame
  holdingValve: boolean;
  holdingLeverB: boolean;
  holdingBreaker: boolean;
}

export interface EchoActionEvent {
  t: number;
  type: ActionEventType;
  label: string;
}

export interface EchoRecording {
  id: number;
  slotIndex: 0 | 1 | 2;
  color: EchoColorKey;
  label: string;
  duration: number;
  frames: EchoFrame[];
  events: EchoActionEvent[];
  locked: boolean; // Kept echoes survive rewind
  crossedBulkheadAt: number | null; // For paradox detection
}

export interface ClueState {
  digit1Discovered: boolean;
  digit2Discovered: boolean;
  digit3Discovered: boolean;
  digits: [string, string, string];
}

export interface InteractPrompt {
  id: string;
  label: string;
  hint: string;
  progress?: number; // 0..1 for hold actions
  disabled?: boolean;
}

export interface PuzzleStatus {
  plateAActive: boolean;
  leverBActive: boolean;
  bulkheadOpen: boolean;
  shutterPadActive: boolean;
  crtMonitorLive: boolean;
  blackoutActive: boolean;
  breakerActive: boolean;
  camFeedLive: boolean;
  coolantHeld: boolean;
  coolantProgress: number; // 0..1
  keypadUnlocked: boolean;
  clampPadActive: boolean;
  podReady: boolean;
}

export interface RunStats {
  loopsUsed: number;
  paradoxCount: number;
  cluesFound: number;
  totalElapsedSec: number;
  rank: 'S' | 'A' | 'B';
  escapeTimeInLoop: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  loopNumber: number;
  loopTime: number; // 0..60
  loopDuration: number;
  isPointerLocked: boolean;
  isMuted: boolean;
  sensitivity: number; // 0.2 .. 2.5 multiplier (default 1.0 = calm low sens)
  quality: QualityPreset;
  tabletOpen: boolean;
  keypadOpen: boolean;
  activeEchoSlot: 0 | 1 | 2;
  echoes: Array<{
    slotIndex: 0 | 1 | 2;
    color: EchoColorKey;
    label: string;
    hasRecording: boolean;
    duration: number;
    eventCount: number;
    events: EchoActionEvent[];
    locked: boolean;
  }>;
  clues: ClueState;
  puzzle: PuzzleStatus;
  prompt: InteractPrompt | null;
  toast: { id: number; text: string; tone: 'info' | 'warning' | 'success' | 'paradox' } | null;
  paradoxFlash: number; // 0..1
  rewindProgress: number; // 0..1
  runStats: RunStats | null;
}

export const ECHO_PALETTE: Record<EchoColorKey, { hex: number; css: string; label: string }> = {
  cyan: { hex: 0x6ea8bc, css: '#7fb8ca', label: 'ECHO-01' },
  amber: { hex: 0xc29552, css: '#cc9f5c', label: 'ECHO-02' },
  emerald: { hex: 0x68ab8e, css: '#74b89a', label: 'ECHO-03' },
};

export const LOOP_DURATION = 60.0;
export const OVERRIDE_CODE: [string, string, string] = ['4', '7', '2'];
export const OVERRIDE_CODE_STR = OVERRIDE_CODE.join('');
