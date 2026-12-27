import type { DialogueLine, ScriptDocument, SpeakerProfile } from "../types";
import { SPEAKER_COLOR_ORDER } from "../data/presets";

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const bytes = base64ToUint8Array(base64);
  return new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
}

/**
 * Wraps raw signed 16-bit little-endian mono PCM into a playable WAV Blob.
 * Used only for browser playback when a user explicitly selects raw audio/l16 output.
 */
export function pcm16ToWavBlob(pcmBytes: Uint8Array, sampleRate = 24000): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.byteLength;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  new Uint8Array(buffer, 44).set(pcmBytes);
  return new Blob([buffer], { type: "audio/wav" });
}

export function createPlayableAudioBlob(
  base64: string,
  mimeType: string,
  sampleRate: number
): Blob {
  if (mimeType.toLowerCase().includes("l16") || mimeType.toLowerCase().includes("pcm")) {
    return pcm16ToWavBlob(base64ToUint8Array(base64), sampleRate);
  }
  return base64ToBlob(base64, mimeType || "audio/wav");
}

export async function decodeAudioAndPeaks(
  blob: Blob,
  barCount = 120
): Promise<{ duration: number; peaks: number[] }> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = decoded.getChannelData(0);
    const totalSamples = channelData.length;
    const samplesPerBar = Math.max(1, Math.floor(totalSamples / barCount));
    const peaks: number[] = [];
    let maxPeak = 0;

    for (let i = 0; i < barCount; i++) {
      const start = i * samplesPerBar;
      const end = Math.min(totalSamples, start + samplesPerBar);
      let sum = 0;
      let peak = 0;
      for (let j = start; j < end; j++) {
        const val = Math.abs(channelData[j]);
        sum += val;
        if (val > peak) peak = val;
      }
      const rms = end > start ? sum / (end - start) : 0;
      const combined = rms * 0.55 + peak * 0.45;
      peaks.push(combined);
      if (combined > maxPeak) maxPeak = combined;
    }

    const normalized =
      maxPeak > 0
        ? peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)))
        : peaks.map(() => 0.12);

    return { duration: decoded.duration, peaks: normalized };
  } finally {
    ctx.close().catch(() => {});
  }
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.0";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds - Math.floor(seconds)) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugifyFilename(title: string, ext: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${clean || "soundscript-take"}.${ext}`;
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function countWords(lines: DialogueLine[]): number {
  return lines.reduce((acc, line) => {
    const cleaned = line.text.replace(/<[^>]+>|\|[^|]+\|/g, " ").trim();
    if (!cleaned) return acc;
    return acc + cleaned.split(/\s+/).length;
  }, 0);
}

/**
 * Parses lines formatted like:
 *   Joe: How's it going today Jane?
 *   Jane (calm and relaxed): Not too bad, how about you?
 */
export function parseRawScript(
  raw: string,
  existingSpeakers: SpeakerProfile[]
): { speakers: SpeakerProfile[]; lines: DialogueLine[] } {
  const fallbackVoices = ["Puck", "Kore", "Charon", "Fenrir", "Zephyr", "Aoede", "Leda", "Orus"];
  const speakerByName = new Map<string, SpeakerProfile>();
  const nextSpeakers: SpeakerProfile[] = [...existingSpeakers];

  for (const s of nextSpeakers) {
    speakerByName.set(s.name.toLowerCase(), s);
  }

  const getOrCreateSpeaker = (name: string): SpeakerProfile => {
    const key = name.toLowerCase();
    const existing = speakerByName.get(key);
    if (existing) return existing;
    const created: SpeakerProfile = {
      id: makeId("spk"),
      name,
      voice: fallbackVoices[nextSpeakers.length % fallbackVoices.length],
      colorKey: SPEAKER_COLOR_ORDER[nextSpeakers.length % SPEAKER_COLOR_ORDER.length],
    };
    nextSpeakers.push(created);
    speakerByName.set(key, created);
    return created;
  };

  const rows = raw
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);

  const lines: DialogueLine[] = [];
  for (const row of rows) {
    const match = row.match(/^([^:()]{1,40}?)(?:\s*\(([^)]+)\))?\s*:\s*(.+)$/);
    if (match) {
      const speaker = getOrCreateSpeaker(match[1].trim());
      lines.push({
        id: makeId("line"),
        speakerId: speaker.id,
        style: match[2]?.trim() || "",
        text: match[3].trim(),
      });
    } else if (lines.length > 0) {
      lines[lines.length - 1].text += ` ${row}`;
    } else {
      const defaultSpk =
        nextSpeakers[0] || getOrCreateSpeaker("Speaker 1");
      lines.push({
        id: makeId("line"),
        speakerId: defaultSpk.id,
        style: "",
        text: row,
      });
    }
  }

  return { speakers: nextSpeakers, lines };
}

export function buildInteractionsPayloadPreview(doc: ScriptDocument) {
  const speakerById = new Map(doc.speakers.map((s) => [s.id, s]));
  const activeLines = doc.lines.filter((l) => l.text.trim().length > 0);
  const usedSpeakers = Array.from(
    new Set(
      activeLines
        .map((l) => (speakerById.get(l.speakerId)?.name || "").trim())
        .filter(Boolean)
    )
  );
  const isMulti = usedSpeakers.length >= 2;
  const responseFormat =
    doc.mimeType === "audio/l16"
      ? { type: "audio", mime_type: "audio/l16", sample_rate: doc.sampleRate }
      : { type: "audio" };

  if (isMulti) {
    const speakersConfig = usedSpeakers.map((name) => {
      const profile = doc.speakers.find((s) => s.name.trim() === name);
      return { speaker: name, voice: profile?.voice || "Puck" };
    });

    return {
      model: "gemini-3.8-flash-tts",
      input: activeLines.map((l) => {
        const spk = (speakerById.get(l.speakerId)?.name || "").trim() || usedSpeakers[0];
        const meta: Record<string, string> = { type: "speech_metadata", speaker: spk };
        if (l.style.trim()) meta.style = l.style.trim();
        return {
          type: "text",
          text: l.text.trim(),
          annotations: [meta],
        };
      }),
      response_format: responseFormat,
      generation_config: {
        speech_config: {
          speakers: speakersConfig,
        },
      },
    };
  }

  const singleVoice =
    doc.speakers.find((s) => s.name.trim() === usedSpeakers[0])?.voice ||
    doc.speakers[0]?.voice ||
    "Kore";
  return {
    model: doc.model,
    input: activeLines.map((l) => ({
      type: "text",
      text: l.text.trim(),
      annotations: l.style.trim() ? [{ type: "speech_metadata", style: l.style.trim() }] : [],
    })),
    response_format: responseFormat,
    generation_config: {
      speech_config: [{ language: doc.language, voice: singleVoice }],
    },
  };
}
