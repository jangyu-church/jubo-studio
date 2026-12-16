import React, { useState } from "react";
import { Download, Monitor, Share, Smartphone, WifiOff, X } from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  variant?: "header" | "card";
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = "header" }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide automatically when already running as an installed standalone PWA
  if (isInstalled) {
    if (variant === "card") {
      return (
        <div className="p-4 rounded-xl bg-[#F0F7F3] border border-[#B8DEC8] text-[#185334] text-sm font-medium">
          이미 바탕화면(홈 화면) 앱으로 실행 중입니다.
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome !== "unavailable") {
        return;
      }
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === "header" ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          title="컴퓨터 바탕화면이나 스마트폰 홈 화면에 바로가기 추가"
          aria-label="바탕화면에 추가"
          className="min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent-primary)] text-sm font-semibold hover:bg-[var(--bg-subtle)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">바탕화면 추가</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-sm sm:text-base font-bold hover:bg-[var(--accent-primary-hover)] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isInstallable ? "지금 바탕화면에 설치" : "바탕화면에 추가 방법 보기"}</span>
        </button>
      )}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-6 shadow-2xl text-[var(--text-main)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="주보스튜디오 앱 아이콘"
                  className="w-12 h-12 rounded-xl border border-[var(--border-main)] shrink-0"
                />
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="font-serif text-lg font-bold text-[var(--text-main)]"
                  >
                    바탕화면에 주보스튜디오 추가
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    매주 주일 앱처럼 한 번에 열어 사용하실 수 있습니다
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="닫기"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3.5 text-sm leading-relaxed text-[var(--text-main)]">
              {isIOS ? (
                <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-main)] space-y-2">
                  <p className="font-bold flex items-center gap-2 text-[var(--accent-primary)]">
                    <Share className="w-4 h-4 shrink-0" />
                    아이폰 · 아이패드 (Safari)
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-[var(--text-muted)]">
                    <li>
                      화면 아래쪽의 <strong className="text-[var(--text-main)]">공유 버튼(네모 위 화살표)</strong>을 누릅니다.
                    </li>
                    <li>
                      아래로 내려 <strong className="text-[var(--text-main)]">홈 화면에 추가</strong>를 선택합니다.
                    </li>
                    <li>
                      오른쪽 위 <strong className="text-[var(--text-main)]">추가</strong>를 누르면 바탕화면에 아이콘이 생깁니다.
                    </li>
                  </ol>
                </div>
              ) : isAndroid ? (
                <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-main)] space-y-2">
                  <p className="font-bold flex items-center gap-2 text-[var(--accent-primary)]">
                    <Smartphone className="w-4 h-4 shrink-0" />
                    안드로이드 스마트폰 (Chrome)
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-[var(--text-muted)]">
                    <li>
                      브라우저 오른쪽 위 <strong className="text-[var(--text-main)]">점 3개(⋮) 메뉴</strong>를 누릅니다.
                    </li>
                    <li>
                      <strong className="text-[var(--text-main)]">홈 화면에 추가</strong> 또는{" "}
                      <strong className="text-[var(--text-main)]">앱 설치</strong>를 누릅니다.
                    </li>
                    <li>
                      <strong className="text-[var(--text-main)]">설치</strong>를 누르면 스마트폰 바탕화면에 바로가기가 생성됩니다.
                    </li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-main)] space-y-2">
                    <p className="font-bold flex items-center gap-2 text-[var(--accent-primary)]">
                      <Monitor className="w-4 h-4 shrink-0" />
                      컴퓨터 바탕화면 추가 (크롬 · 엣지)
                    </p>
                    <ol className="list-decimal list-inside space-y-1.5 text-[var(--text-muted)]">
                      <li>
                        배포된 교회 전용 주소를 크롬 또는 엣지 새 창에서 엽니다.
                      </li>
                      <li>
                        오른쪽 위 주소창 끝의 <strong className="text-[var(--text-main)]">설치 아이콘(모니터+화살표)</strong>을 누르거나,
                      </li>
                      <li>
                        오른쪽 위 <strong className="text-[var(--text-main)]">점 3개(⋮) → 전송, 저장 및 공유 → 주보스튜디오 설치</strong>를 누르면 바탕화면에 바로가기가 생깁니다.
                      </li>
                    </ol>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--notice-bg)] border border-[var(--notice-border)] text-xs text-[var(--notice-text)] leading-relaxed">
                    <strong>안내:</strong> 미리보기 화면 안에서는 브라우저 보안 정책상 자동 설치 창이 열리지 않을 수 있습니다. 배포된 주소를 일반 브라우저 탭에서 열면 버튼 한 번으로 바로 설치됩니다.
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[46px] rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-sm font-bold hover:bg-[var(--accent-primary-hover)] transition-colors"
            >
              확인했습니다
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#7A4414] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>오프라인 상태입니다 — AI 분석과 음성 생성은 인터넷 연결 시 작동합니다.</span>
    </div>
  );
};
