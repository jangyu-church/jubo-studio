import type {
  AnalysisModelId,
  BackgroundPreset,
  MotionStyle,
  SceneCategory,
  ThemeId,
  ThemeOption,
  VoiceOption,
} from "../types";

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "classic",
    name: "클래식 성전",
    subtitle: "따뜻한 아이보리와 단정한 성전 네이비 · 금빛 포인트",
    swatches: ["#FAF7F2", "#FFFFFF", "#1A2E4C", "#B5893D"],
    videoScrimRgb: "13, 24, 42",
    videoBackdropHex: "#101A2C",
    videoKickerHex: "#E8C988",
    videoTitleHex: "#FAF7F2",
    videoDetailHex: "#E7DEC9",
  },
  {
    id: "olive",
    name: "올리브 서재",
    subtitle: "눈이 편안한 세이지 그린과 깊은 포레스트 그린 톤",
    swatches: ["#EEF2E8", "#FAFBF7", "#1E4331", "#B8501A"],
    videoScrimRgb: "14, 32, 23",
    videoBackdropHex: "#0F2017",
    videoKickerHex: "#D7E4B6",
    videoTitleHex: "#F7FAF3",
    videoDetailHex: "#DCE5D2",
  },
  {
    id: "candlelight",
    name: "따뜻한 촛불",
    subtitle: "포근한 리넨 베이지와 깊은 에스프레소 · 호박빛 감성",
    swatches: ["#F7F1E8", "#FFFDFA", "#4A2B1D", "#B87324"],
    videoScrimRgb: "28, 17, 12",
    videoBackdropHex: "#1C110C",
    videoKickerHex: "#F4C886",
    videoTitleHex: "#FFFBF5",
    videoDetailHex: "#EADBC6",
  },
];

export const THEME_MAP: Record<ThemeId, ThemeOption> = THEME_OPTIONS.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<ThemeId, ThemeOption>
);

export const ANALYSIS_MODEL_OPTIONS: Array<{
  id: AnalysisModelId;
  label: string;
  description: string;
}> = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite (빠름 · 권장)",
    description: "주보 사진·PDF를 약 3~5초 만에 빠르게 분석합니다.",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen (정밀 분석)",
    description: "긴 주보나 복잡한 표를 깊이 분석할 때 적합합니다 (시간이 더 소요될 수 있음).",
  },
];

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: "worship",
    label: "주일예배 · 따스한 성전",
    subtitle: "아침 햇살이 드는 평온한 예배당",
    imageUrl: "/src/assets/images/church_sunday_worship_1797397175222.jpg",
    fallbackGradient: "linear-gradient(135deg, #2C3E5A 0%, #5B6779 50%, #C8A97E 100%)",
  },
  {
    id: "welcome",
    label: "새가족 환영 · 열린 교회 문",
    subtitle: "꽃과 등불이 반기는 따뜻한 마당",
    imageUrl: "/src/assets/images/church_new_family_1797397182554.jpg",
    fallbackGradient: "linear-gradient(135deg, #2F4259 0%, #6D7E73 50%, #DFC39B 100%)",
  },
  {
    id: "event",
    label: "교회 행사 · 가을 교제 마당",
    subtitle: "등불 아래 함께 나누는 기쁨의 자리",
    imageUrl: "/src/assets/images/church_fellowship_event_1797397178278.jpg",
    fallbackGradient: "linear-gradient(135deg, #1E304F 0%, #7C513D 55%, #D99B52 100%)",
  },
  {
    id: "gathering",
    label: "기도회 · 저녁 촛불과 말씀",
    subtitle: "고요한 저녁, 말씀과 기도의 시간",
    imageUrl: "/src/assets/images/church_evening_prayer_1797397179840.jpg",
    fallbackGradient: "linear-gradient(135deg, #142238 0%, #2C4160 55%, #B88B4A 100%)",
  },
  {
    id: "mission",
    label: "선교와 나눔 · 새벽빛 마을",
    subtitle: "이웃을 향해 피어나는 소망의 아침",
    imageUrl: "/src/assets/images/church_mission_hope_1797397178766.jpg",
    fallbackGradient: "linear-gradient(135deg, #2B4162 0%, #6D8794 55%, #E6C79C 100%)",
  },
];

export const PRESET_MAP: Record<SceneCategory, BackgroundPreset> = BACKGROUND_PRESETS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SceneCategory, BackgroundPreset>
);

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: "Kore",
    label: "따뜻한 여성 아나운서",
    description: "자연스럽고 산뜻한 주일 광고 톤",
    stylePrompt:
      "Natural, warm, crisp Korean female broadcast announcer speaking smoothly at a fluent conversational news-brief pace without dragging or long pauses",
  },
  {
    id: "Charon",
    label: "차분한 남성 진행자",
    description: "신뢰감 있고 또렷한 목회 안내 톤",
    stylePrompt:
      "Clear, confident, warm Korean male church announcer speaking smoothly at a natural fluent broadcast pace with crisp articulation and no sluggish pauses",
  },
  {
    id: "Zephyr",
    label: "부드러운 청년 안내",
    description: "맑고 경쾌한 예배 안내 목소리",
    stylePrompt:
      "Bright, polite, articulate Korean announcer speaking fluidly at a lively natural pace suitable for modern church video announcements",
  },
  {
    id: "Puck",
    label: "밝고 반가운 환영 톤",
    description: "행사·새가족 환영에 어울리는 활기찬 톤",
    stylePrompt:
      "Friendly, cheerful, energetic Korean announcer delivering church fellowship announcements at a brisk, natural, engaging pace",
  },
];

export const SPEECH_SPEED_OPTIONS: Array<{
  id: "calm" | "normal" | "brisk";
  label: string;
  promptSuffix: string;
}> = [
  {
    id: "normal",
    label: "자연스럽게 (기본)",
    promptSuffix: "Deliver at a natural, fluent, slightly brisk Korean TV announcer tempo (around 1.15x natural reading flow), keeping transitions crisp with no slow pauses.",
  },
  {
    id: "brisk",
    label: "조금 빠르게 (경쾌)",
    promptSuffix: "Speak briskly and energetically like a lively Korean radio/YouTube host (around 1.25x tempo), concise phrasing, minimal pauses between sentences.",
  },
  {
    id: "calm",
    label: "차분하게 (여유)",
    promptSuffix: "Speak at a comfortable, steady, polite Korean narration pace—clear and gentle, but never overly slow or robotic.",
  },
];

export const MOTION_OPTIONS: Array<{ id: MotionStyle; label: string }> = [
  { id: "zoom-in", label: "부드럽게 확대" },
  { id: "zoom-out", label: "부드럽게 축소" },
  { id: "pan-right", label: "오른쪽으로 이동" },
  { id: "pan-left", label: "왼쪽으로 이동" },
];

export const SAMPLE_BULLETIN_TEXT = `은혜사랑교회 주일 주보 (2026년 12월 20일 주일)

1. 주일예배 및 성탄 감사예배 안내
- 1부 예배: 오전 9시 / 2부 예배: 오전 11시 (본당 2층)
- 다음 주 금요일(12월 25일) 오전 11시에는 온 세대가 함께 드리는 성탄 감사예배가 있습니다. 가족과 이웃을 초청해 함께 기쁨을 나누시기 바랍니다.

2. 새가족 환영
- 오늘 은혜사랑교회에 처음 오신 모든 분들을 주님의 이름으로 진심으로 환영하고 축복합니다.
- 예배 후 1층 새가족실에서 따뜻한 다과와 담임목사님 인사 시간이 준비되어 있습니다.

3. 연말 사랑의 쌀 나눔 바자회
- 일시: 12월 26일(토) 오전 10시 ~ 오후 3시
- 장소: 교회 마당 및 친교실
- 수익금 전액은 지역 내 독거 어르신과 어려운 이웃의 겨울 난방비로 전달됩니다. 성도님들의 많은 관심과 동참을 부탁드립니다.

4. 수요 저녁기도회 및 구역장 모임
- 수요 저녁기도회: 매주 수요일 저녁 7시 30분 (본당)
- 12월 구역장·권찰 모임: 오늘 오후 1시 30분, 교육관 201호에서 진행됩니다.`;
