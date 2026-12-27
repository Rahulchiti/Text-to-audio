import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

// Dedicated v1beta client for Gemini 3.8 TTS (required for speech_metadata and speech_config)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_MODELS = new Set([
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
]);

const ALLOWED_MIME_TYPES = new Set([
  "audio/wav",
  "audio/l16",
  "audio/mulaw",
  "audio/alaw",
]);

const ALLOWED_SAMPLE_RATES = new Set([8000, 16000, 24000]);

interface IncomingSpeaker {
  speaker: string;
  voice: string;
}

interface IncomingLine {
  speaker: string;
  text: string;
  style?: string;
}

interface GenerateBody {
  model?: string;
  language?: string;
  mimeType?: string;
  sampleRate?: number;
  speakers?: IncomingSpeaker[];
  lines?: IncomingLine[];
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|502|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(raw) || status === 401 || status === 403) {
    return {
      status: status === 500 ? 403 : status,
      message: "API key rejected or missing. Please verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (/RESOURCE_EXHAUSTED/i.test(raw) || status === 429) {
    return {
      status: 429,
      message: "Rate limit or quota reached for this Gemini API key. Wait a moment or check quota in Settings > Secrets.",
    };
  }
  if (/NOT_FOUND/i.test(raw) || status === 404) {
    return {
      status: 404,
      message: `Requested TTS model or endpoint was not found: ${raw}`,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: raw || "Audio generation failed.",
  };
}

function buildResponseFormat(mimeType: string, sampleRate: number) {
  if (mimeType && mimeType !== "audio/wav" && ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      type: "audio" as const,
      mime_type: mimeType,
      sample_rate: ALLOWED_SAMPLE_RATES.has(sampleRate) ? sampleRate : 24000,
    };
  }
  return { type: "audio" as const };
}

const app = express();
app.use(express.json({ limit: "2mb" }));

app.post("/api/tts/generate", async (req, res) => {
  try {
    const body = (req.body || {}) as GenerateBody;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
      });
    }

    const rawModel = sanitizeString(body.model, 64) || "gemini-3.8-flash-tts";
    const model = ALLOWED_MODELS.has(rawModel) ? rawModel : "gemini-3.8-flash-tts";
    const language = sanitizeString(body.language, 24) || "en-US";
    const mimeType = sanitizeString(body.mimeType, 32) || "audio/wav";
    const sampleRate = Number(body.sampleRate) || 24000;

    const rawLines = Array.isArray(body.lines) ? body.lines : [];
    const lines = rawLines
      .map((line) => ({
        speaker: sanitizeString(line?.speaker, 60),
        text: sanitizeString(line?.text, 2000),
        style: sanitizeString(line?.style, 240),
      }))
      .filter((line) => line.text.length > 0);

    if (lines.length === 0) {
      return res.status(400).json({ error: "Add at least one line of dialogue before generating audio." });
    }
    if (lines.length > 60) {
      return res.status(400).json({ error: "Scripts are limited to 60 lines per take." });
    }

    const rawSpeakers = Array.isArray(body.speakers) ? body.speakers : [];
    const speakersMap = new Map<string, string>();
    for (const entry of rawSpeakers) {
      const name = sanitizeString(entry?.speaker, 60);
      const voice = sanitizeString(entry?.voice, 60);
      if (name && voice) {
        speakersMap.set(name, voice);
      }
    }

    // Ensure every speaker used in the script has a voice assignment
    const uniqueSpeakersInLines = Array.from(
      new Set(lines.map((l) => l.speaker).filter(Boolean))
    );

    if (uniqueSpeakersInLines.length > 10) {
      return res.status(400).json({
        error: "Multi-speaker TTS supports between 2 and 10 distinct speakers per take. Reduce the number of speakers in the script and try again.",
      });
    }

    const fallbackVoices = ["Puck", "Kore", "Charon", "Fenrir", "Zephyr"];
    uniqueSpeakersInLines.forEach((name, idx) => {
      if (!speakersMap.has(name)) {
        speakersMap.set(name, fallbackVoices[idx % fallbackVoices.length]);
      }
    });

    const isMultiSpeaker = uniqueSpeakersInLines.length >= 2;
    const effectiveModel = isMultiSpeaker ? "gemini-3.8-flash-tts" : model;

    const speakersArray = uniqueSpeakersInLines.map((name) => ({
      speaker: name,
      voice: speakersMap.get(name) || "Puck",
    }));

    const responseFormat = buildResponseFormat(mimeType, sampleRate);

    let interactionRequest: Record<string, unknown>;

    if (isMultiSpeaker) {
      // Multi-speaker TTS requires 2-10 speakers in speech_config.speakers
      const inputBlocks = lines.map((line) => {
        const speakerName = line.speaker || speakersArray[0].speaker;
        const metadata: { type: "speech_metadata"; speaker: string; style?: string } = {
          type: "speech_metadata",
          speaker: speakerName,
        };
        if (line.style) {
          metadata.style = line.style;
        }
        return {
          type: "text",
          text: line.text,
          annotations: [metadata],
        };
      });

      interactionRequest = {
        model: "gemini-3.8-flash-tts",
        input: inputBlocks,
        response_format: responseFormat,
        generation_config: {
          speech_config: {
            speakers: speakersArray,
          },
        },
        store: false,
      };
    } else {
      // Single-speaker TTS path (works for both gemini-3.8-flash-tts and gemini-3.8-flash-lite-tts)
      const selectedVoice =
        speakersArray[0]?.voice ||
        (rawSpeakers[0]?.voice ? sanitizeString(rawSpeakers[0].voice, 60) : "Kore");
      const inputBlocks = lines.map((line) => {
        const metadata: { type: "speech_metadata"; style?: string } = {
          type: "speech_metadata",
        };
        if (line.style) {
          metadata.style = line.style;
        }
        return {
          type: "text",
          text: line.text,
          annotations: line.style ? [metadata] : [],
        };
      });

      interactionRequest = {
        model: effectiveModel,
        input: inputBlocks,
        response_format: responseFormat,
        generation_config: {
          speech_config: [
            {
              language,
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      };
    }

    const interaction = await audioAi.interactions.create(
      interactionRequest as unknown as Parameters<typeof audioAi.interactions.create>[0]
    );

    const audio =
      "output_audio" in interaction ? interaction.output_audio : undefined;
    if (!audio?.data) {
      return res.status(502).json({
        error: "Gemini TTS returned a response without audio data. Check your script text and speaker assignments.",
      });
    }

    const resolvedMime =
      mimeType && mimeType !== "audio/wav" && ALLOWED_MIME_TYPES.has(mimeType)
        ? mimeType
        : audio.mime_type || "audio/wav";

    return res.json({
      audioBase64: audio.data,
      mimeType: resolvedMime,
      sampleRate: ALLOWED_SAMPLE_RATES.has(sampleRate) ? sampleRate : 24000,
      model: effectiveModel,
      speakers: speakersArray,
      lineCount: lines.length,
    });
  } catch (err) {
    console.error("TTS generation error:", err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.post("/api/tts/preview", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
      });
    }

    const voice = sanitizeString(req.body?.voice, 60) || "Puck";
    const style = sanitizeString(req.body?.style, 200) || "warm and clear";
    const text =
      sanitizeString(req.body?.text, 300) ||
      `Hi, I'm ${voice}. Ready to bring your script to life.`;
    const language = sanitizeString(req.body?.language, 24) || "en-US";

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text,
          annotations: [
            {
              type: "speech_metadata",
              style,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language,
            voice,
          },
        ],
      },
      store: false,
    } as unknown as Parameters<typeof audioAi.interactions.create>[0]);

    const audio =
      "output_audio" in interaction ? interaction.output_audio : undefined;
    if (!audio?.data) {
      return res.status(502).json({ error: "Voice preview returned no audio data." });
    }

    return res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
      sampleRate: 24000,
      voice,
    });
  } catch (err) {
    console.error("Voice preview error:", err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Soundscript server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
