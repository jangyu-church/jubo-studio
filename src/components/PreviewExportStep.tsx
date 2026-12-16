import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  Monitor,
  Music,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Type,
  Volume2,
} from "lucide-react";
import { THEME_OPTIONS } from "../data/presets";
import type { AspectRatio, BulletinScene, ProjectConfig, SubtitleSize, ThemeId } from "../types";
import {
  buildTimeline,
  getCanvasDimensions,
  preloadSceneMedia,
  renderFrameAtTime,
  type LoadedMediaMap,
} from "../video/canvasRenderer";
import {
  exportBulletinVideo,
  renderTimelineAudioBuffer,
  type ExportProgress,
} from "../video/videoExporter";

interface PreviewExportStepProps {
  scenes: BulletinScene[];
  config: ProjectConfig;
  onUpdateConfig: (patch: Partial<ProjectConfig>) => void;
  onGenerateAllAudio: () => Promise<void>;
  isGeneratingAllAudio: boolean;
  onBackToEdit: () => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const PreviewExportStep: React.FC<PreviewExportStepProps> = ({
  scenes,
  config,
  onUpdateConfig,
  onGenerateAllAudio,
  isGeneratingAllAudio,
  onBackToEdit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaMapRef = useRef<LoadedMediaMap>(new Map());
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartCtxTimeRef = useRef<number>(0);
  const playStartOffsetRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);

  const [isPreparing, setIsPreparing] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedFile, setExportedFile] = useState<{
    url: string;
    filename: string;
    sizeMb: string;
    extension: "mp4" | "webm";
  } | null>(null);

  const timeline = useMemo(() => buildTimeline(scenes), [scenes]);
  const dimensions = useMemo(() => getCanvasDimensions(config.aspectRatio), [config.aspectRatio]);
  const missingAudioCount = scenes.filter((s) => s.narration.trim() && !s.audioDataUrl).length;

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.onended = null;
        audioSourceRef.current.stop();
      } catch {
        // ignore already stopped
      }
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
    }
    // Pause any playing custom video elements
    mediaMapRef.current.forEach((m) => {
      if (m.kind === "video") {
        (m.element as HTMLVideoElement).pause();
      }
    });
    setIsPlaying(false);
  }, []);

  const drawAt = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const idx = renderFrameAtTime(ctx, timeline, timeSec, config, mediaMapRef.current);
      setActiveSceneIndex(idx);
    },
    [timeline, config]
  );

  // Preload media, fonts, and mixed audio buffer whenever scenes/config change
  useEffect(() => {
    let cancelled = false;
    stopPlayback();
    setExportedFile((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });

    async function prepare() {
      setIsPreparing(true);
      try {
        await document.fonts.ready;
        const [mediaMap, mixedAudio] = await Promise.all([
          preloadSceneMedia(scenes),
          renderTimelineAudioBuffer(scenes, timeline, config.bgmEnabled),
        ]);
        if (cancelled) return;
        mediaMapRef.current = mediaMap;
        audioBufferRef.current = mixedAudio;
        const clamped = Math.min(currentTimeRef.current, Math.max(0, timeline.totalDuration - 0.05));
        currentTimeRef.current = clamped;
        setCurrentTime(clamped);
        drawAt(clamped);
      } catch (err) {
        console.error("Preview prepare error:", err);
      } finally {
        if (!cancelled) setIsPreparing(false);
      }
    }

    void prepare();

    return () => {
      cancelled = true;
      stopPlayback();
    };
  }, [scenes, timeline, config.bgmEnabled, config.aspectRatio, config.subtitleSize, config.churchName, config.bulletinDate, config.theme, drawAt, stopPlayback]);

  // Clean up AudioContext and exported URL on unmount
  useEffect(() => {
    return () => {
      stopPlayback();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, [stopPlayback]);

  const startPlaybackFrom = useCallback(
    async (offsetSec: number) => {
      if (isPreparing || timeline.totalDuration <= 0) return;
      stopPlayback();

      const startAt = offsetSec >= timeline.totalDuration - 0.08 ? 0 : Math.max(0, offsetSec);

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        await ctx.resume();
      }

      if (audioBufferRef.current) {
        const source = ctx.createBufferSource();
        source.buffer = audioBufferRef.current;
        source.connect(ctx.destination);
        source.start(0, startAt);
        audioSourceRef.current = source;
      }

      playStartCtxTimeRef.current = ctx.currentTime;
      playStartOffsetRef.current = startAt;
      currentTimeRef.current = startAt;
      setCurrentTime(startAt);
      setIsPlaying(true);

      const loop = () => {
        const elapsed = (audioCtxRef.current?.currentTime ?? 0) - playStartCtxTimeRef.current;
        const t = playStartOffsetRef.current + elapsed;

        if (t >= timeline.totalDuration) {
          currentTimeRef.current = timeline.totalDuration;
          setCurrentTime(timeline.totalDuration);
          drawAt(timeline.totalDuration);
          stopPlayback();
          return;
        }

        // Keep any custom video elements in sync during preview
        const activeEntry = timeline.entries.find((e) => t >= e.startTime && t < e.endTime);
        if (activeEntry) {
          const media = mediaMapRef.current.get(activeEntry.scene.id);
          if (media?.kind === "video") {
            const vid = media.element as HTMLVideoElement;
            if (vid.paused) {
              const vidDur = vid.duration && Number.isFinite(vid.duration) ? vid.duration : 10;
              vid.currentTime = (t - activeEntry.startTime) % vidDur;
              void vid.play().catch(() => {});
            }
          }
        }

        currentTimeRef.current = t;
        setCurrentTime(t);
        drawAt(t);
        rafRef.current = requestAnimationFrame(loop);
      };

      rafRef.current = requestAnimationFrame(loop);
    },
    [isPreparing, timeline, drawAt, stopPlayback]
  );

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      void startPlaybackFrom(currentTimeRef.current);
    }
  };

  const handleRestart = () => {
    void startPlaybackFrom(0);
  };

  const handleSeek = (newTime: number) => {
    const clamped = Math.max(0, Math.min(newTime, timeline.totalDuration));
    currentTimeRef.current = clamped;
    setCurrentTime(clamped);
    drawAt(clamped);
    if (isPlaying) {
      void startPlaybackFrom(clamped);
    }
  };

  const triggerDownload = (url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleExportVideo = async () => {
    stopPlayback();
    setExportError(null);
    setIsExporting(true);
    setExportProgress({
      phase: "preparing",
      percent: 2,
      message: "영상 내보내기를 준비하고 있습니다...",
    });

    try {
      const result = await exportBulletinVideo(scenes, config, (p) => {
        setExportProgress(p);
      });

      const safeChurch = (config.churchName || "우리교회").replace(/[^\w가-힣-]+/g, "_");
      const ratioTag = config.aspectRatio === "16:9" ? "16x9" : "9x16";
      const filename = `${safeChurch}_주보영상_${ratioTag}.${result.extension}`;
      const url = URL.createObjectURL(result.blob);
      const sizeMb = (result.blob.size / (1024 * 1024)).toFixed(1);

      setExportedFile((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { url, filename, sizeMb, extension: result.extension };
      });

      triggerDownload(url, filename);
    } catch (err) {
      console.error("Video export failed:", err);
      setExportError(
        err instanceof Error
          ? err.message
          : "영상을 저장하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요."
      );
    } finally {
      setIsExporting(false);
    }
  };

  const isPortrait = config.aspectRatio === "9:16";

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-sm font-medium text-[var(--text-kicker)] mb-1.5 tabular-nums">
            3단계 · 미리보기 및 저장 · {config.aspectRatio} · 총 {formatTime(timeline.totalDuration)}
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
            완성된 주보 광고 영상을 확인해 보세요
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            stopPlayback();
            onBackToEdit();
          }}
          className="min-h-[48px] px-5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-main)] text-base font-semibold hover:bg-[var(--bg-subtle)] transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>장면 편집으로 돌아가기</span>
        </button>
      </div>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 8 Cols: Interactive HD Canvas Stage & Controls */}
        <div className="lg:col-span-8 bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-5 sm:p-6">
          {/* Canvas Framing Stage */}
          <div className="relative bg-[#0D182A] rounded-xl overflow-hidden flex items-center justify-center p-2 sm:p-4">
            <canvas
              ref={canvasRef}
              width={dimensions.width}
              height={dimensions.height}
              className={`rounded-lg shadow-md bg-[#101A2C] ${
                isPortrait
                  ? "h-[480px] sm:h-[540px] w-auto max-w-full"
                  : "w-full h-auto aspect-video"
              }`}
            />

            {isPreparing && (
              <div className="absolute inset-0 bg-[#0D182A]/75 flex flex-col items-center justify-center gap-3 text-[#FAF7F2]">
                <Loader2 className="w-8 h-8 animate-spin" />
                <p className="text-base font-medium">미리보기 화면과 음성을 준비하고 있습니다...</p>
              </div>
            )}
          </div>

          {/* Playback Scrubber */}
          <div className="mt-5">
            <div className="flex items-center justify-between text-sm font-medium text-[var(--text-muted)] mb-2 tabular-nums">
              <span>{formatTime(currentTime)}</span>
              <span>
                {(() => {
                  const activeEntry = timeline.entries[activeSceneIndex];
                  if (!activeEntry) return "";
                  if (activeEntry.scene.role === "intro") {
                    return `인트로 · ${activeEntry.scene.title || "시작 인사"}`;
                  }
                  if (activeEntry.scene.role === "outro") {
                    return `엔딩 · ${activeEntry.scene.title || "마무리 인사"}`;
                  }
                  return `광고 ${String(activeEntry.announcementNumber).padStart(2, "0")} · ${activeEntry.scene.title || ""}`;
                })()}
              </span>
              <span>{formatTime(timeline.totalDuration)}</span>
            </div>

            <input
              type="range"
              aria-label="영상 재생 위치 이동"
              min={0}
              max={Math.max(0.1, timeline.totalDuration)}
              step={0.05}
              value={currentTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="w-full h-3 accent-[var(--accent-primary)] cursor-pointer"
            />
          </div>

          {/* Large Senior-Friendly Playback Controls */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={isPreparing || isExporting}
              className="min-h-[54px] px-7 py-3 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-base sm:text-lg font-bold hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 transition-colors inline-flex items-center gap-2.5 whitespace-nowrap"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-5 h-5 fill-current shrink-0" />
                  <span>일시정지</span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current shrink-0" />
                  <span>미리보기 재생</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRestart}
              disabled={isPreparing || isExporting}
              className="min-h-[54px] px-5 py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-main)] text-base font-semibold hover:bg-[var(--bg-subtle)] disabled:opacity-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>처음부터</span>
            </button>
          </div>

          {/* Scene Jump Strip */}
          <div className="mt-6 pt-5 border-t border-[var(--bg-muted)]">
            <p className="text-sm font-bold text-[var(--text-main)] mb-3">장면 바로가기</p>
            <div className="flex flex-wrap gap-2">
              {timeline.entries.map((entry) => {
                const isActive = entry.index === activeSceneIndex;
                const badge =
                  entry.scene.role === "intro"
                    ? "인트로"
                    : entry.scene.role === "outro"
                      ? "엔딩"
                      : String(entry.announcementNumber).padStart(2, "0");
                return (
                  <button
                    key={entry.scene.id}
                    type="button"
                    onClick={() => handleSeek(entry.startTime + 0.05)}
                    className={`min-h-[42px] px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors text-left truncate max-w-[230px] ${
                      isActive
                        ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                        : "bg-[var(--bg-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-muted)]"
                    }`}
                  >
                    {badge}. {entry.scene.title}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 4 Cols: Settings & MP4 Download Panel */}
        <div className="lg:col-span-4 space-y-6">
          {/* Quick Visual & Audio Options */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-6 space-y-5">
            <h3 className="font-serif text-lg font-bold text-[var(--text-main)]">영상 보기 설정</h3>

            {/* 3-Theme Live Switcher */}
            <div>
              <p className="text-sm font-bold text-[var(--text-main)] mb-2 flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[var(--accent-primary)]" />
                색상 · 자막 테마
              </p>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--bg-subtle)] rounded-xl">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => onUpdateConfig({ theme: t.id as ThemeId })}
                    className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      config.theme === t.id
                        ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-[var(--text-main)] mb-2">화면 비율</p>
              <div className="grid grid-cols-2 gap-2 p-1 bg-[var(--bg-subtle)] rounded-xl">
                {(["16:9", "9:16"] as AspectRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    disabled={isExporting}
                    onClick={() => onUpdateConfig({ aspectRatio: ratio })}
                    className={`min-h-[42px] px-3 rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      config.aspectRatio === ratio
                        ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    }`}
                  >
                    {ratio === "16:9" ? (
                      <Monitor className="w-4 h-4 shrink-0" />
                    ) : (
                      <Smartphone className="w-4 h-4 shrink-0" />
                    )}
                    <span>{ratio === "16:9" ? "16:9 가로" : "9:16 세로"}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-[var(--text-main)] mb-2 flex items-center gap-1.5">
                <Type className="w-4 h-4 text-[var(--accent-primary)]" />
                한글 자막 크기
              </p>
              <div className="grid grid-cols-2 gap-2 p-1 bg-[var(--bg-subtle)] rounded-xl">
                {(
                  [
                    { id: "normal", label: "기본 크기" },
                    { id: "large", label: "큰 글씨 (어르신용)" },
                  ] as Array<{ id: SubtitleSize; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => onUpdateConfig({ subtitleSize: opt.id })}
                    className={`min-h-[42px] px-2.5 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                      config.subtitleSize === opt.id
                        ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--bg-muted)]">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onUpdateConfig({ bgmEnabled: !config.bgmEnabled })}
                className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border text-sm font-bold flex items-center justify-between transition-colors ${
                  config.bgmEnabled
                    ? "border-[var(--accent-primary)] bg-[var(--bg-subtle)] text-[var(--accent-primary)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Music className="w-4 h-4 shrink-0" />
                  <span>잔잔한 예배당 배경음악</span>
                </span>
                <span>{config.bgmEnabled ? "켜짐" : "꺼짐"}</span>
              </button>
            </div>
          </div>

          {/* Narration Readiness Reminder */}
          {missingAudioCount > 0 && (
            <div className="bg-[var(--notice-bg)] border border-[var(--notice-border)] rounded-2xl p-5">
              <p className="text-sm font-bold text-[var(--notice-text)]">
                아직 내레이션 음성이 없는 장면이 {missingAudioCount}개 있습니다
              </p>
              <p className="text-xs text-[var(--notice-text)]/85 mt-1 leading-relaxed">
                아래 버튼을 누르시면 빠진 장면의 한국어 음성을 자동으로 만들어 영상에 함께 넣어 드립니다.
              </p>
              <button
                type="button"
                onClick={() => void onGenerateAllAudio()}
                disabled={isGeneratingAllAudio || isExporting}
                className="mt-3 w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-sm font-bold hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
              >
                {isGeneratingAllAudio ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>한국어 음성 생성 중...</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4 shrink-0" />
                    <span>빠진 음성 지금 만들기</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Export MP4 Card */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-6">
            <h3 className="font-serif text-lg font-bold text-[var(--text-main)]">영상 파일로 저장</h3>
            <p className="text-sm text-[var(--text-muted)] mt-1.5 leading-relaxed">
              예배당 프로젝터, 유튜브, 카카오톡 단체방에서 바로 재생할 수 있는 고화질 영상(MP4)으로 저장됩니다.
            </p>

            {exportError && (
              <div
                role="alert"
                className="mt-4 p-3.5 rounded-xl bg-[#FDF2F2] border border-[#E5B4B4] text-[#8F1D1D] text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{exportError}</span>
              </div>
            )}

            {isExporting && exportProgress && (
              <div className="mt-4 p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-main)]">
                <div className="flex items-center justify-between text-sm font-semibold text-[var(--text-main)] mb-2">
                  <span>{exportProgress.message}</span>
                  <span className="tabular-nums">{exportProgress.percent}%</span>
                </div>
                <div className="w-full h-2.5 bg-[var(--border-main)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent-primary)] transition-all duration-200"
                    style={{ width: `${exportProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleExportVideo()}
              disabled={isPreparing || isExporting || isGeneratingAllAudio}
              className="mt-5 w-full min-h-[60px] px-6 py-4 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-lg font-bold hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2.5 shadow-xs"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin shrink-0" />
                  <span>영상 만드는 중...</span>
                </>
              ) : (
                <>
                  <Download className="w-5 h-5 shrink-0" />
                  <span>MP4 영상 다운로드</span>
                </>
              )}
            </button>

            {exportedFile && !isExporting && (
              <div className="mt-4 p-4 rounded-xl bg-[#F0F7F3] border border-[#B8DEC8] text-[#185334]">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>영상이 저장되었습니다 ({exportedFile.sizeMb} MB)</span>
                </div>
                <button
                  type="button"
                  onClick={() => triggerDownload(exportedFile.url, exportedFile.filename)}
                  className="mt-2.5 text-sm font-semibold underline underline-offset-4 hover:text-[#0F3923]"
                >
                  다운로드가 안 되었나요? 다시 저장하기 ({exportedFile.filename})
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
