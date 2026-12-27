export type TtsModelId = "gemini-3.8-flash-tts" | "gemini-3.8-flash-lite-tts";

export type AudioMimeType = "audio/wav" | "audio/l16";

export type SampleRateOption = 24000 | 16000 | 8000;

export type ActiveView = "editor" | "speakers" | "templates" | "takes";

export interface VoiceOption {
  id: string;
  label: string;
  character: string;
  register: string;
  sampleLine: string;
}

export interface SpeakerProfile {
  id: string;
  name: string;
  voice: string;
  colorKey: SpeakerColorKey;
}

export type SpeakerColorKey = "cobalt" | "teal" | "amber" | "rose" | "slate" | "indigo";

export interface DialogueLine {
  id: string;
  speakerId: string;
  text: string;
  style: string;
}

export interface ScriptDocument {
  title: string;
  model: TtsModelId;
  language: string;
  mimeType: AudioMimeType;
  sampleRate: SampleRateOption;
  speakers: SpeakerProfile[];
  lines: DialogueLine[];
}

export interface SavedTake {
  id: string;
  title: string;
  createdAt: number;
  model: TtsModelId;
  mimeType: string;
  sampleRate: number;
  durationSec: number;
  byteSize: number;
  speakerSummary: string;
  lineCount: number;
  wordCount: number;
  audioBase64: string;
  scriptSnapshot: ScriptDocument;
}

export interface ScriptTemplate {
  id: string;
  title: string;
  category: string;
  summary: string;
  document: ScriptDocument;
}
