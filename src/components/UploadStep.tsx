import React, { useRef, useState } from "react";
import {
  FileText,
  Image as ImageIcon,
  Loader2,
  Monitor,
  Smartphone,
  Sparkles,
  Upload,
  Volume2,
  X,
  AlertCircle,
  BookOpen,
  Palette,
} from "lucide-react";
import {
  BACKGROUND_PRESETS,
  SAMPLE_BULLETIN_TEXT,
  THEME_MAP,
  VOICE_OPTIONS,
} from "../data/presets";
import type { AspectRatio, ThemeId, VoiceId } from "../types";

interface UploadStepProps {
  aspectRatio: AspectRatio;
  voice: VoiceId;
  theme: ThemeId;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onChangeVoice: (voice: VoiceId) => void;
  onOpenSettings: () => void;
  onAnalyze: (payload: { text?: string; fileData?: string; mimeType?: string }) => Promise<void>;
  isAnalyzing: boolean;
  error: string | null;
}

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15MB

export const UploadStep: React.FC<UploadStepProps> = ({
  aspectRatio,
  voice,
  theme,
  onChangeAspectRatio,
  onChangeVoice,
  onOpenSettings,
  onAnalyze,
  isAnalyzing,
  error,
}) => {
  const [inputMode, setInputMode] = useState<"file" | "text">("file");
  const [bulletinText, setBulletinText] = useState("");
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    sizeLabel: string;
    base64: string;
    previewUrl?: string;
  } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeTheme = THEME_MAP[theme] ?? THEME_MAP.classic;

  const optimizeImageFile = (
    file: File
  ): Promise<{ base64: string; mimeType: string; dataUrl: string; byteSize: number }> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("파일을 읽지 못했습니다."));
      reader.onload = () => {
        const rawDataUrl = String(reader.result || "");
        const img = new Image();
        img.onerror = () => {
          const commaIdx = rawDataUrl.indexOf(",");
          resolve({
            base64: commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl,
            mimeType: file.type,
            dataUrl: rawDataUrl,
            byteSize: file.size,
          });
        };
        img.onload = () => {
          const maxDim = 1800;
          const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
          if (scale === 1 && file.size < 1.2 * 1024 * 1024) {
            const commaIdx = rawDataUrl.indexOf(",");
            resolve({
              base64: commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl,
              mimeType: file.type,
              dataUrl: rawDataUrl,
              byteSize: file.size,
            });
            return;
          }
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            const commaIdx = rawDataUrl.indexOf(",");
            resolve({
              base64: commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl,
              mimeType: file.type,
              dataUrl: rawDataUrl,
              byteSize: file.size,
            });
            return;
          }
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressedUrl = canvas.toDataURL("image/jpeg", 0.86);
          const commaIdx = compressedUrl.indexOf(",");
          const b64 = commaIdx >= 0 ? compressedUrl.slice(commaIdx + 1) : compressedUrl;
          resolve({
            base64: b64,
            mimeType: "image/jpeg",
            dataUrl: compressedUrl,
            byteSize: Math.round((b64.length * 3) / 4),
          });
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFile = (file: File) => {
    setLocalError(null);
    const isPdf = file.type === "application/pdf";
    const isImg = file.type.startsWith("image/");
    if (!isPdf && !isImg) {
      setLocalError("JPG, PNG, WEBP 이미지 파일 또는 PDF 주보 파일만 올릴 수 있습니다.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setLocalError("파일 크기는 15MB 이하로 올려주세요.");
      return;
    }

    if (isImg) {
      void optimizeImageFile(file)
        .then(({ base64, mimeType, dataUrl, byteSize }) => {
          const sizeLabel =
            byteSize > 1024 * 1024
              ? `${(byteSize / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(byteSize / 1024))} KB`;
          setSelectedFile({
            name: file.name,
            mimeType,
            sizeLabel,
            base64,
            previewUrl: dataUrl,
          });
        })
        .catch(() => {
          setLocalError("이미지 파일을 읽는 중 문제가 발생했습니다. 다시 선택해 주세요.");
        });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const commaIndex = dataUrl.indexOf(",");
      const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setSelectedFile({
        name: file.name,
        mimeType: file.type,
        sizeLabel:
          file.size > 1024 * 1024
            ? `${sizeMb} MB`
            : `${Math.max(1, Math.round(file.size / 1024))} KB`,
        base64,
        previewUrl: undefined,
      });
    };
    reader.onerror = () => {
      setLocalError("파일을 읽는 중 문제가 발생했습니다. 다시 선택해 주세요.");
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleLoadSample = () => {
    setLocalError(null);
    setInputMode("text");
    setBulletinText(SAMPLE_BULLETIN_TEXT);
  };

  const handleSubmit = async () => {
    setLocalError(null);
    if (inputMode === "file") {
      if (!selectedFile && !bulletinText.trim()) {
        setLocalError(
          "주보 사진이나 PDF 파일을 올려주시거나, '광고 글 붙여넣기' 탭에서 내용을 입력해 주세요."
        );
        return;
      }
      await onAnalyze({
        fileData: selectedFile?.base64,
        mimeType: selectedFile?.mimeType,
        text: bulletinText.trim() || undefined,
      });
    } else {
      if (!bulletinText.trim()) {
        setLocalError("주보 광고 내용을 입력하거나 '예시 주보 불러오기' 버튼을 눌러 체험해 보세요.");
        return;
      }
      await onAnalyze({ text: bulletinText.trim() });
    }
  };

  const canSubmit =
    !isAnalyzing &&
    (inputMode === "file" ? Boolean(selectedFile || bulletinText.trim()) : Boolean(bulletinText.trim()));

  const displayError = localError || error;
  const sanctuaryHero = BACKGROUND_PRESETS[0];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Editorial Hero Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-[var(--text-kicker)] mb-2">
            1단계 · 주보 올리기 · 이미지, PDF, 글자 모두 지원
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.65rem] font-bold text-[var(--text-main)] leading-[1.28] [text-wrap:balance]">
            주보 한 장으로 만드는 따뜻한 교회 광고 영상
          </h1>
          <p className="mt-3 text-base sm:text-lg text-[var(--text-muted)] leading-relaxed">
            주보 사진이나 PDF를 올리시면 AI가 핵심 소식을 3~6개 장면으로 정리하고, 자연스러운 한국어 내레이션과 큰 한글 자막을 입혀 드립니다.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-main)] text-sm font-semibold hover:bg-[var(--bg-subtle)] transition-colors inline-flex items-center gap-2 self-start md:self-auto whitespace-nowrap shrink-0"
        >
          <Palette className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
          <span>테마({activeTheme.name}) · AI 설정</span>
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left 7 Cols: Input Form Surface */}
        <div className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            {/* Large Intuitive Mode Switch */}
            <div
              className="grid grid-cols-2 gap-2 p-1.5 bg-[var(--bg-subtle)] rounded-xl mb-6"
              role="tablist"
              aria-label="주보 입력 방법 선택"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === "file"}
                onClick={() => {
                  setInputMode("file");
                  setLocalError(null);
                }}
                className={`min-h-[48px] px-4 py-2.5 rounded-lg text-base font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  inputMode === "file"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <Upload className="w-5 h-5 shrink-0" />
                <span>주보 사진 · PDF</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === "text"}
                onClick={() => {
                  setInputMode("text");
                  setLocalError(null);
                }}
                className={`min-h-[48px] px-4 py-2.5 rounded-lg text-base font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  inputMode === "text"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <FileText className="w-5 h-5 shrink-0" />
                <span>광고 글 붙여넣기</span>
              </button>
            </div>

            {inputMode === "file" ? (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                    e.target.value = "";
                  }}
                />

                {!selectedFile ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`min-h-[250px] border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-colors ${
                      isDragging
                        ? "border-[var(--accent-primary)] bg-[var(--bg-subtle)]"
                        : "border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 hover:border-[var(--accent-primary)] hover:bg-[var(--bg-subtle)]/60"
                    }`}
                  >
                    <div className="w-16 h-16 rounded-2xl bg-[var(--bg-subtle)] text-[var(--accent-primary)] flex items-center justify-center mb-4">
                      <Upload className="w-8 h-8" />
                    </div>
                    <p className="text-lg sm:text-xl font-bold text-[var(--text-main)]">
                      여기를 눌러 주보 파일을 선택하세요
                    </p>
                    <p className="mt-2 text-base text-[var(--text-muted)]">
                      스마트폰으로 찍은 주보 사진(JPG, PNG) 또는 PDF 파일 (최대 15MB)
                    </p>
                    <span className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-sm font-semibold text-[var(--accent-primary)]">
                      <ImageIcon className="w-4 h-4" />
                      파일 찾아보기
                    </span>
                  </div>
                ) : (
                  <div className="border border-[var(--border-main)] rounded-xl p-5 bg-[var(--bg-canvas)]">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        {selectedFile.previewUrl ? (
                          <img
                            src={selectedFile.previewUrl}
                            alt="업로드된 주보 미리보기"
                            referrerPolicy="no-referrer"
                            className="w-24 h-24 object-cover rounded-lg border border-[var(--border-main)] shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-on-primary)] flex flex-col items-center justify-center shrink-0">
                            <FileText className="w-8 h-8" />
                            <span className="text-xs font-semibold mt-1">PDF</span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-base font-bold text-[var(--text-main)] truncate">
                            {selectedFile.name}
                          </p>
                          <p className="text-sm text-[var(--text-muted)] mt-1 tabular-nums">
                            {selectedFile.mimeType === "application/pdf" ? "PDF 문서" : "주보 이미지"} ·{" "}
                            {selectedFile.sizeLabel}
                          </p>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="mt-2 text-sm font-semibold text-[var(--accent-primary)] underline underline-offset-4 hover:opacity-80"
                          >
                            다른 파일로 바꾸기
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedFile(null)}
                        aria-label="선택한 파일 제거"
                        className="p-2.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-main)] transition-colors shrink-0"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--bg-muted)]">
                  <p className="text-sm text-[var(--text-muted)]">
                    주보 파일이 없으신가요? 예시 주보로 바로 체험해 보실 수 있습니다.
                  </p>
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--border-strong)] text-sm font-semibold text-[var(--accent-primary)] hover:bg-[var(--bg-subtle)] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4" />
                    예시 주보 불러오기
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-3 mb-2.5">
                  <label
                    htmlFor="bulletin-text-input"
                    className="text-base font-bold text-[var(--text-main)]"
                  >
                    주보 광고 내용 입력
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-[var(--border-strong)] text-sm font-semibold text-[var(--accent-primary)] hover:bg-[var(--bg-subtle)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4" />
                    예시 주보 채우기
                  </button>
                </div>
                <textarea
                  id="bulletin-text-input"
                  value={bulletinText}
                  onChange={(e) => setBulletinText(e.target.value)}
                  rows={10}
                  placeholder="예배 시간, 세례식 명단, 새가족 환영, 교회 행사, 기도회 소식 등을 편하게 붙여넣어 주세요. AI가 장면별로 깔끔하게 정리해 드립니다."
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]/60 px-4 py-3.5 text-base text-[var(--text-main)] leading-relaxed placeholder:text-[var(--text-muted)]/70 focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] transition-colors resize-y"
                />
              </div>
            )}
          </div>

          <div className="mt-6">
            {displayError && (
              <div
                role="alert"
                className="mb-4 p-4 rounded-xl bg-[#FDF2F2] border border-[#E5B4B4] text-[#8F1D1D] flex items-start gap-3 text-sm sm:text-base"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{displayError}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="w-full min-h-[60px] px-6 py-4 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-lg font-bold flex items-center justify-center gap-3 hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-xs"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin shrink-0" />
                  <span>AI가 주보를 읽고 영상 장면을 구성하고 있습니다...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 shrink-0" />
                  <span>주보 분석하고 영상 장면 만들기</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right 5 Cols: Visual Preview & Quick Settings */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-6">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl overflow-hidden flex-1 flex flex-col">
            <div
              className="relative aspect-video overflow-hidden"
              style={{ backgroundColor: activeTheme.videoBackdropHex }}
            >
              {!heroImgError ? (
                <img
                  src={sanctuaryHero.imageUrl}
                  alt="따뜻한 햇살이 드는 교회 예배당 일러스트 예시"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full"
                  style={{ background: sanctuaryHero.fallbackGradient }}
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(to top, rgba(${activeTheme.videoScrimRgb}, 0.92) 0%, rgba(${activeTheme.videoScrimRgb}, 0.35) 55%, rgba(${activeTheme.videoScrimRgb}, 0.1) 100%)`,
                }}
              />
              <div
                className="absolute top-3.5 left-4 right-4 flex items-center justify-between text-xs font-serif"
                style={{ color: activeTheme.videoTitleHex }}
              >
                <span>은혜사랑교회 · 주일 소식</span>
                <span className="tabular-nums font-sans">
                  {aspectRatio === "16:9" ? "16:9 가로" : "9:16 세로"}
                </span>
              </div>
              <div className="absolute bottom-4 left-4 right-4 text-left">
                <p
                  className="text-xs font-semibold"
                  style={{ color: activeTheme.videoKickerHex }}
                >
                  01 · 주일예배 안내
                </p>
                <p
                  className="font-serif text-lg sm:text-xl font-bold mt-0.5"
                  style={{ color: activeTheme.videoTitleHex }}
                >
                  성탄 감사예배 안내
                </p>
                <p className="text-sm text-white/95 mt-1 leading-snug">
                  온 세대가 함께 모여 기쁨으로 예배드립니다
                </p>
              </div>
            </div>

            {/* Straightforward Settings */}
            <div className="p-6 space-y-5 flex-1 flex flex-col justify-center">
              <div>
                <p className="text-sm font-bold text-[var(--text-main)] mb-2.5">영상 화면 크기</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onChangeAspectRatio("16:9")}
                    className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-colors flex items-center gap-2.5 ${
                      aspectRatio === "16:9"
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                        : "border-[var(--border-main)] bg-[var(--bg-canvas)] text-[var(--text-main)] hover:border-[var(--accent-primary)]/50"
                    }`}
                  >
                    <Monitor className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold whitespace-nowrap">16:9 가로</div>
                      <div
                        className={`text-xs truncate ${
                          aspectRatio === "16:9" ? "opacity-80" : "text-[var(--text-muted)]"
                        }`}
                      >
                        예배당 · 유튜브
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeAspectRatio("9:16")}
                    className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-colors flex items-center gap-2.5 ${
                      aspectRatio === "9:16"
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]"
                        : "border-[var(--border-main)] bg-[var(--bg-canvas)] text-[var(--text-main)] hover:border-[var(--accent-primary)]/50"
                    }`}
                  >
                    <Smartphone className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold whitespace-nowrap">9:16 세로</div>
                      <div
                        className={`text-xs truncate ${
                          aspectRatio === "9:16" ? "opacity-80" : "text-[var(--text-muted)]"
                        }`}
                      >
                        쇼츠 · 릴스 · 카톡
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="initial-voice-select"
                  className="text-sm font-bold text-[var(--text-main)] flex items-center gap-1.5 mb-2"
                >
                  <Volume2 className="w-4 h-4 text-[var(--accent-primary)]" />
                  내레이션 목소리
                </label>
                <select
                  id="initial-voice-select"
                  value={voice}
                  onChange={(e) => onChangeVoice(e.target.value as VoiceId)}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-base font-medium text-[var(--text-main)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)]"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.description}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
