import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  FileInput,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import type {
  AudioMimeType,
  DialogueLine,
  SampleRateOption,
  SavedTake,
  ScriptDocument,
  SpeakerProfile,
  TtsModelId,
} from "../types";
import {
  LANGUAGE_OPTIONS,
  SPEAKER_COLORS,
  SPEAKER_COLOR_ORDER,
  STYLE_PRESETS,
  VOCAL_TAGS,
  VOICE_CATALOG,
} from "../data/presets";
import {
  buildInteractionsPayloadPreview,
  countWords,
  formatBytes,
  formatTimecode,
  getInitials,
  makeId,
  parseRawScript,
} from "../utils/audio";

interface EditorViewProps {
  doc: ScriptDocument;
  onChange: (next: ScriptDocument) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  errorMessage: string | null;
  onDismissError: () => void;
  onPreviewVoice: (voice: string, style?: string, text?: string) => void;
  previewingVoice: string | null;
  onResetToStarter: () => void;
  latestTake: SavedTake | null;
  onDownloadTake: (take: SavedTake) => void;
}

export function EditorView({
  doc,
  onChange,
  onGenerate,
  isGenerating,
  errorMessage,
  onDismissError,
  onPreviewVoice,
  previewingVoice,
  onResetToStarter,
  latestTake,
  onDownloadTake,
}: EditorViewProps) {
  const [activeLineId, setActiveLineId] = useState<string | null>(doc.lines[0]?.id ?? null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [rawImportText, setRawImportText] = useState("");
  const [showPayload, setShowPayload] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [openStyleMenuLineId, setOpenStyleMenuLineId] = useState<string | null>(null);
  const textareaRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());

  const wordTotal = useMemo(() => countWords(doc.lines), [doc.lines]);
  const usedSpeakerIds = useMemo(
    () => new Set(doc.lines.map((l) => l.speakerId)),
    [doc.lines]
  );
  const isMultiSpeaker = usedSpeakerIds.size > 1;
  const payloadPreview = useMemo(() => buildInteractionsPayloadPreview(doc), [doc]);

  // Auto-size textareas when script text changes
  useEffect(() => {
    textareaRefs.current.forEach((el) => {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.max(40, el.scrollHeight)}px`;
    });
  }, [doc.lines]);

  // Close style dropdown on outside click
  useEffect(() => {
    if (!openStyleMenuLineId) return;
    const handleClick = () => setOpenStyleMenuLineId(null);
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, [openStyleMenuLineId]);

  const updateLine = (lineId: string, patch: Partial<DialogueLine>) => {
    onChange({
      ...doc,
      lines: doc.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)),
    });
  };

  const addLine = () => {
    const lastLine = doc.lines[doc.lines.length - 1];
    let nextSpeakerId = doc.speakers[0]?.id ?? "";
    if (doc.speakers.length > 1 && lastLine) {
      const idx = doc.speakers.findIndex((s) => s.id === lastLine.speakerId);
      nextSpeakerId = doc.speakers[(idx + 1) % doc.speakers.length].id;
    }
    const newLine: DialogueLine = {
      id: makeId("line"),
      speakerId: nextSpeakerId,
      text: "",
      style: "",
    };
    onChange({ ...doc, lines: [...doc.lines, newLine] });
    setActiveLineId(newLine.id);
    requestAnimationFrame(() => {
      textareaRefs.current.get(newLine.id)?.focus();
    });
  };

  const removeLine = (lineId: string) => {
    if (doc.lines.length <= 1) {
      updateLine(lineId, { text: "", style: "" });
      return;
    }
    onChange({
      ...doc,
      lines: doc.lines.filter((l) => l.id !== lineId),
    });
    if (activeLineId === lineId) {
      setActiveLineId(null);
    }
  };

  const duplicateLine = (line: DialogueLine) => {
    const idx = doc.lines.findIndex((l) => l.id === line.id);
    const copy: DialogueLine = { ...line, id: makeId("line") };
    const next = [...doc.lines];
    next.splice(idx + 1, 0, copy);
    onChange({ ...doc, lines: next });
    setActiveLineId(copy.id);
  };

  const moveLine = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= doc.lines.length) return;
    const next = [...doc.lines];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChange({ ...doc, lines: next });
  };

  const insertToken = (lineId: string, token: string) => {
    const line = doc.lines.find((l) => l.id === lineId);
    if (!line) return;
    const textarea = textareaRefs.current.get(lineId);
    if (textarea) {
      const start = textarea.selectionStart ?? line.text.length;
      const end = textarea.selectionEnd ?? line.text.length;
      const before = line.text.slice(0, start);
      const after = line.text.slice(end);
      const leadSpace = before.length > 0 && !before.endsWith(" ") ? " " : "";
      const trailSpace = after.length > 0 && !after.startsWith(" ") ? " " : "";
      const updated = `${before}${leadSpace}${token}${trailSpace}${after}`;
      updateLine(lineId, { text: updated });
      requestAnimationFrame(() => {
        const cursor = start + leadSpace.length + token.length + trailSpace.length;
        textarea.focus();
        textarea.setSelectionRange(cursor, cursor);
      });
    } else {
      const sep = line.text.trim().length > 0 ? " " : "";
      updateLine(lineId, { text: `${line.text}${sep}${token}` });
    }
  };

  const addSpeaker = () => {
    const usedVoices = new Set(doc.speakers.map((s) => s.voice));
    const nextVoice =
      VOICE_CATALOG.find((v) => !usedVoices.has(v.id))?.id ||
      VOICE_CATALOG[doc.speakers.length % VOICE_CATALOG.length].id;
    const nextColor = SPEAKER_COLOR_ORDER[doc.speakers.length % SPEAKER_COLOR_ORDER.length];
    const newSpeaker: SpeakerProfile = {
      id: makeId("spk"),
      name: `Speaker ${doc.speakers.length + 1}`,
      voice: nextVoice,
      colorKey: nextColor,
    };
    onChange({ ...doc, speakers: [...doc.speakers, newSpeaker] });
  };

  const updateSpeaker = (id: string, patch: Partial<SpeakerProfile>) => {
    onChange({
      ...doc,
      speakers: doc.speakers.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const removeSpeaker = (id: string) => {
    if (doc.speakers.length <= 1) return;
    const remaining = doc.speakers.filter((s) => s.id !== id);
    const fallbackId = remaining[0].id;
    onChange({
      ...doc,
      speakers: remaining,
      lines: doc.lines.map((l) => (l.speakerId === id ? { ...l, speakerId: fallbackId } : l)),
    });
  };

  const handleImportSubmit = () => {
    if (!rawImportText.trim()) return;
    const parsed = parseRawScript(rawImportText, doc.speakers);
    if (parsed.lines.length > 0) {
      onChange({
        ...doc,
        speakers: parsed.speakers,
        lines: parsed.lines,
      });
      setActiveLineId(parsed.lines[0].id);
    }
    setRawImportText("");
    setShowImportModal(false);
  };

  const handleCopyPayload = () => {
    const text = JSON.stringify(payloadPreview, null, 2);
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 1800);
    });
  };

  const speakerMap = new Map(doc.speakers.map((s) => [s.id, s]));

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12">
      {/* Left Main Column — Script Sheet */}
      <section className="min-w-0 lg:col-span-8">
        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-start justify-between gap-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
          >
            <p className="leading-relaxed">{errorMessage}</p>
            <button
              type="button"
              onClick={onDismissError}
              className="shrink-0 rounded p-0.5 text-[#991B1B] hover:bg-[#FEE2E2]"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Scene Title & Quiet Metadata */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 flex-1">
            <label htmlFor="script-title" className="sr-only">
              Script title
            </label>
            <input
              id="script-title"
              type="text"
              value={doc.title}
              onChange={(e) => onChange({ ...doc, title: e.target.value })}
              placeholder="Untitled script"
              className="w-full bg-transparent font-display text-2xl font-semibold tracking-tight text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none sm:text-3xl"
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
              <span className="font-mono">{isMultiSpeaker ? "gemini-3.8-flash-tts" : doc.model}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {doc.speakers.length} {doc.speakers.length === 1 ? "speaker" : "speakers"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {doc.lines.length} {doc.lines.length === 1 ? "line" : "lines"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {wordTotal} {wordTotal === 1 ? "word" : "words"}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="flex h-9 items-center gap-1.5 rounded-md border border-[#E2E5EB] bg-white px-3 text-xs font-medium text-[#374151] transition-colors hover:bg-[#EFF1F5] hover:text-[#111827] whitespace-nowrap shrink-0"
            >
              <FileInput className="h-3.5 w-3.5" />
              Paste script
            </button>
            <button
              type="button"
              onClick={onResetToStarter}
              className="flex h-9 items-center gap-1.5 rounded-md border border-[#E2E5EB] bg-white px-3 text-xs font-medium text-[#4B5563] transition-colors hover:bg-[#EFF1F5] hover:text-[#111827] whitespace-nowrap shrink-0"
              title="Reset to starter dialogue"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Single-Elevation Script Sheet */}
        <div className="overflow-visible rounded-xl border border-[#E2E5EB] bg-white">
          <div className="divide-y divide-[#E2E5EB]">
            {doc.lines.map((line, idx) => {
              const speaker = speakerMap.get(line.speakerId) || doc.speakers[0];
              const color = SPEAKER_COLORS[speaker?.colorKey || "cobalt"];
              const isActive = activeLineId === line.id;

              return (
                <div
                  key={line.id}
                  onFocus={() => setActiveLineId(line.id)}
                  onClick={() => setActiveLineId(line.id)}
                  className={`group relative px-4 py-4 transition-colors sm:px-6 sm:py-5 ${
                    isActive ? "bg-[#FAFBFD]" : "bg-white hover:bg-[#FAFBFD]/60"
                  } ${idx === 0 ? "rounded-t-xl" : ""}`}
                >
                  {/* Row Header: Line index, speaker switcher, style direction, row actions */}
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                      <span className="w-6 shrink-0 font-mono text-xs tabular-nums text-[#9CA3AF]">
                        {String(idx + 1).padStart(2, "0")}
                      </span>

                      {/* Speaker Select */}
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${color.bg} ${color.text} ${color.ring}`}
                          aria-hidden="true"
                        >
                          {getInitials(speaker?.name || "S")}
                        </span>
                        <select
                          aria-label={`Speaker for line ${idx + 1}`}
                          value={speaker?.id || ""}
                          onChange={(e) => updateLine(line.id, { speakerId: e.target.value })}
                          className="cursor-pointer rounded-md bg-transparent py-1 pr-1 text-sm font-semibold text-[#111827] hover:bg-[#EFF1F5] focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
                        >
                          {doc.speakers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.voice})
                            </option>
                          ))}
                        </select>
                      </div>

                      <span aria-hidden="true" className="hidden text-[#D1D5DB] sm:inline">
                        /
                      </span>

                      {/* Style Direction Input + Preset Picker */}
                      <div className="relative flex min-w-[160px] flex-1 items-center sm:max-w-[280px]">
                        <input
                          type="text"
                          value={line.style}
                          onChange={(e) => updateLine(line.id, { style: e.target.value })}
                          placeholder="Delivery style (e.g. warm, relaxed)"
                          aria-label={`Style direction for line ${idx + 1}`}
                          className="w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-xs text-[#4B5563] placeholder:text-[#9CA3AF] hover:border-[#E2E5EB] hover:bg-white focus:border-[#93C5FD] focus:bg-white focus:text-[#111827] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenStyleMenuLineId(
                              openStyleMenuLineId === line.id ? null : line.id
                            );
                          }}
                          className="ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#9CA3AF] hover:bg-[#EFF1F5] hover:text-[#374151]"
                          title="Choose style preset"
                          aria-label="Choose style preset"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                        {openStyleMenuLineId === line.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute top-full left-0 z-20 mt-1 w-56 rounded-lg border border-[#E2E5EB] bg-white p-1 shadow-lg"
                          >
                            {STYLE_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => {
                                  updateLine(line.id, { style: preset });
                                  setOpenStyleMenuLineId(null);
                                }}
                                className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-[#374151] hover:bg-[#EFF1F5] hover:text-[#111827]"
                              >
                                <span>{preset}</span>
                                {line.style === preset && (
                                  <Check className="h-3 w-3 text-[#1D4ED8]" />
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Row Controls */}
                    <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => moveLine(idx, -1)}
                        disabled={idx === 0}
                        className="flex h-7 w-7 items-center justify-center rounded text-[#6B7280] hover:bg-[#EFF1F5] hover:text-[#111827] disabled:opacity-30 disabled:hover:bg-transparent"
                        title="Move line up"
                        aria-label="Move line up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLine(idx, 1)}
                        disabled={idx === doc.lines.length - 1}
                        className="flex h-7 w-7 items-center justify-center rounded text-[#6B7280] hover:bg-[#EFF1F5] hover:text-[#111827] disabled:opacity-30 disabled:hover:bg-transparent"
                        title="Move line down"
                        aria-label="Move line down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateLine(line)}
                        className="flex h-7 w-7 items-center justify-center rounded text-[#6B7280] hover:bg-[#EFF1F5] hover:text-[#111827]"
                        title="Duplicate line"
                        aria-label="Duplicate line"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        className="flex h-7 w-7 items-center justify-center rounded text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                        title="Delete line"
                        aria-label="Delete line"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Dialogue Textarea */}
                  <div className="pl-8">
                    <textarea
                      ref={(el) => {
                        if (el) textareaRefs.current.set(line.id, el);
                        else textareaRefs.current.delete(line.id);
                      }}
                      rows={1}
                      value={line.text}
                      onChange={(e) => updateLine(line.id, { text: e.target.value })}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                          e.preventDefault();
                          onGenerate();
                        }
                      }}
                      placeholder="Write spoken dialogue here..."
                      aria-label={`Dialogue text for line ${idx + 1}`}
                      className="w-full resize-none overflow-hidden bg-transparent text-[15px] leading-relaxed text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
                    />

                    {/* Vocal Expression Tag Toolbar (shown on focused/active line) */}
                    {isActive && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#F0F2F5] pt-2">
                        <span className="mr-1 text-[11px] text-[#6B7280]">Insert cue:</span>
                        {VOCAL_TAGS.map((tag) => (
                          <button
                            key={tag.token}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              insertToken(line.id, tag.token);
                            }}
                            className="rounded px-2 py-0.5 font-mono text-[11px] text-[#4B5563] transition-colors hover:bg-[#EFF4FF] hover:text-[#1D4ED8] whitespace-nowrap"
                            title={`Insert ${tag.label} cue (${tag.token})`}
                          >
                            {tag.token}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sheet Footer Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-[#E2E5EB] bg-[#FAFBFD] px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={addLine}
              className="flex h-9 items-center gap-2 rounded-md px-2.5 text-sm font-medium text-[#1D4ED8] transition-colors hover:bg-[#EFF4FF] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add dialogue line
            </button>

            <span className="text-xs text-[#6B7280]">
              Press <kbd className="rounded border border-[#D1D5DB] bg-white px-1.5 py-0.5 font-mono text-[11px]">Ctrl/⌘ + Enter</kbd> to generate
            </span>
          </div>
        </div>
      </section>

      {/* Right Sticky Inspector — Cast, Output Settings, Payload Preview */}
      <aside className="min-w-0 space-y-6 lg:sticky lg:top-20 lg:col-span-4">
        {/* Cast & Voices Panel */}
        <div className="rounded-xl border border-[#E2E5EB] bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111827]">Cast</h2>
            <button
              type="button"
              onClick={addSpeaker}
              className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-[#1D4ED8] transition-colors hover:bg-[#EFF4FF] whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add speaker
            </button>
          </div>

          <div className="divide-y divide-[#F0F2F5]">
            {doc.speakers.map((speaker) => {
              const color = SPEAKER_COLORS[speaker.colorKey];
              const isPreviewing = previewingVoice === speaker.voice;
              return (
                <div
                  key={speaker.id}
                  className="flex items-center gap-2.5 py-3 first:pt-0 last:pb-0"
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${color.bg} ${color.text} ${color.ring}`}
                    aria-hidden="true"
                  >
                    {getInitials(speaker.name)}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <input
                      type="text"
                      value={speaker.name}
                      onChange={(e) => updateSpeaker(speaker.id, { name: e.target.value })}
                      aria-label="Speaker name"
                      className="w-full rounded px-1 py-0.5 text-sm font-medium text-[#111827] hover:bg-[#F6F7F9] focus:bg-[#F6F7F9] focus:outline-none"
                    />
                    <select
                      aria-label={`Voice for ${speaker.name}`}
                      value={speaker.voice}
                      onChange={(e) => updateSpeaker(speaker.id, { voice: e.target.value })}
                      className="w-full cursor-pointer rounded border border-[#E2E5EB] bg-white px-2 py-1 text-xs text-[#374151] focus:border-[#1D4ED8] focus:outline-none"
                    >
                      {VOICE_CATALOG.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} — {v.character}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onPreviewVoice(speaker.voice)}
                      disabled={previewingVoice !== null && !isPreviewing}
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E5EB] text-[#374151] transition-colors hover:bg-[#EFF1F5] hover:text-[#111827] disabled:opacity-40"
                      title={`Preview ${speaker.voice}`}
                      aria-label={`Preview ${speaker.voice}`}
                    >
                      {isPreviewing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
                      ) : (
                        <Play className="h-3.5 w-3.5 translate-x-0.5" />
                      )}
                    </button>
                    {doc.speakers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSpeaker(speaker.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[#9CA3AF] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                        title={`Remove ${speaker.name}`}
                        aria-label={`Remove ${speaker.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Output Settings Panel */}
        <div className="rounded-xl border border-[#E2E5EB] bg-white p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#111827]">Audio settings</h2>

          {/* Model Segmented Control */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#4B5563]">Model</span>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#EFF1F5] p-1">
              {(
                [
                  { id: "gemini-3.8-flash-tts", label: "Flash TTS" },
                  { id: "gemini-3.8-flash-lite-tts", label: "Flash-Lite" },
                ] as { id: TtsModelId; label: string }[]
              ).map((opt) => {
                const active = isMultiSpeaker
                  ? opt.id === "gemini-3.8-flash-tts"
                  : doc.model === opt.id;
                const disabled = isMultiSpeaker && opt.id === "gemini-3.8-flash-lite-tts";
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange({ ...doc, model: opt.id })}
                    className={`h-8 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-white text-[#111827] shadow-xs"
                        : "text-[#4B5563] hover:text-[#111827]"
                    } ${disabled ? "cursor-not-allowed opacity-45" : ""}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {isMultiSpeaker && (
              <p className="mt-1.5 text-[11px] leading-snug text-[#6B7280]">
                Multi-speaker dialogue uses Flash TTS automatically.
              </p>
            )}
          </div>

          {/* Language & Format */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="tts-format"
                className="mb-1.5 block text-xs font-medium text-[#4B5563]"
              >
                Format
              </label>
              <select
                id="tts-format"
                value={doc.mimeType}
                onChange={(e) =>
                  onChange({ ...doc, mimeType: e.target.value as AudioMimeType })
                }
                className="h-9 w-full rounded-md border border-[#E2E5EB] bg-white px-2.5 text-xs text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="audio/wav">WAV (default)</option>
                <option value="audio/l16">Raw PCM (L16)</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="tts-rate"
                className="mb-1.5 block text-xs font-medium text-[#4B5563]"
              >
                Sample rate
              </label>
              <select
                id="tts-rate"
                value={doc.sampleRate}
                disabled={doc.mimeType === "audio/wav"}
                onChange={(e) =>
                  onChange({ ...doc, sampleRate: Number(e.target.value) as SampleRateOption })
                }
                className="h-9 w-full rounded-md border border-[#E2E5EB] bg-white px-2.5 font-mono text-xs tabular-nums text-[#111827] focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#F6F7F9] disabled:text-[#6B7280]"
              >
                <option value={24000}>24,000 Hz</option>
                <option value={16000}>16,000 Hz</option>
                <option value={8000}>8,000 Hz</option>
              </select>
            </div>
          </div>

          {!isMultiSpeaker && doc.model === "gemini-3.8-flash-lite-tts" && (
            <div>
              <label
                htmlFor="tts-lang"
                className="mb-1.5 block text-xs font-medium text-[#4B5563]"
              >
                Language
              </label>
              <select
                id="tts-lang"
                value={doc.language}
                onChange={(e) => onChange({ ...doc, language: e.target.value })}
                className="h-9 w-full rounded-md border border-[#E2E5EB] bg-white px-2.5 text-xs text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Primary Generate Button inside Inspector for quick keyboard/mouse reach */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onGenerate}
              disabled={isGenerating || wordTotal === 0}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[#93C5FD]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                "Generate audio"
              )}
            </button>

            <button
              type="button"
              onClick={() => latestTake && onDownloadTake(latestTake)}
              disabled={!latestTake || isGenerating}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:border-[#1D4ED8] hover:bg-[#EFF4FF] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] disabled:cursor-not-allowed disabled:border-[#E2E5EB] disabled:bg-[#F6F7F9] disabled:text-[#9CA3AF]"
            >
              <Download className="h-4 w-4" />
              {latestTake
                ? latestTake.mimeType.toLowerCase().includes("l16")
                  ? "Download PCM"
                  : "Download WAV"
                : "Download audio"}
            </button>

            {latestTake && !isGenerating && (
              <p className="text-center font-mono text-[11px] tabular-nums text-[#6B7280]">
                {latestTake.title} · {formatTimecode(latestTake.durationSec)} ·{" "}
                {formatBytes(latestTake.byteSize)}
              </p>
            )}
          </div>
        </div>

        {/* Collapsible API Payload Preview */}
        <div className="rounded-xl border border-[#E2E5EB] bg-white">
          <button
            type="button"
            onClick={() => setShowPayload((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-medium text-[#374151] transition-colors hover:text-[#111827]"
          >
            <span className="flex items-center gap-2">
              <Code2 className="h-3.5 w-3.5 text-[#6B7280]" />
              Inspect Interactions payload
            </span>
            {showPayload ? (
              <ChevronDown className="h-4 w-4 text-[#6B7280]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#6B7280]" />
            )}
          </button>

          {showPayload && (
            <div className="border-t border-[#E2E5EB] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[11px] text-[#6B7280]">v1beta · interactions.create</span>
                <button
                  type="button"
                  onClick={handleCopyPayload}
                  className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#EFF1F5]"
                >
                  {copiedPayload ? (
                    <>
                      <Check className="h-3 w-3 text-[#16A34A]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy JSON
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-72 overflow-auto rounded-lg bg-[#F6F7F9] p-3 font-mono text-[11px] leading-relaxed text-[#1F2937]">
                {JSON.stringify(payloadPreview, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </aside>

      {/* Paste Raw Script Modal */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-modal-title"
          onClick={() => setShowImportModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[#E2E5EB] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 id="import-modal-title" className="text-lg font-semibold text-[#111827]">
                  Paste dialogue script
                </h2>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Use <span className="font-mono">Speaker: line</span> or{" "}
                  <span className="font-mono">Speaker (style): line</span> on each row.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded p-1 text-[#6B7280] hover:bg-[#EFF1F5] hover:text-[#111827]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              rows={8}
              value={rawImportText}
              onChange={(e) => setRawImportText(e.target.value)}
              placeholder={`Joe (cheerful and friendly): How's it going today Jane?\nJane (calm and relaxed): Not too bad, how about you?`}
              className="w-full rounded-lg border border-[#D1D5DB] bg-[#FAFBFD] p-3 font-mono text-xs leading-relaxed text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="h-9 rounded-md px-4 text-sm font-medium text-[#4B5563] hover:bg-[#EFF1F5]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                disabled={!rawImportText.trim()}
                className="h-9 rounded-md bg-[#1D4ED8] px-4 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                Replace lines
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
