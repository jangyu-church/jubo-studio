import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { getSceneLeadSilence } from "../services/api";
import type { BulletinScene, ProjectConfig } from "../types";
import {
  buildTimeline,
  getCanvasDimensions,
  preloadSceneMedia,
  renderFrameAtTime,
  type LoadedMediaMap,
  type TimelinePlan,
} from "./canvasRenderer";

const AUDIO_SAMPLE_RATE = 48000;
const AUDIO_CHANNELS = 2;

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const commaIdx = dataUrl.indexOf(",");
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Generates a gentle, warm sanctuary piano/pad chord progression for subtle background ambiance.
 * Pure Web Audio synthesis so it requires zero external files and works seamlessly in offline/export rendering.
 */
function renderWarmSanctuaryBgm(
  offlineCtx: OfflineAudioContext,
  totalDuration: number,
  bgmFadeInDelay = 0
) {
  // Warm peaceful hymn-like progression: Cmaj7 -> G/B -> Am7 -> Fmaj7
  const chords = [
    [130.81, 261.63, 329.63, 392.0], // C3, C4, E4, G4
    [123.47, 246.94, 293.66, 392.0], // B2, B3, D4, G4
    [110.0, 220.0, 261.63, 329.63], // A2, A3, C4, E4
    [87.31, 174.61, 261.63, 329.63], // F2, F3, C4, E4
  ];

  const masterGain = offlineCtx.createGain();
  const safeDelay = Math.min(Math.max(0, bgmFadeInDelay), Math.max(0, totalDuration - 1));
  masterGain.gain.setValueAtTime(0.0001, 0);
  if (safeDelay > 0.05) {
    masterGain.gain.setValueAtTime(0.0001, safeDelay);
  }
  masterGain.gain.linearRampToValueAtTime(
    0.065,
    Math.min(safeDelay + 1.4, totalDuration * 0.25)
  );
  if (totalDuration > 2.2) {
    masterGain.gain.setValueAtTime(0.065, Math.max(safeDelay + 1.5, totalDuration - 1.6));
    masterGain.gain.linearRampToValueAtTime(0.0001, totalDuration);
  }

  const lowpass = offlineCtx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 950;
  lowpass.connect(masterGain);
  masterGain.connect(offlineCtx.destination);

  const chordDur = 4.2;
  let t = 0;
  let chordIdx = 0;

  while (t < totalDuration) {
    const notes = chords[chordIdx % chords.length];
    const segEnd = Math.min(totalDuration, t + chordDur + 0.5);

    for (const freq of notes) {
      const osc = offlineCtx.createOscillator();
      const noteGain = offlineCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);

      noteGain.gain.setValueAtTime(0.0001, t);
      noteGain.gain.linearRampToValueAtTime(0.22, t + 0.7);
      noteGain.gain.setValueAtTime(0.2, Math.max(t + 0.8, segEnd - 0.9));
      noteGain.gain.linearRampToValueAtTime(0.0001, segEnd);

      osc.connect(noteGain);
      noteGain.connect(lowpass);

      osc.start(t);
      osc.stop(segEnd + 0.05);
    }

    t += chordDur;
    chordIdx++;
  }
}

export async function renderTimelineAudioBuffer(
  scenes: BulletinScene[],
  timeline: TimelinePlan,
  bgmEnabled: boolean
): Promise<AudioBuffer> {
  const safeDuration = Math.max(1, timeline.totalDuration);
  const frameCount = Math.ceil(safeDuration * AUDIO_SAMPLE_RATE);
  const offlineCtx = new OfflineAudioContext(AUDIO_CHANNELS, frameCount, AUDIO_SAMPLE_RATE);

  if (bgmEnabled) {
    // Keep the very beginning quiet if an intro lead silence is set, then gently swell BGM in
    const firstScene = scenes[0];
    const introLead =
      firstScene?.role === "intro" ? Math.max(0, getSceneLeadSilence(firstScene) * 0.65) : 0;
    renderWarmSanctuaryBgm(offlineCtx, safeDuration, introLead);
  }

  for (const entry of timeline.entries) {
    const scene = scenes[entry.index];
    if (!scene?.audioDataUrl) continue;

    try {
      const rawBuf = dataUrlToArrayBuffer(scene.audioDataUrl);
      const decoded = await offlineCtx.decodeAudioData(rawBuf.slice(0));
      const source = offlineCtx.createBufferSource();
      source.buffer = decoded;

      const gain = offlineCtx.createGain();
      gain.gain.value = 1.0;
      source.connect(gain);
      gain.connect(offlineCtx.destination);

      // Respect configured lead silence (e.g., 1.5s–2.0s quiet opening for intro)
      const leadSilence = getSceneLeadSilence(scene);
      const startAt = entry.startTime + leadSilence;
      if (startAt < safeDuration) {
        source.start(startAt);
      }
    } catch (err) {
      console.warn(`Failed to decode audio for scene ${entry.index}:`, err);
    }
  }

  return offlineCtx.startRendering();
}

export interface ExportProgress {
  phase: "preparing" | "encoding" | "finalizing";
  percent: number;
  message: string;
}

export interface ExportResult {
  blob: Blob;
  extension: "mp4" | "webm";
  mimeType: string;
}

async function seekVideoElements(
  mediaMap: LoadedMediaMap,
  timeline: TimelinePlan,
  currentTime: number
) {
  for (const entry of timeline.entries) {
    if (currentTime >= entry.startTime - 0.1 && currentTime <= entry.endTime + 0.1) {
      const media = mediaMap.get(entry.scene.id);
      if (media?.kind === "video") {
        const video = media.element as HTMLVideoElement;
        const vidDur = video.duration && Number.isFinite(video.duration) ? video.duration : 10;
        const target = Math.max(0, (currentTime - entry.startTime) % vidDur);
        if (Math.abs(video.currentTime - target) > 0.04) {
          await new Promise<void>((resolve) => {
            const done = () => {
              video.removeEventListener("seeked", done);
              resolve();
            };
            video.addEventListener("seeked", done, { once: true });
            video.currentTime = target;
            setTimeout(done, 120);
          });
        }
      }
    }
  }
}

async function pickSupportedVideoCodec(
  width: number,
  height: number,
  fps: number
): Promise<string | null> {
  if (typeof VideoEncoder === "undefined") return null;
  const candidates = ["avc1.640028", "avc1.4d0028", "avc1.420028", "avc1.42E01E"];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: 5_000_000,
        framerate: fps,
      });
      if (support.supported) return codec;
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function isAacAudioSupported(): Promise<boolean> {
  if (typeof AudioEncoder === "undefined") return false;
  try {
    const support = await AudioEncoder.isConfigSupported({
      codec: "mp4a.40.2",
      sampleRate: AUDIO_SAMPLE_RATE,
      numberOfChannels: AUDIO_CHANNELS,
      bitrate: 128_000,
    });
    return Boolean(support.supported);
  } catch {
    return false;
  }
}

async function exportWithWebCodecsMp4(
  scenes: BulletinScene[],
  config: ProjectConfig,
  timeline: TimelinePlan,
  mediaMap: LoadedMediaMap,
  mixedAudio: AudioBuffer,
  videoCodec: string,
  includeAudio: boolean,
  onProgress: (p: ExportProgress) => void
): Promise<ExportResult> {
  const { width, height } = getCanvasDimensions(config.aspectRatio);
  const fps = 30;
  const totalFrames = Math.max(1, Math.ceil(timeline.totalDuration * fps));

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width,
      height,
    },
    ...(includeAudio
      ? {
          audio: {
            codec: "aac",
            numberOfChannels: AUDIO_CHANNELS,
            sampleRate: AUDIO_SAMPLE_RATE,
          },
        }
      : {}),
    fastStart: "in-memory",
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: videoCodec,
    width,
    height,
    bitrate: 5_000_000,
    framerate: fps,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (includeAudio) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: "mp4a.40.2",
      numberOfChannels: AUDIO_CHANNELS,
      sampleRate: AUDIO_SAMPLE_RATE,
      bitrate: 128_000,
    });

    // Encode mixed stereo audio buffer in 1024-sample planar chunks
    const chunkSamples = 4096;
    const totalSamples = mixedAudio.length;
    const ch0 = mixedAudio.getChannelData(0);
    const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;

    for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
      if (encodeError) throw encodeError;
      const frames = Math.min(chunkSamples, totalSamples - offset);
      const planar = new Float32Array(frames * 2);
      planar.set(ch0.subarray(offset, offset + frames), 0);
      planar.set(ch1.subarray(offset, offset + frames), frames);

      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate: AUDIO_SAMPLE_RATE,
        numberOfFrames: frames,
        numberOfChannels: AUDIO_CHANNELS,
        timestamp: Math.round((offset / AUDIO_SAMPLE_RATE) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("브라우저 캔버스를 초기화하지 못했습니다.");
  }

  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (encodeError) throw encodeError;

    const timeSec = frameIdx / fps;
    await seekVideoElements(mediaMap, timeline, timeSec);
    renderFrameAtTime(ctx, timeline, timeSec, config, mediaMap);

    const frame = new VideoFrame(canvas, {
      timestamp: frameIdx * frameDurationUs,
      duration: frameDurationUs,
    });

    const keyFrame = frameIdx % (fps * 2) === 0;
    videoEncoder.encode(frame, { keyFrame });
    frame.close();

    // Backpressure management + UI progress yield
    if (videoEncoder.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 8));
    }

    if (frameIdx % 6 === 0 || frameIdx === totalFrames - 1) {
      const pct = Math.min(94, Math.round(15 + (frameIdx / totalFrames) * 79));
      onProgress({
        phase: "encoding",
        percent: pct,
        message: `고화질 MP4 영상을 합성하고 있습니다... (${pct}%)`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress({
    phase: "finalizing",
    percent: 96,
    message: "음성과 영상을 MP4 파일로 마무리하는 중입니다...",
  });

  await videoEncoder.flush();
  videoEncoder.close();

  if (audioEncoder) {
    await audioEncoder.flush();
    audioEncoder.close();
  }

  if (encodeError) throw encodeError;

  muxer.finalize();
  const blob = new Blob([target.buffer], { type: "video/mp4" });
  onProgress({ phase: "finalizing", percent: 100, message: "MP4 영상이 완성되었습니다!" });

  return {
    blob,
    extension: "mp4",
    mimeType: "video/mp4",
  };
}

async function exportWithMediaRecorder(
  config: ProjectConfig,
  timeline: TimelinePlan,
  mediaMap: LoadedMediaMap,
  mixedAudio: AudioBuffer,
  onProgress: (p: ExportProgress) => void
): Promise<ExportResult> {
  const { width, height } = getCanvasDimensions(config.aspectRatio);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("캔버스 초기화 실패");

  const mimeCandidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const selectedMime =
    mimeCandidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ||
    "video/webm";

  const stream = canvas.captureStream(30);
  const audioCtx = new AudioContext({ sampleRate: AUDIO_SAMPLE_RATE });
  const audioDest = audioCtx.createMediaStreamDestination();
  const source = audioCtx.createBufferSource();
  source.buffer = mixedAudio;
  source.connect(audioDest);

  audioDest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));

  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime }));
    };
  });

  recorder.start(250);
  source.start(0);
  const startPerf = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - startPerf) / 1000;
      if (elapsed >= timeline.totalDuration) {
        renderFrameAtTime(ctx, timeline, timeline.totalDuration, config, mediaMap);
        resolve();
        return;
      }
      renderFrameAtTime(ctx, timeline, elapsed, config, mediaMap);
      const pct = Math.min(95, Math.round(15 + (elapsed / timeline.totalDuration) * 80));
      onProgress({
        phase: "encoding",
        percent: pct,
        message: `영상을 녹화·합성하고 있습니다... (${pct}%)`,
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  recorder.stop();
  try {
    source.stop();
  } catch {
    // already stopped
  }
  await audioCtx.close();

  const blob = await stopped;
  onProgress({ phase: "finalizing", percent: 100, message: "영상이 완성되었습니다!" });

  const isMp4 = selectedMime.includes("mp4");
  return {
    blob,
    extension: isMp4 ? "mp4" : "webm",
    mimeType: selectedMime,
  };
}

export async function exportBulletinVideo(
  scenes: BulletinScene[],
  config: ProjectConfig,
  onProgress: (p: ExportProgress) => void
): Promise<ExportResult> {
  onProgress({
    phase: "preparing",
    percent: 4,
    message: "한글 글꼴과 배경 이미지를 준비하고 있습니다...",
  });

  await document.fonts.ready;
  const timeline = buildTimeline(scenes);
  const mediaMap = await preloadSceneMedia(scenes);

  onProgress({
    phase: "preparing",
    percent: 12,
    message: "한국어 내레이션 오디오를 합성하고 있습니다...",
  });

  const mixedAudio = await renderTimelineAudioBuffer(scenes, timeline, config.bgmEnabled);
  const { width, height } = getCanvasDimensions(config.aspectRatio);

  const videoCodec = await pickSupportedVideoCodec(width, height, 30);
  const aacOk = await isAacAudioSupported();

  if (videoCodec) {
    try {
      return await exportWithWebCodecsMp4(
        scenes,
        config,
        timeline,
        mediaMap,
        mixedAudio,
        videoCodec,
        aacOk,
        onProgress
      );
    } catch (err) {
      console.warn("WebCodecs MP4 export failed, falling back to MediaRecorder:", err);
    }
  }

  return exportWithMediaRecorder(config, timeline, mediaMap, mixedAudio, onProgress);
}
