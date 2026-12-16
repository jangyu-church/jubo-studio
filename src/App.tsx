import { useCallback, useEffect, useState } from "react";
import { SPEECH_SPEED_OPTIONS, VOICE_OPTIONS } from "./data/presets";
import { analyzeBulletin, generateSceneTts } from "./services/api";
import type {
  AnalysisModelId,
  BackgroundStyle,
  BulletinScene,
  ProjectConfig,
  SceneCategory,
  SpeechSpeed,
  ThemeId,
  VoiceId,
} from "./types";
import { UploadStep } from "./components/UploadStep";
import { SceneEditorStep } from "./components/SceneEditorStep";
import { PreviewExportStep } from "./components/PreviewExportStep";
import { SettingsStep } from "./components/SettingsStep";
import { OfflineIndicator, PWAInstallButton } from "./components/PWAInstallButton";

type WorkflowStep = "upload" | "edit" | "preview" | "settings";

const STORAGE_KEY = "jubo_studio_prefs_v1";

const INITIAL_CONFIG: ProjectConfig = {
  churchName: "우리 교회",
  bulletinDate: "주일 교회 소식",
  aspectRatio: "16:9",
  voice: "Kore",
  speechSpeed: "normal",
  theme: "classic",
  analysisModel: "gemini-3.5-flash-lite",
  defaultBackgroundStyle: "illustration",
  subtitleSize: "normal",
  bgmEnabled: true,
};

function loadSavedConfig(): ProjectConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_CONFIG;
    const parsed = JSON.parse(raw) as Partial<{
      theme: ThemeId;
      analysisModel: AnalysisModelId;
      voice: VoiceId;
      speechSpeed: SpeechSpeed;
    }>;
    const validThemes: ThemeId[] = ["classic", "olive", "candlelight"];
    const validModels: AnalysisModelId[] = ["gemini-3.5-flash-lite", "gemini-4-hydrogen"];
    const validVoices: VoiceId[] = ["Kore", "Charon", "Zephyr", "Puck"];
    const validSpeeds: SpeechSpeed[] = ["calm", "normal", "brisk"];
    return {
      ...INITIAL_CONFIG,
      theme: parsed.theme && validThemes.includes(parsed.theme) ? parsed.theme : INITIAL_CONFIG.theme,
      analysisModel:
        parsed.analysisModel && validModels.includes(parsed.analysisModel)
          ? parsed.analysisModel
          : INITIAL_CONFIG.analysisModel,
      voice: parsed.voice && validVoices.includes(parsed.voice) ? parsed.voice : INITIAL_CONFIG.voice,
      speechSpeed:
        parsed.speechSpeed && validSpeeds.includes(parsed.speechSpeed)
          ? parsed.speechSpeed
          : INITIAL_CONFIG.speechSpeed,
    };
  } catch {
    return INITIAL_CONFIG;
  }
}

function formatIntroDatePhrase(bulletinDate: string): string {
  const fullMatch = bulletinDate.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (fullMatch) {
    return `${fullMatch[1]}년 ${Number(fullMatch[2])}월 ${Number(fullMatch[3])}일`;
  }
  const mdMatch = bulletinDate.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  const now = new Date();
  if (mdMatch) {
    return `${now.getFullYear()}년 ${Number(mdMatch[1])}월 ${Number(mdMatch[2])}일`;
  }
  // Default to upcoming Sunday (or today if Sunday)
  const daysUntilSunday = (7 - now.getDay()) % 7;
  const sunday = new Date(now);
  sunday.setDate(now.getDate() + daysUntilSunday);
  return `${sunday.getFullYear()}년 ${sunday.getMonth() + 1}월 ${sunday.getDate()}일`;
}

function createIntroScene(
  churchName: string,
  bulletinDate: string,
  backgroundStyle: BackgroundStyle
): BulletinScene {
  const safeChurch = churchName.trim() || "우리 교회";
  const datePhrase = formatIntroDatePhrase(bulletinDate);
  return {
    id: "scene-intro",
    role: "intro",
    category: "worship",
    categoryLabel: "인트로 · 환영 인사",
    title: `${safeChurch} 주일 소식`,
    details: `${datePhrase} 주일예배`,
    subtitle: "함께 예배의 자리로 나오신 여러분을 축복합니다.\n이번 주 교회 소식을 안내해 드리겠습니다.",
    narration: `${datePhrase}, 함께 예배의 자리로 나오신 여러분을 축복합니다. 이번 주 교회 소식을 안내해 드리겠습니다.`,
    visualPrompt: "따뜻한 주일 아침 예배당 햇살 인트로 화면",
    motion: "zoom-in",
    backgroundStyle,
    backgroundPresetId: "worship",
    leadSilenceSec: 1.5,
    tailSilenceSec: 0.8,
  };
}

function createOutroScene(
  churchName: string,
  backgroundStyle: BackgroundStyle
): BulletinScene {
  const safeChurch = churchName.trim() || "우리 교회";
  return {
    id: "scene-outro",
    role: "outro",
    category: "mission",
    categoryLabel: "주일 교회 소식 마침",
    title: "은혜로운 한 주 되세요",
    details: safeChurch,
    subtitle: "한 주간도 주님의 평안과 은혜가\n가정과 일터 위에 가득하시기를 축복합니다.",
    narration:
      "이상으로 이번 주 교회 소식을 마치겠습니다. 한 주간도 주님의 은혜와 평안이 가득하시기를 축복합니다. 감사합니다.",
    visualPrompt: "따뜻한 저녁 노을과 평안한 교회 엔딩 화면",
    motion: "zoom-out",
    backgroundStyle,
    backgroundPresetId: "mission",
    leadSilenceSec: 0.4,
    tailSilenceSec: 1.5,
  };
}

export default function App() {
  const [step, setStep] = useState<WorkflowStep>("upload");
  const [config, setConfig] = useState<ProjectConfig>(loadSavedConfig);
  const [scenes, setScenes] = useState<BulletinScene[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isGeneratingAllAudio, setIsGeneratingAllAudio] = useState(false);

  const hasScenes = scenes.length > 0;

  // Apply chosen theme to <html>, update PWA theme-color, and persist preferences
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", config.theme);
    const themeColorMap: Record<ThemeId, string> = {
      classic: "#1A2E4C",
      olive: "#2F4536",
      candlelight: "#4D2E22",
    };
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", themeColorMap[config.theme] ?? "#1A2E4C");
    }
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          theme: config.theme,
          analysisModel: config.analysisModel,
          voice: config.voice,
          speechSpeed: config.speechSpeed,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [config.theme, config.analysisModel, config.voice, config.speechSpeed]);

  const updateConfig = useCallback((patch: Partial<ProjectConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateScene = useCallback((id: string, patch: Partial<BulletinScene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const handleAnalyzeBulletin = async (payload: {
    text?: string;
    fileData?: string;
    mimeType?: string;
  }) => {
    setAnalyzeError(null);
    setIsAnalyzing(true);
    try {
      const result = await analyzeBulletin({
        ...payload,
        model: config.analysisModel,
      });
      const resolvedChurch = result.churchName || config.churchName;
      const resolvedDate = result.bulletinDate || config.bulletinDate;

      setConfig((prev) => ({
        ...prev,
        churchName: resolvedChurch,
        bulletinDate: resolvedDate,
      }));

      const introScene = createIntroScene(
        resolvedChurch,
        resolvedDate,
        config.defaultBackgroundStyle
      );
      const announcementScenes: BulletinScene[] = result.scenes.map((raw) => ({
        id: raw.id,
        role: "announcement",
        category: raw.category,
        categoryLabel: raw.categoryLabel,
        title: raw.title,
        details: raw.details,
        subtitle: raw.subtitle,
        narration: raw.narration,
        visualPrompt: raw.visualPrompt,
        motion: raw.motion,
        backgroundStyle: config.defaultBackgroundStyle,
        backgroundPresetId: raw.category as SceneCategory,
      }));
      const outroScene = createOutroScene(resolvedChurch, config.defaultBackgroundStyle);

      setScenes([introScene, ...announcementScenes, outroScene]);
      setStep("edit");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setAnalyzeError(
        err instanceof Error ? err.message : "주보 분석 중 오류가 발생했습니다. 다시 시도해 주세요."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateSceneAudio = useCallback(
    async (scene: BulletinScene) => {
      if (!scene.narration.trim()) return;
      const voiceOption = VOICE_OPTIONS.find((v) => v.id === config.voice) ?? VOICE_OPTIONS[0];
      const speedOption =
        SPEECH_SPEED_OPTIONS.find((s) => s.id === config.speechSpeed) ?? SPEECH_SPEED_OPTIONS[0];

      updateScene(scene.id, { audioGenerating: true, audioError: undefined });
      try {
        const { audioDataUrl, duration } = await generateSceneTts({
          text: scene.narration,
          voice: config.voice,
          style: `${voiceOption.stylePrompt}. ${speedOption.promptSuffix}`,
        });
        updateScene(scene.id, {
          audioDataUrl,
          audioDuration: duration,
          audioGenerating: false,
          audioError: undefined,
        });
      } catch (err) {
        updateScene(scene.id, {
          audioGenerating: false,
          audioError:
            err instanceof Error
              ? err.message
              : "한국어 음성 생성에 실패했습니다. 잠시 후 다시 시도해 주세요.",
        });
      }
    },
    [config.voice, config.speechSpeed, updateScene]
  );

  const handleGenerateAllAudio = useCallback(
    async (forceRegenerate = false) => {
      if (scenes.length === 0) return;
      setIsGeneratingAllAudio(true);
      try {
        const targets = scenes.filter(
          (scene) => (forceRegenerate || !scene.audioDataUrl) && scene.narration.trim()
        );
        for (let i = 0; i < targets.length; i++) {
          await handleGenerateSceneAudio(targets[i]);
          if (i < targets.length - 1) {
            await new Promise((r) => setTimeout(r, 800));
          }
        }
      } finally {
        setIsGeneratingAllAudio(false);
      }
    },
    [scenes, handleGenerateSceneAudio]
  );

  const handleApplyBackgroundStyleAll = (style: BackgroundStyle) => {
    setConfig((prev) => ({ ...prev, defaultBackgroundStyle: style }));
    setScenes((prev) => prev.map((s) => ({ ...s, backgroundStyle: style })));
  };

  const handleMoveAnnouncement = (announcementIndex: number, direction: -1 | 1) => {
    setScenes((prev) => {
      const intro = prev.filter((s) => s.role === "intro");
      const announcements = prev.filter((s) => !s.role || s.role === "announcement");
      const outro = prev.filter((s) => s.role === "outro");
      const target = announcementIndex + direction;
      if (target < 0 || target >= announcements.length) return prev;
      const copy = [...announcements];
      const [moved] = copy.splice(announcementIndex, 1);
      copy.splice(target, 0, moved);
      return [...intro, ...copy, ...outro];
    });
  };

  const handleDeleteScene = (id: string) => {
    setScenes((prev) => {
      const announcements = prev.filter((s) => !s.role || s.role === "announcement");
      if (announcements.length <= 1 && announcements.some((s) => s.id === id)) {
        return prev;
      }
      return prev.filter((s) => s.id !== id);
    });
  };

  const handleAddScene = () => {
    setScenes((prev) => {
      const intro = prev.filter((s) => s.role === "intro");
      const announcements = prev.filter((s) => !s.role || s.role === "announcement");
      const outro = prev.filter((s) => s.role === "outro");
      if (announcements.length >= 8) return prev;
      const categories: SceneCategory[] = ["worship", "welcome", "event", "gathering", "mission"];
      const nextCat = categories[announcements.length % categories.length];
      const newScene: BulletinScene = {
        id: `scene-custom-${Date.now()}`,
        role: "announcement",
        category: nextCat,
        categoryLabel: "교회 소식",
        title: "추가 광고 안내",
        details: "",
        subtitle: "성도님들께 전하는 따뜻한 소식을 입력해 주세요.",
        narration: "사랑하는 성도 여러분, 교회 소식을 안내해 드립니다.",
        visualPrompt: "따뜻한 햇살이 비추는 교회 일러스트",
        motion: "zoom-in",
        backgroundStyle: config.defaultBackgroundStyle,
        backgroundPresetId: nextCat,
      };
      return [...intro, ...announcements, newScene, ...outro];
    });
  };

  const handleToggleIntro = () => {
    setScenes((prev) => {
      const hasIntro = prev.some((s) => s.role === "intro");
      if (hasIntro) {
        return prev.filter((s) => s.role !== "intro");
      }
      const intro = createIntroScene(
        config.churchName,
        config.bulletinDate,
        config.defaultBackgroundStyle
      );
      return [intro, ...prev];
    });
  };

  const handleToggleOutro = () => {
    setScenes((prev) => {
      const hasOutro = prev.some((s) => s.role === "outro");
      if (hasOutro) {
        return prev.filter((s) => s.role !== "outro");
      }
      const outro = createOutroScene(config.churchName, config.defaultBackgroundStyle);
      return [...prev, outro];
    });
  };

  const handleResetIntroGreeting = () => {
    const datePhrase = formatIntroDatePhrase(config.bulletinDate);
    setScenes((prev) =>
      prev.map((s) =>
        s.role === "intro"
          ? {
              ...s,
              details: `${datePhrase} 주일예배`,
              narration: `${datePhrase}, 함께 예배의 자리로 나오신 여러분을 축복합니다. 이번 주 교회 소식을 안내해 드리겠습니다.`,
              audioDataUrl: undefined,
              audioDuration: undefined,
              audioError: undefined,
            }
          : s
      )
    );
  };

  const handleStartNew = () => {
    setStep("upload");
    setAnalyzeError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleHeaderCta = () => {
    if (step === "upload" && hasScenes) {
      setStep("edit");
    } else if (step === "edit") {
      setStep("preview");
    } else if (step === "settings") {
      setStep(hasScenes ? "edit" : "upload");
    } else {
      handleStartNew();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const headerCtaLabel =
    step === "upload"
      ? hasScenes
        ? "편집 이어하기"
        : "새 주보 시작"
      : step === "edit"
        ? "영상 미리보기"
        : step === "settings"
          ? hasScenes
            ? "편집으로 돌아가기"
            : "주보 올리기"
          : "새 주보 올리기";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-main)] transition-colors">
      {/* Top Bar Contract: 3 clean single-line zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[var(--bg-canvas)]/95 backdrop-blur-xs border-b border-[var(--border-main)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={handleStartNew}
            className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[var(--accent-primary)] whitespace-nowrap shrink-0"
          >
            주보스튜디오
          </button>

          {/* Zone 2: 4 clean single-line text navigation links */}
          <nav
            aria-label="제작 단계 및 설정 이동"
            className="hidden md:flex items-center gap-7 text-base font-medium"
          >
            <button
              type="button"
              onClick={() => setStep("upload")}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                step === "upload"
                  ? "text-[var(--accent-primary)] font-bold border-[var(--accent-primary)]"
                  : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-main)]"
              }`}
            >
              1. 주보 올리기
            </button>
            <button
              type="button"
              disabled={!hasScenes}
              onClick={() => hasScenes && setStep("edit")}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 disabled:opacity-40 disabled:cursor-not-allowed ${
                step === "edit"
                  ? "text-[var(--accent-primary)] font-bold border-[var(--accent-primary)]"
                  : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-main)]"
              }`}
            >
              2. 장면 편집
            </button>
            <button
              type="button"
              disabled={!hasScenes}
              onClick={() => hasScenes && setStep("preview")}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 disabled:opacity-40 disabled:cursor-not-allowed ${
                step === "preview"
                  ? "text-[var(--accent-primary)] font-bold border-[var(--accent-primary)]"
                  : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-main)]"
              }`}
            >
              3. 미리보기 · 저장
            </button>
            <button
              type="button"
              onClick={() => setStep("settings")}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                step === "settings"
                  ? "text-[var(--accent-primary)] font-bold border-[var(--accent-primary)]"
                  : "text-[var(--text-muted)] border-transparent hover:text-[var(--text-main)]"
              }`}
            >
              테마 · AI 설정
            </button>
          </nav>

          {/* Zone 3: Install to Desktop + Primary CTA */}
          <div className="shrink-0 flex items-center gap-2">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={handleHeaderCta}
              className="min-h-[42px] px-4 sm:px-5 py-2 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-sm sm:text-base font-semibold hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              {headerCtaLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Step Switcher */}
      <div className="md:hidden border-b border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-2.5">
        <div className="grid grid-cols-4 gap-1 text-center text-xs font-semibold">
          <button
            type="button"
            onClick={() => setStep("upload")}
            className={`min-h-[38px] rounded-lg px-1.5 whitespace-nowrap ${
              step === "upload"
                ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            1. 올리기
          </button>
          <button
            type="button"
            disabled={!hasScenes}
            onClick={() => hasScenes && setStep("edit")}
            className={`min-h-[38px] rounded-lg px-1.5 whitespace-nowrap disabled:opacity-40 ${
              step === "edit"
                ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            2. 편집
          </button>
          <button
            type="button"
            disabled={!hasScenes}
            onClick={() => hasScenes && setStep("preview")}
            className={`min-h-[38px] rounded-lg px-1.5 whitespace-nowrap disabled:opacity-40 ${
              step === "preview"
                ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            3. 영상
          </button>
          <button
            type="button"
            onClick={() => setStep("settings")}
            className={`min-h-[38px] rounded-lg px-1.5 whitespace-nowrap ${
              step === "settings"
                ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            테마·AI
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1">
        {step === "upload" && (
          <UploadStep
            aspectRatio={config.aspectRatio}
            voice={config.voice}
            theme={config.theme}
            onChangeAspectRatio={(aspectRatio) => updateConfig({ aspectRatio })}
            onChangeVoice={(voice) => updateConfig({ voice })}
            onOpenSettings={() => setStep("settings")}
            onAnalyze={handleAnalyzeBulletin}
            isAnalyzing={isAnalyzing}
            error={analyzeError}
          />
        )}

        {step === "edit" && (
          <SceneEditorStep
            scenes={scenes}
            config={config}
            onUpdateConfig={updateConfig}
            onApplyBackgroundStyleAll={handleApplyBackgroundStyleAll}
            onUpdateScene={updateScene}
            onMoveAnnouncement={handleMoveAnnouncement}
            onDeleteScene={handleDeleteScene}
            onAddScene={handleAddScene}
            onToggleIntro={handleToggleIntro}
            onToggleOutro={handleToggleOutro}
            onResetIntroGreeting={handleResetIntroGreeting}
            onGenerateSceneAudio={handleGenerateSceneAudio}
            onGenerateAllAudio={handleGenerateAllAudio}
            isGeneratingAllAudio={isGeneratingAllAudio}
            onGoToPreview={() => {
              setStep("preview");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}

        {step === "preview" && (
          <PreviewExportStep
            scenes={scenes}
            config={config}
            onUpdateConfig={updateConfig}
            onGenerateAllAudio={handleGenerateAllAudio}
            isGeneratingAllAudio={isGeneratingAllAudio}
            onBackToEdit={() => {
              setStep("edit");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}

        {step === "settings" && (
          <SettingsStep
            config={config}
            onUpdateConfig={updateConfig}
            hasScenes={hasScenes}
            onReturnToWork={() => {
              setStep(hasScenes ? "edit" : "upload");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-12 border-t border-[var(--border-main)] bg-[var(--bg-canvas)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-[var(--text-muted)]">
          <p>주보스튜디오 · 교회 주보 광고 영상 자동 제작</p>
          <p>매주 주일, 은혜로운 교회 소식을 따뜻하게 전합니다</p>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
