import type { AnalysisModelId, BulletinScene, MotionStyle, SceneCategory, VoiceId } from "../types";

export interface AnalyzeBulletinRequest {
  text?: string;
  fileData?: string;
  mimeType?: string;
  model?: AnalysisModelId;
}

export interface AnalyzeBulletinResponse {
  churchName: string;
  bulletinDate: string;
  scenes: Array<{
    id: string;
    category: SceneCategory;
    categoryLabel: string;
    title: string;
    details: string;
    subtitle: string;
    narration: string;
    visualPrompt: string;
    motion: MotionStyle;
  }>;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 60_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("응답 시간이 길어져 요청이 중단되었습니다. 다시 시도해 주세요.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function testAiConnection(): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  const response = await fetchWithTimeout(
    "/api/test-connection",
    { method: "POST" },
    25_000
  );
  const data = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    latencyMs?: number;
  };
  return {
    ok: Boolean(response.ok && data.ok),
    message: data.message || (response.ok ? "정상 연결되었습니다." : "연결에 실패했습니다."),
    latencyMs: data.latencyMs,
  };
}

export async function analyzeBulletin(
  payload: AnalyzeBulletinRequest
): Promise<AnalyzeBulletinResponse> {
  const response = await fetchWithTimeout(
    "/api/analyze-bulletin",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    60_000
  );

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  } & Partial<AnalyzeBulletinResponse>;

  if (!response.ok) {
    throw new Error(data.error || "주보를 분석하는 중 문제가 발생했습니다.");
  }

  if (!data.scenes || !Array.isArray(data.scenes)) {
    throw new Error("분석된 장면 데이터가 올바르지 않습니다.");
  }

  return {
    churchName: data.churchName || "우리 교회",
    bulletinDate: data.bulletinDate || "주일 교회 소식",
    scenes: data.scenes,
  };
}

export async function generateSceneTts(params: {
  text: string;
  voice: VoiceId;
  style?: string;
}): Promise<{ audioDataUrl: string; duration: number }> {
  const response = await fetchWithTimeout(
    "/api/generate-tts",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    },
    60_000
  );

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    audioBase64?: string;
    mimeType?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || "한국어 내레이션 음성을 생성하지 못했습니다.");
  }

  if (!data.audioBase64) {
    throw new Error("음성 데이터가 비어 있습니다.");
  }

  const mimeType = data.mimeType || "audio/wav";
  const audioDataUrl = `data:${mimeType};base64,${data.audioBase64}`;
  const duration = await measureAudioDuration(audioDataUrl);

  return { audioDataUrl, duration };
}

export async function measureAudioDuration(dataUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const cleanup = () => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
    };
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 6;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(6);
    };
    audio.src = dataUrl;
  });
}

export function estimateKoreanDuration(text: string): number {
  const cleaned = text.replace(/\s+/g, "").trim();
  if (!cleaned) return 4.5;
  // Natural fluent Korean announcer pacing (~5.6 syllables/sec + light breathing room)
  return Math.max(4.0, Math.min(45, cleaned.length / 5.5 + 0.9));
}

export function getSceneLeadSilence(scene: BulletinScene): number {
  if (typeof scene.leadSilenceSec === "number" && Number.isFinite(scene.leadSilenceSec)) {
    return Math.max(0, Math.min(5, scene.leadSilenceSec));
  }
  if (scene.role === "intro") return 1.5;
  if (scene.role === "outro") return 0.4;
  return 0.25;
}

export function getSceneTailSilence(scene: BulletinScene): number {
  if (typeof scene.tailSilenceSec === "number" && Number.isFinite(scene.tailSilenceSec)) {
    return Math.max(0.3, Math.min(5, scene.tailSilenceSec));
  }
  if (scene.role === "outro") return 1.5;
  if (scene.role === "intro") return 0.8;
  return 0.7;
}

export function getSceneDuration(scene: BulletinScene): number {
  const lead = getSceneLeadSilence(scene);
  const tail = getSceneTailSilence(scene);

  if (scene.audioDuration && scene.audioDuration > 0.3) {
    return Math.max(3.5, lead + scene.audioDuration + tail);
  }
  if (!scene.narration.trim()) {
    return Math.max(3.5, lead + 2.5 + tail);
  }
  return Math.max(4.5, lead + estimateKoreanDuration(scene.narration) + tail);
}
