import React from "react";
import {
  ArrowRight,
  Film,
  Image as ImageIcon,
  Info,
  Loader2,
  Monitor,
  Plus,
  Smartphone,
  Volume2,
} from "lucide-react";
import { SPEECH_SPEED_OPTIONS, VOICE_OPTIONS } from "../data/presets";
import { getSceneDuration } from "../services/api";
import type {
  AspectRatio,
  BackgroundStyle,
  BulletinScene,
  ProjectConfig,
  SpeechSpeed,
  VoiceId,
} from "../types";
import { BookendSceneCard } from "./BookendSceneCard";
import { SceneCard } from "./SceneCard";

interface SceneEditorStepProps {
  scenes: BulletinScene[];
  config: ProjectConfig;
  onUpdateConfig: (patch: Partial<ProjectConfig>) => void;
  onApplyBackgroundStyleAll: (style: BackgroundStyle) => void;
  onUpdateScene: (id: string, patch: Partial<BulletinScene>) => void;
  onMoveAnnouncement: (announcementIndex: number, direction: -1 | 1) => void;
  onDeleteScene: (id: string) => void;
  onAddScene: () => void;
  onToggleIntro: () => void;
  onToggleOutro: () => void;
  onResetIntroGreeting: () => void;
  onGenerateSceneAudio: (scene: BulletinScene) => Promise<void>;
  onGenerateAllAudio: (forceRegenerate?: boolean) => Promise<void>;
  isGeneratingAllAudio: boolean;
  onGoToPreview: () => void;
}

export const SceneEditorStep: React.FC<SceneEditorStepProps> = ({
  scenes,
  config,
  onUpdateConfig,
  onApplyBackgroundStyleAll,
  onUpdateScene,
  onMoveAnnouncement,
  onDeleteScene,
  onAddScene,
  onToggleIntro,
  onToggleOutro,
  onResetIntroGreeting,
  onGenerateSceneAudio,
  onGenerateAllAudio,
  isGeneratingAllAudio,
  onGoToPreview,
}) => {
  const introScene = scenes.find((s) => s.role === "intro") ?? null;
  const outroScene = scenes.find((s) => s.role === "outro") ?? null;
  const announcementScenes = scenes.filter((s) => !s.role || s.role === "announcement");

  const voicedScenes = scenes.filter((s) => Boolean(s.narration.trim()));
  const readyAudioCount = voicedScenes.filter((s) => Boolean(s.audioDataUrl)).length;
  const allAudioReady = voicedScenes.length > 0 && readyAudioCount === voicedScenes.length;
  const totalSeconds = scenes.reduce((sum, s) => sum + getSceneDuration(s), 0);
  const anyVeoSelected =
    config.defaultBackgroundStyle === "veo" ||
    scenes.some((s) => s.backgroundStyle === "veo" && s.customMediaType !== "video");

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-sm font-medium text-[var(--text-kicker)] mb-1.5 tabular-nums">
            2단계 · 인트로 · 광고 {announcementScenes.length}개 · 엔딩 · 예상 길이 약{" "}
            {Math.round(totalSeconds)}초
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
            인트로·자막·엔딩을 확인하고 다듬어 주세요
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void onGenerateAllAudio(allAudioReady)}
            disabled={isGeneratingAllAudio || scenes.length === 0}
            className="min-h-[52px] px-5 py-3 rounded-xl border-2 border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)] text-base font-bold hover:bg-[var(--bg-subtle)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            {isGeneratingAllAudio ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                <span>전체 음성 만드는 중...</span>
              </>
            ) : (
              <>
                <Volume2 className="w-5 h-5 shrink-0" />
                <span>
                  {allAudioReady
                    ? "전체 음성 다시 만들기"
                    : `전체 음성 한번에 만들기 (${readyAudioCount}/${voicedScenes.length})`}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onGoToPreview}
            disabled={scenes.length === 0}
            className="min-h-[52px] px-6 py-3 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-base font-bold hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>영상 미리보기 · 저장</span>
            <ArrowRight className="w-5 h-5 shrink-0" />
          </button>
        </div>
      </div>

      {/* Global Project Toolbar */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-5 sm:p-6 mb-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label
              htmlFor="church-name-input"
              className="block text-xs font-bold text-[var(--text-muted)] mb-1.5"
            >
              교회 이름 (상단 표기)
            </label>
            <input
              id="church-name-input"
              type="text"
              value={config.churchName}
              onChange={(e) => onUpdateConfig({ churchName: e.target.value })}
              placeholder="예: 은혜사랑교회"
              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base font-semibold text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="bulletin-date-input"
              className="block text-xs font-bold text-[var(--text-muted)] mb-1.5"
            >
              주보 날짜 · 소제목
            </label>
            <input
              id="bulletin-date-input"
              type="text"
              value={config.bulletinDate}
              onChange={(e) => onUpdateConfig({ bulletinDate: e.target.value })}
              placeholder="예: 12월 20일 주일 소식"
              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-base text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-[var(--text-muted)] mb-1.5">화면 비율</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[var(--bg-subtle)] rounded-xl">
              {(["16:9", "9:16"] as AspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => onUpdateConfig({ aspectRatio: ratio })}
                  className={`min-h-[38px] px-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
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
                  <span>{ratio}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="editor-voice-select"
              className="block text-xs font-bold text-[var(--text-muted)] mb-1.5"
            >
              내레이션 목소리
            </label>
            <select
              id="editor-voice-select"
              value={config.voice}
              onChange={(e) => onUpdateConfig({ voice: e.target.value as VoiceId })}
              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-sm font-semibold text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="editor-speed-select"
              className="block text-xs font-bold text-[var(--text-muted)] mb-1.5"
            >
              말하기 속도
            </label>
            <select
              id="editor-speed-select"
              value={config.speechSpeed}
              onChange={(e) => onUpdateConfig({ speechSpeed: e.target.value as SpeechSpeed })}
              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 text-sm font-semibold text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
            >
              {SPEECH_SPEED_OPTIONS.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Global Background Style Row */}
        <div className="mt-4 pt-4 border-t border-[var(--bg-muted)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-bold text-[var(--text-main)]">전체 배경 스타일:</span>
            <div className="inline-flex p-1 bg-[var(--bg-subtle)] rounded-xl gap-1">
              <button
                type="button"
                onClick={() => onApplyBackgroundStyleAll("illustration")}
                className={`min-h-[38px] px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  config.defaultBackgroundStyle === "illustration"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>따뜻한 교회 일러스트</span>
              </button>
              <button
                type="button"
                onClick={() => onApplyBackgroundStyleAll("veo")}
                className={`min-h-[38px] px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  config.defaultBackgroundStyle === "veo"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <Film className="w-4 h-4 shrink-0" />
                <span>Veo 배경 클립 (자동 슬라이드)</span>
              </button>
            </div>
          </div>

          <p className="text-sm text-[var(--text-muted)]">
            각 장면 카드에서 배경 그림과 내레이션을 개별 수정할 수 있습니다.
          </p>
        </div>

        {anyVeoSelected && (
          <div className="mt-4 p-3.5 rounded-xl bg-[var(--notice-bg)] border border-[var(--notice-border)] text-[var(--notice-text)] text-sm flex items-start gap-2.5">
            <Info className="w-5 h-5 shrink-0 mt-0.5 text-[var(--accent-gold)]" />
            <p className="leading-relaxed">
              현재 Veo 유료 API 키가 연결되어 있지 않아 <strong>고화질 시네마틱 슬라이드 애니메이션 모드</strong>(부드러운 줌·패닝과 따뜻한 빛 모션)로 자동 동작합니다. 보유하신 MP4 영상이 있다면 각 장면의 ‘내 사진·영상 올리기’로 바로 넣으실 수 있습니다.
            </p>
          </div>
        )}
      </div>

      {/* Intro Section */}
      <div className="mb-8">
        <BookendSceneCard
          kind="intro"
          scene={introScene}
          aspectRatio={config.aspectRatio}
          churchName={config.churchName}
          bulletinDate={config.bulletinDate}
          theme={config.theme}
          onToggle={onToggleIntro}
          onUpdate={onUpdateScene}
          onGenerateAudio={onGenerateSceneAudio}
          onResetIntroGreeting={onResetIntroGreeting}
        />
      </div>

      {/* Main Announcement Scene Cards List */}
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-bold text-[var(--text-kicker)]">
          본문 교회 소식 ({announcementScenes.length}개 장면)
        </p>
      </div>
      <div className="space-y-6">
        {announcementScenes.map((scene, index) => (
          <SceneCard
            key={scene.id}
            scene={scene}
            index={index}
            totalCount={announcementScenes.length}
            aspectRatio={config.aspectRatio}
            churchName={config.churchName}
            theme={config.theme}
            onUpdate={onUpdateScene}
            onMove={onMoveAnnouncement}
            onDelete={onDeleteScene}
            onGenerateAudio={onGenerateSceneAudio}
          />
        ))}
      </div>

      {/* Outro Section */}
      <div className="mt-8">
        <BookendSceneCard
          kind="outro"
          scene={outroScene}
          aspectRatio={config.aspectRatio}
          churchName={config.churchName}
          bulletinDate={config.bulletinDate}
          theme={config.theme}
          onToggle={onToggleOutro}
          onUpdate={onUpdateScene}
          onGenerateAudio={onGenerateSceneAudio}
        />
      </div>

      {/* Bottom Action Bar */}
      <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-6 border-t border-[var(--border-main)]">
        <button
          type="button"
          onClick={onAddScene}
          disabled={announcementScenes.length >= 8}
          className="min-h-[52px] px-5 py-3 rounded-xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent-primary)] text-base font-bold hover:border-[var(--accent-primary)] hover:bg-[var(--bg-subtle)]/60 disabled:opacity-40 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-5 h-5 shrink-0" />
          <span>새 광고 장면 추가하기</span>
        </button>

        <button
          type="button"
          onClick={onGoToPreview}
          disabled={scenes.length === 0}
          className="min-h-[56px] px-8 py-3.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-lg font-bold hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2.5 whitespace-nowrap"
        >
          <span>영상 미리보기 및 MP4 만들기</span>
          <ArrowRight className="w-5 h-5 shrink-0" />
        </button>
      </div>
    </section>
  );
};
