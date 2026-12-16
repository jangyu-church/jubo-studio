import { PRESET_MAP, THEME_MAP } from "../data/presets";
import type { AspectRatio, BulletinScene, ProjectConfig } from "../types";
import { getSceneDuration } from "../services/api";

export interface TimelineEntry {
  scene: BulletinScene;
  index: number;
  announcementNumber: number;
  startTime: number;
  endTime: number;
  duration: number;
}

export interface TimelinePlan {
  entries: TimelineEntry[];
  totalDuration: number;
}

export type LoadedMediaMap = Map<
  string,
  {
    kind: "image" | "video";
    element: HTMLImageElement | HTMLVideoElement;
    width: number;
    height: number;
  }
>;

export function getCanvasDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  return aspectRatio === "16:9" ? { width: 1280, height: 720 } : { width: 720, height: 1280 };
}

export function buildTimeline(scenes: BulletinScene[]): TimelinePlan {
  const entries: TimelineEntry[] = [];
  let cursor = 0;
  let announcementCount = 0;

  scenes.forEach((scene, index) => {
    const duration = getSceneDuration(scene);
    const isRegular = !scene.role || scene.role === "announcement";
    if (isRegular) {
      announcementCount += 1;
    }
    entries.push({
      scene,
      index,
      announcementNumber: isRegular ? announcementCount : 0,
      startTime: cursor,
      endTime: cursor + duration,
      duration,
    });
    cursor += duration;
  });

  return {
    entries,
    totalDuration: cursor,
  };
}

export function getSceneMediaUrl(scene: BulletinScene): { url: string; kind: "image" | "video" } {
  if (scene.customMediaUrl && scene.customMediaType) {
    return { url: scene.customMediaUrl, kind: scene.customMediaType };
  }
  const preset = PRESET_MAP[scene.backgroundPresetId] ?? PRESET_MAP.worship;
  return { url: preset.imageUrl, kind: "image" };
}

export async function preloadSceneMedia(scenes: BulletinScene[]): Promise<LoadedMediaMap> {
  const map: LoadedMediaMap = new Map();

  await Promise.all(
    scenes.map(async (scene) => {
      const { url, kind } = getSceneMediaUrl(scene);
      if (kind === "video") {
        const video = await loadVideoElement(url).catch(() => null);
        if (video) {
          map.set(scene.id, {
            kind: "video",
            element: video,
            width: video.videoWidth || 1280,
            height: video.videoHeight || 720,
          });
          return;
        }
      }

      const img = await loadImageElement(url).catch(() => null);
      if (img) {
        map.set(scene.id, {
          kind: "image",
          element: img,
          width: img.naturalWidth || 1280,
          height: img.naturalHeight || 720,
        });
      }
    })
  );

  return map;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function loadVideoElement(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.loop = true;
    const onLoaded = () => {
      cleanup();
      resolve(video);
    };
    const onError = () => {
      cleanup();
      reject(new Error(`Failed to load video: ${src}`));
    };
    const cleanup = () => {
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("loadeddata", onLoaded);
    video.addEventListener("error", onError);
    video.src = src;
    video.load();
  });
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutSine(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

function wrapKoreanText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const rawLines = text.split("\n");
  const result: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const words = trimmed.split(/\s+/);
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          result.push(currentLine);
          currentLine = "";
        }
        // If a single token is wider than maxWidth, split by character cleanly
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              result.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }

    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result;
}

function drawBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  entry: TimelineEntry,
  localTime: number,
  width: number,
  height: number,
  mediaMap: LoadedMediaMap,
  alpha: number
) {
  if (alpha <= 0.001) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  const progress = Math.max(0, Math.min(1, localTime / Math.max(entry.duration, 0.1)));
  const eased = easeInOutSine(progress);
  const isVeoSlideMode = entry.scene.backgroundStyle === "veo" && entry.scene.customMediaType !== "video";

  const media = mediaMap.get(entry.scene.id);

  if (media) {
    const srcW = media.width;
    const srcH = media.height;
    const baseScale = Math.max(width / srcW, height / srcH);

    // Subtle Ken Burns motion; slightly richer camera drift when in cinematic slide mode
    const zoomAmp = isVeoSlideMode ? 0.13 : 0.09;
    const panAmp = isVeoSlideMode ? 0.045 : 0.03;

    let scaleMultiplier = 1.04;
    let offsetX = 0;
    let offsetY = 0;

    switch (entry.scene.motion) {
      case "zoom-in":
        scaleMultiplier = 1.0 + zoomAmp * eased;
        offsetY = -height * 0.012 * eased;
        break;
      case "zoom-out":
        scaleMultiplier = 1.0 + zoomAmp * (1 - eased);
        offsetY = height * 0.012 * (1 - eased);
        break;
      case "pan-right":
        scaleMultiplier = 1.0 + zoomAmp * 0.85;
        offsetX = -width * panAmp + width * panAmp * 2 * eased;
        break;
      case "pan-left":
        scaleMultiplier = 1.0 + zoomAmp * 0.85;
        offsetX = width * panAmp - width * panAmp * 2 * eased;
        break;
    }

    const drawW = srcW * baseScale * scaleMultiplier;
    const drawH = srcH * baseScale * scaleMultiplier;
    const drawX = (width - drawW) / 2 + offsetX;
    const drawY = (height - drawH) / 2 + offsetY;

    ctx.drawImage(media.element, drawX, drawY, drawW, drawH);
  } else {
    // Graceful warm sanctuary navy-ivory gradient fallback
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, "#1A2E4C");
    grad.addColorStop(0.55, "#2F4568");
    grad.addColorStop(1, "#8A6D43");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Gentle warm sunlight shimmer particles in cinematic slide mode (Veo auto-slide fallback)
  if (isVeoSlideMode) {
    ctx.save();
    const glowX = width * (0.25 + 0.5 * eased);
    const glowY = height * 0.24;
    const glow = ctx.createRadialGradient(glowX, glowY, 10, glowX, glowY, width * 0.45);
    glow.addColorStop(0, "rgba(255, 240, 200, 0.16)");
    glow.addColorStop(0.5, "rgba(255, 228, 170, 0.06)");
    glow.addColorStop(1, "rgba(255, 228, 170, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Subtle slow-floating golden bokeh motes
    for (let i = 0; i < 12; i++) {
      const seed = (entry.index + 1) * 31 + i * 17;
      const px = ((seed * 97) % 100) / 100;
      const py = ((seed * 53) % 70) / 100;
      const driftX = Math.sin(localTime * 0.45 + i) * 18;
      const driftY = -localTime * (8 + (i % 4) * 3);
      const x = (px * width + driftX + width) % width;
      const y = (py * height + driftY + height * 0.72) % (height * 0.72);
      const radius = 2.5 + (i % 4) * 2;
      const moteAlpha = (0.12 + 0.14 * Math.sin(localTime * 1.1 + i * 1.7)) * alpha;

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 244, 214, ${Math.max(0, moteAlpha).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawCenteredBookendOverlay(
  ctx: CanvasRenderingContext2D,
  entry: TimelineEntry,
  localTime: number,
  width: number,
  height: number,
  config: ProjectConfig,
  alpha: number
) {
  const isPortrait = config.aspectRatio === "9:16";
  const isLarge = config.subtitleSize === "large";
  const isIntro = entry.scene.role === "intro";
  const theme = THEME_MAP[config.theme] ?? THEME_MAP.classic;
  const scrimRgb = theme.videoScrimRgb;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Rich balanced sanctuary veil for centered title & blessing cards
  const veil = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.08,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.78
  );
  veil.addColorStop(0, `rgba(${scrimRgb}, 0.62)`);
  veil.addColorStop(0.65, `rgba(${scrimRgb}, 0.78)`);
  veil.addColorStop(1, `rgba(${scrimRgb}, 0.9)`);
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative inner frame border
  const frameInset = isPortrait ? 34 : 46;
  ctx.strokeStyle = `rgba(250, 247, 242, 0.16)`;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(frameInset, frameInset + 36, width - frameInset * 2, height - frameInset * 2 - 48);

  // Gentle entrance reveal
  const enterProgress = easeOutCubic(Math.min(1, localTime / 0.75));
  const slideOffset = (1 - enterProgress) * 20;
  ctx.globalAlpha = alpha * enterProgress;

  const padX = isPortrait ? 64 : 130;
  const maxTextWidth = width - padX * 2;

  const kickerFontSize = isPortrait ? (isLarge ? 26 : 23) : isLarge ? 25 : 22;
  const titleFontSize = isPortrait ? (isLarge ? 56 : 50) : isLarge ? 60 : 54;
  const subtitleFontSize = isPortrait ? (isLarge ? 35 : 30) : isLarge ? 34 : 29;
  const footerFontSize = isPortrait ? (isLarge ? 26 : 23) : isLarge ? 25 : 22;

  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  const centerX = width / 2;

  const kickerText = isIntro
    ? entry.scene.details?.trim() || config.bulletinDate || "주일예배 안내"
    : entry.scene.categoryLabel || "주일 교회 소식 마침";

  ctx.font = `700 ${titleFontSize}px "Noto Serif KR", Georgia, serif`;
  const titleLines = wrapKoreanText(
    ctx,
    entry.scene.title || (isIntro ? `${config.churchName || "우리 교회"} 주일 소식` : "은혜로운 한 주 되세요"),
    maxTextWidth
  ).slice(0, 2);

  ctx.font = `500 ${subtitleFontSize}px "Noto Sans KR", sans-serif`;
  const subtitleLines = wrapKoreanText(ctx, entry.scene.subtitle || "", maxTextWidth).slice(0, 4);

  const footerText = isIntro
    ? ""
    : entry.scene.details?.trim() || config.churchName || "우리 교회";

  const kickerH = kickerFontSize * 1.35;
  const titleLineH = titleFontSize * 1.28;
  const subtitleLineH = subtitleFontSize * 1.5;
  const footerH = footerText ? footerFontSize * 1.4 + 26 : 0;

  const totalH =
    kickerH +
    18 +
    titleLines.length * titleLineH +
    36 +
    (subtitleLines.length > 0 ? subtitleLines.length * subtitleLineH : 0) +
    footerH;

  let cursorY = (height - totalH) / 2 + 12 + slideOffset;

  ctx.shadowColor = "rgba(7, 13, 24, 0.72)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 2;

  // 1. Kicker
  ctx.font = `600 ${kickerFontSize}px "Noto Sans KR", sans-serif`;
  ctx.fillStyle = theme.videoKickerHex;
  ctx.fillText(kickerText, centerX, cursorY);
  cursorY += kickerH + 18;

  // 2. Centered Serif Title
  ctx.font = `700 ${titleFontSize}px "Noto Serif KR", Georgia, serif`;
  ctx.fillStyle = theme.videoTitleHex;
  for (const line of titleLines) {
    ctx.fillText(line, centerX, cursorY);
    cursorY += titleLineH;
  }

  // 3. Centered Accent Hairline Rule
  cursorY += 12;
  ctx.shadowBlur = 0;
  ctx.fillStyle = theme.videoKickerHex;
  const ruleW = 84;
  ctx.fillRect(centerX - ruleW / 2, cursorY, ruleW, 3);
  cursorY += 24;

  // 4. Centered Greeting / Blessing Subtitle
  ctx.shadowColor = "rgba(7, 13, 24, 0.75)";
  ctx.shadowBlur = 14;
  ctx.font = `500 ${subtitleFontSize}px "Noto Sans KR", sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  for (const line of subtitleLines) {
    ctx.fillText(line, centerX, cursorY);
    cursorY += subtitleLineH;
  }

  // 5. Church signature on ending card
  if (footerText) {
    cursorY += 26;
    ctx.font = `600 ${footerFontSize}px "Noto Serif KR", Georgia, serif`;
    ctx.fillStyle = theme.videoDetailHex;
    ctx.fillText(footerText, centerX, cursorY);
  }

  ctx.restore();
}

function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  entry: TimelineEntry,
  localTime: number,
  width: number,
  height: number,
  config: ProjectConfig,
  alpha: number
) {
  if (alpha <= 0.001) return;

  if (entry.scene.role === "intro" || entry.scene.role === "outro") {
    drawCenteredBookendOverlay(ctx, entry, localTime, width, height, config, alpha);
    return;
  }

  const isPortrait = config.aspectRatio === "9:16";
  const isLarge = config.subtitleSize === "large";
  const theme = THEME_MAP[config.theme] ?? THEME_MAP.classic;
  const scrimRgb = theme.videoScrimRgb;

  // Measured contrast scrim (top subtle vignette + lower strong readable theme gradient)
  ctx.save();
  ctx.globalAlpha = alpha;

  const topScrim = ctx.createLinearGradient(0, 0, 0, height * 0.2);
  topScrim.addColorStop(0, `rgba(${scrimRgb}, 0.56)`);
  topScrim.addColorStop(1, `rgba(${scrimRgb}, 0)`);
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, height * 0.22);

  const bottomScrimStart = isPortrait ? height * 0.42 : height * 0.36;
  const bottomScrim = ctx.createLinearGradient(0, bottomScrimStart, 0, height);
  bottomScrim.addColorStop(0, `rgba(${scrimRgb}, 0)`);
  bottomScrim.addColorStop(0.32, `rgba(${scrimRgb}, 0.6)`);
  bottomScrim.addColorStop(0.72, `rgba(${scrimRgb}, 0.86)`);
  bottomScrim.addColorStop(1, `rgba(${scrimRgb}, 0.95)`);
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, bottomScrimStart, width, height - bottomScrimStart);

  // Subtle entrance motion (gentle slide-up + fade-in over first 0.55s)
  const enterProgress = easeOutCubic(Math.min(1, localTime / 0.55));
  const slideOffset = (1 - enterProgress) * 18;
  const textAlpha = alpha * enterProgress;
  ctx.globalAlpha = textAlpha;

  const padX = isPortrait ? 56 : 84;
  const maxTextWidth = width - padX * 2;
  const bottomMargin = isPortrait ? 108 : 66;

  // Typography scale
  const categoryFontSize = isPortrait ? (isLarge ? 25 : 22) : isLarge ? 23 : 20;
  const titleFontSize = isPortrait ? (isLarge ? 48 : 42) : isLarge ? 48 : 42;
  const subtitleFontSize = isPortrait ? (isLarge ? 34 : 29) : isLarge ? 32 : 27;
  const detailsFontSize = isPortrait ? (isLarge ? 25 : 22) : isLarge ? 24 : 21;

  ctx.textBaseline = "top";
  ctx.textAlign = isPortrait ? "center" : "left";
  const anchorX = isPortrait ? width / 2 : padX;

  // Measure lines bottom-up so block never clips off-canvas
  ctx.font = `600 ${titleFontSize}px "Noto Serif KR", Georgia, serif`;
  const titleLines = wrapKoreanText(ctx, entry.scene.title || "교회 소식", maxTextWidth).slice(0, 2);

  ctx.font = `500 ${subtitleFontSize}px "Noto Sans KR", sans-serif`;
  const subtitleLines = wrapKoreanText(ctx, entry.scene.subtitle || "", maxTextWidth).slice(0, 5);

  const hasDetails = Boolean(entry.scene.details?.trim());
  ctx.font = `500 ${detailsFontSize}px "Noto Sans KR", sans-serif`;
  const detailLines = hasDetails ? wrapKoreanText(ctx, entry.scene.details.trim(), maxTextWidth).slice(0, 2) : [];

  const categoryHeight = categoryFontSize * 1.3;
  const titleLineHeight = titleFontSize * 1.28;
  const subtitleLineHeight = subtitleFontSize * 1.46;
  const detailLineHeight = detailsFontSize * 1.4;

  const totalBlockHeight =
    categoryHeight +
    12 +
    titleLines.length * titleLineHeight +
    18 +
    (subtitleLines.length > 0 ? subtitleLines.length * subtitleLineHeight + 16 : 0) +
    (detailLines.length > 0 ? detailLines.length * detailLineHeight + 10 : 0);

  let cursorY = height - bottomMargin - totalBlockHeight + slideOffset;

  ctx.shadowColor = "rgba(7, 13, 24, 0.65)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 2;

  // 1. Category label (clean unboxed theme accent kicker)
  ctx.font = `600 ${categoryFontSize}px "Noto Sans KR", sans-serif`;
  ctx.fillStyle = theme.videoKickerHex;
  const displayNum = entry.announcementNumber > 0 ? entry.announcementNumber : entry.index + 1;
  const kickerText = `${String(displayNum).padStart(2, "0")} · ${entry.scene.categoryLabel || "교회 소식"}`;
  ctx.fillText(kickerText, anchorX, cursorY);
  cursorY += categoryHeight + 10;

  // 2. Scene Title (Noto Serif KR)
  ctx.font = `700 ${titleFontSize}px "Noto Serif KR", Georgia, serif`;
  ctx.fillStyle = theme.videoTitleHex;
  for (const line of titleLines) {
    ctx.fillText(line, anchorX, cursorY);
    cursorY += titleLineHeight;
  }

  // Subtle themed hairline rule
  cursorY += 6;
  ctx.shadowBlur = 0;
  ctx.fillStyle = theme.videoKickerHex;
  const ruleW = 56;
  const ruleX = isPortrait ? (width - ruleW) / 2 : padX;
  ctx.fillRect(ruleX, cursorY, ruleW, 2.5);
  cursorY += 16;

  // 3. Main Korean Subtitle
  ctx.shadowColor = "rgba(7, 13, 24, 0.72)";
  ctx.shadowBlur = 12;
  ctx.font = `500 ${subtitleFontSize}px "Noto Sans KR", sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  for (const line of subtitleLines) {
    ctx.fillText(line, anchorX, cursorY);
    cursorY += subtitleLineHeight;
  }

  // 4. Date / Time / Place detail line
  if (detailLines.length > 0) {
    cursorY += 12;
    ctx.font = `500 ${detailsFontSize}px "Noto Sans KR", sans-serif`;
    ctx.fillStyle = theme.videoDetailHex;
    for (const line of detailLines) {
      ctx.fillText(line, anchorX, cursorY);
      cursorY += detailLineHeight;
    }
  }

  ctx.restore();
}

function drawChromeOverlay(
  ctx: CanvasRenderingContext2D,
  timeline: TimelinePlan,
  currentTime: number,
  width: number,
  config: ProjectConfig
) {
  const isPortrait = config.aspectRatio === "9:16";
  const padX = isPortrait ? 44 : 64;
  const topY = isPortrait ? 44 : 34;

  ctx.save();

  // Top progress segments (clean thin bars)
  const count = timeline.entries.length;
  const gap = 8;
  const totalBarW = width - padX * 2;
  const segW = count > 0 ? (totalBarW - gap * (count - 1)) / count : totalBarW;

  const theme = THEME_MAP[config.theme] ?? THEME_MAP.classic;

  for (let i = 0; i < count; i++) {
    const seg = timeline.entries[i];
    const x = padX + i * (segW + gap);
    ctx.fillStyle = "rgba(250, 247, 242, 0.28)";
    ctx.fillRect(x, topY, segW, 3);

    let fillRatio = 0;
    if (currentTime >= seg.endTime) {
      fillRatio = 1;
    } else if (currentTime > seg.startTime) {
      fillRatio = (currentTime - seg.startTime) / Math.max(seg.duration, 0.01);
    }

    if (fillRatio > 0) {
      ctx.fillStyle = theme.videoKickerHex;
      ctx.fillRect(x, topY, segW * fillRatio, 3);
    }
  }

  // Church name & bulletin date header
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.shadowColor = "rgba(7, 13, 24, 0.65)";
  ctx.shadowBlur = 10;
  ctx.font = `600 ${isPortrait ? 22 : 20}px "Noto Serif KR", Georgia, serif`;
  ctx.fillStyle = theme.videoTitleHex;
  const headerLabel = [config.churchName.trim(), config.bulletinDate.trim()]
    .filter(Boolean)
    .join("  ·  ");
  ctx.fillText(headerLabel || "우리 교회 주보 소식", padX, topY + 18);

  ctx.restore();
}

export function renderFrameAtTime(
  ctx: CanvasRenderingContext2D,
  timeline: TimelinePlan,
  currentTime: number,
  config: ProjectConfig,
  mediaMap: LoadedMediaMap
): number {
  const { width, height } = getCanvasDimensions(config.aspectRatio);
  const theme = THEME_MAP[config.theme] ?? THEME_MAP.classic;

  // Fill themed dark backdrop
  ctx.fillStyle = theme.videoBackdropHex;
  ctx.fillRect(0, 0, width, height);

  if (timeline.entries.length === 0) {
    return 0;
  }

  const clampedTime = Math.max(0, Math.min(currentTime, timeline.totalDuration));
  let activeIndex = timeline.entries.findIndex(
    (entry) => clampedTime >= entry.startTime && clampedTime < entry.endTime
  );
  if (activeIndex === -1) {
    activeIndex = timeline.entries.length - 1;
  }

  const currentEntry = timeline.entries[activeIndex];
  const localTime = clampedTime - currentEntry.startTime;
  const fadeDuration = 0.65;

  // Cross-fade from previous scene during first 0.65s of a new scene
  if (activeIndex > 0 && localTime < fadeDuration) {
    const prevEntry = timeline.entries[activeIndex - 1];
    const blend = easeInOutSine(localTime / fadeDuration);

    drawBackgroundLayer(
      ctx,
      prevEntry,
      prevEntry.duration,
      width,
      height,
      mediaMap,
      1 - blend
    );
    drawBackgroundLayer(ctx, currentEntry, localTime, width, height, mediaMap, blend);

    drawTextOverlay(ctx, prevEntry, prevEntry.duration, width, height, config, 1 - blend);
    drawTextOverlay(ctx, currentEntry, localTime, width, height, config, blend);
  } else {
    drawBackgroundLayer(ctx, currentEntry, localTime, width, height, mediaMap, 1);
    drawTextOverlay(ctx, currentEntry, localTime, width, height, config, 1);
  }

  drawChromeOverlay(ctx, timeline, clampedTime, width, config);

  // Smooth fade-in at video start and fade-out at video end
  if (clampedTime < 0.4) {
    const fadeIn = 1 - clampedTime / 0.4;
    ctx.fillStyle = `rgba(16, 26, 44, ${fadeIn.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  } else if (timeline.totalDuration - clampedTime < 0.6) {
    const fadeOut = 1 - (timeline.totalDuration - clampedTime) / 0.6;
    ctx.fillStyle = `rgba(16, 26, 44, ${Math.max(0, fadeOut).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }

  return activeIndex;
}
