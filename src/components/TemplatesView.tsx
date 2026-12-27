import { ArrowUpRight } from "lucide-react";
import type { ScriptDocument } from "../types";
import { SCRIPT_TEMPLATES } from "../data/presets";

interface TemplatesViewProps {
  onUseTemplate: (doc: ScriptDocument) => void;
}

export function TemplatesView({ onUseTemplate }: TemplatesViewProps) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-[#111827] sm:text-3xl">
          Dialogue templates
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#4B5563]">
          Load a multi-speaker scene with pre-assigned voices, style direction, and vocal cues straight into the editor.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {SCRIPT_TEMPLATES.map((tpl) => {
          const spkNames = tpl.document.speakers.map((s) => `${s.name} (${s.voice})`).join(" · ");
          const speakerById = new Map(tpl.document.speakers.map((s) => [s.id, s]));
          return (
            <article
              key={tpl.id}
              className="flex flex-col justify-between rounded-xl border border-[#E2E5EB] bg-white p-6 transition-colors hover:border-[#CBD5E1]"
            >
              <div>
                <p className="text-xs text-[#6B7280]">
                  {tpl.category} · {tpl.document.lines.length} lines · {tpl.document.speakers.length}{" "}
                  speakers
                </p>
                <h2 className="mt-1.5 text-xl font-semibold text-[#111827]">{tpl.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">{tpl.summary}</p>

                <div className="mt-5 divide-y divide-[#F0F2F5] border-y border-[#F0F2F5]">
                  {tpl.document.lines.slice(0, 2).map((line) => {
                    const spk = speakerById.get(line.speakerId);
                    return (
                      <div key={line.id} className="py-2.5 text-sm">
                        <span className="font-semibold text-[#111827]">{spk?.name}:</span>{" "}
                        <span className="text-[#4B5563]">{line.text}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#6B7280]">{spkNames}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUseTemplate(JSON.parse(JSON.stringify(tpl.document)) as ScriptDocument)
                  }
                  className="flex h-9 items-center gap-1.5 rounded-md bg-[#111827] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
                >
                  Load template
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
