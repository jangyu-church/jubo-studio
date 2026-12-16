import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cpu,
  Loader2,
  MonitorDown,
  Palette,
  PlugZap,
  Server,
  Volume2,
} from "lucide-react";
import {
  ANALYSIS_MODEL_OPTIONS,
  BACKGROUND_PRESETS,
  SPEECH_SPEED_OPTIONS,
  THEME_OPTIONS,
  VOICE_OPTIONS,
} from "../data/presets";
import { testAiConnection } from "../services/api";
import type { AnalysisModelId, ProjectConfig, SpeechSpeed, ThemeId, VoiceId } from "../types";
import { PWAInstallButton } from "./PWAInstallButton";

interface SettingsStepProps {
  config: ProjectConfig;
  onUpdateConfig: (patch: Partial<ProjectConfig>) => void;
  onReturnToWork: () => void;
  hasScenes: boolean;
}

export const SettingsStep: React.FC<SettingsStepProps> = ({
  config,
  onUpdateConfig,
  onReturnToWork,
  hasScenes,
}) => {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAiConnection();
      setTestResult({ ok: res.ok, message: res.message });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : "서버 연결 확인 중 오류가 발생했습니다.",
      });
    } finally {
      setTesting(false);
    }
  };

  const sampleBg = BACKGROUND_PRESETS[0].imageUrl;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[var(--text-kicker)] mb-1.5">
            환경 설정 · 테마 · Gemini AI 연결
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
            테마 스타일과 AI 모델을 선택해 주세요
          </h2>
          <p className="mt-2 text-base text-[var(--text-muted)]">
            선택하신 테마는 앱 화면뿐만 아니라 완성되는 주보 영상의 자막 색상과 분위기에도 함께 적용됩니다.
          </p>
        </div>

        <button
          type="button"
          onClick={onReturnToWork}
          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-base font-bold hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          {hasScenes ? "장면 편집으로 돌아가기" : "주보 올리기로 돌아가기"}
        </button>
      </div>

      {/* Section 1: 3 Themes Picker */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-2">
          <Palette className="w-5 h-5 text-[var(--accent-primary)]" />
          <h3 className="font-serif text-xl font-bold text-[var(--text-main)]">
            1. 화면 및 영상 테마 선택 (3종)
          </h3>
        </div>
        <p className="text-sm text-[var(--text-muted)] mb-6">
          교회 분위기와 성도님들의 가독성에 가장 잘 어울리는 색상 테마를 골라보세요. 설정은 브라우저에 자동 저장됩니다.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {THEME_OPTIONS.map((theme) => {
            const isSelected = config.theme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onUpdateConfig({ theme: theme.id as ThemeId })}
                aria-pressed={isSelected}
                className={`text-left rounded-2xl border-2 overflow-hidden transition-all flex flex-col ${
                  isSelected
                    ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/20"
                    : "border-[var(--border-main)] hover:border-[var(--border-strong)]"
                }`}
                style={{ backgroundColor: theme.swatches[1] }}
              >
                {/* Mini Video Subtitle Preview */}
                <div
                  className="relative aspect-video w-full overflow-hidden"
                  style={{ backgroundColor: theme.videoBackdropHex }}
                >
                  <img
                    src={sampleBg}
                    alt={`${theme.name} 영상 미리보기`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-80"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(to top, rgba(${theme.videoScrimRgb}, 0.94) 0%, rgba(${theme.videoScrimRgb}, 0.45) 55%, rgba(${theme.videoScrimRgb}, 0.12) 100%)`,
                    }}
                  />
                  <div className="absolute bottom-3 left-3.5 right-3.5">
                    <p
                      className="text-[11px] font-semibold"
                      style={{ color: theme.videoKickerHex }}
                    >
                      01 · 주일예배 안내
                    </p>
                    <p
                      className="font-serif text-sm font-bold mt-0.5"
                      style={{ color: theme.videoTitleHex }}
                    >
                      성탄 감사예배 안내
                    </p>
                    <div
                      className="w-8 h-0.5 my-1"
                      style={{ backgroundColor: theme.videoKickerHex }}
                    />
                    <p
                      className="text-[11px] truncate"
                      style={{ color: theme.videoDetailHex }}
                    >
                      주일 오전 11시 · 본당 2층
                    </p>
                  </div>
                </div>

                {/* Theme Info & Swatches */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-serif text-lg font-bold"
                        style={{ color: theme.swatches[2] }}
                      >
                        {theme.name}
                      </span>
                      {isSelected && (
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: theme.swatches[2],
                            color: theme.swatches[0],
                          }}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4E5D73]">
                      {theme.subtitle}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    {theme.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="w-6 h-6 rounded-full border border-black/10"
                        style={{ backgroundColor: hex }}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 2: Gemini AI Model & Server Connection */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <Cpu className="w-5 h-5 text-[var(--accent-primary)]" />
            <h3 className="font-serif text-xl font-bold text-[var(--text-main)]">
              2. Gemini AI 모델 및 음성 기본값
            </h3>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            주보 분석에 사용할 Gemini 모델과 기본 한국어 내레이션 설정을 조정할 수 있습니다.
          </p>
        </div>

        {/* Analysis Model Cards */}
        <div>
          <p className="text-sm font-bold text-[var(--text-main)] mb-2.5">주보 분석 모델</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ANALYSIS_MODEL_OPTIONS.map((opt) => {
              const active = config.analysisModel === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateConfig({ analysisModel: opt.id as AnalysisModelId })}
                  className={`p-4 rounded-xl border-2 text-left transition-colors ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--bg-subtle)]"
                      : "border-[var(--border-main)] bg-[var(--bg-canvas)]/50 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-[var(--text-main)]">{opt.label}</span>
                    {active && <CheckCircle2 className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />}
                  </div>
                  <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Default Voice & Speed */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label
              htmlFor="settings-voice-select"
              className="text-sm font-bold text-[var(--text-main)] flex items-center gap-1.5 mb-2"
            >
              <Volume2 className="w-4 h-4 text-[var(--accent-primary)]" />
              기본 내레이션 목소리
            </label>
            <select
              id="settings-voice-select"
              value={config.voice}
              onChange={(e) => onUpdateConfig({ voice: e.target.value as VoiceId })}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-base font-medium text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.description}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-speed-select"
              className="block text-sm font-bold text-[var(--text-main)] mb-2"
            >
              기본 말하기 속도
            </label>
            <select
              id="settings-speed-select"
              value={config.speechSpeed}
              onChange={(e) => onUpdateConfig({ speechSpeed: e.target.value as SpeechSpeed })}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-base font-medium text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
            >
              {SPEECH_SPEED_OPTIONS.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Server Connection Check & GitHub Deployment Guide */}
        <div className="pt-5 border-t border-[var(--border-main)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Server className="w-5 h-5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
              <div>
                <p className="text-base font-bold text-[var(--text-main)]">
                  서버 Gemini AI 연결 확인
                </p>
                <p className="text-sm text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  API 키는 브라우저에 노출되지 않고 서버 환경 변수(<code className="font-mono text-xs">GEMINI_API_KEY</code>)로 안전하게 연결됩니다.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testing}
              className="min-h-[48px] px-5 py-2.5 rounded-xl border-2 border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)] text-sm sm:text-base font-bold hover:bg-[var(--bg-subtle)] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {testing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>연결 확인 중...</span>
                </>
              ) : (
                <>
                  <PlugZap className="w-4 h-4 shrink-0" />
                  <span>Gemini 연결 테스트</span>
                </>
              )}
            </button>
          </div>

          {testResult && (
            <div
              role="status"
              className={`p-4 rounded-xl border flex items-start gap-2.5 text-sm font-medium ${
                testResult.ok
                  ? "bg-[#F0F7F3] border-[#B8DEC8] text-[#185334]"
                  : "bg-[#FDF2F2] border-[#E5B4B4] text-[#8F1D1D]"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="p-4 rounded-xl bg-[var(--notice-bg)] border border-[var(--notice-border)] text-[var(--notice-text)] text-sm leading-relaxed">
            <strong>GitHub 배포 시 안내:</strong> 이 프로젝트를 GitHub에 올린 뒤 Cloud Run, Railway, Render 등 호스팅 서비스의 환경 변수(Environment Variables)에{" "}
            <code className="font-mono font-semibold">GEMINI_API_KEY</code>와{" "}
            <code className="font-mono font-semibold">NODE_ENV=production</code>을 등록하시면 별도 키 입력 없이 바로 안전하게 작동합니다.
          </div>
        </div>
      </div>

      {/* Section 3: Add to Desktop / Home Screen (PWA) */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <img
              src="/pwa-192x192.png"
              alt="주보스튜디오 앱 아이콘"
              className="w-14 h-14 rounded-2xl border border-[var(--border-main)] shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <MonitorDown className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
                <h3 className="font-serif text-xl font-bold text-[var(--text-main)]">
                  3. 바탕화면 · 홈 화면에 앱으로 추가
                </h3>
              </div>
              <p className="mt-1.5 text-sm text-[var(--text-muted)] leading-relaxed">
                교회 사무실 컴퓨터 바탕화면이나 스마트폰 홈 화면에 주보스튜디오 아이콘을 만들어 두면, 매주 브라우저에서 주소를 찾지 않고 바로 실행하실 수 있습니다.
              </p>
            </div>
          </div>

          <PWAInstallButton variant="card" />
        </div>
      </div>
    </section>
  );
};
