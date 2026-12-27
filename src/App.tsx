import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { ActiveView, SavedTake, ScriptDocument } from "./types";
import { DEFAULT_SCRIPT } from "./data/presets";
import {
  base64ToBlob,
  base64ToUint8Array,
  countWords,
  createPlayableAudioBlob,
  decodeAudioAndPeaks,
  downloadBlob,
  makeId,
  slugifyFilename,
} from "./utils/audio";
import { deleteTakeRecord, loadAllTakes, saveTakeRecord } from "./utils/takeStore";
import { EditorView } from "./components/EditorView";
import { SpeakersView } from "./components/SpeakersView";
import { TemplatesView } from "./components/TemplatesView";
import { TakesView } from "./components/TakesView";
import { WaveformPlayer } from "./components/WaveformPlayer";

const SCRIPT_STORAGE_KEY = "soundscript-active-script-v1";

function loadSavedScript(): ScriptDocument {
  try {
    const raw = localStorage.getItem(SCRIPT_STORAGE_KEY);
    if (!raw) return DEFAULT_SCRIPT;
    const parsed = JSON.parse(raw) as ScriptDocument;
    if (
      parsed &&
      Array.isArray(parsed.speakers) &&
      parsed.speakers.length > 0 &&
      Array.isArray(parsed.lines) &&
      parsed.lines.length > 0
    ) {
      return parsed;
    }
  } catch {
    // Fall back cleanly to starter script
  }
  return DEFAULT_SCRIPT;
}

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: "editor", label: "Editor" },
  { id: "speakers", label: "Voices" },
  { id: "templates", label: "Templates" },
  { id: "takes", label: "Takes" },
];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>("editor");
  const [doc, setDoc] = useState<ScriptDocument>(() => loadSavedScript());
  const [takes, setTakes] = useState<SavedTake[]>([]);
  const [activeTake, setActiveTake] = useState<SavedTake | null>(null);
  const [autoPlaySignal, setAutoPlaySignal] = useState(0);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  // Persist active script in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SCRIPT_STORAGE_KEY, JSON.stringify(doc));
    } catch {
      // Ignore quota errors
    }
  }, [doc]);

  // Load saved takes from IndexedDB on mount
  useEffect(() => {
    loadAllTakes().then((items) => {
      setTakes(items);
      if (items.length > 0) {
        setActiveTake((prev) => prev || items[0]);
      }
    });
  }, []);

  // Cleanup preview object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const handleGenerate = useCallback(async () => {
    const speakerById = new Map(doc.speakers.map((s) => [s.id, s]));
    const activeLines = doc.lines
      .filter((l) => l.text.trim().length > 0)
      .map((l) => {
        const spk = speakerById.get(l.speakerId) || doc.speakers[0];
        return {
          speaker: spk?.name || "Speaker 1",
          text: l.text.trim(),
          style: l.style.trim(),
        };
      });

    if (activeLines.length === 0) {
      setErrorMessage("Add at least one line of dialogue before generating audio.");
      setActiveView("editor");
      return;
    }

    setErrorMessage(null);
    setIsGenerating(true);

    try {
      const response = await fetch("/api/tts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: doc.model,
          language: doc.language,
          mimeType: doc.mimeType,
          sampleRate: doc.sampleRate,
          speakers: doc.speakers.map((s) => ({
            speaker: s.name.trim() || "Speaker",
            voice: s.voice,
          })),
          lines: activeLines,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || `Generation failed (HTTP ${response.status}).`);
      }

      if (!data?.audioBase64) {
        throw new Error("Server response did not contain audio data.");
      }

      const rawBytes = base64ToUint8Array(data.audioBase64);
      const resolvedMime = data.mimeType || doc.mimeType || "audio/wav";
      const resolvedRate = Number(data.sampleRate) || doc.sampleRate || 24000;

      let durationSec = 0;
      try {
        const playableBlob = createPlayableAudioBlob(
          data.audioBase64,
          resolvedMime,
          resolvedRate
        );
        const decoded = await decodeAudioAndPeaks(playableBlob, 60);
        durationSec = decoded.duration;
      } catch {
        // Rough fallback duration estimate for 16-bit mono PCM if decode fails
        durationSec = rawBytes.byteLength / (resolvedRate * 2);
      }

      const usedSpeakerNames = Array.from(
        new Set(activeLines.map((l) => l.speaker))
      ).join(", ");

      const newTake: SavedTake = {
        id: makeId("take"),
        title: doc.title.trim() || "Untitled script",
        createdAt: Date.now(),
        model: data.model || doc.model,
        mimeType: resolvedMime,
        sampleRate: resolvedRate,
        durationSec,
        byteSize: rawBytes.byteLength,
        speakerSummary: usedSpeakerNames,
        lineCount: activeLines.length,
        wordCount: countWords(doc.lines),
        audioBase64: data.audioBase64,
        scriptSnapshot: JSON.parse(JSON.stringify(doc)) as ScriptDocument,
      };

      setTakes((prev) => [newTake, ...prev]);
      setActiveTake(newTake);
      setAutoPlaySignal((n) => n + 1);
      await saveTakeRecord(newTake);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Audio generation failed.";
      setErrorMessage(msg);
      setActiveView("editor");
    } finally {
      setIsGenerating(false);
    }
  }, [doc]);

  const handlePreviewVoice = useCallback(
    async (voice: string, style?: string, text?: string) => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      setErrorMessage(null);
      setPreviewingVoice(voice);

      try {
        const response = await fetch("/api/tts/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            voice,
            style: style || "warm and clear",
            text,
            language: doc.language,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data?.error || `Voice preview failed (HTTP ${response.status}).`);
        }

        if (previewUrlRef.current) {
          URL.revokeObjectURL(previewUrlRef.current);
        }
        const blob = createPlayableAudioBlob(
          data.audioBase64,
          data.mimeType || "audio/wav",
          data.sampleRate || 24000
        );
        const url = URL.createObjectURL(blob);
        previewUrlRef.current = url;

        const audio = new Audio(url);
        previewAudioRef.current = audio;
        await audio.play().catch(() => {});
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Voice preview failed.");
      } finally {
        setPreviewingVoice(null);
      }
    },
    [doc.language]
  );

  const handleAssignVoice = useCallback((speakerId: string, voice: string) => {
    setDoc((prev) => ({
      ...prev,
      speakers: prev.speakers.map((s) => (s.id === speakerId ? { ...s, voice } : s)),
    }));
  }, []);

  const handleUseTemplate = useCallback((templateDoc: ScriptDocument) => {
    setDoc(templateDoc);
    setErrorMessage(null);
    setActiveView("editor");
  }, []);

  const handlePlayTake = useCallback((take: SavedTake) => {
    setActiveTake(take);
    setAutoPlaySignal((n) => n + 1);
  }, []);

  const handleRestoreScript = useCallback((take: SavedTake) => {
    setDoc(JSON.parse(JSON.stringify(take.scriptSnapshot)) as ScriptDocument);
    setErrorMessage(null);
    setActiveView("editor");
  }, []);

  const handleDeleteTake = useCallback(async (id: string) => {
    setTakes((prev) => prev.filter((t) => t.id !== id));
    setActiveTake((prev) => (prev?.id === id ? null : prev));
    await deleteTakeRecord(id);
  }, []);

  const handleResetToStarter = useCallback(() => {
    setDoc(JSON.parse(JSON.stringify(DEFAULT_SCRIPT)) as ScriptDocument);
    setErrorMessage(null);
  }, []);

  const handleDownloadTake = useCallback((take: SavedTake) => {
    const isPcm = take.mimeType.toLowerCase().includes("l16");
    const ext = isPcm ? "pcm" : "wav";
    const blob = base64ToBlob(take.audioBase64, take.mimeType || "audio/wav");
    downloadBlob(blob, slugifyFilename(take.title, ext));
  }, []);

  const hasBottomDeck = Boolean(activeTake || isGenerating);

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#111827]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-20 border-b border-[#E2E5EB] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveView("editor")}
            className="font-display text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            Soundscript
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 sm:flex"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? "text-[#111827]"
                      : "text-[#6B7280] hover:text-[#111827]"
                  }`}
                >
                  {item.label}
                  {item.id === "takes" && takes.length > 0 && (
                    <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#6B7280]">
                      {takes.length}
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1D4ED8]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating}
            className="flex h-9 items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[#93C5FD] whitespace-nowrap shrink-0"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Generating
              </>
            ) : (
              "Generate audio"
            )}
          </button>
        </div>
      </header>

      {/* Non-sticky mobile navigation strip to preserve <= 15% mobile sticky cap */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-1 overflow-x-auto border-b border-[#E2E5EB] bg-white px-4 py-2 sm:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                isActive
                  ? "bg-[#EFF4FF] text-[#1D4ED8]"
                  : "text-[#4B5563] hover:bg-[#EFF1F5]"
              }`}
            >
              {item.label}
              {item.id === "takes" && takes.length > 0 ? ` (${takes.length})` : ""}
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      <main className={hasBottomDeck ? "pb-24" : "pb-12"}>
        {activeView === "editor" && (
          <EditorView
            doc={doc}
            onChange={setDoc}
            onGenerate={handleGenerate}
            isGenerating={isGenerating}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
            onPreviewVoice={handlePreviewVoice}
            previewingVoice={previewingVoice}
            onResetToStarter={handleResetToStarter}
            latestTake={activeTake}
            onDownloadTake={handleDownloadTake}
          />
        )}

        {activeView === "speakers" && (
          <SpeakersView
            speakers={doc.speakers}
            onAssignVoice={handleAssignVoice}
            onPreviewVoice={handlePreviewVoice}
            previewingVoice={previewingVoice}
            errorMessage={errorMessage}
          />
        )}

        {activeView === "templates" && (
          <TemplatesView onUseTemplate={handleUseTemplate} />
        )}

        {activeView === "takes" && (
          <TakesView
            takes={takes}
            activeTakeId={activeTake?.id ?? null}
            onPlayTake={handlePlayTake}
            onRestoreScript={handleRestoreScript}
            onDeleteTake={handleDeleteTake}
            onGoToEditor={() => setActiveView("editor")}
          />
        )}
      </main>

      {/* Bottom Interactive Waveform Player */}
      <WaveformPlayer
        take={activeTake}
        isGenerating={isGenerating}
        autoPlaySignal={autoPlaySignal}
      />
    </div>
  );
}
