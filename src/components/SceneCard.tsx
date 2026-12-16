import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Square,
  Trash2,
  Upload,
  Volume2,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { BACKGROUND_PRESETS, MOTION_OPTIONS, PRESET_MAP, THEME_MAP } from "../data/presets";
import { getSceneDuration } from "../services/api";
import type {
  AspectRatio,
  BulletinScene,
  MotionStyle,
  SceneCategory,
  ThemeId,
} from "../types";

interface SceneCardProps {
  scene: BulletinScene;
  index: number;
  totalCount: number;
  aspectRatio: AspectRatio;
  churchName: string;
  theme: ThemeId;
  onUpdate: (id: string, patch: Partial<BulletinScene>) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: (id: string) => void;
  onGenerateAudio: (scene: BulletinScene) => Promise<void>;
}

export const SceneCard: React.FC<SceneCardProps> = ({
  scene,
  index,
  totalCount,
  aspectRatio,
  churchName,
  theme,
  onUpdate,
  onMove,
  onDelete,
  onGenerateAudio,
}) => {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  const preset = PRESET_MAP[scene.backgroundPresetId] ?? PRESET_MAP.worship;
  const activeTheme = THEME_MAP[theme] ?? THEME_MAP.classic;
  const durationSec = getSceneDuration(scene);

  const togglePlayAudio = () => {
    if (!scene.audioDataUrl) return;

    if (isPlayingAudio && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlayingAudio(false);
      return;
    }

    const audio = new Audio(scene.audioDataUrl);
    audioRef.current = audio;
    audio.onended = () => setIsPlayingAudio(false);
    audio.onerror = () => setIsPlayingAudio(false);
    setIsPlayingAudio(true);
    void audio.play().catch(() => setIsPlayingAudio(false));
  };

  const handleUploadCustomMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) return;

    const objectUrl = URL.createObjectURL(file);
    setImgFailed(false);
    onUpdate(scene.id, {
      customMediaUrl: objectUrl,
      customMediaType: isVideo ? "video" : "image",
      backgroundStyle: isVideo ? "veo" : scene.backgroundStyle,
    });
    e.target.value = "";
  };

  const handleNarrationChange = (value: string) => {
    onUpdate(scene.id, {
      narration: value,
      audioDataUrl: undefined,
      audioDuration: undefined,
      audioError: undefined,
    });
  };

  const isPortrait = aspectRatio === "9:16";

  return (
    <article className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-6 sm:p-8">
      {/* Card Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-[var(--bg-muted)]">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="font-serif text-xl sm:text-2xl font-bold text-[var(--text-main)] tabular-nums">
            {String(index + 1).padStart(2, "0")}. {scene.categoryLabel || "교회 소식"}
          </h3>
          <span className="text-sm text-[var(--text-muted)] tabular-nums">
            약 {durationSec.toFixed(1)}초 ·{" "}
            {scene.audioDataUrl ? "한국어 음성 준비됨" : "음성 생성 전"}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onMove(index, -1)}
            disabled={index === 0}
            aria-label="장면 위로 이동"
            className="min-h-[42px] min-w-[42px] px-2.5 rounded-lg border border-[var(--border-main)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onMove(index, 1)}
            disabled={index === totalCount - 1}
            aria-label="장면 아래로 이동"
            className="min-h-[42px] min-w-[42px] px-2.5 rounded-lg border border-[var(--border-main)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(scene.id)}
            disabled={totalCount <= 1}
            aria-label="이 장면 삭제"
            className="min-h-[42px] px-3 rounded-lg border border-[var(--border-main)] text-[#8F1D1D] hover:bg-[#FDF2F2] disabled:opacity-35 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 text-sm font-medium whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span>삭제</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left 5 Cols: Live Visual Preview & Background Controls */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Live Subtitle Overlay Preview */}
          <div
            className="rounded-xl p-3 flex items-center justify-center"
            style={{ backgroundColor: activeTheme.videoBackdropHex }}
          >
            <div
              className={`relative w-full overflow-hidden rounded-lg ${
                isPortrait ? "aspect-[9/16] max-w-[230px]" : "aspect-video"
              }`}
              style={{ backgroundColor: activeTheme.videoBackdropHex }}
            >
              {scene.customMediaUrl && scene.customMediaType === "video" ? (
                <video
                  src={scene.customMediaUrl}
                  muted
                  loop
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : !imgFailed ? (
                <img
                  src={scene.customMediaUrl || preset.imageUrl}
                  alt={scene.title || preset.label}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full"
                  style={{ background: preset.fallbackGradient }}
                />
              )}

              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(to top, rgba(${activeTheme.videoScrimRgb}, 0.94) 0%, rgba(${activeTheme.videoScrimRgb}, 0.4) 55%, rgba(${activeTheme.videoScrimRgb}, 0.2) 100%)`,
                }}
              />

              <div
                className="absolute top-2.5 left-3 right-3 text-[11px] font-serif truncate"
                style={{ color: activeTheme.videoTitleHex }}
              >
                {churchName || "우리 교회"}
              </div>

              <div
                className={`absolute bottom-3 left-3.5 right-3.5 ${
                  isPortrait ? "text-center" : "text-left"
                }`}
              >
                <p
                  className="text-[11px] font-semibold"
                  style={{ color: activeTheme.videoKickerHex }}
                >
                  {String(index + 1).padStart(2, "0")} · {scene.categoryLabel || "교회 소식"}
                </p>
                <p
                  className="font-serif text-sm sm:text-base font-bold leading-snug mt-0.5 line-clamp-2"
                  style={{ color: activeTheme.videoTitleHex }}
                >
                  {scene.title || "제목을 입력해 주세요"}
                </p>
                <p className="text-[11px] sm:text-xs text-white/95 mt-1 leading-snug whitespace-pre-line line-clamp-5">
                  {scene.subtitle || "화면에 표시될 자막 문구"}
                </p>
                {scene.details && (
                  <p
                    className="text-[11px] mt-1 truncate"
                    style={{ color: activeTheme.videoDetailHex }}
                  >
                    {scene.details}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Background Style Selector */}
          <div>
            <p className="text-sm font-bold text-[var(--text-main)] mb-2">배경 스타일</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdate(scene.id, { backgroundStyle: "illustration" })}
                className={`min-h-[44px] px-3 py-2 rounded-lg border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  scene.backgroundStyle === "illustration"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>교회 일러스트</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdate(scene.id, { backgroundStyle: "veo" })}
                className={`min-h-[44px] px-3 py-2 rounded-lg border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  scene.backgroundStyle === "veo"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <Film className="w-4 h-4 shrink-0" />
                <span>Veo 클립 모션</span>
              </button>
            </div>
            {scene.backgroundStyle === "veo" && scene.customMediaType !== "video" && (
              <p className="mt-2 text-xs text-[var(--text-kicker)] leading-relaxed">
                Veo API 키가 없어 고화질 시네마틱 슬라이드 애니메이션(부드러운 카메라 이동·빛 효과)으로 자동 동작합니다.
              </p>
            )}
          </div>

          {/* Curated Warm Church Illustrations Picker */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-sm font-bold text-[var(--text-main)]">배경 그림 선택</p>
              <input
                ref={mediaInputRef}
                type="file"
                accept="image/*,video/mp4,video/webm"
                className="hidden"
                onChange={handleUploadCustomMedia}
              />
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline underline-offset-4 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                내 사진·영상 올리기
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {BACKGROUND_PRESETS.map((item) => {
                const isSelected = !scene.customMediaUrl && scene.backgroundPresetId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => {
                      setImgFailed(false);
                      onUpdate(scene.id, {
                        backgroundPresetId: item.id as SceneCategory,
                        customMediaUrl: undefined,
                        customMediaType: undefined,
                      });
                    }}
                    className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${
                      isSelected
                        ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/25"
                        : "border-transparent hover:border-[var(--accent-gold)]"
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
            {scene.customMediaUrl && (
              <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>직접 올린 {scene.customMediaType === "video" ? "영상 클립" : "사진"} 사용 중</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate(scene.id, {
                      customMediaUrl: undefined,
                      customMediaType: undefined,
                    })
                  }
                  className="font-semibold text-[var(--accent-primary)] underline"
                >
                  기본 일러스트로 되돌리기
                </button>
              </div>
            )}
          </div>

          {/* Motion Selector */}
          <div>
            <label
              htmlFor={`motion-${scene.id}`}
              className="block text-sm font-bold text-[var(--text-main)] mb-1.5"
            >
              화면 움직임 효과
            </label>
            <select
              id={`motion-${scene.id}`}
              value={scene.motion}
              onChange={(e) => onUpdate(scene.id, { motion: e.target.value as MotionStyle })}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-sm font-medium text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
            >
              {MOTION_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Right 7 Cols: Title, Subtitles, Narration & Audio Controls */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`title-${scene.id}`}
                className="block text-sm font-bold text-[var(--text-main)] mb-1.5"
              >
                장면 제목 (크게 표시)
              </label>
              <input
                id={`title-${scene.id}`}
                type="text"
                value={scene.title}
                onChange={(e) => onUpdate(scene.id, { title: e.target.value })}
                placeholder="예: 성탄 감사예배 안내"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base font-semibold text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`details-${scene.id}`}
                className="block text-sm font-bold text-[var(--text-main)] mb-1.5"
              >
                일시 · 장소 안내 (선택)
              </label>
              <input
                id={`details-${scene.id}`}
                type="text"
                value={scene.details}
                onChange={(e) => onUpdate(scene.id, { details: e.target.value })}
                placeholder="예: 12월 25일(금) 오전 11시 · 본당"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label
                htmlFor={`subtitle-${scene.id}`}
                className="text-sm font-bold text-[var(--text-main)]"
              >
                화면 한글 자막 (최대 5줄 지원)
              </label>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {scene.subtitle.length}자
              </span>
            </div>
            <textarea
              id={`subtitle-${scene.id}`}
              rows={3}
              value={scene.subtitle}
              onChange={(e) => onUpdate(scene.id, { subtitle: e.target.value })}
              placeholder="화면에 깔끔하게 보여줄 핵심 안내 문구와 명단을 입력하세요"
              className="w-full px-4 py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base text-[var(--text-main)] leading-relaxed focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] resize-y"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label
                htmlFor={`narration-${scene.id}`}
                className="text-sm font-bold text-[var(--text-main)]"
              >
                한국어 내레이션 대본 (AI가 읽어줄 글)
              </label>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {scene.narration.length}자
              </span>
            </div>
            <textarea
              id={`narration-${scene.id}`}
              rows={3}
              value={scene.narration}
              onChange={(e) => handleNarrationChange(e.target.value)}
              placeholder="따뜻하고 정중한 어조로 읽어줄 안내 문장을 입력하세요"
              className="w-full px-4 py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base text-[var(--text-main)] leading-relaxed focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] resize-y"
            />

            {/* Per-scene TTS Controls */}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void onGenerateAudio(scene)}
                disabled={scene.audioGenerating || !scene.narration.trim()}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-sm sm:text-base font-semibold hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                {scene.audioGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>음성 만드는 중...</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4 shrink-0" />
                    <span>{scene.audioDataUrl ? "음성 다시 만들기" : "이 장면 음성 만들기"}</span>
                  </>
                )}
              </button>

              {scene.audioDataUrl && (
                <button
                  type="button"
                  onClick={togglePlayAudio}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)] text-sm sm:text-base font-semibold hover:bg-[var(--bg-subtle)] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  {isPlayingAudio ? (
                    <>
                      <Square className="w-4 h-4 fill-current shrink-0" />
                      <span>멈추기</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current shrink-0" />
                      <span>음성 들어보기 ({scene.audioDuration?.toFixed(1) ?? "6.0"}초)</span>
                    </>
                  )}
                </button>
              )}

              {scene.audioDataUrl && !scene.audioGenerating && (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1F6A43]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  음성 준비 완료
                </span>
              )}
            </div>

            {scene.audioError && (
              <div
                role="alert"
                className="mt-3 p-3 rounded-lg bg-[#FDF2F2] border border-[#E5B4B4] text-[#8F1D1D] text-sm flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{scene.audioError}</span>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[var(--bg-muted)]">
            <label
              htmlFor={`prompt-${scene.id}`}
              className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5 mb-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
              추천 배경 분위기 메모
            </label>
            <input
              id={`prompt-${scene.id}`}
              type="text"
              value={scene.visualPrompt}
              onChange={(e) => onUpdate(scene.id, { visualPrompt: e.target.value })}
              className="w-full min-h-[40px] px-3.5 py-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-canvas)]/40 text-sm text-[var(--text-muted)] focus:bg-[var(--bg-surface)] focus:text-[var(--text-main)] focus:border-[var(--accent-primary)]"
            />
          </div>
        </div>
      </div>
    </article>
  );
};
