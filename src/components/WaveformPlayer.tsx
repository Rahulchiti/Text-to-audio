import { useEffect, useRef, useState } from "react";
import {
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { SavedTake } from "../types";
import {
  base64ToBlob,
  createPlayableAudioBlob,
  decodeAudioAndPeaks,
  downloadBlob,
  formatBytes,
  formatTimecode,
  slugifyFilename,
} from "../utils/audio";

interface WaveformPlayerProps {
  take: SavedTake | null;
  isGenerating: boolean;
  onDownload?: (take: SavedTake) => void;
  autoPlaySignal?: number;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];

export function WaveformPlayer({
  take,
  isGenerating,
  autoPlaySignal = 0,
}: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [speedIndex, setSpeedIndex] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(400);

  // Measure waveform container width smoothly
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const update = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) setCanvasWidth(next);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load new take into <audio> element and decode real peaks
  useEffect(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }

    if (!take) {
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setPeaks([]);
      return;
    }

    let cancelled = false;
    const playableBlob = createPlayableAudioBlob(
      take.audioBase64,
      take.mimeType,
      take.sampleRate
    );
    const url = URL.createObjectURL(playableBlob);
    audioUrlRef.current = url;

    const audio = audioRef.current;
    if (audio) {
      audio.src = url;
      audio.playbackRate = SPEED_OPTIONS[speedIndex];
      audio.muted = isMuted;
      audio.load();
    }

    setCurrentTime(0);
    setDuration(take.durationSec || 0);
    setIsPlaying(false);
    setIsDecoding(true);

    decodeAudioAndPeaks(playableBlob, 110)
      .then((res) => {
        if (cancelled) return;
        setPeaks(res.peaks);
        if (res.duration > 0) setDuration(res.duration);
      })
      .catch(() => {
        if (cancelled) return;
        setPeaks(Array.from({ length: 110 }, (_, i) => 0.16 + ((i * 37) % 50) / 100));
      })
      .finally(() => {
        if (!cancelled) setIsDecoding(false);
      });

    if (autoPlaySignal > 0 && audio) {
      audio.play().catch(() => {
        // Ignore browser autoplay block gracefully
      });
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take?.id, autoPlaySignal]);

  // Keep playback rate and mute synced
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_OPTIONS[speedIndex];
    }
  }, [speedIndex]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Draw crisp DPR-scaled waveform bars
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const height = 40;
    canvas.width = canvasWidth * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${canvasWidth}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, canvasWidth, height);

    const bars = peaks.length > 0 ? peaks : Array.from({ length: 90 }, () => 0.12);
    const gap = 2;
    const step = canvasWidth / bars.length;
    const barW = Math.max(1.5, Math.min(3.5, step - gap));
    const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

    for (let i = 0; i < bars.length; i++) {
      const x = i * step + (step - barW) / 2;
      const amp = bars[i];
      const barH = Math.max(3, Math.round(amp * (height - 6)));
      const y = (height - barH) / 2;
      const barProgress = i / bars.length;

      ctx.fillStyle = barProgress <= progress ? "#1D4ED8" : "#CBD5E1";
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, barW, barH, 1.5);
      } else {
        ctx.rect(x, y, barW, barH);
      }
      ctx.fill();
    }
  }, [peaks, currentTime, duration, canvasWidth]);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  const skipBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio || !take || duration <= 0) return;
    const next = Math.max(0, Math.min(duration, audio.currentTime + delta));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const seekFromClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas || !audio || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const target = ratio * duration;
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const handleDownload = () => {
    if (!take) return;
    const isPcm = take.mimeType.toLowerCase().includes("l16");
    const ext = isPcm ? "pcm" : "wav";
    const blob = base64ToBlob(take.audioBase64, take.mimeType || "audio/wav");
    downloadBlob(blob, slugifyFilename(take.title, ext));
  };

  if (!take && !isGenerating) {
    return null;
  }

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E5EB] bg-white/95 backdrop-blur-md"
      role="region"
      aria-label="Audio playback deck"
    >
      <audio
        ref={audioRef}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(duration);
        }}
        onTimeUpdate={(e) => {
          if (!isDragging) {
            setCurrentTime(e.currentTarget.currentTime);
          }
        }}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
            setDuration(e.currentTarget.duration);
          }
        }}
        className="hidden"
      />

      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-4 sm:px-6">
        {isGenerating ? (
          <div className="flex w-full items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm text-[#111827]">
              <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
              <span className="font-medium">Synthesizing multi-speaker dialogue</span>
              <span className="hidden text-[#6B7280] sm:inline">
                Rendering 24 kHz audio via Gemini 3.8 TTS
              </span>
            </div>
            <div className="hidden h-2 w-48 overflow-hidden rounded-full bg-[#EFF1F5] sm:block">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-[#1D4ED8]/70" />
            </div>
          </div>
        ) : take ? (
          <>
            {/* Transport Controls */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => skipBy(-5)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#4B5563] transition-colors hover:bg-[#EFF1F5] hover:text-[#111827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                title="Back 5 seconds"
                aria-label="Back 5 seconds"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1D4ED8] text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                aria-label={isPlaying ? "Pause audio" : "Play audio"}
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => skipBy(5)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#4B5563] transition-colors hover:bg-[#EFF1F5] hover:text-[#111827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                title="Forward 5 seconds"
                aria-label="Forward 5 seconds"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            </div>

            {/* Take Info */}
            <div className="hidden min-w-0 shrink-0 sm:block sm:w-44 lg:w-52">
              <p className="truncate text-sm font-medium text-[#111827]">{take.title}</p>
              <p className="truncate text-xs text-[#6B7280]">
                {take.speakerSummary} · {formatBytes(take.byteSize)}
              </p>
            </div>

            {/* Interactive Waveform */}
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="hidden shrink-0 font-mono text-xs tabular-nums text-[#4B5563] md:inline">
                {formatTimecode(currentTime)}
              </span>
              <div
                ref={canvasWrapRef}
                className="relative flex h-10 min-w-0 flex-1 cursor-pointer select-none items-center"
                onPointerDown={(e) => {
                  setIsDragging(true);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  seekFromClientX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (isDragging) seekFromClientX(e.clientX);
                }}
                onPointerUp={() => setIsDragging(false)}
                onPointerCancel={() => setIsDragging(false)}
                role="slider"
                tabIndex={0}
                aria-label="Seek waveform position"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") skipBy(-2);
                  if (e.key === "ArrowRight") skipBy(2);
                  if (e.key === " ") {
                    e.preventDefault();
                    togglePlay();
                  }
                }}
              >
                <canvas ref={canvasRef} className="block w-full" />
                {isDecoding && (
                  <span className="sr-only">Decoding waveform</span>
                )}
              </div>
              <span className="hidden shrink-0 font-mono text-xs tabular-nums text-[#6B7280] md:inline">
                {formatTimecode(duration)}
              </span>
            </div>

            {/* Speed, Mute & Download */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSpeedIndex((prev) => (prev + 1) % SPEED_OPTIONS.length)}
                className="hidden h-8 min-w-[44px] items-center justify-center rounded-md px-2 font-mono text-xs tabular-nums text-[#4B5563] transition-colors hover:bg-[#EFF1F5] hover:text-[#111827] lg:flex whitespace-nowrap"
                title="Change playback speed"
              >
                {SPEED_OPTIONS[speedIndex]}×
              </button>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className="hidden h-8 w-8 items-center justify-center rounded-md text-[#4B5563] transition-colors hover:bg-[#EFF1F5] hover:text-[#111827] sm:flex"
                title={isMuted ? "Unmute" : "Mute"}
                aria-label={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[#111827] px-3 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {take.mimeType.toLowerCase().includes("l16") ? "Download PCM" : "Download WAV"}
                </span>
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
