import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

function getApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || "";
}

const ai = new GoogleGenAI({
  apiKey: getApiKey(),
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const audioAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const ALLOWED_VOICES = new Set(["Kore", "Charon", "Zephyr", "Puck", "Fenrir"]);
const ALLOWED_ANALYSIS_MODELS = new Set(["gemini-3.5-flash-lite", "gemini-4-hydrogen"]);

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403") || lower.includes("401")) {
    return {
      status: 403,
      message: "Gemini API 키가 설정되지 않았거나 유효하지 않습니다. 설정(Settings > Secrets)에서 GEMINI_API_KEY를 확인해 주세요.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "요청 한도를 잠시 초과했습니다. 잠시 후 다시 시도해 주세요.",
    };
  }
  return {
    status: 500,
    message: `AI 처리 중 문제가 발생했습니다: ${raw.slice(0, 180)}`,
  };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      const isRateLimit = msg.includes("429") || msg.includes("resource_exhausted") || msg.includes("quota");
      const retryable =
        isRateLimit ||
        msg.includes("503") ||
        msg.includes("500") ||
        msg.includes("unavailable") ||
        msg.includes("timeout");
      if (!retryable || i === retries) break;
      const delayMs = isRateLimit ? 2500 * (i + 1) : 900 * (i + 1);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

const app = express();
app.use(express.json({ limit: "25mb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true, hasApiKey: Boolean(getApiKey()) });
});

app.post("/api/test-connection", async (_req: Request, res: Response) => {
  try {
    if (!getApiKey()) {
      res.status(403).json({
        ok: false,
        message: "서버에 GEMINI_API_KEY가 설정되어 있지 않습니다. Settings > Secrets 또는 배포 환경 변수를 확인해 주세요.",
      });
      return;
    }

    const t0 = Date.now();
    await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: "Reply with OK.",
      store: false,
    });
    const latencyMs = Date.now() - t0;

    res.json({
      ok: true,
      latencyMs,
      message: `Gemini AI 서버에 정상 연결되었습니다. (응답 속도 ${(latencyMs / 1000).toFixed(1)}초)`,
    });
  } catch (err) {
    console.error("[test-connection] error:", err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ ok: false, message: formatted.message });
  }
});

app.post("/api/analyze-bulletin", async (req: Request, res: Response) => {
  try {
    if (!getApiKey()) {
      res.status(403).json({
        error: "Gemini API 키가 설정되지 않았습니다. Settings > Secrets에서 GEMINI_API_KEY를 확인해 주세요.",
      });
      return;
    }

    const { text, fileData, mimeType, model } = req.body as {
      text?: string;
      fileData?: string;
      mimeType?: string;
      model?: string;
    };

    const selectedModel =
      typeof model === "string" && ALLOWED_ANALYSIS_MODELS.has(model)
        ? model
        : "gemini-3.5-flash-lite";

    const trimmedText = typeof text === "string" ? text.trim() : "";
    const hasFile = typeof fileData === "string" && fileData.length > 0 && typeof mimeType === "string";

    if (!trimmedText && !hasFile) {
      res.status(400).json({ error: "주보 이미지, PDF 파일 또는 광고 내용을 입력해 주세요." });
      return;
    }

    const systemInstruction = `당신은 한국 교회의 따뜻하고 꼼꼼한 미디어 사역자이자 주보 영상 편집 디렉터입니다.
주어진 교회 주보(이미지, PDF 또는 텍스트)에서 성도님들께 꼭 전해야 할 핵심 광고 항목을 추출하여 3개에서 6개의 영상 장면(Scene)으로 구성해 주세요.

작성 원칙:
1. 주보에 담긴 주요 광고(주일예배·절기예배, 성탄절·특별행사, 세례·입교·임직식, 새가족 환영, 기도회·모임, 선교·나눔 등)를 빠짐없이 담아 3~6개 장면으로 구성합니다.
2. **구체적 사실과 명단 보존 (매우 중요)**:
   - 세례식·유아세례·입교식·임직식·새가족 환영 등에 **성도님 성함(명단)**이 주보에 적혀 있다면, 절대로 생략하거나 "여러 성도님"으로 뭉뚱그리지 말고 **명단을 빠짐없이 따뜻하게 호명**하여 내레이션 대본에 넣고, 화면 자막에도 명단이 보이도록 정리해 주세요.
   - 성탄절 행사, 특별예배, 바자회, 수련회 등 행사 안내는 **날짜, 시간, 장소, 참여 대상, 준비물, 신청 방법** 등 주보에 적힌 구체적인 세부 안내를 생략하지 말고 친절하게 설명해 주세요.
3. title: 화면 상단에 크게 들어갈 간결한 한국어 제목 (6~18자 이내).
4. category: 다음 5가지 중 가장 어울리는 값 하나를 선택합니다: "worship", "welcome", "event", "gathering", "mission".
5. categoryLabel: 자연스러운 한국어 분류명 (예: "성탄절 행사 안내", "세례식 안내", "주일예배 안내", "새가족 환영", "모임 및 기도회", "나눔과 선교").
6. details: 날짜, 시간, 장소, 문의처 등 핵심 정보 한 줄 요약 (예: "12월 25일(금) 오전 11시 · 본당 2층"). 없으면 빈 문자열 "".
7. subtitle: 영상 화면에 깨지지 않고 크게 보일 핵심 자막 문구. 어르신들도 한눈에 읽으실 수 있도록 2~4줄(줄바꿈 \\n 사용), 각 줄 14~24자 내외로 정리하고, 명단이나 핵심 일정이 있다면 꼭 포함해 주세요.
8. narration: 교역자나 교회 아나운서가 예배 전 따뜻하고 정중하게 읽어주는 한국어 내레이션 대본입니다.
   - 일반 안내는 2~3문장(60~120자), 세례자 명단이나 성탄절·행사 세부 일정이 포함된 장면은 **3~6문장(120~260자 내외)**으로 구체적인 내용과 명단을 빠짐없이 또박또박 담아 주세요.
   - 자연스러운 한국어 경어체("합니다/드립니다/축복합니다/바랍니다")로 작성하고, 특수기호나 이모지 없이 읽기 편한 구어체로 써 주세요.
9. visualPrompt: 이 장면에 어울리는 따뜻한 교회 일러스트/배경 분위기 설명 (한국어 한 문장).
10. motion: 장면마다 다채롭게 "zoom-in", "zoom-out", "pan-left", "pan-right" 중 선택.
11. 주보에 없는 날짜·명단·사실은 절대로 지어내지 말고, 입력된 주보에 실제로 적힌 내용만 충실히 반영하세요.`;

    const inputParts: Array<
      | { type: "image"; mime_type: string; data: string }
      | { type: "document"; mime_type: string; data: string }
      | { type: "text"; text: string }
    > = [];

    if (hasFile && fileData && mimeType) {
      if (mimeType === "application/pdf") {
        inputParts.push({
          type: "document",
          mime_type: "application/pdf",
          data: fileData,
        });
      } else if (mimeType.startsWith("image/")) {
        inputParts.push({
          type: "image",
          mime_type: mimeType,
          data: fileData,
        });
      } else {
        res.status(400).json({ error: "지원하지 않는 파일 형식입니다. JPG, PNG, WEBP 이미지 또는 PDF 파일을 올려주세요." });
        return;
      }
    }

    inputParts.push({
      type: "text",
      text: trimmedText
        ? `다음 교회 주보 내용을 꼼꼼히 분석해서 3~6개의 주보 광고 영상 장면 JSON을 만들어 주세요. 세례자·새가족 명단과 성탄절·행사 세부 일정(일시·장소·대상)이 있다면 빠짐없이 내레이션과 자막에 담아 주세요.\n\n[주보 내용]\n${trimmedText}`
        : "첨부된 교회 주보(이미지 또는 PDF)에서 핵심 광고 항목을 꼼꼼히 읽어 3~6개의 주보 광고 영상 장면 JSON을 만들어 주세요. 세례식·입교식·새가족 명단이나 성탄절·행사 세부 일정(일시·장소·대상)이 적혀 있다면 생략하지 말고 내레이션과 자막에 빠짐없이 담아 주세요.",
    });

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: selectedModel,
        system_instruction: systemInstruction,
        input: inputParts,
        ...(selectedModel === "gemini-4-hydrogen" ? { generation_config: { thinking_level: "low" } } : {}),
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              churchName: {
                type: "string",
                description: "주보에 적힌 교회 이름 (없으면 '우리 교회')",
              },
              bulletinDate: {
                type: "string",
                description: "주보 날짜 또는 주일 표기 (예: '2026년 12월 20일 주일 소식')",
              },
              scenes: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    category: {
                      type: "string",
                      enum: ["worship", "welcome", "event", "gathering", "mission"],
                    },
                    categoryLabel: { type: "string" },
                    title: { type: "string" },
                    details: { type: "string" },
                    subtitle: { type: "string" },
                    narration: { type: "string" },
                    visualPrompt: { type: "string" },
                    motion: {
                      type: "string",
                      enum: ["zoom-in", "zoom-out", "pan-left", "pan-right"],
                    },
                  },
                  required: [
                    "category",
                    "categoryLabel",
                    "title",
                    "details",
                    "subtitle",
                    "narration",
                    "visualPrompt",
                    "motion",
                  ],
                },
              },
            },
            required: ["churchName", "bulletinDate", "scenes"],
          },
        },
      })
    );

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      res.status(502).json({ error: "AI 분석 결과를 받지 못했습니다. 다시 시도해 주세요." });
      return;
    }

    const parsed = JSON.parse(rawJson) as {
      churchName?: string;
      bulletinDate?: string;
      scenes?: Array<{
        category?: string;
        categoryLabel?: string;
        title?: string;
        details?: string;
        subtitle?: string;
        narration?: string;
        visualPrompt?: string;
        motion?: string;
      }>;
    };

    const validCategories = new Set(["worship", "welcome", "event", "gathering", "mission"]);
    const validMotions = new Set(["zoom-in", "zoom-out", "pan-left", "pan-right"]);
    const defaultMotions = ["zoom-in", "pan-right", "zoom-out", "pan-left", "zoom-in"];

    const scenes = (parsed.scenes ?? []).slice(0, 6).map((scene, idx) => ({
      id: `scene-${Date.now()}-${idx}`,
      category: validCategories.has(scene.category ?? "") ? scene.category : "worship",
      categoryLabel: scene.categoryLabel?.trim() || "교회 소식",
      title: scene.title?.trim() || `광고 안내 ${idx + 1}`,
      details: scene.details?.trim() || "",
      subtitle: scene.subtitle?.trim() || "",
      narration: scene.narration?.trim() || "",
      visualPrompt: scene.visualPrompt?.trim() || "따뜻한 햇살이 비추는 평온한 교회 예배당 일러스트",
      motion: validMotions.has(scene.motion ?? "") ? scene.motion : defaultMotions[idx % defaultMotions.length],
    }));

    if (scenes.length === 0) {
      res.status(422).json({ error: "주보에서 광고 항목을 찾지 못했습니다. 글자가 선명한 이미지나 텍스트를 입력해 주세요." });
      return;
    }

    res.json({
      churchName: parsed.churchName?.trim() || "우리 교회",
      bulletinDate: parsed.bulletinDate?.trim() || "주일 교회 소식",
      scenes,
    });
  } catch (err) {
    console.error("[analyze-bulletin] error:", err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/generate-tts", async (req: Request, res: Response) => {
  try {
    if (!getApiKey()) {
      res.status(403).json({
        error: "Gemini API 키가 설정되지 않았습니다. Settings > Secrets에서 GEMINI_API_KEY를 확인해 주세요.",
      });
      return;
    }

    const { text, voice, style } = req.body as {
      text?: string;
      voice?: string;
      style?: string;
    };

    const cleanText = typeof text === "string" ? text.trim() : "";
    if (!cleanText) {
      res.status(400).json({ error: "음성으로 변환할 내레이션 대본을 입력해 주세요." });
      return;
    }

    const selectedVoice = voice && ALLOWED_VOICES.has(voice) ? voice : "Kore";
    const voiceStyle =
      typeof style === "string" && style.trim()
        ? style.trim()
        : "Natural, warm, fluent Korean broadcast announcer speaking at a lively, slightly brisk pace with crisp articulation and no slow dragging pauses";

    const interaction = await withRetry(() =>
      audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text: cleanText,
            annotations: [
              {
                type: "speech_metadata",
                style: voiceStyle,
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: "ko-KR",
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      })
    );

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: "음성 데이터를 생성하지 못했습니다. 다시 시도해 주세요." });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
    });
  } catch (err) {
    console.error("[generate-tts] error:", err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (isProduction) {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
