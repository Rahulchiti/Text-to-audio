import { useMemo, useState } from "react";
import { Download, Play, RotateCcw, Search, Trash2 } from "lucide-react";
import type { SavedTake } from "../types";
import {
  base64ToBlob,
  downloadBlob,
  formatBytes,
  formatTimecode,
  slugifyFilename,
} from "../utils/audio";

interface TakesViewProps {
  takes: SavedTake[];
  activeTakeId: string | null;
  onPlayTake: (take: SavedTake) => void;
  onRestoreScript: (take: SavedTake) => void;
  onDeleteTake: (id: string) => void;
  onGoToEditor: () => void;
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function TakesView({
  takes,
  activeTakeId,
  onPlayTake,
  onRestoreScript,
  onDeleteTake,
  onGoToEditor,
}: TakesViewProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return takes;
    return takes.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.speakerSummary.toLowerCase().includes(q) ||
        t.model.toLowerCase().includes(q)
    );
  }, [takes, query]);

  const handleDownload = (take: SavedTake) => {
    const ext = take.mimeType.toLowerCase().includes("l16") ? "pcm" : "wav";
    const blob = base64ToBlob(take.audioBase64, take.mimeType || "audio/wav");
    downloadBlob(blob, slugifyFilename(take.title, ext));
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827] sm:text-3xl">
            Recorded takes
          </h1>
          <p className="mt-1.5 text-sm text-[#4B5563]">
            Every generated take is stored locally in your browser so you can compare performances, export WAV files, or restore a previous script.
          </p>
        </div>

        {takes.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter takes..."
              aria-label="Filter recorded takes"
              className="h-9 w-full rounded-md border border-[#E2E5EB] bg-white pr-3 pl-9 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        )}
      </div>

      {takes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#E2E5EB] bg-white px-6 py-20 text-center">
          <h2 className="text-lg font-semibold text-[#111827]">No takes recorded yet</h2>
          <p className="mt-1.5 max-w-sm text-sm text-[#6B7280]">
            Write or load a dialogue script in the editor and generate your first audio take to see it here.
          </p>
          <button
            type="button"
            onClick={onGoToEditor}
            className="mt-5 h-10 rounded-lg bg-[#1D4ED8] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF]"
          >
            Open script editor
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E2E5EB] bg-white px-6 py-14 text-center text-sm text-[#6B7280]">
          No takes match “{query}”.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E2E5EB] bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#FAFBFD] text-xs font-medium text-[#6B7280]">
                <th className="py-3 pr-4 pl-5 font-medium">Take</th>
                <th className="px-4 py-3 font-medium">Cast</th>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 text-right font-medium">Duration</th>
                <th className="px-4 py-3 text-right font-medium">Size</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="py-3 pr-5 pl-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F2F5]">
              {filtered.map((take) => {
                const isCurrent = take.id === activeTakeId;
                return (
                  <tr
                    key={take.id}
                    className={`transition-colors ${
                      isCurrent ? "bg-[#EFF4FF]/60" : "hover:bg-[#FAFBFD]"
                    }`}
                  >
                    <td className="py-3.5 pr-4 pl-5">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onPlayTake(take)}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                            isCurrent
                              ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                              : "border-[#E2E5EB] bg-white text-[#111827] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                          }`}
                          aria-label={`Play ${take.title}`}
                        >
                          <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />
                        </button>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#111827]">{take.title}</p>
                          <p className="text-xs text-[#6B7280] tabular-nums">
                            {take.lineCount} {take.lineCount === 1 ? "line" : "lines"} ·{" "}
                            {take.wordCount} words
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#374151]">{take.speakerSummary}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#4B5563]">
                      {take.model === "gemini-3.8-flash-tts" ? "Flash TTS" : "Flash-Lite"}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#374151]">
                      {formatTimecode(take.durationSec)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#6B7280]">
                      {formatBytes(take.byteSize)}
                    </td>
                    <td className="px-4 py-3.5 text-xs tabular-nums text-[#6B7280]">
                      {formatDate(take.createdAt)}
                    </td>
                    <td className="py-3.5 pr-5 pl-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onRestoreScript(take)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-[#4B5563] hover:bg-[#EFF1F5] hover:text-[#111827]"
                          title="Restore script to editor"
                          aria-label="Restore script to editor"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(take)}
                          className="flex h-8 items-center gap-1.5 rounded-md border border-[#E2E5EB] bg-white px-2.5 text-xs font-medium text-[#111827] transition-colors hover:border-[#1D4ED8] hover:bg-[#EFF4FF] hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
                          title="Download audio"
                          aria-label={`Download ${take.title}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTake(take.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                          title="Delete take"
                          aria-label="Delete take"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
