export type AspectRatio = "16:9" | "9:16";

export type BackgroundStyle = "illustration" | "veo";

export type SceneCategory = "worship" | "welcome" | "event" | "gathering" | "mission";

export type MotionStyle = "zoom-in" | "zoom-out" | "pan-left" | "pan-right";

export type VoiceId = "Kore" | "Charon" | "Zephyr" | "Puck";

export type SubtitleSize = "normal" | "large";

export type SpeechSpeed = "calm" | "normal" | "brisk";

export type ThemeId = "classic" | "olive" | "candlelight";

export type AnalysisModelId = "gemini-3.5-flash-lite" | "gemini-4-hydrogen";

export type SceneRole = "intro" | "announcement" | "outro";

export interface BulletinScene {
  id: string;
  role?: SceneRole;
  category: SceneCategory;
  categoryLabel: string;
  title: string;
  details: string;
  subtitle: string;
  narration: string;
  visualPrompt: string;
  motion: MotionStyle;
  backgroundStyle: BackgroundStyle;
  backgroundPresetId: SceneCategory;
  leadSilenceSec?: number;
  tailSilenceSec?: number;
  customMediaUrl?: string;
  customMediaType?: "image" | "video";
  audioDataUrl?: string;
  audioDuration?: number;
  audioGenerating?: boolean;
  audioError?: string;
}

export interface ProjectConfig {
  churchName: string;
  bulletinDate: string;
  aspectRatio: AspectRatio;
  voice: VoiceId;
  speechSpeed: SpeechSpeed;
  theme: ThemeId;
  analysisModel: AnalysisModelId;
  defaultBackgroundStyle: BackgroundStyle;
  subtitleSize: SubtitleSize;
  bgmEnabled: boolean;
}

export interface ThemeOption {
  id: ThemeId;
  name: string;
  subtitle: string;
  swatches: [string, string, string, string];
  videoScrimRgb: string;
  videoBackdropHex: string;
  videoKickerHex: string;
  videoTitleHex: string;
  videoDetailHex: string;
}

export interface VoiceOption {
  id: VoiceId;
  label: string;
  description: string;
  stylePrompt: string;
}

export interface BackgroundPreset {
  id: SceneCategory;
  label: string;
  subtitle: string;
  imageUrl: string;
  fallbackGradient: string;
}
