import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import { BACKGROUND_PRESETS, MOTION_OPTIONS, PRESET_MAP, THEME_MAP } from "../data/presets";
import { getSceneDuration, getSceneLeadSilence, getSceneTailSilence } from "../services/api";
import type {
  AspectRatio,
  BulletinScene,
  MotionStyle,
  SceneCategory,
  ThemeId,
} from "../types";

interface BookendSceneCardProps {
  kind: "intro" | "outro";
  scene: BulletinScene | null;
  aspectRatio: AspectRatio;
  churchName: string;
  bulletinDate: string;
  theme: ThemeId;
  onToggle: () => void;
  onUpdate: (id: string, patch: Partial<BulletinScene>) => void;
  onGenerateAudio: (scene: BulletinScene) => Promise<void>;
  onResetIntroGreeting?: () => void;
}

const INTRO_SILENCE_OPTIONS = [
  { value: 0, label: "없음 (0초)" },
  { value: 1, label: "1초" },
  { value: 1.5, label: "1.5초 (추천)" },
  { value: 2, label: "2초" },
  { value: 3, label: "3초" },
];

const OUTRO_TAIL_OPTIONS = [
  { value: 1, label: "1초" },
  { value: 1.5, label: "1.5초 (추천)" },
  { value: 2.5, label: "2.5초" },
];

export const BookendSceneCard: React.FC<BookendSceneCardProps> = ({
  kind,
  scene,
  aspectRatio,
  churchName,
  bulletinDate,
  theme,
  onToggle,
  onUpdate,
  onGenerateAudio,
  onResetIntroGreeting,
}) => {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  const isIntro = kind === "intro";
  const activeTheme = THEME_MAP[theme] ?? THEME_MAP.classic;

  if (!scene) {
    return (
      <div className="bg-[var(--bg-surface)] border-2 border-dashed border-[var(--border-strong)] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[var(--text-kicker)] mb-1">
            {isIntro ? "시작 화면 · 선택" : "마무리 화면 · 선택"}
          </p>
          <h3 className="font-serif text-lg sm:text-xl font-bold text-[var(--text-main)]">
            {isIntro ? "인트로(시작 인사)가 꺼져 있습니다" : "엔딩(마무리 인사)이 꺼져 있습니다"}
          </h3>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {isIntro
              ? "영상 시작 후 1~2초 묵음 뒤에 날짜와 환영 인사 멘트가 나오도록 인트로를 추가할 수 있습니다."
              : "모든 광고가 끝난 뒤 축복 인사와 교회 이름을 띄워 깔끔하게 마무리할 수 있습니다."}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-sm sm:text-base font-bold hover:bg-[var(--accent-primary-hover)] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{isIntro ? "인트로 추가하기" : "엔딩 추가하기"}</span>
        </button>
      </div>
    );
  }

  const preset = PRESET_MAP[scene.backgroundPresetId] ?? PRESET_MAP.worship;
  const durationSec = getSceneDuration(scene);
  const currentLeadSilence = getSceneLeadSilence(scene);
  const currentTailSilence = getSceneTailSilence(scene);
  const isPortrait = aspectRatio === "9:16";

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

  return (
    <article className="bg-[var(--bg-surface)] border-2 border-[var(--accent-primary)]/35 rounded-2xl p-6 sm:p-8 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-[var(--bg-muted)]">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-xs font-bold tracking-wide px-2.5 py-1 rounded-md bg-[var(--accent-primary)] text-[var(--accent-on-primary)]">
            {isIntro ? "인트로 · 시작" : "엔딩 · 마무리"}
          </span>
          <h3 className="font-serif text-xl sm:text-2xl font-bold text-[var(--text-main)]">
            {isIntro ? "인트로 제작 (시작 묵음 · 환영 인사)" : "엔딩 제작 (마무리 축복 인사)"}
          </h3>
          <span className="text-sm text-[var(--text-muted)] tabular-nums">
            약 {durationSec.toFixed(1)}초 ·{" "}
            {!scene.narration.trim()
              ? "무음 화면"
              : scene.audioDataUrl
                ? "한국어 음성 준비됨"
                : "음성 생성 전"}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggle}
          className="min-h-[40px] px-3.5 rounded-lg border border-[var(--border-strong)] text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
        >
          {isIntro ? "인트로 사용 안 함" : "엔딩 사용 안 함"}
        </button>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left 5 Cols: Centered Broadcast Title Card Preview + Media */}
        <div className="lg:col-span-5 flex flex-col gap-5">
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
                  background: `radial-gradient(circle at center, rgba(${activeTheme.videoScrimRgb}, 0.62) 0%, rgba(${activeTheme.videoScrimRgb}, 0.88) 100%)`,
                }}
              />

              {/* Subtle inner frame */}
              <div className="absolute inset-3 border border-white/15 pointer-events-none" />

              {/* Centered Intro / Outro Typography Preview */}
              <div className="absolute inset-0 p-5 flex flex-col items-center justify-center text-center">
                <p
                  className="text-[10px] sm:text-[11px] font-semibold"
                  style={{ color: activeTheme.videoKickerHex }}
                >
                  {isIntro
                    ? scene.details || bulletinDate || "주일예배 안내"
                    : scene.categoryLabel || "주일 교회 소식 마침"}
                </p>
                <p
                  className="font-serif text-base sm:text-lg font-bold leading-snug mt-1 line-clamp-2"
                  style={{ color: activeTheme.videoTitleHex }}
                >
                  {scene.title ||
                    (isIntro ? `${churchName || "우리 교회"} 주일 소식` : "은혜로운 한 주 되세요")}
                </p>
                <div
                  className="w-8 h-0.5 my-2"
                  style={{ backgroundColor: activeTheme.videoKickerHex }}
                />
                <p className="text-[11px] text-white/95 leading-snug whitespace-pre-line line-clamp-3">
                  {scene.subtitle}
                </p>
                {!isIntro && (scene.details || churchName) && (
                  <p
                    className="font-serif text-[11px] font-semibold mt-2"
                    style={{ color: activeTheme.videoDetailHex }}
                  >
                    {scene.details || churchName}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Silence / Timing Selector */}
          <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-main)]">
            <p className="text-sm font-bold text-[var(--text-main)] flex items-center gap-1.5 mb-2">
              <Clock className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              {isIntro ? "시작 전 묵음 시간 (멘트 시작 전 대기)" : "엔딩 마무리 여운 시간"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(isIntro ? INTRO_SILENCE_OPTIONS : OUTRO_TAIL_OPTIONS).map((opt) => {
                const active = isIntro
                  ? Math.abs(currentLeadSilence - opt.value) < 0.05
                  : Math.abs(currentTailSilence - opt.value) < 0.05;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onUpdate(
                        scene.id,
                        isIntro ? { leadSilenceSec: opt.value } : { tailSilenceSec: opt.value }
                      )
                    }
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                      active
                        ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                        : "bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-main)] hover:border-[var(--accent-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)] leading-relaxed">
              {isIntro
                ? "영상을 틀었을 때 바로 목소리가 나오지 않고, 선택한 시간만큼 묵음으로 화면이 열린 뒤 인사가 시작됩니다."
                : "마무리 인사가 끝난 뒤 화면이 천천히 어두워지기 전까지 머무는 시간입니다."}
            </p>
          </div>

          {/* Background Style & Illustration Picker */}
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
                교회 사진·영상 올리기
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
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdate(scene.id, { backgroundStyle: "illustration" })}
                className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  scene.backgroundStyle === "illustration"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                <span>교회 일러스트</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdate(scene.id, { backgroundStyle: "veo" })}
                className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  scene.backgroundStyle === "veo"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                }`}
              >
                <Film className="w-3.5 h-3.5 shrink-0" />
                <span>Veo 클립 모션</span>
              </button>
            </div>
            <div className="mt-2.5">
              <select
                aria-label={`${isIntro ? "인트로" : "엔딩"} 화면 움직임 효과`}
                value={scene.motion}
                onChange={(e) => onUpdate(scene.id, { motion: e.target.value as MotionStyle })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-xs sm:text-sm font-medium text-[var(--text-main)]"
              >
                {MOTION_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Right 7 Cols: Editable Titles, Greeting/Blessing Subtitles & Voice Script */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${kind}-title`}
                className="block text-sm font-bold text-[var(--text-main)] mb-1.5"
              >
                {isIntro ? "인트로 큰 제목" : "엔딩 큰 제목"}
              </label>
              <input
                id={`${kind}-title`}
                type="text"
                value={scene.title}
                onChange={(e) => onUpdate(scene.id, { title: e.target.value })}
                placeholder={isIntro ? "예: 우리 교회 주일 소식" : "예: 은혜로운 한 주 되세요"}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base font-semibold text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${kind}-details`}
                className="block text-sm font-bold text-[var(--text-main)] mb-1.5"
              >
                {isIntro ? "상단 날짜 표기" : "하단 교회 이름 · 표어"}
              </label>
              <input
                id={`${kind}-details`}
                type="text"
                value={scene.details}
                onChange={(e) => onUpdate(scene.id, { details: e.target.value })}
                placeholder={isIntro ? "예: 2026년 12월 20일 주일예배" : "예: 은혜사랑교회"}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label
                htmlFor={`${kind}-subtitle`}
                className="text-sm font-bold text-[var(--text-main)]"
              >
                {isIntro ? "인트로 화면 자막" : "엔딩 화면 축복 문구"}
              </label>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {scene.subtitle.length}자
              </span>
            </div>
            <textarea
              id={`${kind}-subtitle`}
              rows={2}
              value={scene.subtitle}
              onChange={(e) => onUpdate(scene.id, { subtitle: e.target.value })}
              placeholder={
                isIntro
                  ? "함께 예배의 자리로 나오신 여러분을 축복합니다."
                  : "한 주간도 주님의 은혜와 평안이 함께하시기를 축복합니다."
              }
              className="w-full px-4 py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base text-[var(--text-main)] leading-relaxed focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] resize-y"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor={`${kind}-narration`}
                className="text-sm font-bold text-[var(--text-main)] flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
                {isIntro
                  ? "인트로 멘트 (묵음 후 AI가 읽어줄 시작 인사)"
                  : "엔딩 멘트 (AI가 읽어줄 마무리 인사 · 비우면 무음)"}
              </label>

              {isIntro && onResetIntroGreeting && (
                <button
                  type="button"
                  onClick={onResetIntroGreeting}
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline underline-offset-4 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  기본 날짜 멘트로 맞추기
                </button>
              )}
            </div>
            <textarea
              id={`${kind}-narration`}
              rows={3}
              value={scene.narration}
              onChange={(e) => handleNarrationChange(e.target.value)}
              placeholder={
                isIntro
                  ? "2026년 12월 20일, 함께 예배의 자리로 나오신 여러분을 축복합니다. 이번 주 교회 소식을 안내해 드리겠습니다."
                  : "이상으로 이번 주 교회 소식을 마치겠습니다. 은혜로운 한 주 되세요. (비워두면 음성 없이 화면만 나옵니다)"
              }
              className="w-full px-4 py-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base text-[var(--text-main)] leading-relaxed focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] resize-y"
            />

            {/* Voice Generation Controls */}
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
                    <span>
                      {scene.audioDataUrl
                        ? isIntro
                          ? "인트로 음성 다시 만들기"
                          : "엔딩 음성 다시 만들기"
                        : isIntro
                          ? "인트로 음성 만들기"
                          : "엔딩 음성 만들기"}
                    </span>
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
                      <span>들어보기 ({scene.audioDuration?.toFixed(1) ?? "5.0"}초)</span>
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
        </div>
      </div>
    </article>
  );
};
