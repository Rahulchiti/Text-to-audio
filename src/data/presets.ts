import type { ScriptDocument, ScriptTemplate, SpeakerColorKey, VoiceOption } from "../types";

export const SPEAKER_COLORS: Record<
  SpeakerColorKey,
  { bg: string; text: string; ring: string; dot: string }
> = {
  cobalt: {
    bg: "bg-[#EFF4FF]",
    text: "text-[#1D4ED8]",
    ring: "border-[#BFDBFE]",
    dot: "bg-[#1D4ED8]",
  },
  teal: {
    bg: "bg-[#F0FDFA]",
    text: "text-[#0F766E]",
    ring: "border-[#99F6E4]",
    dot: "bg-[#0F766E]",
  },
  amber: {
    bg: "bg-[#FFFBEB]",
    text: "text-[#B45309]",
    ring: "border-[#FDE68A]",
    dot: "bg-[#B45309]",
  },
  rose: {
    bg: "bg-[#FFF1F2]",
    text: "text-[#BE123C]",
    ring: "border-[#FECDD3]",
    dot: "bg-[#BE123C]",
  },
  indigo: {
    bg: "bg-[#EEF2FF]",
    text: "text-[#4338CA]",
    ring: "border-[#C7D2FE]",
    dot: "bg-[#4338CA]",
  },
  slate: {
    bg: "bg-[#F1F5F9]",
    text: "text-[#334155]",
    ring: "border-[#CBD5E1]",
    dot: "bg-[#334155]",
  },
};

export const SPEAKER_COLOR_ORDER: SpeakerColorKey[] = [
  "cobalt",
  "teal",
  "amber",
  "rose",
  "indigo",
  "slate",
];

export const VOICE_CATALOG: VoiceOption[] = [
  {
    id: "Puck",
    label: "Puck",
    character: "Upbeat, agile, conversational",
    register: "Warm mid-tenor",
    sampleLine: "How's it going today? Always great to jump into a fresh take.",
  },
  {
    id: "Kore",
    label: "Kore",
    character: "Balanced, composed, crisp",
    register: "Clear mezzo",
    sampleLine: "Not too bad, how about you? Ready to test these new voices?",
  },
  {
    id: "Charon",
    label: "Charon",
    character: "Grounded, resonant, measured",
    register: "Deep baritone",
    sampleLine: "When the studio lights dim, the smallest pause carries the whole scene.",
  },
  {
    id: "Fenrir",
    label: "Fenrir",
    character: "Direct, energetic, authoritative",
    register: "Strong mid-low",
    sampleLine: "We have sixty seconds to air. Let's run it clean from the top.",
  },
  {
    id: "Zephyr",
    label: "Zephyr",
    character: "Light, bright, natural",
    register: "Airy mid-high",
    sampleLine: "Oh, I completely forgot we recorded that second ending last Tuesday.",
  },
  {
    id: "Aoede",
    label: "Aoede",
    character: "Expressive, lyrical, engaging",
    register: "Rich alto",
    sampleLine: "Every story has a rhythm before you even hear the first note.",
  },
  {
    id: "Leda",
    label: "Leda",
    character: "Youthful, approachable, smooth",
    register: "Soft soprano",
    sampleLine: "Let me walk you through how this works in under a minute.",
  },
  {
    id: "Orus",
    label: "Orus",
    character: "Steady, factual, calm",
    register: "Neutral baritone",
    sampleLine: "Temperatures across the valley drop sharply after sunset tonight.",
  },
];

export const LANGUAGE_OPTIONS = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "es-ES", label: "Spanish" },
  { code: "fr-FR", label: "French" },
  { code: "de-DE", label: "German" },
  { code: "ja-JP", label: "Japanese" },
  { code: "ko-KR", label: "Korean" },
  { code: "pt-BR", label: "Portuguese (BR)" },
  { code: "hi-IN", label: "Hindi" },
  { code: "it-IT", label: "Italian" },
];

export const STYLE_PRESETS = [
  "cheerful and friendly",
  "calm and relaxed",
  "enthusiastic podcast host",
  "warm, thoughtful narrator",
  "dry and deadpan",
  "whispered aside",
  "clear news anchor",
  "curious and intrigued",
];

export const VOCAL_TAGS = [
  { token: "<laugh>", label: "Laugh" },
  { token: "<breath>", label: "Breath" },
  { token: "<gasp>", label: "Gasp" },
  { token: "|mhm|", label: "Mhm" },
  { token: "|yeah|", label: "Yeah" },
];

export const DEFAULT_SCRIPT: ScriptDocument = {
  title: "Voice Check-In",
  model: "gemini-3.8-flash-tts",
  language: "en-US",
  mimeType: "audio/wav",
  sampleRate: 24000,
  speakers: [
    { id: "spk-joe", name: "Joe", voice: "Puck", colorKey: "cobalt" },
    { id: "spk-jane", name: "Jane", voice: "Kore", colorKey: "teal" },
  ],
  lines: [
    {
      id: "line-1",
      speakerId: "spk-joe",
      text: "How's it going today Jane?",
      style: "cheerful and friendly",
    },
    {
      id: "line-2",
      speakerId: "spk-jane",
      text: "Not too bad, how about you? Ready to test these new voices?",
      style: "calm and relaxed",
    },
  ],
};

export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    id: "tpl-voice-check",
    title: "Voice Check-In",
    category: "Dialogue",
    summary: "Quick two-speaker warm-up using Puck and Kore with contrasting cheerful and relaxed delivery.",
    document: DEFAULT_SCRIPT,
  },
  {
    id: "tpl-podcast-intro",
    title: "Late Night Tech Podcast",
    category: "Podcast",
    summary: "Two hosts trading quick reactions with natural breath marks and backchanneling cues.",
    document: {
      title: "Late Night Tech Podcast",
      model: "gemini-3.8-flash-tts",
      language: "en-US",
      mimeType: "audio/wav",
      sampleRate: 24000,
      speakers: [
        { id: "spk-alex", name: "Alex", voice: "Puck", colorKey: "cobalt" },
        { id: "spk-sam", name: "Sam", voice: "Kore", colorKey: "teal" },
      ],
      lines: [
        {
          id: "pod-1",
          speakerId: "spk-alex",
          text: "Welcome back! <breath> Tonight we're unpacking why synthesized dialogue finally stopped sounding robotic.",
          style: "enthusiastic podcast host",
        },
        {
          id: "pod-2",
          speakerId: "spk-sam",
          text: "Honestly, |yeah| the pacing shift alone is wild. It knows when to pause before a punchline.",
          style: "curious and articulate co-host",
        },
        {
          id: "pod-3",
          speakerId: "spk-alex",
          text: "Wait until you hear what happens when we throw a laugh cue right in the middle of a sentence. <laugh> Let's roll the tape.",
          style: "amused and energetic",
        },
      ],
    },
  },
  {
    id: "tpl-radio-mystery",
    title: "Harbor Station Dispatch",
    category: "Screenplay",
    summary: "Moody three-line night scene highlighting baritone contrast, quiet tension, and vocal bursts.",
    document: {
      title: "Harbor Station Dispatch",
      model: "gemini-3.8-flash-tts",
      language: "en-US",
      mimeType: "audio/wav",
      sampleRate: 24000,
      speakers: [
        { id: "spk-mara", name: "Mara", voice: "Aoede", colorKey: "rose" },
        { id: "spk-cole", name: "Cole", voice: "Charon", colorKey: "slate" },
      ],
      lines: [
        {
          id: "mys-1",
          speakerId: "spk-cole",
          text: "Pier four went dark at 11:40. <breath> No manifest, no radio check.",
          style: "low, measured, suspenseful",
        },
        {
          id: "mys-2",
          speakerId: "spk-mara",
          text: "<gasp> Wait—that's the ferry beacon out past the breakwater. It's blinking twice.",
          style: "whispered aside, alert",
        },
        {
          id: "mys-3",
          speakerId: "spk-cole",
          text: "Keep the line open. I'm heading down to the dock now.",
          style: "calm, steady under pressure",
        },
      ],
    },
  },
  {
    id: "tpl-product-walkthrough",
    title: "Three-Voice Briefing",
    category: "Commercial",
    summary: "Crisp three-speaker launch readout demonstrating multi-cast assignment across three voices.",
    document: {
      title: "Three-Voice Briefing",
      model: "gemini-3.8-flash-tts",
      language: "en-US",
      mimeType: "audio/wav",
      sampleRate: 24000,
      speakers: [
        { id: "spk-nora", name: "Nora", voice: "Leda", colorKey: "indigo" },
        { id: "spk-dev", name: "Dev", voice: "Fenrir", colorKey: "amber" },
        { id: "spk-tess", name: "Tess", voice: "Zephyr", colorKey: "teal" },
      ],
      lines: [
        {
          id: "pro-1",
          speakerId: "spk-nora",
          text: "Starting Monday, every team workspace includes live timeline markers and instant WAV export.",
          style: "clear, warm product narrator",
        },
        {
          id: "pro-2",
          speakerId: "spk-dev",
          text: "No clunky post-processing step. Write the dialogue, tag the mood, press generate.",
          style: "direct and confident",
        },
        {
          id: "pro-3",
          speakerId: "spk-tess",
          text: "And |mhm| if you want to test a different voice for just one character, swap it in a click.",
          style: "bright and friendly",
        },
      ],
    },
  },
];
