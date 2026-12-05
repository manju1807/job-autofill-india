/** Messages and result rows shared by the content engine, the panel and the worker. */
import type { QaType } from '@/shared/types';

export type RowStatus = 'green' | 'amber' | 'grey';

export interface Row {
  /** field id inside its frame's registry */
  id: string;
  /** frame the field lives in (0 = top); set by the top frame when rows arrive */
  frameId?: number;
  label: string;
  type: QaType;
  status: RowStatus;
  answer?: string;
  reason?: string;
  source?: 'Q&A bank' | 'profile' | 'you';
  /** option texts of select/radio fields, offered as chips */
  options?: string[];
  /** competing saved answers (ambiguous match) */
  choices?: string[];
  /** saved answer that could not be applied */
  suggested?: string;
  /** file input / upload zone — never filled */
  file?: boolean;
  fileKind?: 'resume' | 'cover' | 'other';
  /** third-party frame waiting for the user's go-ahead */
  frameGate?: boolean;
  /** filled with a default the user should check for this job */
  review?: boolean;
  /** government ID / bank detail: filled only on an explicit click, never learned */
  sensitive?: boolean;
  /** edit with a Textarea (cover letters, long answers) */
  multiline?: boolean;
}

export interface Progress {
  done: number;
  total: number;
}

export interface ApplyResult {
  ok: boolean;
  answer?: string;
  reason?: string;
  type?: QaType;
  label?: string;
}

/** Payloads the top frame (panel) may relay to one specific frame. */
export type FramePayload =
  | { type: 'JAF_APPLY_ANSWER'; fieldId: string; answer: string }
  | { type: 'JAF_FLASH'; fieldId: string }
  | { type: 'JAF_FILL_FRAME'; sessionId: string };

export const FRAME_PAYLOAD_TYPES: ReadonlySet<string> = new Set(['JAF_APPLY_ANSWER', 'JAF_FLASH', 'JAF_FILL_FRAME']);

/** worker → content script */
export type ContentMessage =
  | { type: 'JAF_START'; sessionId: string }
  | { type: 'JAF_FILL'; sessionId: string }
  | { type: 'JAF_ROWS'; sessionId: string; frameId: number; rows: Row[]; done: boolean }
  | { type: 'JAF_SHOW_BUTTON' }
  | FramePayload;

/** content script → worker */
export type WorkerMessage =
  | { type: 'JAF_TRIGGER' }
  | { type: 'JAF_HAS_FORM' }
  | { type: 'JAF_ROWS'; sessionId: string; rows: Row[]; done: boolean }
  | { type: 'JAF_TO_FRAME'; frameId: number; payload: FramePayload }
  | { type: 'JAF_OPEN_OPTIONS'; tab?: 'resumes' | 'profile' | 'qa' | 'applications' };

export interface StartReply {
  ok: true;
  busy?: boolean;
}
