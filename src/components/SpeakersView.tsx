import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import type { SpeakerProfile } from "../types";
import { STYLE_PRESETS, VOICE_CATALOG } from "../data/presets";

interface SpeakersViewProps {
  speakers: SpeakerProfile[];
  onAssignVoice: (speakerId: string, voice: string) => void;
  onPreviewVoice: (voice: string, style?: string, text?: string) => void;
  previewingVoice: string | null;
  errorMessage: string | null;
}

export function SpeakersView({
  speakers,
  onAssignVoice,
  onPreviewVoice,
  previewingVoice,
  errorMessage,
}: SpeakersViewProps) {
  const [auditionStyle, setAuditionStyle] = useState("warm and conversational");
  const [customLine, setCustomLine] = useState("");
  const [assignedFeedback, setAssignedFeedback] = useState<string | null>(null);

  const handleAssign = (speakerId: string, speakerName: string, voiceId: string) => {
    onAssignVoice(speakerId, voiceId);
    setAssignedFeedback(`${speakerName} set to ${voiceId}`);
    setTimeout(() => setAssignedFeedback(null), 2000);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827] sm:text-3xl">
            Voice directory
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#4B5563]">
            Audition voices directly against Gemini 3.8 TTS and assign them to any speaker in your current script.
          </p>
        </div>
        {assignedFeedback && (
          <p className="text-sm font-medium text-[#1D4ED8]">{assignedFeedback}</p>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {errorMessage}
        </div>
      )}

      {/* Audition Controls */}
      <div className="mb-8 grid grid-cols-1 gap-4 rounded-xl border border-[#E2E5EB] bg-white p-5 md:grid-cols-3">
        <div className="md:col-span-2">
          <label
            htmlFor="audition-text"
            className="mb-1.5 block text-xs font-medium text-[#4B5563]"
          >
            Custom audition line (optional)
          </label>
          <input
            id="audition-text"
            type="text"
            value={customLine}
            onChange={(e) => setCustomLine(e.target.value)}
            placeholder="Leave blank to use each voice's built-in sample line"
            className="h-10 w-full rounded-md border border-[#E2E5EB] bg-[#FAFBFD] px-3 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="audition-style"
            className="mb-1.5 block text-xs font-medium text-[#4B5563]"
          >
            Audition style
          </label>
          <select
            id="audition-style"
            value={auditionStyle}
            onChange={(e) => setAuditionStyle(e.target.value)}
            className="h-10 w-full rounded-md border border-[#E2E5EB] bg-white px-3 text-sm text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="warm and conversational">warm and conversational</option>
            {STYLE_PRESETS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Voices Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {VOICE_CATALOG.map((voice) => {
          const isPreviewing = previewingVoice === voice.id;
          const assignedTo = speakers.filter((s) => s.voice === voice.id);

          return (
            <div
              key={voice.id}
              className="flex flex-col justify-between rounded-xl border border-[#E2E5EB] bg-white p-5 transition-colors hover:border-[#CBD5E1]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-[#111827]">{voice.label}</h2>
                    <p className="mt-0.5 text-xs text-[#6B7280]">{voice.register}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewVoice(voice.id, auditionStyle, customLine || voice.sampleLine)
                    }
                    disabled={previewingVoice !== null && !isPreviewing}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E2E5EB] text-[#1D4ED8] transition-colors hover:bg-[#EFF4FF] disabled:opacity-40"
                    aria-label={`Preview ${voice.label}`}
                  >
                    {isPreviewing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                    )}
                  </button>
                </div>

                <p className="mt-3 text-sm text-[#374151]">{voice.character}</p>
                <p className="mt-2 text-xs leading-relaxed text-[#6B7280]">
                  “{customLine || voice.sampleLine}”
                </p>
              </div>

              <div className="mt-5 border-t border-[#F0F2F5] pt-3.5">
                {assignedTo.length > 0 && (
                  <p className="mb-2 text-[11px] font-medium text-[#1D4ED8]">
                    Assigned to {assignedTo.map((s) => s.name).join(", ")}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] text-[#6B7280]">Use for:</span>
                  {speakers.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleAssign(s.id, s.name, voice.id)}
                      className={`rounded px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        s.voice === voice.id
                          ? "bg-[#EFF4FF] text-[#1D4ED8]"
                          : "bg-[#F6F7F9] text-[#374151] hover:bg-[#EFF1F5] hover:text-[#111827]"
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
