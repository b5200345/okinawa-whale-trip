import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  collection,
} from 'firebase/firestore';
import * as maplibregl from 'maplibre-gl';
import type {
  GeoJSONSource,
  Map as MLMap,
  Marker as MLMarker,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {
  Home,
  CalendarDays,
  Map as MapIcon,
  Info,
  ListChecks,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Sunset,
  CloudSun,
  Building2,
  Plus,
  Minus,
  Trash2,
  Check,
  ArrowRightLeft,
  Zap,
  Clock,
  Copy,
  X,
  MapPin,
  ShieldAlert,
  Satellite,
  Mountain,
  Crosshair,
  Navigation,
  RefreshCw,
  Utensils,
  ShoppingBag,
  ExternalLink,
  Waves,
  MessageCircle,
  Users,
  Coins,
  Lock,
  Unlock,
  Gamepad2,
  Trophy,
  Camera,
  Play,
  Pause,
  Plane,
  Search,
  BookOpen,
  Eye,
  EyeOff,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import { OkinawaWeatherMarineCard } from '@/src/components/OkinawaWeatherMarineCard';
import {
  RentalGearCard,
  type MemberRentalSelection,
} from '@/src/components/RentalGearCard';

declare const __firebase_config: string | undefined;
declare const __app_id: string | undefined;
declare const __initial_auth_token: string | undefined;

// ============================================================================
// 型別定義
// ============================================================================

interface DayMeta {
  isoDate: string;
  shortDate: string;
  dateLabel: string;
  sunset: string;
}

interface TripGroup {
  id: string;
  label: string;
  dateRange: string;
  fullRange: string;
  memberCount: number;
  daysMeta: DayMeta[];
}

interface Member {
  id: string;
  name: string;
  role: string;
  emoji: string;
  color: string;
  height: number;
  hasCrown: boolean;
  quotes: string[];
}

interface TimelineItem {
  time: string;
  text: string;
  tag?: string;
}

interface BaseTripDay {
  day: number;
  badge: string;
  title: string;
  route: string;
  theme: string;
  hotelShort: string;
  weather: string;
  regionGroup: string;
  highlights: string[];
  timeline: TimelineItem[];
  tips: string[];
}

type TripDay = BaseTripDay & DayMeta;

interface Place {
  id: string;
  zh: string;
  en: string;
  region: string;
  category: string;
  days: string;
  dayNums: number[];
  coords: [number, number];
  isHotel?: boolean;
  hotelBadge?: string;
  phone?: string;
  desc: string;
  query: string;
  mapUrl?: string;
}

interface ChecklistItem {
  id: string;
  cat: string;
  text: string;
  isCustom?: boolean;
}

interface MemberChecklistState {
  checked: Record<string, boolean>;
  custom: ChecklistItem[];
  rental?: MemberRentalSelection;
}

interface MemberClaim {
  groupId: string;
  memberId: string;
  ownerUid: string;
  claimedAt: number;
  customName?: string;
  isNamePublic?: boolean;
}

interface GameScoreEntry {
  groupId: string;
  memberId: string;
  name: string;
  emoji: string;
  score: number;
  updatedAt: number;
}

interface MemberFlightInfo {
  groupId: string;
  memberId: string;
  memberName: string;
  realName?: string;
  arrivalFlight: string;
  arrivalTime: string;
  departureFlight: string;
  departureTime: string;
  checkInNote: string;
  updatedAt: number;
}

interface AppUser {
  uid: string;
}

type MapFilterId = 'naha' | 'all' | 'food' | 'shop' | 1 | 2 | 3 | 4;

// 初始化雲端即時同步服務（同時相容預覽環境與 Vercel 正式部署環境）
function getFirebaseConfig(): FirebaseOptions | null {
  try {
    if (typeof __firebase_config !== 'undefined' && __firebase_config) {
      return JSON.parse(__firebase_config) as FirebaseOptions;
    }
  } catch {
    // 忽略預覽環境變數解析錯誤
  }
  try {
    const env = import.meta?.env;
    if (env?.VITE_FIREBASE_API_KEY && env?.VITE_FIREBASE_PROJECT_ID) {
      return {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      };
    }
  } catch {
    // 忽略非 Vite 環境
  }
  return null;
}

const firebaseConfig = getFirebaseConfig();
const app = firebaseConfig ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;
const appId =
  typeof __app_id !== 'undefined'
    ? __app_id
    : import.meta?.env?.VITE_APP_ID || 'okinawa-whale-trip';

// ============================================================================
// 1. 旅程核心資料 (iDiving 沖繩大翅鯨之旅 · 第 1 團 2 教練 + 7 團員 / 第 2 團 2 教練 + 9 團員)
// ============================================================================

const TRIP_GROUPS: TripGroup[] = [
  {
    id: 'group1',
    label: '第 1 團',
    dateRange: '3/5 – 3/8',
    fullRange: '2027/03/05 (五) – 03/08 (一)',
    memberCount: 7,
    daysMeta: [
      { isoDate: '2027-03-05', shortDate: '03/05 (五)', dateLabel: '3月5日 週五', sunset: '18:32' },
      { isoDate: '2027-03-06', shortDate: '03/06 (六)', dateLabel: '3月6日 週六', sunset: '18:33' },
      { isoDate: '2027-03-07', shortDate: '03/07 (日)', dateLabel: '3月7日 週日', sunset: '18:33' },
      { isoDate: '2027-03-08', shortDate: '03/08 (一)', dateLabel: '3月8日 週一', sunset: '18:00 (台北)' },
    ],
  },
  {
    id: 'group2',
    label: '第 2 團',
    dateRange: '3/11 – 3/14',
    fullRange: '2027/03/11 (四) – 03/14 (日)',
    memberCount: 9,
    daysMeta: [
      { isoDate: '2027-03-11', shortDate: '03/11 (四)', dateLabel: '3月11日 週四', sunset: '18:34' },
      { isoDate: '2027-03-12', shortDate: '03/12 (五)', dateLabel: '3月12日 週五', sunset: '18:35' },
      { isoDate: '2027-03-13', shortDate: '03/13 (六)', dateLabel: '3月13日 週六', sunset: '18:35' },
      { isoDate: '2027-03-14', shortDate: '03/14 (日)', dateLabel: '3月14日 週日', sunset: '18:04 (台北)' },
    ],
  },
];

// 2 位帶隊教練 + 最多 9 位團員（第 1 團 7 位團員、第 2 團 9 位團員，依隱私以編號編排）
const MEMBERS: Member[] = [
  {
    id: 'coach1',
    name: '潘潘',
    role: '帶隊教練 · LINE: 潘ᶜʸ',
    emoji: '🐋',
    color: '#0369a1',
    height: 92,
    hasCrown: true,
    quotes: [
      '出海見證人品，大翅鯨快出來！',
      '集合與出海時間請隨時留意 LINE 群組！',
      '下水安靜輕輕踢，不要追逐鯨魚喔！',
      '防風外套跟毛巾衣一定要帶上船！',
    ],
  },
  {
    id: 'coach2',
    name: '家輝',
    role: '帶隊教練 · LINE: 輝',
    emoji: '🧭',
    color: '#0c4a6e',
    height: 90,
    hasCrown: true,
    quotes: [
      '出海前 1 小時記得先吃暈船藥！',
      '有任何狀況隨時在 LINE 群組敲教練！',
      '3 月水溫 21–22 度，保暖裝備要帶齊！',
      '大家安全第一，開心享受慶良間藍！',
    ],
  },
  {
    id: 'member1',
    name: '團員 1',
    role: '潛伴',
    emoji: '🤿',
    color: '#0f766e',
    height: 86,
    hasCrown: false,
    quotes: [
      '5mm 防寒衣跟蛙鞋都收好了！',
      '出海完回飯店泡大浴場超期待～',
      'Visit Japan Web QR Code 截圖完成！',
    ],
  },
  {
    id: 'member2',
    name: '團員 2',
    role: '潛伴',
    emoji: '📸',
    color: '#7c3aed',
    height: 85,
    hasCrown: false,
    quotes: [
      '運動相機電池充飽、記憶卡清空！',
      '記得水下拍鯨魚要關閉閃光燈喔！',
      '希望可以拍到母子鯨共游！',
    ],
  },
  {
    id: 'member3',
    name: '團員 3',
    role: '潛伴',
    emoji: '🌊',
    color: '#c2410c',
    height: 87,
    hasCrown: false,
    quotes: [
      '傑克牛排跟琉球の牛我準備好了！',
      '飯店就在縣廳前站旁，逛國際通超近！',
      '日幣換好準備去唐吉訶德掃貨～',
    ],
  },
  {
    id: 'member4',
    name: '團員 4',
    role: '潛伴',
    emoji: '🐠',
    color: '#be185d',
    height: 84,
    hasCrown: false,
    quotes: [
      '白兔牌暈船藥先買起來放口袋！',
      '豬肉蛋飯糰當出海早餐最讚了！',
      '祈禱這趟風平浪靜、鯨況大爆發！',
    ],
  },
  {
    id: 'member5',
    name: '團員 5',
    role: '潛伴',
    emoji: '⚓',
    color: '#047857',
    height: 88,
    hasCrown: false,
    quotes: [
      '面鏡、呼吸管、配重帶再檢查一次！',
      '毛巾衣跟厚防風外套必備！',
      '晚上去吃阿古豬涮涮鍋補體力～',
    ],
  },
  {
    id: 'member6',
    name: '團員 6',
    role: '潛伴',
    emoji: '🌺',
    color: '#b45309',
    height: 85,
    hasCrown: false,
    quotes: [
      'eSIM 開通好，LINE 群組通知已打開！',
      '牧志市場海葡萄跟紅芋塔必買！',
      'Almont 飯店早餐聽說超好吃！',
    ],
  },
  {
    id: 'member7',
    name: '團員 7',
    role: '潛伴',
    emoji: '🐢',
    color: '#4f46e5',
    height: 86,
    hasCrown: false,
    quotes: [
      '第一次去沖繩追大翅鯨好興奮！',
      '回台灣不能帶豬肉製品跟水果喔！',
      '大家一起人品大爆發吧！',
    ],
  },
  {
    id: 'member8',
    name: '團員 8',
    role: '潛伴',
    emoji: '🐬',
    color: '#0284c7',
    height: 85,
    hasCrown: false,
    quotes: [
      '保溫瓶、毛巾衣跟防風外套都準備好了！',
      '期待在慶良間聽到大翅鯨唱歌～',
      '晚上一起去國際通覓食吃沖繩麵！',
    ],
  },
  {
    id: 'member9',
    name: '團員 9',
    role: '潛伴',
    emoji: '🫧',
    color: '#9333ea',
    height: 87,
    hasCrown: false,
    quotes: [
      '早起集合沒問題，大翅鯨等我！',
      '出海前一天先把午餐跟暈船藥買齊！',
      '這趟一定要收穫滿滿美照與回憶！',
    ],
  },
];

function getGroupMembers(group: TripGroup): Member[] {
  const coaches = MEMBERS.filter((m) => m.hasCrown);
  const students = MEMBERS.filter((m) => !m.hasCrown).slice(0, group.memberCount);
  return [...coaches, ...students];
}

const BASE_TRIP_DAYS: BaseTripDay[] = [
  {
    day: 1,
    badge: '出發集合日',
    title: '飛往沖繩那霸 · 入住縣廳前',
    route: '台灣 (TPE) → 那霸機場 (OKA) → 單軌縣廳前站 → Almont Hotel',
    theme: '#0369a1',
    hotelShort: 'Almont 那霸縣廳前',
    weather: '🌤️ 17–22°C · 早晚微涼帶防風外套',
    regionGroup: '那霸市區 · 宿 Almont Hotel 那霸縣廳前 (3 晚)',
    highlights: ['抵達那霸＆簡易動線', '辦理飯店入住', '自由活動＆美食', '買明日早／午餐'],
    timeline: [
      { time: '抵達', text: '飛抵那霸機場國際線 1F，出示 Visit Japan Web QR Code 入境領行李', tag: '時差 +1hr' },
      { time: '搭車', text: '從那霸機場搭單軌前往「縣廳前站」（詳細機場搭車與購票動線請見下方「今日小提醒」）', tag: '單軌 13 分' },
      { time: '入住', text: '抵達「Almont Hotel 那霸縣廳前」，辦理 Check-in 入住', tag: '辦理入住' },
      { time: '自由', text: '自由活動與自由覓食（每趟餐食皆為自由選擇），記得購買明日出海用的「早餐、自備午餐與飲水」；會暈船者請務必今天先買好暈船藥！', tag: '買明日早／午餐' },
      { time: '睡前', text: '飯店 12F 大浴場泡湯放鬆，整理明日出海裝備與附杯蓋保溫瓶', tag: '整理裝備' },
    ],
    tips: [
      '【那霸機場搭車簡易動線】國際線入境大廳(1F) → 上 2F 連通道走向國內線 → 依「Yui Rail 單軌電車」指標走天橋到「那霸機場站」現金購票（也可刷西瓜卡/信用卡進站）→ 搭到「縣廳前站」出站步行 3 分鐘即達飯店（若多人搭計程車約 10–15 分鐘）。',
      '船家不提供餐點與飲水，請務必於今天先買好明日的「早餐、自備午餐與飲水」（對面 RYUBO 百貨 B1 或附近超商）；容易暈船者請務必今天先在藥妝店買好暈船藥！',
      '本行程僅限使用「一般蛙鞋」（不可使用長蛙鞋）；帶上船的保溫瓶建議選「附杯子款式」，避免船隻搖晃喝熱水燙到。',
    ],
  },
  {
    day: 2,
    badge: '大翅鯨 Day 1',
    title: '06:10 集合出發 · 09:00 慶良間出海尋鯨',
    route: '06:10 飯店集合 → 09:00 登船出海 → 慶良間海域尋鯨 → 約 15:00 返港',
    theme: '#0c4a6e',
    hotelShort: 'Almont 那霸縣廳前',
    weather: '🌊 水溫 21–22°C · 船上海風偏冷',
    regionGroup: '那霸市區 · 宿 Almont Hotel 那霸縣廳前 (3 晚)',
    highlights: ['06:10 準時集合', '09:00–14:30 出海', '水面團隊觀察', '自備午餐＆船上淋浴'],
    timeline: [
      { time: '06:10', text: '飯店集合出發前往碼頭（請先吃完早餐、吃暈船藥，並先換好泳裝！）', tag: '06:10 集合' },
      { time: '09:00', text: '登船出海（09:00 – 14:30），先於船上尋找並觀察大翅鯨，視鯨況由船長指示全隊至船尾待命入水', tag: '出海追鯨' },
      { time: '空檔', text: '船上無固定午餐時間，肚子餓時於航程空檔自行享用自備午餐與飲水（保溫瓶建議附杯子款式）', tag: '船上自備餐' },
      { time: '15:00', text: '預計約 15:00 返回港口（視天氣與海況調整）；活動結束後船上備有淋浴可沖洗，再返飯店泡大浴場', tag: '依海況調整' },
      { time: '傍晚', text: '自由活動與自由覓食（每趟餐食皆為自由選擇），記得購買明日出海用的「早餐、自備午餐與飲水」', tag: '買明日早／午餐' },
    ],
    tips: [
      '請務必自備午餐與飲水！船上無固定用餐時間，餓了就在空檔自行食用；出發前請先換好泳裝，活動結束後船上有淋浴可沖洗並換穿乾衣物。',
      '【船家下水鐵則】全程僅限於水面與團隊一起停留觀察，嚴禁下潛（禁止自潛／Skin Dive）、禁止跳水與主動追游；本行程僅限穿「一般蛙鞋」（不可穿長蛙鞋）。',
      '【團隊節奏】有機會下水時全隊於船尾統一入水；若慢了沒跟上切勿單獨游出去，請留船等下次機會！沒看到鯨魚請盡速回船上，先不要脫蛙鞋以利反覆快速再次入水。',
      '大翅鯨為野生海洋動物，並非 100% 保證能下水相遇，請理解並全程配合船長與教練指示；水下拍攝請關閉閃光燈。',
    ],
  },
  {
    day: 3,
    badge: '大翅鯨 Day 2',
    title: '06:10 二度出海尋鯨 · 國際通採買',
    route: '06:10 飯店集合 → 09:00 登船出海 → 約 15:00 返港 → 國際通採買',
    theme: '#0f766e',
    hotelShort: 'Almont 那霸縣廳前',
    weather: '🌊 水溫 21–22°C · 注意防風防曬',
    regionGroup: '那霸市區 · 宿 Almont Hotel 那霸縣廳前 (3 晚)',
    highlights: ['06:10 準時集合', '09:00–14:30 出海', '船上淋浴＆晾乾裝備', '唐吉訶德 / 市場掃貨'],
    timeline: [
      { time: '06:10', text: '飯店集合前往碼頭（先吃早餐、吃暈船藥、換好泳裝，並確認相機電量）', tag: '06:10 集合' },
      { time: '09:00', text: '登船出海（09:00 – 14:30），第二回合於船上尋鯨並依團隊規範進行水面觀察！', tag: '出海追鯨' },
      { time: '空檔', text: '船上無固定用餐時間，航程空檔自行享用自備午餐與飲水保暖，持續搜尋鯨魚蹤跡', tag: '船上自備餐' },
      { time: '15:00', text: '預計約 15:00 返回港口（視天氣與海況調整），活動結束可於船上淋浴沖洗，回飯店徹底淡水清洗並晾乾裝備', tag: '晾乾裝備' },
      { time: '18:00', text: '自由活動、自由覓食與最後採買（每趟餐食皆為自由選擇）：唐吉訶德、MaxValu、平和通買伴手禮', tag: '自由活動' },
    ],
    tips: [
      '與昨日相同：自備午餐與飲水（船上無固定用餐時間）、先換好泳裝、活動結束可使用船上淋浴；全程嚴禁自潛下潛與跳水，未見鯨魚回船待命時先不要脫蛙鞋。',
      '今天下午回飯店後盡早把防寒衣、一般蛙鞋、毛巾衣沖洗脫水晾乾，明天才好打包進託運行李。',
      '免稅購物滿 ¥5,000（未稅）記得帶護照正本；回台灣嚴禁攜帶任何含肉製品（阿古豬肉乾、未吃完的豬肉蛋飯糰等）與新鮮水果！',
    ],
  },
  {
    day: 4,
    badge: '悠閒返程日',
    title: '睡飽吃飯店早餐 · 自由活動返台',
    route: 'Almont Hotel 早餐退房 → 國際通 / 機場逛街 → 返回台灣',
    theme: '#475569',
    hotelShort: '溫暖的家',
    weather: '✈️ 沖繩微暖 → 台灣早晚偏涼',
    regionGroup: '返程 · 滿載鯨魚回憶回家',
    highlights: ['飯店豐盛沖繩早餐', '悠閒 Check-out', '最後伴手禮採買', '搭機返台'],
    timeline: [
      { time: '08:30', text: '睡到自然醒！享用 Almont Hotel 超高評價的沖繩特色自助早餐', tag: '必吃早餐' },
      { time: '10:30', text: '整理行李與潛水裝備，辦理飯店 Check-out（行李可暫寄櫃台）', tag: 'Check-out' },
      { time: '自由', text: '那霸市區自由活動與自由覓食（推薦補吃豬肉蛋飯糰、一蘭拉麵、沖繩麵或去波上宮走走）', tag: '自由活動' },
      { time: '返程', text: '搭單軌電車（縣廳前站 → 那霸機場站約 13 分鐘）前往機場搭機返台', tag: '單軌 13 分' },
    ],
    tips: [
      'Almont Hotel 1F 餐廳「はなもみ」的沖繩鄉土自助早餐口碑很好（06:30–09:30，主打沖繩麵、日替沖繩炒菜與島豆腐料理、縣產豬肉炸物、手作麵包與黑糖布丁等，菜色依當日與季節調整），退房日別忘了留時間享用！',
      '一般蛙鞋、配重帶與潛水裝備請確認航空公司託運行李尺寸與重量規定；鋰電池與行動電源務必手提上機。',
      '那霸機場國內線航廈的伴手禮店比國際線豐富很多，有時間可先去國內線 2F 逛完再走去國際線報到。',
    ],
  },
];

function buildTripDays(group: TripGroup): TripDay[] {
  return BASE_TRIP_DAYS.map((base, idx) => ({
    ...base,
    ...group.daysMeta[idx],
  }));
}

// 沖繩那霸精選餐廳
const OKINAWA_RESTAURANTS: {
  id: string;
  zh: string;
  en: string;
  price: string;
  walk: string;
  tag: string;
  desc: string;
  query: string;
  mapUrl?: string;
}[] = [
  {
    id: 'jacks-steak',
    zh: "傑克牛排館 (Jack's Steak House)",
    en: 'Jacks Steak House Naha',
    price: '¥2,000 – ¥3,800',
    walk: '飯店步行 7 分鐘',
    tag: '老牌美式牛排',
    desc: '1953 年創立的那霸必吃傳奇牛排館！出海追鯨耗體力後，點一客超嫩的菲力牛排（Tenderloin）補蛋白質最過癮。',
    query: 'Jacks Steak House Naha Okinawa',
  },
  {
    id: 'ryukyu-no-ushi',
    zh: '琉球の牛 那霸國際通店',
    en: 'Ryukyu no Ushi Naha Kokusai-dori',
    price: '¥6,000 – ¥10,000',
    walk: '飯店步行 7 分鐘',
    tag: '頂級和牛燒肉',
    desc: '沖繩人氣第一的縣產頂級和牛燒肉！油花入口即化，自由覓食聚餐首選（強烈建議出發前先線上預約）。',
    query: 'Ryukyu no Ushi Naha Kokusai-dori',
  },
  {
    id: 'ichiran-ramen',
    zh: '一蘭拉麵 那霸國際通店',
    en: 'ICHIRAN Naha Kokusai-dori',
    price: '¥1,000 – ¥1,600',
    walk: '飯店步行 10 分鐘',
    tag: '經典豚骨拉麵',
    desc: '人氣天然豚骨拉麵！可依個人喜好客製湯頭濃度、秘製辣醬與麵條硬度，自由活動時段想吃隨時可去。',
    query: 'ICHIRAN Naha Kokusai-dori',
  },
  {
    id: 'agu-matsumoto',
    zh: '阿古豬涮涮鍋 まつもと (松山店)',
    en: 'Shabu Shabu Matsumoto Matsuyama',
    price: '¥5,500 – ¥7,500',
    walk: '飯店步行 6 分鐘',
    tag: '必吃阿古豬',
    desc: '那霸最難訂的頂級沖繩阿古豬涮涮鍋！肉片清甜毫無腥味，最後的雜炊更是靈魂（務必提前預約）。',
    query: 'Agu Shabu Shabu Matsumoto Naha',
  },
  {
    id: 'oniku-no-isshin',
    zh: 'お肉の一心 (Oniku no Isshin)',
    en: 'Oniku no Isshin Naha Kumoji',
    price: '¥3,800 – ¥7,800',
    walk: '飯店步行 2 分鐘',
    tag: '桌邊壽喜燒・涮涮鍋',
    desc: '1985 年創立老字號！主打黑毛和牛與熟成阿古豬，專人桌邊現煮超享受。週三公休（週一 18:00 起、其餘 14:00 起），建議透過官網 TableCheck 線上預約。',
    query: 'Oniku no Isshin Kumoji Naha',
  },
  {
    id: 'pork-tamago',
    zh: '豬肉蛋飯糰 牧志市場本店',
    en: 'Pork Tamago Onigiri Makishi',
    price: '¥450 – ¥900',
    walk: '飯店步行 11 分鐘',
    tag: '沖繩靈魂早餐',
    desc: '現做熱騰騰的炸蝦、苦瓜天婦羅、島豆腐厚蛋配午餐肉飯糰！那霸機場 1F 也有分店可以外帶。',
    query: 'Pork Tamago Onigiri Makishi Market',
  },
  {
    id: 'danbo-ramen',
    zh: '暖暮拉麵 那霸牧志店',
    en: 'Ramen Danbo Naha Makishi',
    price: '¥900 – ¥1,400',
    walk: '飯店步行 11 分鐘',
    tag: '九州人氣拉麵',
    desc: '國際通排隊名店，濃厚豚骨湯頭配烈火拉麵與煎餃，晚上泡完湯肚子餓來一碗超滿足。',
    query: 'Ramen Danbo Naha Makishi',
  },
  {
    id: 'soba-doraemon',
    zh: '沖繩麵 どらえもん (國際通)',
    en: 'Okinawa Soba Doraemon Kokusai-dori',
    price: '¥850 – ¥1,300',
    walk: '飯店步行 6 分鐘',
    tag: '在地沖繩麵',
    desc: '國際通二樓的人氣在地沖繩麵，軟骨排骨燉到入口即化，平價又道地。',
    query: 'Okinawa Soba Doraemon Naha',
  },
  {
    id: 'motobu-farm-naha',
    zh: '燒肉本部牧場 那霸店 (焼肉もとぶ牧場)',
    en: 'Yakiniku Motobu Farm Naha',
    price: '¥3,500 – ¥8,500',
    walk: '飯店步行 3 分鐘',
    tag: '牧場直營本部牛',
    desc: '牧場直營的沖繩品牌黑毛和牛「本部牛」燒肉名店！就在久茂地飯店旁，主打特上沙朗、上等牛舌與燒肉拼盤，午間套餐 CP 值高，晚餐建議提前線上預約。',
    query: 'Yakiniku Motobu Farm Naha Kumoji',
    mapUrl: 'https://maps.app.goo.gl/ddkDZ29EqBANWqtn9?g_st=il',
  },
  {
    id: 'uomaru-higawa',
    zh: '魚まる 樋川店 (Uomaru 地魚食堂)',
    en: 'Uomaru Higawa Naha',
    price: '¥1,500 – ¥3,000',
    walk: '車程 6 分鐘 / 步行 16 分鐘',
    tag: '古民家海鮮食堂',
    desc: '傳統沖繩古民家改建的鮮魚直營食堂（設有庭院與榻榻米席），主打高 CP 值沖繩縣產海鮮丼、生魚片、奶油燒魚與定食。營業 11:00–16:00、17:00–23:00（週日公休）。',
    query: 'Uomaru Higawa Naha Okinawa',
    mapUrl: 'https://maps.app.goo.gl/KfmoukhREdnKPG489?g_st=il',
  },
];

// 沖繩那霸飯店周邊超市・藥妝・採買
const OKINAWA_MARKETS = [
  {
    id: 'ryubo-b1',
    zh: 'RYUBO 琉貿百貨 B1 超市',
    en: 'Palette Kumoji RYUBO Department Store',
    hours: '10:00 – 21:00',
    walk: '飯店對面步行 1 分鐘',
    tag: '最近超市',
    desc: '過個馬路就到！生鮮水果、熟食便當、沖繩限定零食飲料與百貨專櫃伴手禮一應俱全。',
    query: 'RYUBO Department Store Naha',
  },
  {
    id: 'combini-kumoji',
    zh: '7-11 / 全家 / Lawson（久茂地周邊）',
    en: '7-Eleven / FamilyMart / Lawson Naha Kumoji',
    hours: '24 小時營業',
    walk: '飯店旁步行 1–3 分鐘',
    tag: '出海早餐補給',
    desc: '飯店周邊 7-11、全家與 Lawson 都有！Day 2–3 出海前買飯糰、三明治、麵包、熱咖啡與簡易午餐最方便。',
    query: '7-Eleven near Almont Hotel Naha Kenchomae',
  },
  {
    id: 'donki-kokusai',
    zh: '唐吉訶德 國際通店 (Don Quijote)',
    en: 'MEGA Don Quijote Kokusai-dori',
    hours: '09:00 – 03:00',
    walk: '飯店步行 9 分鐘',
    tag: '深夜免稅掃貨',
    desc: '開到凌晨 3 點！藥妝、零食、防曬、防水袋或突然缺的旅遊小物通通買得到，滿額可退稅。',
    query: 'Don Quijote Kokusai-dori Naha',
  },
  {
    id: 'maxvalu-makishi',
    zh: 'AEON MaxValu 牧志店',
    en: 'MaxValu Makishi 24H Supermarket',
    hours: '24 小時營業',
    walk: '單軌牧志站旁 / 步行 15 分',
    tag: '24H 大型超市',
    desc: '那霸市區最受歡迎的 24 小時大型超市！沖繩限定飲料、生魚片、熟食與平價零食價格超實惠。',
    query: 'MaxValu Makishi Naha',
  },
  {
    id: 'makishi-market',
    zh: '第一牧志公設市場 & 平和通',
    en: 'First Makishi Public Market Naha',
    hours: '08:00 – 20:00',
    walk: '飯店步行 11 分鐘',
    tag: '在地市場伴手禮',
    desc: '買海葡萄、雪鹽、紅芋塔、島辣椒泡盛，還能 1F 挑海鮮 2F 代客料理。',
    query: 'First Makishi Public Market Naha',
  },
  {
    id: 'daikoku-kokusai',
    zh: '大國藥妝 國際通入口店',
    en: 'Daikoku Drug Kokusai-dori',
    hours: '10:00 – 22:30',
    walk: '飯店步行 4 分鐘',
    tag: '藥妝 & 暈船藥',
    desc: '距離飯店超近！補貨日本白兔牌暈船藥（Aneron）、海洋友善防曬、休足時間與眼藥水首選。',
    query: 'Daikoku Drug Kokusai-dori Naha',
  },
];

// 地圖標記點（涵蓋住宿、機場、出海港口、賞鯨海域、那霸美食與超市）
const PLACES: Place[] = [
  {
    id: 'almont',
    zh: 'Almont Hotel 那霸縣廳前',
    en: 'Almont Hotel Naha Kenchomae',
    region: '那霸久茂地',
    category: '飯店',
    days: 'D1–D4 (3晚)',
    dayNums: [1, 2, 3, 4],
    coords: [127.6795, 26.2145],
    isHotel: true,
    hotelBadge: '1·2·3',
    phone: '+81 98-866-3811',
    desc: '單軌「縣廳前站」步行 3 分鐘、國際通入口旁，附設 12F 準天然光明石大浴場與高評價沖繩早餐！',
    query: 'Almont Hotel Naha Kenchomae',
  },
  {
    id: 'oka-airport',
    zh: '那霸國際機場 (OKA)',
    en: 'Naha Airport',
    region: '那霸西側',
    category: '交通',
    days: 'D1 / D4',
    dayNums: [1, 4],
    coords: [127.6465, 26.2048],
    desc: '搭沖繩單軌電車（Yui Rail）至「縣廳前站」僅需約 13 分鐘，計程車約 10–15 分鐘。',
    query: 'Naha Airport Okinawa',
  },
  {
    id: 'miegusuku-port',
    zh: '三重城港 (那霸賞鯨出海碼頭)',
    en: 'Naha Miegusuku Port',
    region: '那霸港區',
    category: '碼頭',
    days: 'D2 / D3',
    dayNums: [2, 3],
    coords: [127.6669, 26.2133],
    desc: '那霸地區最主要的賞鯨／大翅鯨共游出海港口（實際登船碼頭依教練行前通知為準）。',
    query: 'Miegusuku Port Naha Okinawa',
  },
  {
    id: 'kerama-whales',
    zh: '慶良間諸島外海 (大翅鯨海域)',
    en: 'Kerama Islands Whale Swim Area',
    region: '慶良間海域',
    category: '追鯨',
    days: 'D2 / D3',
    dayNums: [2, 3],
    coords: [127.415, 26.195],
    desc: '每年 1–3 月大翅鯨洄游繁殖的經典海域，透明的「慶良間藍」海水與震撼鯨影！',
    query: 'Kerama Islands Okinawa',
  },
  {
    id: 'kokusai-dori',
    zh: '那霸國際通商店街',
    en: 'Kokusai-dori Street Naha',
    region: '那霸市中心',
    category: '逛街',
    days: 'D1 / D3 / D4',
    dayNums: [1, 3, 4],
    coords: [127.6845, 26.2153],
    desc: '距離飯店步行 2 分鐘即達入口，集結沖繩伴手禮、藥妝、Blue Seal 冰淇淋與各式居酒屋。',
    query: 'Kokusai-dori Naha Okinawa',
  },
  {
    id: 'jacks-steak',
    zh: '傑克牛排館',
    en: 'Jacks Steak House Naha',
    region: '那霸西町',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3],
    coords: [127.6736, 26.2139],
    desc: '飯店步行 7 分鐘！那霸最經典老牌美式牛排館，出海追鯨完補蛋白質首選。',
    query: 'Jacks Steak House Naha',
  },
  {
    id: 'ryukyu-no-ushi',
    zh: '琉球の牛 國際通店',
    en: 'Ryukyu no Ushi Naha',
    region: '國際通',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3],
    coords: [127.6848, 26.2162],
    desc: '沖繩超人氣縣產頂級和牛燒肉，建議出發前先線上預約座位。',
    query: 'Ryukyu no Ushi Naha Kokusai-dori',
  },
  {
    id: 'ichiran-ramen',
    zh: '一蘭拉麵 那霸國際通店',
    en: 'ICHIRAN Naha Kokusai-dori',
    region: '國際通',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3, 4],
    coords: [127.6865, 26.2156],
    desc: '飯店步行約 10 分鐘！人氣天然豚骨拉麵，自由覓食好選擇。',
    query: 'ICHIRAN Naha Kokusai-dori',
  },
  {
    id: 'agu-matsumoto',
    zh: '阿古豬涮涮鍋 まつもと',
    en: 'Agu Shabu Shabu Matsumoto',
    region: '那霸松山',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3],
    coords: [127.6762, 26.2178],
    desc: '飯店步行 6 分鐘，那霸超人氣頂級沖繩阿古豬涮涮鍋（需預約）。',
    query: 'Agu Shabu Shabu Matsumoto Naha',
  },
  {
    id: 'oniku-no-isshin',
    zh: 'お肉の一心 (Oniku no Isshin)',
    en: 'Oniku no Isshin Naha Kumoji',
    region: '那霸久茂地',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3, 4],
    coords: [127.6778, 26.2134],
    desc: '飯店步行 2 分鐘！1985 年老字號桌邊壽喜燒與涮涮鍋（黑毛和牛／熟成阿古豬），週三公休、建議線上預約。',
    query: 'Oniku no Isshin Kumoji Naha',
  },
  {
    id: 'pork-tamago',
    zh: '豬肉蛋飯糰 牧志市場本店',
    en: 'Pork Tamago Onigiri Makishi',
    region: '牧志市場',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3, 4],
    coords: [127.68875, 26.21398],
    desc: '飯店步行 11 分鐘！現做炸蝦、苦瓜天婦羅、島豆腐厚蛋配午餐肉飯糰，沖繩靈魂早餐。',
    query: 'Pork Tamago Onigiri Makishi Market',
  },
  {
    id: 'danbo-ramen',
    zh: '暖暮拉麵 那霸牧志店',
    en: 'Ramen Danbo Naha Makishi',
    region: '國際通牧志',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3, 4],
    coords: [127.68731, 26.21787],
    desc: '飯店步行 11 分鐘！國際通人氣排隊九州豚骨拉麵，烈火拉麵與煎餃超受歡迎。',
    query: 'Ramen Danbo Naha Makishi',
  },
  {
    id: 'soba-doraemon',
    zh: '沖繩麵 どらえもん (國際通)',
    en: 'Okinawa Soba Doraemon Kokusai-dori',
    region: '那霸久茂地',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3, 4],
    coords: [127.68174, 26.21426],
    desc: '飯店步行 6 分鐘！國際通二樓人氣在地沖繩麵，軟骨排骨燉到入口即化，平價又道地。',
    query: 'Okinawa Soba Doraemon Naha',
  },
  {
    id: 'motobu-farm-naha',
    zh: '燒肉本部牧場 那霸店 (焼肉もとぶ牧場)',
    en: 'Yakiniku Motobu Farm Naha',
    region: '那霸久茂地',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3, 4],
    coords: [127.67942, 26.21546],
    desc: '飯店步行 3 分鐘！牧場直營沖繩品牌黑毛和牛「本部牛」燒肉名店（久茂地 MK 大樓 3F），午間套餐 CP 值高、晚餐建議預約。',
    query: 'Yakiniku Motobu Farm Naha Kumoji',
    mapUrl: 'https://maps.app.goo.gl/ddkDZ29EqBANWqtn9?g_st=il',
  },
  {
    id: 'uomaru-higawa',
    zh: '魚まる 樋川店 (Uomaru 地魚食堂)',
    en: 'Uomaru Higawa Naha',
    region: '那霸樋川',
    category: '美食',
    days: '推薦美食',
    dayNums: [1, 2, 3, 4],
    coords: [127.69123, 26.2089],
    desc: '車程 6 分鐘／步行 16 分鐘！傳統古民家改建的鮮魚直營食堂，主打高 CP 值縣產海鮮丼、生魚片與奶油燒魚（週日公休）。',
    query: 'Uomaru Higawa Naha Okinawa',
    mapUrl: 'https://maps.app.goo.gl/KfmoukhREdnKPG489?g_st=il',
  },
  {
    id: 'ryubo-b1',
    zh: 'RYUBO 琉貿百貨 B1 超市',
    en: 'RYUBO Department Store',
    region: '縣廳前',
    category: '超市',
    days: '推薦超市',
    dayNums: [1, 2, 3, 4],
    coords: [127.6788, 26.2142],
    desc: '就在飯店正對面！步行 1 分鐘買水果、飲料、熟食與伴手禮。',
    query: 'RYUBO Department Store Naha',
  },
  {
    id: 'daikoku-kokusai',
    zh: '大國藥妝 國際通入口店',
    en: 'Daikoku Drug Kokusai-dori',
    region: '縣廳前國際通',
    category: '超市',
    days: '藥妝・暈船藥',
    dayNums: [1, 2, 3, 4],
    coords: [127.68076, 26.21403],
    desc: '飯店步行 4 分鐘！Day 1 採買日本白兔牌暈船藥（Aneron）、海洋友善防曬與日用藥妝首選。',
    query: 'Daikoku Drug Kokusai-dori Naha',
  },
  {
    id: 'donki-kokusai',
    zh: '唐吉訶德 國際通店',
    en: 'Don Quijote Kokusai-dori',
    region: '國際通',
    category: '超市',
    days: '推薦超市',
    dayNums: [1, 3],
    coords: [127.6869, 26.2152],
    desc: '營業至凌晨 3 點，藥妝、零食、防曬與旅遊小物免稅一次買齊。',
    query: 'Don Quijote Kokusai-dori Naha',
  },
  {
    id: 'makishi-market',
    zh: '第一牧志公設市場 & 平和通',
    en: 'First Makishi Public Market',
    region: '牧志市場',
    category: '超市',
    days: '推薦超市',
    dayNums: [1, 3, 4],
    coords: [127.6885, 26.2141],
    desc: '沖繩那霸廚房！採買海葡萄、雪鹽、紅芋塔、島辣椒泡盛，還能 1F 挑海鮮 2F 代客料理。',
    query: 'First Makishi Public Market Naha',
  },
  {
    id: 'maxvalu-makishi',
    zh: 'AEON MaxValu 牧志店 (24H)',
    en: 'MaxValu Makishi Supermarket',
    region: '牧志站',
    category: '超市',
    days: '推薦超市',
    dayNums: [1, 2, 3],
    coords: [127.6929, 26.2175],
    desc: '24 小時營業大型生鮮超市，半夜也能採買宵夜與沖繩限定飲品。',
    query: 'MaxValu Makishi Naha',
  },
];

const DAY_ROUTES: { day: number; color: string; coords: [number, number][] }[] = [
  {
    day: 1,
    color: '#0369a1',
    coords: [
      [127.6465, 26.2048],
      [127.6795, 26.2145],
      [127.6845, 26.2153],
    ],
  },
  {
    day: 2,
    color: '#0c4a6e',
    coords: [
      [127.6795, 26.2145],
      [127.6669, 26.2133],
      [127.415, 26.195],
      [127.6669, 26.2133],
      [127.6795, 26.2145],
    ],
  },
  {
    day: 3,
    color: '#0f766e',
    coords: [
      [127.6795, 26.2145],
      [127.6669, 26.2133],
      [127.415, 26.195],
      [127.6669, 26.2133],
      [127.6869, 26.2152],
      [127.6795, 26.2145],
    ],
  },
  {
    day: 4,
    color: '#475569',
    coords: [
      [127.6795, 26.2145],
      [127.6885, 26.2141],
      [127.6465, 26.2048],
    ],
  },
];

const CHECKLIST_CATEGORIES = [
  '潛水與追鯨裝備',
  '證件與錢財',
  '衣物與防曬',
  '盥洗與化妝',
  '3C 與雜物',
  '自訂項目',
];

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  // 潛水與追鯨裝備
  { id: 'dive-1', cat: '潛水與追鯨裝備', text: '面鏡、呼吸管（下水追鯨必備）' },
  { id: 'dive-2', cat: '潛水與追鯨裝備', text: '防寒衣（3 月水溫 21–22°C，建議 5mm 或加頭套背心）' },
  { id: 'dive-3', cat: '潛水與追鯨裝備', text: '一般蛙鞋（本行程僅限一般蛙鞋，不可穿長蛙鞋）、襪套（注意現場全程嚴禁自潛下潛，配重帶依個人需求）' },
  { id: 'dive-4', cat: '潛水與追鯨裝備', text: '毛巾衣、防風外套／有點厚度的雨衣（船上穿防風保暖）' },
  { id: 'dive-5', cat: '潛水與追鯨裝備', text: '泳裝、一套上岸換穿的乾衣物（活動結束後船上有淋浴可沖洗）、防水包' },
  { id: 'dive-6', cat: '潛水與追鯨裝備', text: '自備出海午餐、飲水與保溫瓶（船上無固定用餐時間；保溫瓶建議附杯子款式防燙）' },
  { id: 'dive-7', cat: '潛水與追鯨裝備', text: '暈船藥（外海浪大必備，會暈船者請出海前一天先買好、出海前先吃）' },
  // 證件與錢財
  { id: 'doc-1', cat: '證件與錢財', text: '護照正本（免簽 90 天，確認效期）＋ 機票資訊' },
  { id: 'doc-2', cat: '證件與錢財', text: 'Visit Japan Web 登錄完成並截圖 QR Code' },
  { id: 'doc-3', cat: '證件與錢財', text: '日幣現金、台幣現金、海外回饋信用卡（確認已開通）' },
  // 衣物與防曬
  { id: 'cloth-1', cat: '衣物與防曬', text: '外出衣物、內衣褲、睡衣、襪子、防曬衣物' },
  { id: 'cloth-2', cat: '衣物與防曬', text: '休閒鞋、拖鞋、飾品、遮陽帽、眼鏡／墨鏡' },
  { id: 'cloth-3', cat: '衣物與防曬', text: '海洋友善防曬乳、護手霜、護唇膏' },
  // 盥洗與化妝
  { id: 'bath-1', cat: '盥洗與化妝', text: '牙刷牙膏、洗面乳、棉花棒、衛生紙／濕紙巾' },
  { id: 'bath-2', cat: '盥洗與化妝', text: '保養品、化妝品、卸妝用品、面膜、刮鬍／女性衛生用品' },
  { id: 'bath-3', cat: '盥洗與化妝', text: '隱形眼鏡、藥水、眼鏡盒' },
  // 3C 與雜物
  { id: 'tech-1', cat: '3C 與雜物', text: '手機、充電器、行動電源（限手提上機）、日本 eSIM / 網卡' },
  { id: 'tech-2', cat: '3C 與雜物', text: '運動相機／水下相機（充飽電、清記憶卡、檢查防水殼）' },
  { id: 'tech-3', cat: '3C 與雜物', text: '背包／登機箱、錢包、水瓶、收納袋、髒衣袋' },
  { id: 'tech-4', cat: '3C 與雜物', text: '個人常備藥、保健食品、家用鑰匙／行李箱鑰匙' },
];

// ============================================================================
// 2. 工具函式
// ============================================================================

function getLocalTodayStr(): string {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('date');
    if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) {
      return param;
    }
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTripStatus(todayStr: string, tripDays: TripDay[], groupLabel: string) {
  const startIso = tripDays[0].isoDate;
  const endIso = tripDays[tripDays.length - 1].isoDate;

  const toUtcMs = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };

  const todayMs = toUtcMs(todayStr);
  const startMs = toUtcMs(startIso);
  const endMs = toUtcMs(endIso);

  if (todayMs < startMs) {
    const diffDays = Math.round((startMs - todayMs) / 86400000);
    return {
      phase: 'before' as const,
      defaultDayIdx: 0,
      daysLeft: diffDays,
      banner: `距離【${groupLabel}】沖繩大翅鯨出發還有 ${diffDays} 天！裝備與人品準備好了嗎 🐋`,
    };
  }
  if (todayMs > endMs) {
    return {
      phase: 'after' as const,
      defaultDayIdx: tripDays.length - 1,
      daysLeft: null as number | null,
      banner: `【${groupLabel}】沖繩大翅鯨之旅圓滿結束，感謝大海與每一位潛伴 🌊`,
    };
  }
  const idx = Math.max(
    0,
    Math.min(tripDays.length - 1, Math.round((todayMs - startMs) / 86400000))
  );
  return {
    phase: 'during' as const,
    defaultDayIdx: idx,
    daysLeft: null as number | null,
    banner: `【${groupLabel}】Day ${idx + 1} 進行中 · 祝今天風平浪靜、大翅鯨爆棚 🐋`,
  };
}

function FlipDigitTile({
  targetDigit,
  delayMs,
}: {
  targetDigit: number;
  delayMs: number;
}) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [state, setState] = useState(() => {
    const initial = prefersReducedMotion ? targetDigit : (targetDigit + 7) % 10;
    return {
      current: initial,
      previous: initial,
      flipKey: 0,
      isFlipping: false,
    };
  });
  const hasPlayedIntroRef = useRef(prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion) {
      setState({
        current: targetDigit,
        previous: targetDigit,
        flipKey: 0,
        isFlipping: false,
      });
      return;
    }

    const timers: number[] = [];

    if (!hasPlayedIntroRef.current) {
      const steps = [
        (targetDigit + 8) % 10,
        (targetDigit + 9) % 10,
        targetDigit,
      ];
      steps.forEach((nextDigit, stepIdx) => {
        const t = window.setTimeout(() => {
          setState((prev) => ({
            previous: prev.current,
            current: nextDigit,
            flipKey: prev.flipKey + 1,
            isFlipping: true,
          }));
        }, delayMs + stepIdx * 220);
        timers.push(t);
      });
      const settle = window.setTimeout(() => {
        hasPlayedIntroRef.current = true;
        setState((prev) => ({
          ...prev,
          previous: prev.current,
          isFlipping: false,
        }));
      }, delayMs + (steps.length - 1) * 220 + 360);
      timers.push(settle);
    } else {
      const t = window.setTimeout(() => {
        setState((prev) => {
          if (prev.current === targetDigit) return prev;
          return {
            previous: prev.current,
            current: targetDigit,
            flipKey: prev.flipKey + 1,
            isFlipping: true,
          };
        });
      }, delayMs);
      timers.push(t);

      const settle = window.setTimeout(() => {
        setState((prev) => ({
          ...prev,
          previous: prev.current,
          isFlipping: false,
        }));
      }, delayMs + 360);
      timers.push(settle);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [targetDigit, delayMs, prefersReducedMotion]);

  return (
    <span className="flip-digit-card" aria-hidden="true">
      {/* 靜態上半部：顯示即將露出的目標數字 */}
      <span className="flip-digit-half flip-digit-half--top">
        <span className="flip-digit-glyph">{state.current}</span>
      </span>

      {/* 靜態下半部：翻頁過程中保留舊數字，完成後顯示目標數字 */}
      <span className="flip-digit-half flip-digit-half--bottom">
        <span className="flip-digit-glyph">
          {state.isFlipping ? state.previous : state.current}
        </span>
      </span>

      {/* 翻轉動態葉片 */}
      {state.isFlipping && (
        <React.Fragment key={state.flipKey}>
          <span className="flip-digit-half flip-digit-half--top flip-digit-flap--top">
            <span className="flip-digit-glyph">{state.previous}</span>
          </span>
          <span className="flip-digit-half flip-digit-half--bottom flip-digit-flap--bottom">
            <span className="flip-digit-glyph">{state.current}</span>
          </span>
        </React.Fragment>
      )}

      <span className="flip-digit-seam" />
    </span>
  );
}

function FlipCountdownDigits({ value }: { value: number }) {
  const digits = String(Math.max(0, Math.floor(value)))
    .split('')
    .map((ch) => Number(ch));

  return (
    <span
      className="inline-flex items-center gap-1.5 align-middle"
      aria-label={`倒數 ${value} 天`}
    >
      {digits.map((digit, idx) => (
        <FlipDigitTile
          key={`${digits.length}-${idx}`}
          targetDigit={digit}
          delayMs={120 + idx * 95}
        />
      ))}
    </span>
  );
}

function formatNumber(num: number, decimals = 0): string {
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('zh-TW', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function sanitizeDecimalInput(val: string): string {
  const stripped = val.replace(/[^\d.]/g, '');
  const parts = stripped.split('.');
  if (parts.length <= 1) return stripped;
  return `${parts[0]}.${parts.slice(1).join('')}`;
}

// ============================================================================
// 3. 潛伴散步互動舞台 (CrewPlayground)
// ============================================================================

interface CrewPlaygroundProps {
  members: Member[];
  activeMemberId: string;
  isMemberLocked?: boolean;
  onSelectMember?: (id: string) => void;
  avatars?: Record<string, string>;
  displayNames?: Record<string, string>;
  onOpenAvatarCrop?: (member: Member) => void;
  onRequireLock?: () => void;
}

function CrewPlayground({
  members,
  activeMemberId,
  isMemberLocked = false,
  onSelectMember,
  avatars = {},
  displayNames = {},
  onOpenAvatarCrop,
  onRequireLock,
}: CrewPlaygroundProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const figRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [speech, setSpeech] = useState<{
    id: string;
    name: string;
    text: string;
    align: 'left' | 'center' | 'right';
    x: number;
  } | null>(null);

  const actorsRef = useRef(
    MEMBERS.map((m, idx) => ({
      id: m.id,
      x: 18 + idx * 24,
      dir: idx % 2 === 0 ? 1 : -1,
      speed: 18 + (idx % 4) * 5,
      walking: true,
      timer: 1.8 + (idx % 3) * 0.9,
      jumpY: 0,
      jumpVel: 0,
    }))
  );

  useEffect(() => {
    let rafId: number;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const stageW = stageRef.current?.clientWidth || 360;
      const minX = 18;
      const maxX = Math.max(minX + 40, stageW - 62);

      actorsRef.current.forEach((a) => {
        a.timer -= dt;
        if (a.timer <= 0) {
          a.walking = !a.walking;
          a.timer = a.walking ? 2.5 + Math.random() * 3.2 : 1.1 + Math.random() * 1.8;
          if (a.walking && Math.random() < 0.45) {
            a.dir *= -1;
          }
        }

        if (a.walking) {
          a.x += a.dir * a.speed * dt;
          if (a.x <= minX) {
            a.x = minX;
            a.dir = 1;
          } else if (a.x >= maxX) {
            a.x = maxX;
            a.dir = -1;
          }
        }

        if (a.jumpY < 0 || a.jumpVel !== 0) {
          a.jumpY += a.jumpVel * dt;
          a.jumpVel += 680 * dt;
          if (a.jumpY >= 0) {
            a.jumpY = 0;
            a.jumpVel = 0;
          }
        }

        const el = figRefs.current[a.id];
        if (el) {
          const isJumping = a.jumpY < 0 || a.jumpVel !== 0;
          el.dataset.motion = isJumping ? 'jump' : a.walking ? 'walk' : 'stand';
          el.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.jumpY.toFixed(
            1
          )}px, 0) scaleX(${a.dir})`;
        }
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleTapMember = (member: Member) => {
    const actor = actorsRef.current.find((a) => a.id === member.id);
    if (actor) {
      actor.jumpVel = -220;
      actor.walking = false;
      actor.timer = 2.0;
    }
    const quote = member.quotes[Math.floor(Math.random() * member.quotes.length)];
    const stageW = stageRef.current?.clientWidth || 360;
    const rawX = (actor?.x ?? 120) + 22;
    const edgeThreshold = Math.min(126, stageW * 0.36);

    let align: 'left' | 'center' | 'right' = 'center';
    if (rawX <= edgeThreshold) {
      align = 'left';
    } else if (rawX >= stageW - edgeThreshold) {
      align = 'right';
    }

    const displayName = displayNames[member.id] || member.name;
    setSpeech({ id: member.id, name: displayName, text: quote, align, x: rawX });
    onSelectMember?.(member.id);
  };

  useEffect(() => {
    if (!speech) return;
    const t = setTimeout(() => setSpeech(null), 2600);
    return () => clearTimeout(t);
  }, [speech]);

  const activeMemberObj =
    members.find((m) => m.id === activeMemberId) || members[0] || MEMBERS[0];

  return (
    <div
      ref={stageRef}
      className="relative h-[178px] w-full overflow-hidden rounded-3xl border border-[#dbeafe] bg-gradient-to-b from-[#e0f2fe] via-[#f0f9ff] to-[#f4efe4]"
    >
      <div className="pointer-events-none absolute top-3.5 left-4 text-[22px] opacity-80">
        🐋
      </div>
      {onOpenAvatarCrop && (
        <button
          type="button"
          onClick={() => {
            if (isMemberLocked) {
              onOpenAvatarCrop(activeMemberObj);
            } else {
              onRequireLock?.();
            }
          }}
          className={`absolute top-3.5 right-3 z-20 flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-extrabold shadow-xs backdrop-blur transition active:scale-95 ${
            isMemberLocked
              ? 'border-[#bae6fd] bg-white/95 text-[#0369a1]'
              : 'border-[#e7e2d8] bg-white/90 text-[#64748b]'
          }`}
        >
          {isMemberLocked ? (
            <>
              <Camera className="h-3.5 w-3.5" />
              <span>換頭像</span>
            </>
          ) : (
            <>
              <Lock className="h-3 w-3" />
              <span>鎖定換頭像</span>
            </>
          )}
        </button>
      )}

      {/* 互動對話氣泡 */}
      {speech && (
        <div
          key={`${speech.id}-${speech.text}`}
          style={{
            ...(speech.align === 'left'
              ? { left: '12px' }
              : speech.align === 'right'
              ? { right: '12px' }
              : { left: `${speech.x}px` }),
            animation: 'bubblePop 180ms ease-out forwards',
          }}
          className={`pointer-events-none absolute top-11 z-30 max-w-[min(220px,calc(100%-24px))] rounded-2xl border border-[#bae6fd] bg-white px-3 py-1.5 text-[12.5px] font-bold text-[#0f293a] shadow-md ${
            speech.align === 'center' ? '-translate-x-1/2 text-center' : 'text-left'
          }`}
        >
          <span className="text-[#0369a1]">{speech.name}：</span>
          {speech.text}
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-4 bottom-[18px] h-[2px] rounded-full bg-[#bae6fd]" />

      {members.map((m) => {
        const isCurrent = m.id === activeMemberId;
        const bodyH = m.height - 32;
        const customAvatar = avatars[m.id];
        const displayName = displayNames[m.id] || m.name;
        return (
          <button
            key={m.id}
            ref={(el) => {
              figRefs.current[m.id] = el;
            }}
            type="button"
            aria-label={displayName}
            onClick={() => handleTapMember(m)}
            data-motion="walk"
            className="crew-fig absolute bottom-[18px] left-0 flex w-[44px] flex-col items-center focus:outline-none"
            style={{ height: `${m.height}px` }}
          >
            {m.hasCrown && (
              <span
                className={`pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 text-[15px] leading-none drop-shadow ${
                  customAvatar ? '-top-[19px]' : '-top-[14px]'
                }`}
              >
                👑
              </span>
            )}
            {customAvatar ? (
              <img
                src={customAvatar}
                alt={displayName}
                draggable={false}
                className={`relative z-10 -mt-1.5 h-[44px] w-[38px] shrink-0 object-contain drop-shadow-md ${
                  isCurrent ? 'scale-105' : ''
                }`}
              />
            ) : (
              <span
                className={`relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full text-[18px] text-white shadow-sm ${
                  isCurrent ? 'ring-2 ring-[#0c4a6e] ring-offset-1' : ''
                }`}
                style={{ backgroundColor: m.color }}
              >
                {m.emoji}
              </span>
            )}
            <svg
              viewBox="0 0 44 62"
              width="44"
              height={bodyH}
              className="pointer-events-none shrink-0"
              stroke={m.color}
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
              style={{ marginTop: '-5px' }}
            >
              <g className="crew-skeleton" style={{ transformOrigin: '22px 60px' }}>
                <path d="M22 0 Q20.5 15 22 29" />
                <path d="M17 8 Q22 6 27 8" />
                <path d="M18 29 Q22 27.5 26 29" />
                <g className="arm-l" style={{ transformOrigin: '22px 8px' }}>
                  <path d="M22 8 L12 17" />
                  <path d="M12 17 L13 26" />
                </g>
                <g className="arm-r" style={{ transformOrigin: '22px 8px' }}>
                  <path d="M22 8 L32 17" />
                  <path d="M32 17 L31 26" />
                </g>
                <g className="leg-l" style={{ transformOrigin: '22px 29px' }}>
                  <path d="M22 29 L16 43" />
                  <path d="M16 43 L13 59 L8 60" />
                </g>
                <g className="leg-r" style={{ transformOrigin: '22px 29px' }}>
                  <path d="M22 29 L27 43" />
                  <path d="M27 43 L30 59 L36 60" />
                </g>
              </g>
            </svg>
          </button>
        );
      })}
    </div>
  );
}

// ============================================================================
// 4. 沖繩那霸 & 慶良間互動地圖 (OkinawaMapTab — MapLibre GL JS + OpenFreeMap + 3D 地形)
// ============================================================================

// 免 API Key 的公開向量底圖、衛星影像與高程地形圖資（參考 Ireland-trip 地圖架構）
const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const ESRI_SATELLITE_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const AWS_TERRARIUM_DEM =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

function getPinColor(place: Place): string {
  if (place.category === '追鯨') return '#0c4a6e';
  if (place.category === '美食') return '#c2410c';
  if (place.category === '超市' || place.category === '逛街') return '#0f766e';
  if (place.category === '碼頭') return '#0369a1';
  return '#475569';
}

function getPinLabel(place: Place): string {
  if (place.category === '追鯨') return '🐋';
  if (place.category === '美食') return '🍽️';
  if (place.category === '超市') return '🛒';
  if (place.category === '碼頭') return '⚓';
  if (place.category === '交通') return '✈️';
  return '📍';
}

// 平滑相機緩動曲線（緩起步、平穩滑行、柔和煞車停靠）
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

// 粗略計算兩座標間距離（公里），用以動態調整飛行時間與拋物線弧度
function approxDistanceKm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * 111.32;
  const dLng = (b[0] - a[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * rad);
  return Math.hypot(dLat, dLng);
}

interface ManagedMapMarker {
  id: string;
  marker: MLMarker;
  wrapEl: HTMLButtonElement;
}

function OkinawaMapTab() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markersRef = useRef<ManagedMapMarker[]>([]);
  const tourRunRef = useRef(0);
  const is3DRef = useRef(false);
  const lastTerrainRef = useRef(false);

  const [mapReady, setMapReady] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<MapFilterId>('naha');
  const [isSatellite, setIsSatellite] = useState(false);
  const [is3D, setIs3D] = useState(false);
  const [isTouring, setIsTouring] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<Place>(PLACES[0]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    is3DRef.current = is3D;
  }, [is3D]);

  const visiblePlaces = useMemo(() => {
    if (selectedFilter === 'all') return PLACES;
    if (selectedFilter === 'naha') return PLACES.filter((p) => p.id !== 'kerama-whales');
    if (selectedFilter === 'food') {
      return PLACES.filter((p) => p.isHotel || p.category === '美食');
    }
    if (selectedFilter === 'shop') {
      return PLACES.filter((p) => p.isHotel || p.category === '超市' || p.category === '逛街');
    }
    return PLACES.filter((p) => p.dayNums.includes(selectedFilter));
  }, [selectedFilter]);

  const visibleRoutes = useMemo(() => {
    if (selectedFilter === 'all') return DAY_ROUTES;
    if (typeof selectedFilter === 'number') {
      return DAY_ROUTES.filter((r) => r.day === selectedFilter);
    }
    return [];
  }, [selectedFilter]);

  const stopTour = useCallback(() => {
    tourRunRef.current += 1;
    setIsTouring(false);
  }, []);

  const flyToPlace = useCallback(
    (
      place: Place,
      options?: { tourMode?: boolean; stepIndex?: number }
    ): Promise<void> => {
      const m = mapRef.current;
      if (!m) return Promise.resolve();

      const cur = m.getCenter();
      const distKm = approxDistanceKm([cur.lng, cur.lat], place.coords);
      const isWhaleZone = place.id === 'kerama-whales';
      const isLongOceanHop = distKm > 8 || isWhaleZone;

      // 依移動距離動態計算飛行時間與縮放拋物線弧度
      const duration = options?.tourMode
        ? isLongOceanHop
          ? 2300
          : Math.round(1450 + Math.min(distKm, 6) * 110)
        : isLongOceanHop
        ? 1950
        : Math.round(1150 + Math.min(distKm, 6) * 95);

      const curve = isLongOceanHop ? 1.55 : 1.28;
      const targetPitch = is3DRef.current
        ? 60
        : options?.tourMode
        ? isWhaleZone
          ? 34
          : 26
        : 0;
      const targetBearing = is3DRef.current
        ? m.getBearing()
        : options?.tourMode
        ? ((options.stepIndex ?? 0) % 2 === 0 ? -10 : 10)
        : 0;

      return new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(fallbackTimer);
          m.off('moveend', finish);
          resolve();
        };
        const fallbackTimer = setTimeout(finish, duration + 250);
        m.once('moveend', finish);

        m.flyTo({
          center: place.coords,
          zoom: isWhaleZone ? 11.4 : 15.2,
          pitch: targetPitch,
          bearing: targetBearing,
          curve,
          duration,
          easing: easeInOutCubic,
          essential: true,
        });
      });
    },
    []
  );

  const fitPlacesBounds = useCallback(
    (placesToFit: Place[], filterVal: MapFilterId = selectedFilter) => {
      const m = mapRef.current;
      if (!m || placesToFit.length === 0) return;

      const bounds = new maplibregl.LngLatBounds();
      placesToFit.forEach((p) => bounds.extend(p.coords));

      if (!bounds.isEmpty()) {
        const maxZoom =
          filterVal === 'food' || filterVal === 'shop'
            ? 15.2
            : filterVal === 'naha'
            ? 14.2
            : 12.6;
        m.fitBounds(bounds, {
          padding: { top: 64, bottom: 56, left: 56, right: 64 },
          maxZoom,
          pitch: is3DRef.current ? 55 : 0,
          bearing: 0,
          duration: 950,
          easing: easeInOutCubic,
          essential: true,
        });
      }
    },
    [selectedFilter]
  );

  // 初始化 MapLibre GL JS 地圖與免金鑰圖層（向量底圖 + Esri 衛星 + AWS DEM 3D 地形與山影 + 路線圖層）
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    maplibregl.setWorkerUrl(new URL(maplibreWorkerUrl, window.location.href).href);

    const m = new maplibregl.Map({
      container,
      style: OPENFREEMAP_STYLE,
      center: [127.6795, 26.2135],
      zoom: 13.4,
      pitch: 0,
      bearing: 0,
      maxPitch: 70,
      attributionControl: false,
    });

    m.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: 'OpenFreeMap · Esri · AWS Terrain',
      }),
      'bottom-right'
    );
    m.addControl(
      new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }),
      'top-right'
    );
    m.addControl(
      new maplibregl.GeolocateControl({
        trackUserLocation: true,
        positionOptions: { enableHighAccuracy: true },
      }),
      'top-right'
    );

    m.on('load', () => {
      const firstSymbol = m
        .getStyle()
        .layers?.find((l: { type: string; id: string }) => l.type === 'symbol')?.id;

      // 衛星影像圖層（置於地名文字下方，確保路名與地標依然清晰）
      m.addSource('sat', {
        type: 'raster',
        tiles: [ESRI_SATELLITE_TILES],
        tileSize: 256,
        maxzoom: 18,
      });
      m.addLayer(
        {
          id: 'sat',
          type: 'raster',
          source: 'sat',
          layout: { visibility: 'none' },
        },
        firstSymbol
      );

      // 依 MapLibre 建議將山影與 3D 地形使用獨立 raster-dem 來源
      const demSource = {
        type: 'raster-dem' as const,
        tiles: [AWS_TERRARIUM_DEM],
        tileSize: 256,
        maxzoom: 14,
        encoding: 'terrarium' as const,
      };
      m.addSource('dem-shade', demSource);
      m.addSource('dem-3d', demSource);
      m.addLayer(
        {
          id: 'hillshade',
          type: 'hillshade',
          source: 'dem-shade',
          paint: {
            'hillshade-exaggeration': 0.35,
            'hillshade-shadow-color': '#2d3b36',
          },
        },
        firstSymbol
      );

      // 每日行程路線 GeoJSON 圖層（陸地實線 + 海上賞鯨虛線）
      m.addSource('routes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      m.addLayer({
        id: 'routes-casing',
        type: 'line',
        source: 'routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 7.5,
          'line-opacity': 0.9,
        },
      });
      m.addLayer({
        id: 'routes-land',
        type: 'line',
        source: 'routes',
        filter: ['==', ['get', 'sea'], 0],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4.5,
          'line-opacity': 0.95,
        },
      });
      m.addLayer({
        id: 'routes-sea',
        type: 'line',
        source: 'routes',
        filter: ['==', ['get', 'sea'], 1],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4.5,
          'line-dasharray': [2, 1.8],
          'line-opacity': 0.95,
        },
      });

      // 預設折疊右下角版權資訊列為 (i) 按鈕
      const attrib = container.querySelector('.maplibregl-ctrl-attrib');
      attrib?.classList.remove('maplibregl-compact-show');
      attrib?.removeAttribute('open');

      setMapReady(true);
    });

    // 手動拖曳地圖時自動停止飛行導覽
    m.on('dragstart', () => {
      tourRunRef.current += 1;
      setIsTouring(false);
    });

    mapRef.current = m;
    const resizeObserver = new ResizeObserver(() => m.resize());
    resizeObserver.observe(container);

    return () => {
      tourRunRef.current += 1;
      resizeObserver.disconnect();
      markersRef.current.forEach(({ marker }) => marker.remove());
      markersRef.current = [];
      m.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // 更新 GeoJSON 路線資料
  useEffect(() => {
    const m = mapRef.current;
    if (!mapReady || !m) return;
    const src = m.getSource('routes') as GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: visibleRoutes.map((route) => ({
        type: 'Feature',
        properties: {
          color: route.color,
          sea: route.day === 2 || route.day === 3 ? 1 : 0,
        },
        geometry: {
          type: 'LineString',
          coordinates: route.coords,
        },
      })),
    });
  }, [mapReady, visibleRoutes]);

  // 切換衛星影像
  useEffect(() => {
    const m = mapRef.current;
    if (!mapReady || !m || !m.getLayer('sat')) return;
    m.setLayoutProperty('sat', 'visibility', isSatellite ? 'visible' : 'none');
  }, [mapReady, isSatellite]);

  // 切換真實 3D 高程地形與 60° 俯視角
  useEffect(() => {
    const m = mapRef.current;
    if (!mapReady || !m) return;
    m.setTerrain(is3D ? { source: 'dem-3d', exaggeration: 1.5 } : null);
    if (lastTerrainRef.current !== is3D) {
      m.easeTo({
        pitch: is3D ? 60 : 0,
        duration: 900,
        easing: easeOutCubic,
        essential: true,
      });
    }
    lastTerrainRef.current = is3D;
  }, [mapReady, is3D]);

  // 依篩選條件建立地圖標記（保留 DOM 節點以支援平滑選取過場動畫）
  useEffect(() => {
    const m = mapRef.current;
    if (!mapReady || !m) return;

    markersRef.current.forEach(({ marker }) => marker.remove());
    markersRef.current = [];

    visiblePlaces.forEach((place) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'map-pin-wrap';
      el.dataset.selected = 'false';
      el.setAttribute('aria-label', place.zh);

      const pulse = document.createElement('span');
      pulse.className = 'map-pin-pulse';
      pulse.style.background = place.isHotel
        ? 'rgba(194, 65, 12, 0.35)'
        : `${getPinColor(place)}55`;
      el.appendChild(pulse);

      if (place.isHotel) {
        const badge = document.createElement('span');
        badge.className = 'map-pin-hotel';
        badge.textContent = `🛏️ ${place.hotelBadge || '飯店'}`;
        el.appendChild(badge);
      } else {
        const pin = document.createElement('span');
        pin.className = 'map-pin-dot';
        pin.style.background = getPinColor(place);
        pin.textContent = getPinLabel(place);
        el.appendChild(pin);
      }

      el.onclick = (e) => {
        e.stopPropagation();
        stopTour();
        setSelectedPlace(place);
        void flyToPlace(place);
      };

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat(place.coords)
        .addTo(m);
      markersRef.current.push({ id: place.id, marker, wrapEl: el });
    });
  }, [mapReady, visiblePlaces, stopTour, flyToPlace]);

  // 僅切換標記的選取狀態，讓縮放、光暈與層級平滑緩動過場
  useEffect(() => {
    if (!mapReady) return;
    markersRef.current.forEach(({ id, marker, wrapEl }) => {
      const isSelected = selectedPlace?.id === id;
      wrapEl.dataset.selected = isSelected ? 'true' : 'false';
      marker.getElement().style.zIndex = isSelected ? '6' : '1';
    });
  }, [mapReady, visiblePlaces, selectedPlace]);

  // 切換篩選類別時自動縮放至該組地點視野
  useEffect(() => {
    if (!mapReady) return;
    stopTour();
    fitPlacesBounds(visiblePlaces, selectedFilter);
    if (
      visiblePlaces.length > 0 &&
      !visiblePlaces.some((p) => p.id === selectedPlace?.id)
    ) {
      setSelectedPlace(visiblePlaces[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, selectedFilter]);

  const handleToggleTour = async () => {
    if (isTouring) {
      stopTour();
      return;
    }
    if (visiblePlaces.length === 0) return;

    const runId = ++tourRunRef.current;
    setIsTouring(true);
    for (let i = 0; i < visiblePlaces.length; i++) {
      if (tourRunRef.current !== runId) return;
      const target = visiblePlaces[i];
      setSelectedPlace(target);
      await flyToPlace(target, { tourMode: true, stepIndex: i });
      if (tourRunRef.current !== runId) return;
      // 抵達後柔和停留 1.8 秒讓團員閱讀地點資訊，再平滑起飛往下一點
      await new Promise((r) => setTimeout(r, 1800));
    }
    if (tourRunRef.current === runId) {
      setIsTouring(false);
      // 導覽結束後平滑拉回全覽視野
      fitPlacesBounds(visiblePlaces, selectedFilter);
    }
  };

  const handleCopyName = (id: string, text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
      }
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // 忽略剪貼簿權限錯誤
    }
  };

  const focusPlaceOnMap = (place: Place) => {
    stopTour();
    setSelectedPlace(place);
    flyToPlace(place);
  };

  const currentIdx = visiblePlaces.findIndex((p) => p.id === selectedPlace?.id);
  const handleStepPlace = (delta: number) => {
    if (visiblePlaces.length === 0) return;
    const baseIdx = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx = Math.max(0, Math.min(visiblePlaces.length - 1, baseIdx + delta));
    focusPlaceOnMap(visiblePlaces[nextIdx]);
  };

  const mapFilters: { id: MapFilterId; label: string }[] = [
    { id: 'naha', label: '那霸市區' },
    { id: 'all', label: '全覽含賞鯨' },
    { id: 'food', label: '🍽️ 美食' },
    { id: 'shop', label: '🛒 超市' },
    { id: 1, label: '第 1 天' },
    { id: 2, label: '第 2 天' },
    { id: 3, label: '第 3 天' },
    { id: 4, label: '第 4 天' },
  ];

  return (
    <div className="space-y-3.5">
      {/* 頂部篩選膠囊 */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {mapFilters.map((f) => {
          const active = selectedFilter === f.id;
          return (
            <button
              key={String(f.id)}
              type="button"
              onClick={() => setSelectedFilter(f.id)}
              className={`min-h-10 shrink-0 rounded-full border px-4 text-[14px] font-bold transition active:scale-95 ${
                active
                  ? 'border-[#0c4a6e] bg-[#0c4a6e] text-white shadow-sm'
                  : 'border-[#e7e2d8] bg-white text-[#0f293a]'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* MapLibre GL JS 向量互動地圖主容器 */}
      <div className="relative isolate h-[58vh] min-h-[410px] w-full overflow-hidden rounded-3xl border border-[#e7e2d8] bg-[#cfe3f4] shadow-[0_6px_20px_rgba(12,74,110,0.12)]">
        {/* 使用 inline absolute 避免 MapLibre CSS 覆蓋容器高度 */}
        <div ref={mapContainerRef} style={{ position: 'absolute', inset: 0 }} />

        {/* 左上角控制：衛星 + 真實 3D 地形 + 飛行導覽 + 回到全覽 */}
        <div className="absolute top-3 left-3 z-10 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setIsSatellite((v) => !v)}
            aria-pressed={isSatellite}
            className={`flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold shadow-md transition active:scale-95 ${
              isSatellite
                ? 'bg-[#0c4a6e] text-white'
                : 'bg-white/95 text-[#0f293a] backdrop-blur'
            }`}
          >
            <Satellite className="h-4 w-4" />
            <span>衛星</span>
          </button>

          <button
            type="button"
            onClick={() => setIs3D((v) => !v)}
            aria-pressed={is3D}
            className={`flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold shadow-md transition active:scale-95 ${
              is3D
                ? 'bg-[#0c4a6e] text-white'
                : 'bg-white/95 text-[#0f293a] backdrop-blur'
            }`}
          >
            <Mountain className="h-4 w-4" />
            <span>3D</span>
          </button>

          <button
            type="button"
            onClick={handleToggleTour}
            aria-pressed={isTouring}
            className={`flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold shadow-md transition active:scale-95 ${
              isTouring
                ? 'bg-[#c2410c] text-white'
                : 'bg-white/95 text-[#0f293a] backdrop-blur'
            }`}
          >
            {isTouring ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            <span>{isTouring ? '停止導覽' : '飛行導覽'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopTour();
              fitPlacesBounds(visiblePlaces, selectedFilter);
            }}
            aria-label="回到全覽視野"
            className="flex min-h-10 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-[13px] font-bold text-[#0f293a] shadow-md backdrop-blur transition active:scale-95"
          >
            <Crosshair className="h-4 w-4" />
            <span>全覽</span>
          </button>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-[#0f293a] shadow-sm backdrop-blur">
          🛏️ 飯店 · 🍽️ 美食 · 🛒 超市 · 🐋 追鯨
        </div>
      </div>

      {/* 選中地點詳細資訊卡片 */}
      {selectedPlace && (
        <article
          key={selectedPlace.id}
          className="map-card-enter rounded-3xl border border-[#e7e2d8] bg-white p-4 shadow-[0_2px_12px_rgba(12,74,110,0.06)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${
                  selectedPlace.isHotel
                    ? 'bg-[#fff7ed] text-[#c2410c]'
                    : 'bg-[#e0f2fe] text-[#0369a1]'
                }`}
              >
                {selectedPlace.isHotel ? '🛏️ 飯店' : selectedPlace.category} ·{' '}
                {selectedPlace.region}
              </span>
              <span className="rounded-full bg-[#faf7f2] px-2.5 py-0.5 text-[12px] font-semibold text-[#57534e]">
                {selectedPlace.days}
              </span>
            </div>
            <MapPin className="h-5 w-5 shrink-0 text-[#0369a1]" />
          </div>

          <h3 className="mt-2 text-[19px] font-extrabold text-[#0f293a]">
            {selectedPlace.zh}
          </h3>
          <p className="mt-0.5 text-[14px] font-bold text-[#0369a1]">
            {selectedPlace.en}
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#57534e]">
            {selectedPlace.desc}
          </p>

          <div className="mt-3.5 flex items-center gap-2">
            <button
              type="button"
              aria-label="上一個地點"
              disabled={currentIdx <= 0}
              onClick={() => handleStepPlace(-1)}
              className="grid h-11 w-10 shrink-0 place-items-center rounded-2xl border border-[#e7e2d8] bg-[#faf7f2] text-[#0f293a] transition active:scale-95 disabled:opacity-35"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <a
              href={
                selectedPlace.mapUrl ??
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  selectedPlace.query
                )}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0369a1] px-3 text-[14px] font-bold text-white transition active:scale-95"
            >
              <Navigation className="h-4 w-4" />
              <span>開啟 Google Maps 導航</span>
            </a>
            <button
              type="button"
              onClick={() => handleCopyName(selectedPlace.id, selectedPlace.en)}
              className="flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-2xl border border-[#e7e2d8] bg-[#faf7f2] px-3 text-[13px] font-bold text-[#0f293a] transition active:scale-95"
            >
              {copiedId === selectedPlace.id ? (
                <>
                  <Check className="h-4 w-4 text-[#0f766e]" />
                  <span className="text-[#0f766e]">已複製</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>複製</span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-label="下一個地點"
              disabled={currentIdx < 0 || currentIdx >= visiblePlaces.length - 1}
              onClick={() => handleStepPlace(1)}
              className="grid h-11 w-10 shrink-0 place-items-center rounded-2xl border border-[#e7e2d8] bg-[#faf7f2] text-[#0f293a] transition active:scale-95 disabled:opacity-35"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </article>
      )}

      {/* 快速清單 */}
      <section className="rounded-3xl border border-[#e7e2d8] bg-white p-3.5">
        <div className="mb-2 flex items-center justify-between px-1">
          <h4 className="text-[14px] font-extrabold text-[#0f293a]">
            目前顯示地點
          </h4>
          <span className="text-[12px] font-semibold text-[#6b7280]">
            共 {visiblePlaces.length} 處 · 點擊定位
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {visiblePlaces.map((p) => {
            const active = selectedPlace?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => focusPlaceOnMap(p)}
                className={`rounded-full border px-3 py-1.5 text-[13px] font-bold transition ${
                  active
                    ? 'border-[#0369a1] bg-[#e0f2fe] text-[#0369a1]'
                    : 'border-[#e7e2d8] bg-[#faf7f2] text-[#0f293a]'
                }`}
              >
                {p.isHotel ? '🛏️ ' : `${getPinLabel(p)} `}
                {p.zh}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 5. 即時日圓換算器 (JpyCalculator - 支援含稅/免稅 10% 試算)
// ============================================================================

const FALLBACK_JPY_PER_TWD = 4.75; // 1 TWD ≈ 4.75 JPY (1 JPY ≈ 0.2105 TWD)

function JpyCalculator({
  calcRef,
  isOpen = true,
  onToggle,
}: {
  calcRef: React.RefObject<HTMLElement | null>;
  isOpen?: boolean;
  onToggle?: () => void;
}) {
  const [rateJpyPerTwd, setRateJpyPerTwd] = useState(String(FALLBACK_JPY_PER_TWD));
  const [isTaxFree, setIsTaxFree] = useState(false);

  const [liveRates, setLiveRates] = useState<{
    jpyPerTwd: number;
    status: 'loading' | 'live' | 'fallback';
    updatedAt: string | null;
  }>({
    jpyPerTwd: FALLBACK_JPY_PER_TWD,
    status: 'loading',
    updatedAt: null,
  });

  const [lastEdited, setLastEdited] = useState<'jpy' | 'twd'>('jpy');
  const [jpyInput, setJpyInput] = useState('3000');
  const [twdInput, setTwdInput] = useState('632');

  const jpyInputRef = useRef(jpyInput);
  const twdInputRef = useRef(twdInput);
  jpyInputRef.current = jpyInput;
  twdInputRef.current = twdInput;

  const fetchLiveRates = useCallback(async (applyToInput = true) => {
    setLiveRates((prev) => ({ ...prev, status: 'loading' }));

    const tryApply = (twdToJpy: number) => {
      const rounded = Number(twdToJpy.toFixed(3));
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');

      setLiveRates({
        jpyPerTwd: rounded,
        status: 'live',
        updatedAt: `${hh}:${mm}`,
      });
      if (applyToInput) {
        setRateJpyPerTwd(String(rounded));
      }
    };

    try {
      const res = await fetch('https://open.er-api.com/v6/latest/TWD');
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.rates?.JPY === 'number') {
          tryApply(data.rates.JPY);
          return;
        }
      }
    } catch {
      // 嘗試備援 API
    }

    try {
      const res2 = await fetch(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json'
      );
      if (res2.ok) {
        const data2 = await res2.json();
        if (typeof data2?.twd?.jpy === 'number') {
          tryApply(data2.twd.jpy);
          return;
        }
      }
    } catch {
      // 退回預設匯率
    }

    setLiveRates((prev) => ({ ...prev, status: 'fallback' }));
  }, []);

  useEffect(() => {
    fetchLiveRates(true);
  }, [fetchLiveRates]);

  const parsedRate = Math.max(parseFloat(rateJpyPerTwd) || FALLBACK_JPY_PER_TWD, 0.1);
  const twdPerJpy = 1 / parsedRate;
  const taxMultiplier = isTaxFree ? 1 / 1.1 : 1;

  useEffect(() => {
    if (lastEdited === 'jpy') {
      const j = parseFloat(jpyInputRef.current);
      if (Number.isFinite(j)) {
        setTwdInput(String(Math.round((j * taxMultiplier) / parsedRate)));
      }
    } else {
      const t = parseFloat(twdInputRef.current);
      if (Number.isFinite(t)) {
        setJpyInput(String(Math.round((t * parsedRate) / taxMultiplier)));
      }
    }
  }, [parsedRate, taxMultiplier, lastEdited]);

  const handleJpyChange = (val: string) => {
    const clean = sanitizeDecimalInput(val);
    setLastEdited('jpy');
    setJpyInput(clean);
    const num = parseFloat(clean);
    if (Number.isFinite(num)) {
      setTwdInput(String(Math.round((num * taxMultiplier) / parsedRate)));
    } else {
      setTwdInput('');
    }
  };

  const handleTwdChange = (val: string) => {
    const clean = sanitizeDecimalInput(val);
    setLastEdited('twd');
    setTwdInput(clean);
    const num = parseFloat(clean);
    if (Number.isFinite(num)) {
      setJpyInput(String(Math.round((num * parsedRate) / taxMultiplier)));
    } else {
      setJpyInput('');
    }
  };

  const applyQuickJpy = (amount: number) => {
    setLastEdited('jpy');
    setJpyInput(String(amount));
    setTwdInput(String(Math.round((amount * taxMultiplier) / parsedRate)));
  };

  const quickJpyList = [
    { label: '¥500', value: 500 },
    { label: '¥1,000', value: 1000 },
    { label: '¥3,000', value: 3000 },
    { label: '¥5,500', value: 5500 },
    { label: '¥10,000', value: 10000 },
  ];

  return (
    <section
      ref={calcRef}
      className="rounded-3xl border-2 border-[#0369a1]/25 bg-white p-4 shadow-[0_4px_16px_rgba(3,105,161,0.08)]"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-[#e0f2fe] text-[#0369a1]">
            <ArrowRightLeft className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[17.5px] font-bold text-[#0f293a]">即時日圓換算器</h3>
            <p className="truncate text-[12px] font-semibold text-[#0369a1]">
              1 JPY ≈ {formatNumber(twdPerJpy, 4)} TWD
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {isOpen && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fetchLiveRates(true);
              }}
              disabled={liveRates.status === 'loading'}
              className="flex min-h-8 items-center gap-1.5 rounded-full border border-[#e7e2d8] bg-[#faf7f2] px-2.5 text-[11.5px] font-bold text-[#0f293a] transition active:scale-95 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#0369a1] ${
                  liveRates.status === 'loading' ? 'animate-spin' : ''
                }`}
              />
              <span>
                {liveRates.status === 'loading'
                  ? '更新中...'
                  : liveRates.status === 'live'
                  ? `即時 ${liveRates.updatedAt}`
                  : '參考即期'}
              </span>
            </button>
          )}
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-label={isOpen ? '收合即時日圓換算器' : '展開即時日圓換算器'}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#f4f0e8] text-[#57534e]"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="mt-3">
      {/* 含稅 / 免稅 10% 切換 */}
      <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#f4f0e8] p-1">
        <button
          type="button"
          onClick={() => setIsTaxFree(false)}
          className={`min-h-10 rounded-xl text-[13.5px] font-bold transition ${
            !isTaxFree ? 'bg-[#0369a1] text-white shadow-sm' : 'text-[#57534e]'
          }`}
        >
          一般含稅價
        </button>
        <button
          type="button"
          onClick={() => setIsTaxFree(true)}
          className={`min-h-10 rounded-xl text-[13.5px] font-bold transition ${
            isTaxFree ? 'bg-[#c2410c] text-white shadow-sm' : 'text-[#57534e]'
          }`}
        >
          免稅退 10% 試算
        </button>
      </div>

      {/* 匯率微調 */}
      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-[#faf7f2] px-3 py-2">
        <span className="text-[12.5px] font-semibold text-[#57534e]">
          1 台幣換日圓 (JPY)
        </span>
        <input
          type="number"
          step="0.01"
          inputMode="decimal"
          value={rateJpyPerTwd}
          onChange={(e) => setRateJpyPerTwd(e.target.value)}
          className="w-24 rounded-xl border border-[#e7e2d8] bg-white px-2.5 py-1 text-right text-[15px] font-bold text-[#0f293a] focus:border-[#0369a1] focus:outline-none"
        />
      </div>

      {/* 雙向輸入框 */}
      <div className="space-y-2.5">
        <div className="rounded-2xl border border-[#e7e2d8] bg-[#faf7f2]/70 px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold text-[#57534e]">
              日圓 JPY (¥){isTaxFree ? '（輸入含稅標價）' : ''}
            </span>
            {isTaxFree && Number.isFinite(parseFloat(jpyInput)) && (
              <span className="text-[12px] font-bold text-[#c2410c]">
                退稅後 ≈ ¥{formatNumber(Math.round(parseFloat(jpyInput) / 1.1))}
              </span>
            )}
          </div>
          <input
            type="text"
            inputMode="numeric"
            value={jpyInput}
            onChange={(e) => handleJpyChange(e.target.value)}
            placeholder="輸入日圓"
            className="mt-1 w-full bg-transparent text-[24px] font-extrabold tracking-tight text-[#0f293a] focus:outline-none"
          />
        </div>

        <div className="rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold text-[#0369a1]">
              折合台幣 TWD (NT$)
            </span>
            <span className="text-[11px] font-medium text-[#57534e]">
              輸入台幣也可反算日圓
            </span>
          </div>
          <input
            type="text"
            inputMode="decimal"
            value={twdInput}
            onChange={(e) => handleTwdChange(e.target.value)}
            placeholder="輸入台幣"
            className="mt-1 w-full bg-transparent text-[24px] font-extrabold tracking-tight text-[#0369a1] focus:outline-none"
          />
        </div>
      </div>

      {/* 快捷金額 */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {quickJpyList.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => applyQuickJpy(q.value)}
            className={`min-h-8 rounded-full border px-3 text-[12.5px] font-bold transition ${
              Number(jpyInput) === q.value
                ? 'border-[#0369a1] bg-[#0369a1] text-white'
                : 'border-[#e7e2d8] bg-[#faf7f2] text-[#0f293a]'
            }`}
          >
            {q.label}
          </button>
        ))}
      </div>
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 5.5 頁面右上方互動小遊戲 (WhaleMiniGameModal - 慶良間追鯨人品大考驗)
// ============================================================================

const GAME_DURATION = 20;

interface OceanTarget {
  type: string;
  emoji: string;
  label: string;
  points: number;
  weight: number;
}

interface ActiveSlot extends OceanTarget {
  id: string;
  hit: boolean;
}

const OCEAN_TARGETS: OceanTarget[] = [
  { type: 'mom-calf', emoji: '🐳', label: '母子鯨', points: 50, weight: 10 },
  { type: 'humpback', emoji: '🐋', label: '大翅鯨', points: 30, weight: 22 },
  { type: 'turtle', emoji: '🐢', label: '海龜', points: 15, weight: 24 },
  { type: 'fish', emoji: '🐠', label: '魚群', points: 10, weight: 22 },
  { type: 'jelly', emoji: '🪼', label: '水母', points: -20, weight: 22 },
];

function pickRandomTarget(): OceanTarget {
  const total = OCEAN_TARGETS.reduce((sum, t) => sum + t.weight, 0);
  let r = Math.random() * total;
  for (const t of OCEAN_TARGETS) {
    r -= t.weight;
    if (r <= 0) return t;
  }
  return OCEAN_TARGETS[1];
}

function getWhaleFortune(score: number): string {
  if (score >= 300) return '🐋 傳說級鯨王！明天母子鯨直接游到你面前打招呼！';
  if (score >= 200) return '🌊 人品大爆發！準備好清記憶卡拍爆大翅鯨吧！';
  if (score >= 120) return '🤿 穩健追鯨手！海況不錯，有機會近距離共游喔！';
  return '⚓ 暖身中！出海前記得先吃暈船藥再集氣一次！';
}

interface WhaleMiniGameModalProps {
  onClose: () => void;
  activeGroup: TripGroup;
  activeMember: Member;
  activeMemberDisplayName?: string;
  leaderboard: GameScoreEntry[];
  onSaveScore: (score: number) => void;
  canClearLeaderboard?: boolean;
  onClearLeaderboard?: (targetMemberId?: string) => Promise<boolean>;
}

function WhaleMiniGameModal({
  onClose,
  activeGroup,
  activeMember,
  activeMemberDisplayName,
  leaderboard,
  onSaveScore,
  canClearLeaderboard = false,
  onClearLeaderboard,
}: WhaleMiniGameModalProps) {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'ended'>('ready');
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [slots, setSlots] = useState<(ActiveSlot | null)[]>(() => Array(9).fill(null));
  const [popups, setPopups] = useState<
    Record<number, { id: number; text: string; isBad: boolean }>
  >({});
  const [isClearingScores, setIsClearingScores] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearNotice, setClearNotice] = useState<string | null>(null);

  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const slotTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const popupTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const spawnIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearAllTimers = useCallback(() => {
    if (spawnIntervalRef.current) {
      clearInterval(spawnIntervalRef.current);
      spawnIntervalRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    Object.values(slotTimersRef.current).forEach((t) => clearTimeout(t));
    slotTimersRef.current = {};
    Object.values(popupTimersRef.current).forEach((t) => clearTimeout(t));
    popupTimersRef.current = {};
  }, []);

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  useEffect(() => {
    if (phase === 'playing' && timeLeft === 0) {
      clearAllTimers();
      setSlots(Array(9).fill(null));
      setPhase('ended');
      onSaveScore(scoreRef.current);
    }
  }, [phase, timeLeft, clearAllTimers, onSaveScore]);

  const spawnOne = useCallback(() => {
    setSlots((prev) => {
      const emptyIndices = prev
        .map((v, i) => (v === null ? i : -1))
        .filter((i) => i !== -1);
      if (emptyIndices.length === 0) return prev;

      const idx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
      const target = pickRandomTarget();
      const id = `${Date.now()}-${Math.random()}`;
      const next = [...prev];
      next[idx] = { ...target, id, hit: false };

      if (slotTimersRef.current[idx]) clearTimeout(slotTimersRef.current[idx]);
      slotTimersRef.current[idx] = setTimeout(() => {
        setSlots((cur) => {
          if (cur[idx]?.id !== id) return cur;
          const updated = [...cur];
          updated[idx] = null;
          return updated;
        });
      }, 950 + Math.random() * 400);

      return next;
    });
  }, []);

  const startGame = () => {
    clearAllTimers();
    scoreRef.current = 0;
    comboRef.current = 0;
    setScore(0);
    setCombo(0);
    setTimeLeft(GAME_DURATION);
    setSlots(Array(9).fill(null));
    setPopups({});
    setPhase('playing');

    spawnOne();
    spawnIntervalRef.current = setInterval(() => {
      spawnOne();
      if (Math.random() < 0.4) spawnOne();
    }, 520);

    countdownIntervalRef.current = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
  };

  const handleTapSlot = (idx: number) => {
    if (phase !== 'playing') return;
    const item = slots[idx];
    if (!item || item.hit) return;

    const isBad = item.points < 0;
    const nextCombo = isBad ? 0 : comboRef.current + 1;
    comboRef.current = nextCombo;
    const bonus = !isBad && nextCombo >= 4 ? 5 : 0;
    const delta = item.points + bonus;

    scoreRef.current = Math.max(0, scoreRef.current + delta);
    setScore(scoreRef.current);
    setCombo(nextCombo);

    if (slotTimersRef.current[idx]) clearTimeout(slotTimersRef.current[idx]);
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = null;
      return next;
    });

    const popId = Date.now() + Math.random();
    setPopups((prev) => ({
      ...prev,
      [idx]: {
        id: popId,
        text: delta > 0 ? `+${delta}` : `${delta}`,
        isBad,
      },
    }));
    if (popupTimersRef.current[idx]) clearTimeout(popupTimersRef.current[idx]);
    popupTimersRef.current[idx] = setTimeout(() => {
      setPopups((prev) => {
        if (prev[idx]?.id !== popId) return prev;
        const next = { ...prev };
        delete next[idx];
        return next;
      });
    }, 450);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-sm overflow-y-auto rounded-3xl border border-[#bae6fd] bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-extrabold text-[#0f293a]">
              🐋 慶良間追鯨人品大考驗
            </h2>
            <p className="text-[12px] font-semibold text-[#0369a1]">
              挑戰者：{activeMember.emoji} {activeMemberDisplayName || activeMember.name} · {activeGroup.label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉小遊戲"
            className="grid h-9 w-9 place-items-center rounded-full bg-[#faf7f2] text-[#57534e]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 狀態列：分數 / 連擊 / 時間 */}
        <div className="mb-3 grid grid-cols-3 gap-2 rounded-2xl bg-[#f0f9ff] p-2.5 text-center">
          <div>
            <div className="text-[11px] font-bold text-[#6b7280]">目前分數</div>
            <div className="text-[20px] font-extrabold text-[#0369a1]">{score}</div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#6b7280]">連擊</div>
            <div className="text-[20px] font-extrabold text-[#c2410c]">
              {combo > 1 ? `${combo}x` : '-'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#6b7280]">剩餘秒數</div>
            <div
              className={`text-[20px] font-extrabold ${
                timeLeft <= 5 && phase === 'playing' ? 'text-[#dc2626]' : 'text-[#0f293a]'
              }`}
            >
              {timeLeft}s
            </div>
          </div>
        </div>

        {/* 遊戲主區：3x3 海洋方格 */}
        {phase === 'ready' && (
          <div className="space-y-3 rounded-2xl border border-[#dbeafe] bg-gradient-to-b from-[#e0f2fe] to-[#f0f9ff] p-4 text-center">
            <div className="text-[40px] leading-none">🐳 🐋 🐢</div>
            <p className="text-[13.5px] font-bold leading-relaxed text-[#0c4a6e]">
              20 秒內點擊海面出現的海洋生物累積人品值！
              <br />
              小心別點到有毒水母 🪼 會扣分喔！
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 text-[11.5px] font-bold">
              <span className="rounded-full bg-white px-2.5 py-1 text-[#0369a1]">🐳 +50</span>
              <span className="rounded-full bg-white px-2.5 py-1 text-[#0369a1]">🐋 +30</span>
              <span className="rounded-full bg-white px-2.5 py-1 text-[#0f766e]">🐢 +15</span>
              <span className="rounded-full bg-white px-2.5 py-1 text-[#0f766e]">🐠 +10</span>
              <span className="rounded-full bg-[#fef2f2] px-2.5 py-1 text-[#dc2626]">🪼 -20</span>
            </div>
            <button
              type="button"
              onClick={startGame}
              className="mt-1 min-h-12 w-full rounded-2xl bg-[#0369a1] text-[16px] font-extrabold text-white shadow-md transition active:scale-95"
            >
              開始出海追鯨！
            </button>
          </div>
        )}

        {phase === 'playing' && (
          <div className="grid grid-cols-3 gap-2.5 rounded-2xl bg-gradient-to-b from-[#0284c7] to-[#0c4a6e] p-3">
            {slots.map((item, idx) => {
              const pop = popups[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleTapSlot(idx);
                  }}
                  className="relative grid h-[82px] place-items-center overflow-hidden rounded-2xl border border-white/20 bg-white/15 text-center backdrop-blur-xs transition active:scale-90 select-none"
                >
                  {item ? (
                    <div className="flex flex-col items-center">
                      <span className="text-[34px] leading-none drop-shadow">
                        {item.emoji}
                      </span>
                      <span className="mt-1 rounded-full bg-black/25 px-1.5 text-[10px] font-bold text-white">
                        {item.label}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[18px] opacity-25">〰️</span>
                  )}

                  {pop && (
                    <span
                      className={`pointer-events-none absolute top-1.5 right-2 rounded-full px-1.5 py-0.5 text-[12px] font-extrabold shadow ${
                        pop.isBad
                          ? 'bg-[#fef2f2] text-[#dc2626]'
                          : 'bg-[#fef9c3] text-[#854d0e]'
                      }`}
                    >
                      {pop.text}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {phase === 'ended' && (
          <div className="space-y-3 rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-4 text-center">
            <div className="text-[13px] font-bold text-[#92400e]">本局最終人品分數</div>
            <div className="text-[40px] font-extrabold leading-none text-[#0369a1]">
              {score}
            </div>
            <p className="text-[14px] font-bold leading-snug text-[#451a03]">
              {getWhaleFortune(score)}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="min-h-11 w-full rounded-2xl bg-[#0369a1] text-[15px] font-extrabold text-white shadow-sm transition active:scale-95"
            >
              再玩一次刷新紀錄
            </button>
          </div>
        )}

        {/* 本團即時排行榜 */}
        <div className="mt-4 rounded-2xl border border-[#e7e2d8] bg-[#faf7f2] p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-[#0f293a]">
              <Trophy className="h-4 w-4 text-[#d97706]" />
              <span>{activeGroup.label} 追鯨排行榜</span>
            </div>
            <span className="text-[11px] font-semibold text-[#6b7280]">自動同步最高分</span>
          </div>
          {leaderboard.length === 0 ? (
            <p className="py-2 text-center text-[12.5px] text-[#6b7280]">
              還沒有人上榜，快來當本團第一位鯨王！
            </p>
          ) : (
            <ul className="space-y-1.5">
              {leaderboard.slice(0, 5).map((entry, idx) => (
                <li
                  key={entry.memberId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-1.5 text-[13px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-5 shrink-0 text-center font-extrabold text-[#d97706]">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`}
                    </span>
                    <span className="shrink-0">{entry.emoji}</span>
                    <span className="truncate font-bold text-[#0f293a]">{entry.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-extrabold text-[#0369a1]">{entry.score} 分</span>
                    {canClearLeaderboard && onClearLeaderboard && (
                      <button
                        type="button"
                        disabled={isClearingScores}
                        aria-label={`清除 ${entry.name} 的分數`}
                        title={`清除 ${entry.name} 的分數`}
                        onClick={async () => {
                          setIsClearingScores(true);
                          setConfirmClearAll(false);
                          const ok = await onClearLeaderboard(entry.memberId);
                          setIsClearingScores(false);
                          if (ok) {
                            setClearNotice(`已清除「${entry.name}」的排行紀錄`);
                            window.setTimeout(() => setClearNotice(null), 2200);
                          }
                        }}
                        className="grid h-6 w-6 place-items-center rounded-lg text-[#9ca3af] transition hover:bg-[#fef2f2] hover:text-[#dc2626] active:scale-95 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {clearNotice && (
            <p className="mt-2 text-center text-[11.5px] font-extrabold text-[#15803d]">
              ✓ {clearNotice}
            </p>
          )}

          {canClearLeaderboard && onClearLeaderboard && leaderboard.length > 0 && (
            <div className="mt-2.5 border-t border-[#e7e2d8] pt-2.5">
              {confirmClearAll ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-2.5 py-2 text-[11.5px] font-bold text-[#991b1b]">
                  <span>確定清空「{activeGroup.label}」全部排行分數？</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isClearingScores}
                      onClick={() => setConfirmClearAll(false)}
                      className="rounded-lg bg-white px-2.5 py-1 text-[11.5px] font-bold text-[#57534e] shadow-2xs"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={isClearingScores}
                      onClick={async () => {
                        setIsClearingScores(true);
                        const ok = await onClearLeaderboard();
                        setIsClearingScores(false);
                        setConfirmClearAll(false);
                        if (ok) {
                          setClearNotice(`已清空「${activeGroup.label}」排行榜！`);
                          window.setTimeout(() => setClearNotice(null), 2200);
                        }
                      }}
                      className="rounded-lg bg-[#dc2626] px-2.5 py-1 text-[11.5px] font-extrabold text-white shadow-2xs disabled:opacity-60"
                    >
                      {isClearingScores ? '清空中...' : '確認清空'}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isClearingScores}
                  onClick={() => setConfirmClearAll(true)}
                  className="flex min-h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-[#fecaca] bg-white px-3 text-[12px] font-extrabold text-[#dc2626] transition hover:bg-[#fef2f2] active:scale-[0.99] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>👑 教練管理：清空本團排行榜</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5.6 火柴人頭部貼紙裁切工具 (AvatarCropModal)
// ============================================================================

const PREVIEW_SIZE = 240;
const HEAD_RX = 72;
const HEAD_RY = 88;

function isCoachMember(memberId: string): boolean {
  return memberId === 'coach1' || memberId === 'coach2';
}

function getAvatarKey(groupId: string, memberId: string): string {
  return isCoachMember(memberId) ? memberId : `${groupId}_${memberId}`;
}

interface AvatarCropModalProps {
  members: Member[];
  initialMember: Member | null;
  lockedMemberId: string;
  canEditAllMembers: boolean;
  activeGroupLabel: string;
  avatars: Record<string, string>;
  displayNames?: Record<string, string>;
  onClose: () => void;
  onSaveAvatar: (memberId: string, dataUrl: string) => Promise<void>;
  onRemoveAvatar: (memberId: string) => Promise<void>;
}

function AvatarCropModal({
  members,
  initialMember,
  lockedMemberId,
  canEditAllMembers,
  activeGroupLabel,
  avatars,
  displayNames = {},
  onClose,
  onSaveAvatar,
  onRemoveAvatar,
}: AvatarCropModalProps) {
  const [targetId, setTargetId] = useState(
    canEditAllMembers ? initialMember?.id || lockedMemberId : lockedMemberId
  );
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1.6);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isSaving, setIsSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const targetMember = useMemo(
    () => members.find((m) => m.id === targetId) || members[0] || MEMBERS[0],
    [members, targetId]
  );

  // 繪製即時頭部裁切預覽
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseScale = Math.max(
      PREVIEW_SIZE / imgEl.naturalWidth,
      PREVIEW_SIZE / imgEl.naturalHeight
    );
    const drawW = imgEl.naturalWidth * baseScale * zoom;
    const drawH = imgEl.naturalHeight * baseScale * zoom;
    const dx = PREVIEW_SIZE / 2 + offset.x - drawW / 2;
    const dy = PREVIEW_SIZE / 2 + offset.y - drawH / 2;

    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.drawImage(imgEl, dx, dy, drawW, drawH);

    // 外部半透明遮罩，只清楚露出中央橢圓頭部範圍
    ctx.save();
    ctx.fillStyle = 'rgba(15, 41, 58, 0.58)';
    ctx.beginPath();
    ctx.rect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.ellipse(
      PREVIEW_SIZE / 2,
      PREVIEW_SIZE / 2,
      HEAD_RX,
      HEAD_RY,
      0,
      0,
      Math.PI * 2,
      true
    );
    ctx.fill();

    // 虛線頭型框提示
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(PREVIEW_SIZE / 2, PREVIEW_SIZE / 2, HEAD_RX, HEAD_RY, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }, [imgEl, zoom, offset]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        setImgEl(image);
        setZoom(1.8);
        setOffset({ x: 0, y: 0 });
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imgEl) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setOffset({
      x: d.origX + (e.clientX - d.startX),
      y: d.origY + (e.clientY - d.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleConfirmCrop = async () => {
    if (!imgEl || isSaving) return;
    setIsSaving(true);
    try {
      const outW = 160;
      const outH = 192;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) return;

      const baseScale = Math.max(
        PREVIEW_SIZE / imgEl.naturalWidth,
        PREVIEW_SIZE / imgEl.naturalHeight
      );
      const drawW = imgEl.naturalWidth * baseScale * zoom;
      const drawH = imgEl.naturalHeight * baseScale * zoom;

      // 先畫白色貼紙外框，再以 1:1 橢圓遮罩只裁切頭部
      ctx.clearRect(0, 0, outW, outH);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(outW / 2, outH / 2, HEAD_RX + 4, HEAD_RY + 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(outW / 2, outH / 2, HEAD_RX, HEAD_RY, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        imgEl,
        outW / 2 + offset.x - drawW / 2,
        outH / 2 + offset.y - drawH / 2,
        drawW,
        drawH
      );
      ctx.restore();

      const dataUrl = outCanvas.toDataURL('image/png');
      await onSaveAvatar(targetId, dataUrl);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const existingAvatar = avatars[targetId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-3xl border border-[#bae6fd] bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-extrabold text-[#0f293a]">
              📷 火柴人頭部貼紙設定
            </h2>
            <p className="text-[12px] font-semibold text-[#0369a1]">
              {isCoachMember(targetId)
                ? '帶隊教練頭像會同步顯示於第 1 團與第 2 團'
                : `${activeGroupLabel}專屬頭像，與另一團團員分開獨立顯示`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="grid h-9 w-9 place-items-center rounded-full bg-[#faf7f2] text-[#57534e]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 選擇要更換頭像的成員（一般團員鎖定本人不可誤換他人；帶隊教練可協助全團設定） */}
        {canEditAllMembers ? (
          <div className="mb-3 space-y-1.5">
            <p className="text-[11.5px] font-bold text-[#0369a1]">
              👑 教練權限：可設定自己或協助團員更換頭像
            </p>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setTargetId(m.id);
                    setImgEl(null);
                  }}
                  className={`flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-[12.5px] font-bold transition ${
                    m.id === targetId
                      ? 'border-transparent text-white shadow-xs'
                      : 'border-[#e7e2d8] bg-[#faf7f2] text-[#57534e]'
                  }`}
                  style={m.id === targetId ? { backgroundColor: m.color } : undefined}
                >
                  <span>{m.emoji}</span>
                  <span>{displayNames[m.id] || m.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mb-3 flex items-center gap-1.5 rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] px-3 py-2 text-[12.5px] font-bold text-[#0c4a6e]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#0369a1]" />
            <span>
              已鎖定本人：{targetMember.emoji} {displayNames[targetMember.id] || targetMember.name}（僅可更換自己的頭像）
            </span>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {!imgEl ? (
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-[#bae6fd] bg-[#f0f9ff]/70 p-5 text-center">
            {existingAvatar ? (
              <img
                src={existingAvatar}
                alt={displayNames[targetMember.id] || targetMember.name}
                className="mb-3 h-24 w-20 object-contain drop-shadow-md"
              />
            ) : (
              <span
                className="mb-3 grid h-16 w-16 place-items-center rounded-full text-[30px] text-white shadow-sm"
                style={{ backgroundColor: targetMember.color }}
              >
                {targetMember.emoji}
              </span>
            )}
            <p className="text-[14px] font-extrabold text-[#0f293a]">
              正在設定「{displayNames[targetMember.id] || targetMember.name}」的火柴人頭像
            </p>
            <p className="mt-1 text-[12px] text-[#57534e]">
              選取照片後可縮放拖曳，只保留頭部區域
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3.5 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0369a1] text-[14.5px] font-extrabold text-white shadow-sm transition active:scale-95"
            >
              <Camera className="h-4 w-4" />
              <span>選擇照片裁切頭部</span>
            </button>
            {existingAvatar && (
              <button
                type="button"
                onClick={async () => {
                  await onRemoveAvatar(targetId);
                  onClose();
                }}
                className="mt-2 text-[12.5px] font-bold text-[#dc2626] underline underline-offset-2"
              >
                移除照片，恢復預設表情
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-3">
            <div className="relative overflow-hidden rounded-2xl border-2 border-[#0369a1]/30 bg-[#0f293a] shadow-inner">
              <canvas
                ref={canvasRef}
                width={PREVIEW_SIZE}
                height={PREVIEW_SIZE}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="block h-[240px] w-[240px] touch-none cursor-grab active:cursor-grabbing"
              />
            </div>

            <p className="text-[12px] font-semibold text-[#57534e]">
              👆 拖曳照片移動位置，滑動下方放大只留頭部
            </p>

            {/* 縮放拉桿 */}
            <div className="flex w-full items-center gap-2 rounded-2xl bg-[#faf7f2] px-3 py-2">
              <Minus className="h-4 w-4 shrink-0 text-[#57534e]" />
              <input
                type="range"
                min="1"
                max="4.5"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full accent-[#0369a1]"
              />
              <Plus className="h-4 w-4 shrink-0 text-[#57534e]" />
            </div>

            <div className="flex w-full gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-11 flex-1 rounded-2xl border border-[#e7e2d8] bg-[#faf7f2] text-[13.5px] font-bold text-[#0f293a]"
              >
                重選照片
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmCrop}
                className="min-h-11 flex-[1.6] rounded-2xl bg-[#0369a1] text-[14.5px] font-extrabold text-white shadow-sm transition active:scale-95 disabled:opacity-60"
              >
                {isSaving ? '套用中...' : `套用到 ${targetMember.name} 頭上`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5.7 航班與抵達入住回報卡（需鎖定身分填寫，僅兩位帶隊教練可查看總表）
// ============================================================================

interface FlightSchedulePreset {
  airline: string;
  route: string;
  time: string; // HH:mm (當地時間：去程為抵達那霸時間，回程為那霸起飛時間)
}

// 台灣（桃園 / 台中 / 高雄）及常見轉機航點直飛沖繩那霸（OKA）表定參考時刻（當地時間）
const OKINAWA_ARRIVAL_FLIGHTS: Record<string, FlightSchedulePreset> = {
  CI120: { airline: '華航', route: '桃園→那霸', time: '10:50' },
  CI122: { airline: '華航', route: '桃園→那霸', time: '19:25' },
  CI132: { airline: '華航', route: '高雄→那霸', time: '18:45' },
  CI310: { airline: '華航', route: '台中→那霸', time: '12:40' },
  CI312: { airline: '華航', route: '台中→那霸', time: '18:00' },
  BR112: { airline: '長榮', route: '桃園→那霸', time: '09:15' },
  BR186: { airline: '長榮', route: '桃園→那霸', time: '19:10' },
  JX870: { airline: '星宇', route: '桃園→那霸', time: '14:15' },
  JX302: { airline: '星宇', route: '台中→那霸', time: '15:25' },
  IT230: { airline: '虎航', route: '桃園→那霸', time: '08:55' },
  IT232: { airline: '虎航', route: '桃園→那霸', time: '20:40' },
  IT288: { airline: '虎航', route: '高雄→那霸', time: '12:30' },
  IT792: { airline: '虎航', route: '台中→那霸', time: '09:40' },
  MM922: { airline: '樂桃', route: '桃園→那霸', time: '12:25' },
  MM924: { airline: '樂桃', route: '桃園→那霸', time: '12:20' },
  MM926: { airline: '樂桃', route: '桃園→那霸', time: '17:50' },
  MM928: { airline: '樂桃', route: '桃園→那霸', time: '20:50' },
  FD230: { airline: '泰亞航', route: '桃園→那霸', time: '15:55' },
  OD882: { airline: '峇迪', route: '桃園→那霸', time: '15:35' },
  SL390: { airline: '泰獅航', route: '高雄→那霸', time: '10:55' },
  UO820: { airline: '香港快運', route: '香港→那霸', time: '11:25' },
  UO826: { airline: '香港快運', route: '香港→那霸', time: '16:50' },
  HX658: { airline: '香港航空', route: '香港→那霸', time: '14:55' },
  HX676: { airline: '香港航空', route: '香港→那霸', time: '15:20' },
  JL901: { airline: '日航', route: '羽田→那霸', time: '09:15' },
  JL903: { airline: '日航', route: '羽田→那霸', time: '10:35' },
  JL905: { airline: '日航', route: '羽田→那霸', time: '11:30' },
  JL907: { airline: '日航', route: '羽田→那霸', time: '12:35' },
  JL913: { airline: '日航', route: '羽田→那霸', time: '14:25' },
  JL917: { airline: '日航', route: '羽田→那霸', time: '16:35' },
  NH461: { airline: '全日空', route: '羽田→那霸', time: '09:05' },
  NH463: { airline: '全日空', route: '羽田→那霸', time: '10:50' },
  NH467: { airline: '全日空', route: '羽田→那霸', time: '12:00' },
  NH469: { airline: '全日空', route: '羽田→那霸', time: '13:15' },
  NH473: { airline: '全日空', route: '羽田→那霸', time: '16:05' },
};

// 沖繩那霸（OKA）返台及常見轉機航點回程起飛表定參考時刻（日本時間）
const OKINAWA_DEPARTURE_FLIGHTS: Record<string, FlightSchedulePreset> = {
  CI121: { airline: '華航', route: '那霸→桃園', time: '11:55' },
  CI123: { airline: '華航', route: '那霸→桃園', time: '20:25' },
  CI133: { airline: '華航', route: '那霸→高雄', time: '19:45' },
  CI311: { airline: '華航', route: '那霸→台中', time: '13:40' },
  CI313: { airline: '華航', route: '那霸→台中', time: '19:00' },
  BR113: { airline: '長榮', route: '那霸→桃園', time: '10:15' },
  BR185: { airline: '長榮', route: '那霸→桃園', time: '20:10' },
  JX871: { airline: '星宇', route: '那霸→桃園', time: '15:25' },
  JX303: { airline: '星宇', route: '那霸→台中', time: '16:25' },
  IT231: { airline: '虎航', route: '那霸→桃園', time: '09:45' },
  IT233: { airline: '虎航', route: '那霸→桃園', time: '21:30' },
  IT289: { airline: '虎航', route: '那霸→高雄', time: '14:00' },
  IT793: { airline: '虎航', route: '那霸→台中', time: '10:35' },
  MM921: { airline: '樂桃', route: '那霸→桃園', time: '08:15' },
  MM923: { airline: '樂桃', route: '那霸→桃園', time: '08:10' },
  MM925: { airline: '樂桃', route: '那霸→桃園', time: '13:35' },
  MM927: { airline: '樂桃', route: '那霸→桃園', time: '16:50' },
  FD231: { airline: '泰亞航', route: '那霸→桃園', time: '16:55' },
  OD883: { airline: '峇迪', route: '那霸→桃園', time: '16:30' },
  SL391: { airline: '泰獅航', route: '那霸→高雄', time: '11:55' },
  UO821: { airline: '香港快運', route: '那霸→香港', time: '12:15' },
  UO827: { airline: '香港快運', route: '那霸→香港', time: '17:45' },
  HX659: { airline: '香港航空', route: '那霸→香港', time: '15:55' },
  HX677: { airline: '香港航空', route: '那霸→香港', time: '16:20' },
  JL902: { airline: '日航', route: '那霸→羽田', time: '10:15' },
  JL904: { airline: '日航', route: '那霸→羽田', time: '11:30' },
  JL906: { airline: '日航', route: '那霸→羽田', time: '12:35' },
  JL908: { airline: '日航', route: '那霸→羽田', time: '13:45' },
  JL914: { airline: '日航', route: '那霸→羽田', time: '15:30' },
  JL918: { airline: '日航', route: '那霸→羽田', time: '17:50' },
  NH462: { airline: '全日空', route: '那霸→羽田', time: '10:05' },
  NH464: { airline: '全日空', route: '那霸→羽田', time: '11:50' },
  NH468: { airline: '全日空', route: '那霸→羽田', time: '13:00' },
  NH470: { airline: '全日空', route: '那霸→羽田', time: '14:25' },
  NH474: { airline: '全日空', route: '那霸→羽田', time: '17:15' },
};

const QUICK_ARRIVAL_CODES = [
  'IT230',
  'BR112',
  'CI120',
  'MM922',
  'JX870',
  'FD230',
  'CI122',
  'BR186',
  'IT288',
  'CI132',
];

const QUICK_DEPARTURE_CODES = [
  'IT231',
  'BR113',
  'CI121',
  'MM925',
  'JX871',
  'MM927',
  'FD231',
  'BR185',
  'CI123',
  'IT289',
  'CI133',
];

function normalizeFlightCode(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

function searchLocalFlights(
  table: Record<string, FlightSchedulePreset>,
  rawQuery: string
): Array<{ code: string; preset: FlightSchedulePreset }> {
  const q = rawQuery.trim();
  if (!q) return [];
  const norm = normalizeFlightCode(q);
  const lower = q.toLowerCase();
  if (table[norm]) return [];

  return Object.entries(table)
    .filter(([code, preset]) => {
      return (
        code.includes(norm) ||
        preset.airline.toLowerCase().includes(lower) ||
        preset.route.toLowerCase().includes(lower)
      );
    })
    .slice(0, 6)
    .map(([code, preset]) => ({ code, preset }));
}

interface FlightInfoCardProps {
  activeGroup: TripGroup;
  activeGroupId: string;
  members: Member[];
  myClaimedMember: Member | null;
  myCustomName?: string;
  isLockedCoach: boolean;
  flights: Record<string, MemberFlightInfo>;
  coachMemberNames?: Record<string, string | undefined>;
  isOpen: boolean;
  onToggle: () => void;
  onSaveFlight: (
    data: {
      realName: string;
      arrivalFlight: string;
      arrivalTime: string;
      departureFlight: string;
      departureTime: string;
      checkInNote: string;
    },
    targetMemberId?: string
  ) => Promise<boolean>;
  onResetFlight: (targetMemberId?: string) => Promise<boolean>;
  onOpenClaimModal: () => void;
}

function FlightInfoCard({
  activeGroup,
  activeGroupId,
  members,
  myClaimedMember,
  myCustomName,
  isLockedCoach,
  flights,
  coachMemberNames = {},
  isOpen,
  onToggle,
  onSaveFlight,
  onResetFlight,
  onOpenClaimModal,
}: FlightInfoCardProps) {
  const [coachEditMemberId, setCoachEditMemberId] = useState<string | null>(null);
  const coachEditMember = useMemo(
    () =>
      isLockedCoach && coachEditMemberId
        ? members.find((m) => m.id === coachEditMemberId) || null
        : null,
    [isLockedCoach, coachEditMemberId, members]
  );

  const effectiveMember = isLockedCoach ? coachEditMember : myClaimedMember;
  const isCoachProxyMode = Boolean(isLockedCoach && coachEditMember);
  const myFlightKey = effectiveMember ? `${activeGroupId}_${effectiveMember.id}` : '';
  const savedMine = myFlightKey ? flights[myFlightKey] : undefined;
  const effectiveDefaultName = isCoachProxyMode
    ? coachMemberNames[myFlightKey]?.trim() || ''
    : myCustomName || '';

  const [realName, setRealName] = useState('');
  const [arrivalFlight, setArrivalFlight] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  const [departureFlight, setDepartureFlight] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [checkInNote, setCheckInNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setCoachEditMemberId(null);
  }, [activeGroupId, isLockedCoach]);

  useEffect(() => {
    setRealName(savedMine?.realName || effectiveDefaultName);
    setArrivalFlight(savedMine?.arrivalFlight || '');
    setArrivalTime(savedMine?.arrivalTime || '');
    setDepartureFlight(savedMine?.departureFlight || '');
    setDepartureTime(savedMine?.departureTime || '');
    setCheckInNote(savedMine?.checkInNote || '');
    setConfirmReset(false);
    setSavedNotice(null);
    setFormError(null);
  }, [
    myFlightKey,
    effectiveDefaultName,
    savedMine?.realName,
    savedMine?.arrivalFlight,
    savedMine?.arrivalTime,
    savedMine?.departureFlight,
    savedMine?.departureTime,
    savedMine?.checkInNote,
  ]);

  const normalizedArrival = normalizeFlightCode(arrivalFlight);
  const normalizedDeparture = normalizeFlightCode(departureFlight);
  const matchedArrival = OKINAWA_ARRIVAL_FLIGHTS[normalizedArrival] || null;
  const matchedDeparture = OKINAWA_DEPARTURE_FLIGHTS[normalizedDeparture] || null;

  const arrivalSuggestions = useMemo(
    () => searchLocalFlights(OKINAWA_ARRIVAL_FLIGHTS, arrivalFlight),
    [arrivalFlight]
  );
  const departureSuggestions = useMemo(
    () => searchLocalFlights(OKINAWA_DEPARTURE_FLIGHTS, departureFlight),
    [departureFlight]
  );

  const handleArrivalFlightChange = (val: string) => {
    setArrivalFlight(val);
    const preset = OKINAWA_ARRIVAL_FLIGHTS[normalizeFlightCode(val)];
    if (preset) {
      setArrivalTime(preset.time);
    }
  };

  const handleDepartureFlightChange = (val: string) => {
    setDepartureFlight(val);
    const preset = OKINAWA_DEPARTURE_FLIGHTS[normalizeFlightCode(val)];
    if (preset) {
      setDepartureTime(preset.time);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveMember || isSaving) return;
    if (!realName.trim()) {
      setFormError('請先填寫姓名或綽號，方便辨識是哪位團員抵達。');
      return;
    }
    if (!arrivalFlight.trim() && !arrivalTime.trim()) {
      setFormError('請至少填寫去程航班編號或預計抵達時間。');
      return;
    }
    setFormError(null);
    setConfirmReset(false);
    setSavedNotice(null);
    setIsSaving(true);
    const ok = await onSaveFlight(
      {
        realName: realName.trim(),
        arrivalFlight: normalizeFlightCode(arrivalFlight),
        arrivalTime: arrivalTime.trim(),
        departureFlight: normalizeFlightCode(departureFlight),
        departureTime: departureTime.trim(),
        checkInNote: checkInNote.trim(),
      },
      isCoachProxyMode ? effectiveMember.id : undefined
    );
    setIsSaving(false);
    if (ok) {
      setSavedNotice(
        isCoachProxyMode
          ? `已代為儲存「${effectiveMember.name}」的航班資訊！`
          : '已儲存姓名與航班資訊，僅帶隊教練可查看總表！'
      );
    } else {
      setFormError('儲存失敗，請確認網路連線後再試一次。');
    }
  };

  const hasAnyFlightInput = Boolean(
    realName.trim() ||
      arrivalFlight.trim() ||
      arrivalTime.trim() ||
      departureFlight.trim() ||
      departureTime.trim() ||
      checkInNote.trim()
  );

  const handleReset = async () => {
    if (!effectiveMember || isResetting || isSaving) return;
    setFormError(null);
    if (savedMine) {
      setIsResetting(true);
      const ok = await onResetFlight(
        isCoachProxyMode ? effectiveMember.id : undefined
      );
      setIsResetting(false);
      if (ok) {
        setRealName('');
        setArrivalFlight('');
        setArrivalTime('');
        setDepartureFlight('');
        setDepartureTime('');
        setCheckInNote('');
        setConfirmReset(false);
        setSavedNotice(
          isCoachProxyMode
            ? `已清除「${effectiveMember.name}」的航班回報資料！`
            : '已清除並重置你的航班回報資料！'
        );
      } else {
        setFormError('重置失敗，請確認網路連線後再試一次。');
      }
      return;
    }
    setRealName('');
    setArrivalFlight('');
    setArrivalTime('');
    setDepartureFlight('');
    setDepartureTime('');
    setCheckInNote('');
    setConfirmReset(false);
    setSavedNotice('已清空目前填寫內容！');
  };

  const coachOverviewList = useMemo(() => {
    if (!isLockedCoach) return [];
    return members.filter((m) => !m.hasCrown)
      .map((m) => ({
        member: m,
        info: flights[`${activeGroupId}_${m.id}`] || null,
      })).sort((a, b) => {
      if (a.info && !b.info) return -1;
      if (!a.info && b.info) return 1;
      if (a.info && b.info) {
        const ta = a.info.arrivalTime || '99:99';
        const tb = b.info.arrivalTime || '99:99';
        return ta.localeCompare(tb);
      }
      return 0;
    });
  }, [isLockedCoach, members, flights, activeGroupId]);

  const submittedCount = coachOverviewList.filter((item) => item.info).length;

  return (
    <section className="rounded-3xl border border-[#bae6fd] bg-white p-4 shadow-[0_2px_10px_rgba(3,105,161,0.08)]">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-[#e0f2fe] text-[#0369a1]">
            <Plane className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[17.5px] font-bold text-[#0f293a]">航班與抵達資訊</h3>
            <p className="truncate text-[12px] font-semibold text-[#0369a1]">
              {activeGroup.label}（{activeGroup.dateRange}）· 供教練安排接機與入住
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full bg-[#f0f9ff] px-2.5 py-1 text-[11px] font-extrabold text-[#0c4a6e]">
            {isLockedCoach
              ? `👑 ${submittedCount}/${coachOverviewList.length} 已填`
              : savedMine
              ? '✓ 已回報'
              : '🔒 僅教練可見'}
          </span>
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#f4f0e8] text-[#57534e]">
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="mt-3">
      {!myClaimedMember ? (
        <div className="rounded-2xl border border-dashed border-[#bae6fd] bg-[#f0f9ff]/70 p-4 text-center">
          <p className="text-[14px] font-bold text-[#0c4a6e]">
            請先認領並鎖定你的團隊身分
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#57534e]">
            團員鎖定身分後即可填寫自己的航班與抵達時間；兩位帶隊教練（潘潘、家輝）免填，鎖定後可直接查看團員總表。
          </p>
          <button
            type="button"
            onClick={onOpenClaimModal}
            className="mt-3 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#0369a1] px-5 text-[13.5px] font-extrabold text-white shadow-xs transition active:scale-95"
          >
            <Lock className="h-4 w-4" />
            <span>前往認領並鎖定身分</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 個人航班回報表單（一般團員本人填寫，或教練點選團員代填／代編輯） */}
          {effectiveMember && (!isLockedCoach || isCoachProxyMode) && (
          <form
            onSubmit={handleSubmit}
            className={`space-y-3 rounded-2xl p-3.5 ${
              isCoachProxyMode
                ? 'border-2 border-[#0369a1] bg-[#f0f9ff]/60'
                : 'bg-[#faf7f2]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-extrabold text-[#0f293a]">
                {isCoachProxyMode
                  ? `✏️ 教練代填：${effectiveMember.emoji} ${effectiveMember.name}`
                  : `${effectiveMember.emoji} 我的航班回報（${effectiveMember.name}）`}
              </span>
              <div className="flex items-center gap-1.5">
                {savedMine && (
                  <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[11px] font-extrabold text-[#15803d]">
                    ✓ 已回報
                  </span>
                )}
                {isCoachProxyMode && (
                  <button
                    type="button"
                    onClick={() => setCoachEditMemberId(null)}
                    className="inline-flex items-center gap-0.5 rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#57534e] shadow-2xs transition active:scale-95"
                  >
                    <X className="h-3 w-3" />
                    <span>收起</span>
                  </button>
                )}
              </div>
            </div>

            {/* 僅教練可見的真實姓名／綽號欄位 */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-[12px] font-bold text-[#57534e]">
                  姓名／綽號（僅教練可見）
                </label>
                <span className="text-[11px] font-semibold text-[#64748b]">
                  公開頁面仍顯示「{effectiveMember.name}」
                </span>
              </div>
              <input
                type="text"
                value={realName}
                onChange={(e) => setRealName(e.target.value)}
                placeholder="例：王小明（方便教練辨識接機與入住）"
                maxLength={30}
                className="min-h-10 w-full rounded-xl border border-[#e7e2d8] bg-white px-3 text-[14px] font-bold text-[#0f293a] placeholder:font-normal placeholder:text-[#9ca3af] focus:border-[#0369a1] focus:outline-none"
              />
            </div>

            {/* 常用台灣→沖繩去程航班快速帶入 */}
            <div>
              <p className="mb-1.5 text-[11.5px] font-bold text-[#64748b]">
                點選常見去程班機，或直接輸入編號／航空公司即時搜尋帶入時間：
              </p>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {QUICK_ARRIVAL_CODES.map((code) => {
                  const item = OKINAWA_ARRIVAL_FLIGHTS[code];
                  const active = normalizedArrival === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleArrivalFlightChange(code)}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-extrabold transition active:scale-95 ${
                        active
                          ? 'border-[#0369a1] bg-[#0369a1] text-white'
                          : 'border-[#e2e8f0] bg-white text-[#0f293a]'
                      }`}
                    >
                      {code} · {item.time}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-bold text-[#57534e]">
                  去程航班編號
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={arrivalFlight}
                    onChange={(e) => handleArrivalFlightChange(e.target.value)}
                    placeholder="輸入 CI120 / 星宇 / 羽田"
                    maxLength={20}
                    className="min-h-10 w-full rounded-xl border border-[#e7e2d8] bg-white pl-3 pr-9 text-[14px] font-bold text-[#0f293a] placeholder:font-normal placeholder:text-[#9ca3af] focus:border-[#0369a1] focus:outline-none"
                  />
                  {normalizedArrival ? (
                    <a
                      href={`https://www.google.com/search?q=${encodeURIComponent(
                        `${normalizedArrival} 航班時間`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="在 Google 查詢此去程航班時刻"
                      aria-label="在 Google 查詢去程航班時刻"
                      className="absolute right-1.5 grid h-7 w-7 place-items-center rounded-lg bg-[#f0f9ff] text-[#0369a1] transition active:scale-95"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="pointer-events-none absolute right-2.5 text-[#9ca3af]">
                      <Search className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-bold text-[#57534e]">
                  預計抵達那霸時間
                </label>
                <input
                  type="time"
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-[#e7e2d8] bg-white px-3 text-[14px] font-bold text-[#0f293a] focus:border-[#0369a1] focus:outline-none"
                />
              </div>
            </div>

            {arrivalSuggestions.length > 0 && (
              <div className="-mt-1 flex flex-wrap gap-1.5">
                {arrivalSuggestions.map(({ code, preset }) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleArrivalFlightChange(code)}
                    className="rounded-full border border-[#bae6fd] bg-[#f0f9ff] px-2.5 py-1 text-[11.5px] font-extrabold text-[#0c4a6e] transition active:scale-95"
                  >
                    {code} {preset.airline}（{preset.route} {preset.time}）
                  </button>
                ))}
              </div>
            )}

            {matchedArrival ? (
              <p className="-mt-1.5 text-[11.5px] font-bold text-[#0369a1]">
                ✓ {matchedArrival.airline} {matchedArrival.route}・已自動帶入表定 {matchedArrival.time} 抵達（若機票有季調可直接微調）
              </p>
            ) : (
              normalizedArrival.length >= 3 &&
              arrivalSuggestions.length === 0 && (
                <div className="-mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11.5px] font-semibold text-[#64748b]">
                  <span>非內建常用班機，可核對後直接手動填寫時間</span>
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(
                      `${normalizedArrival} 航班時間`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-extrabold text-[#0369a1] underline"
                  >
                    <span>Google 查 {normalizedArrival}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )
            )}

            {/* 常用沖繩→台灣回程航班快速帶入 */}
            <div>
              <p className="mb-1.5 text-[11.5px] font-bold text-[#64748b]">
                點選常見回程班機，或直接輸入編號／航空公司即時搜尋帶入起飛時間：
              </p>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {QUICK_DEPARTURE_CODES.map((code) => {
                  const item = OKINAWA_DEPARTURE_FLIGHTS[code];
                  const active = normalizedDeparture === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleDepartureFlightChange(code)}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-extrabold transition active:scale-95 ${
                        active
                          ? 'border-[#0369a1] bg-[#0369a1] text-white'
                          : 'border-[#e2e8f0] bg-white text-[#0f293a]'
                      }`}
                    >
                      {code} · {item.time}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-bold text-[#57534e]">
                  回程航班（選填）
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={departureFlight}
                    onChange={(e) => handleDepartureFlightChange(e.target.value)}
                    placeholder="輸入 CI121 / 星宇 / 高雄"
                    maxLength={20}
                    className="min-h-10 w-full rounded-xl border border-[#e7e2d8] bg-white pl-3 pr-9 text-[14px] font-bold text-[#0f293a] placeholder:font-normal placeholder:text-[#9ca3af] focus:border-[#0369a1] focus:outline-none"
                  />
                  {normalizedDeparture ? (
                    <a
                      href={`https://www.google.com/search?q=${encodeURIComponent(
                        `${normalizedDeparture} 航班時間`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="在 Google 查詢此回程航班時刻"
                      aria-label="在 Google 查詢回程航班時刻"
                      className="absolute right-1.5 grid h-7 w-7 place-items-center rounded-lg bg-[#f0f9ff] text-[#0369a1] transition active:scale-95"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="pointer-events-none absolute right-2.5 text-[#9ca3af]">
                      <Search className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-bold text-[#57534e]">
                  回程起飛（選填）
                </label>
                <input
                  type="time"
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-[#e7e2d8] bg-white px-3 text-[14px] font-bold text-[#0f293a] focus:border-[#0369a1] focus:outline-none"
                />
              </div>
            </div>

            {departureSuggestions.length > 0 && (
              <div className="-mt-1 flex flex-wrap gap-1.5">
                {departureSuggestions.map(({ code, preset }) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleDepartureFlightChange(code)}
                    className="rounded-full border border-[#bae6fd] bg-[#f0f9ff] px-2.5 py-1 text-[11.5px] font-extrabold text-[#0c4a6e] transition active:scale-95"
                  >
                    {code} {preset.airline}（{preset.route} {preset.time}）
                  </button>
                ))}
              </div>
            )}

            {matchedDeparture ? (
              <p className="-mt-1.5 text-[11.5px] font-bold text-[#0369a1]">
                ✓ {matchedDeparture.airline} {matchedDeparture.route}・已自動帶入表定 {matchedDeparture.time} 起飛（可依機票微調）
              </p>
            ) : (
              normalizedDeparture.length >= 3 &&
              departureSuggestions.length === 0 && (
                <div className="-mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11.5px] font-semibold text-[#64748b]">
                  <span>非內建常用班機，可核對後直接手動填寫時間</span>
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(
                      `${normalizedDeparture} 航班時間`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-extrabold text-[#0369a1] underline"
                  >
                    <span>Google 查 {normalizedDeparture}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )
            )}

            <div>
              <label className="mb-1 block text-[12px] font-bold text-[#57534e]">
                到飯店時間／入住備註（選填）
              </label>
              <input
                type="text"
                value={checkInNote}
                onChange={(e) => setCheckInNote(e.target.value)}
                placeholder="例：約 14:30 到飯店大廳、先寄放行李再去國際通"
                maxLength={100}
                className="min-h-10 w-full rounded-xl border border-[#e7e2d8] bg-white px-3 text-[13.5px] font-semibold text-[#0f293a] placeholder:font-normal placeholder:text-[#9ca3af] focus:border-[#0369a1] focus:outline-none"
              />
            </div>

            {formError && (
              <p className="text-[12.5px] font-bold text-[#b91c1c]">⚠️ {formError}</p>
            )}
            {savedNotice && (
              <p className="text-[12.5px] font-bold text-[#15803d]">✓ {savedNotice}</p>
            )}

            <button
              type="submit"
              disabled={isSaving || isResetting}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0369a1] text-[14px] font-extrabold text-white shadow-xs transition active:scale-95 disabled:opacity-50"
            >
              <Plane className="h-4 w-4" />
              <span>
                {isSaving
                  ? '儲存中...'
                  : isCoachProxyMode
                  ? `儲存「${effectiveMember.name}」的航班資訊`
                  : savedMine
                  ? '更新我的航班資訊'
                  : '儲存並送出給教練'}
              </span>
            </button>

            {(hasAnyFlightInput || Boolean(savedMine)) && (
              <div>
                {confirmReset ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[12px] font-bold text-[#991b1b]">
                    <span>
                      {isCoachProxyMode
                        ? `確定要刪除「${effectiveMember.name}」的航班資料嗎？`
                        : '確定要清空並刪除已送出的航班資料嗎？'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        disabled={isResetting}
                        className="rounded-lg bg-white px-2.5 py-1 text-[12px] font-bold text-[#57534e] shadow-2xs"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={handleReset}
                        disabled={isResetting}
                        className="rounded-lg bg-[#dc2626] px-2.5 py-1 text-[12px] font-extrabold text-white shadow-2xs disabled:opacity-60"
                      >
                        {isResetting ? '重置中...' : '確認重置'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (savedMine) {
                        setConfirmReset(true);
                      } else {
                        handleReset();
                      }
                    }}
                    disabled={isSaving || isResetting}
                    className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-2xl border border-[#e7e2d8] bg-white px-3 text-[12.5px] font-bold text-[#78716c] transition hover:border-[#fca5a5] hover:text-[#b91c1c] active:scale-[0.99] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      {isCoachProxyMode
                        ? savedMine
                          ? `清除「${effectiveMember.name}」的航班資料`
                          : '清空目前輸入內容'
                        : savedMine
                        ? '一鍵重置並刪除已回報航班'
                        : '一鍵清空填寫內容'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </form>
          )}

          {/* 僅兩位帶隊教練（潘潘、家輝）鎖定身分後可見的團員航班總表 */}
          {isLockedCoach && (
            <div className="rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-[14.5px] font-extrabold text-[#0c4a6e]">
                    👑 教練專屬：團員航班＆入住總表
                  </h4>
                  <p className="mt-0.5 text-[11.5px] font-semibold text-[#0369a1]/80">
                    點選右側「代填／編輯」可直接幫團員補填或修正資料
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#0369a1] shadow-2xs">
                  {submittedCount} / {coachOverviewList.length} 已填
                </span>
              </div>

              <div className="space-y-2">
                {coachOverviewList.map(({ member, info }) => {
                  const coachKnownName =
                    info?.realName?.trim() ||
                    coachMemberNames[`${activeGroupId}_${member.id}`]?.trim();
                  const isEditingThis = coachEditMemberId === member.id;
                  return (
                  <div
                    key={member.id}
                    className={`rounded-2xl border p-3 transition ${
                      isEditingThis
                        ? 'border-2 border-[#0369a1] bg-[#f0f9ff]/60'
                        : info
                        ? 'border-[#bae6fd] bg-white'
                        : 'border-dashed border-[#d6d3d1] bg-white/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-[14px] font-extrabold text-[#0f293a]">
                        <span className="shrink-0">{member.emoji}</span>
                        {coachKnownName ? (
                          <>
                            <span className="truncate">{coachKnownName}</span>
                            <span className="shrink-0 rounded-md bg-[#f4f0e8] px-1.5 py-0.5 text-[11px] font-bold text-[#57534e]">
                              {member.name}
                            </span>
                          </>
                        ) : (
                          <span>{member.name}</span>
                        )}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {info ? (
                          <span className="rounded-full bg-[#e0f2fe] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#0369a1]">
                            {info.arrivalTime ? `抵達 ${info.arrivalTime}` : '已填航班'}
                          </span>
                        ) : (
                          <span className="text-[11.5px] font-semibold text-[#9ca3af]">
                            尚未填寫
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setCoachEditMemberId((prev) =>
                              prev === member.id ? null : member.id
                            )
                          }
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold transition active:scale-95 ${
                            isEditingThis
                              ? 'bg-[#0c4a6e] text-white'
                              : 'bg-white text-[#0369a1] ring-1 ring-[#bae6fd]'
                          }`}
                        >
                          {isEditingThis ? (
                            <>
                              <X className="h-3 w-3" />
                              <span>收起</span>
                            </>
                          ) : (
                            <>
                              <Pencil className="h-3 w-3" />
                              <span>{info ? '編輯' : '代填'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {info && (
                      <div className="mt-1.5 space-y-1 text-[13px] text-[#334155]">
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-semibold">
                          <span>
                            ✈️ 去程：
                            <strong className="text-[#0f293a]">
                              {info.arrivalFlight || '未填'}
                            </strong>
                            {info.arrivalTime ? `（${info.arrivalTime}）` : ''}
                          </span>
                          {(info.departureFlight || info.departureTime) && (
                            <span>
                              🛫 回程：
                              <strong className="text-[#0f293a]">
                                {info.departureFlight || '未填'}
                              </strong>
                              {info.departureTime ? `（${info.departureTime}）` : ''}
                            </span>
                          )}
                        </div>
                        {info.checkInNote && (
                          <p className="rounded-xl bg-[#faf7f2] px-2.5 py-1.5 text-[12.5px] font-medium text-[#57534e]">
                            📝 {info.checkInNote}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 5.8 Visit Japan Web 住宿資訊一鍵複製卡
// ============================================================================

const VISIT_JAPAN_WEB_FIELDS: {
  id: string;
  label: string;
  value: string;
  display?: string;
  hint?: string;
}[] = [
  {
    id: 'vjw-zip',
    label: '郵遞區號（輸入後點「自動輸入」）',
    value: '9000015',
    display: '900-0015（複製純數字 9000015）',
  },
  {
    id: 'vjw-hotel-en',
    label: '飯店名稱（英文）',
    value: 'Almont Hotel Naha Kenchomae',
  },
  {
    id: 'vjw-hotel-ja',
    label: '飯店名稱（日文）',
    value: 'アルモントホテル那覇県庁前',
  },
  {
    id: 'vjw-addr-en',
    label: '住宿地址（英文）',
    value: '1-3-5 Kumoji, Naha-shi, Okinawa',
  },
  {
    id: 'vjw-addr-ja',
    label: '門牌與飯店（日文後續地址）',
    value: '1-3-5 アルモントホテル那覇県庁前',
    hint: '自動帶出「沖縄県 那覇市 久茂地」後直接貼這段',
  },
  {
    id: 'vjw-phone',
    label: '日本聯絡電話（純數字）',
    value: '0988663811',
    display: '098-866-3811（複製 0988663811）',
  },
];

function VisitJapanWebCopyBox() {
  const [copiedFieldId, setCopiedFieldId] = useState<string | null>(null);

  const handleCopy = (id: string, text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
      }
      setCopiedFieldId(id);
      setTimeout(() => setCopiedFieldId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      // 忽略剪貼簿權限錯誤
    }
  };

  return (
    <div className="mb-3 rounded-2xl border border-[#bfdbfe] bg-[#f8fbff] p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h4 className="text-[14px] font-extrabold text-[#1e3a8a]">
          📋 VJW 住宿填寫資料（點一下快速複製）
        </h4>
        <span className="rounded-full bg-[#dbeafe] px-2 py-0.5 text-[11px] font-bold text-[#1d4ed8]">
          那霸 OKA
        </span>
      </div>

      <div className="space-y-2">
        {VISIT_JAPAN_WEB_FIELDS.map((field) => {
          const isCopied = copiedFieldId === field.id;
          return (
            <div
              key={field.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-white px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-bold text-[#64748b]">{field.label}</p>
                <p className="mt-0.5 break-all text-[13.5px] font-extrabold text-[#0f293a]">
                  {field.display || field.value}
                </p>
                {field.hint && (
                  <p className="mt-0.5 text-[11px] font-medium text-[#0369a1]">
                    {field.hint}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleCopy(field.id, field.value)}
                className={`flex min-h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-[12px] font-extrabold transition active:scale-95 ${
                  isCopied
                    ? 'bg-[#dcfce7] text-[#15803d]'
                    : 'bg-[#eff6ff] text-[#1d4ed8]'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>已複製</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>複製</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      <p className="mt-2.5 text-[12px] font-semibold leading-relaxed text-[#1e40af]">
        💡 填寫提示：入境目的選「觀光」、預計停留填 <strong>4 天</strong>、入境機場選{' '}
        <strong>那霸（OKA）</strong>；完成後請務必把 QR Code 截圖存手機相簿！
      </p>
    </div>
  );
}

// ============================================================================
// 5.9 美食與資料頁簽：可收折區塊外框 (CollapsibleInfoSection)
// ============================================================================

type InfoSectionKey =
  | 'calc'
  | 'flight'
  | 'line'
  | 'boatRules'
  | 'rental'
  | 'hotel'
  | 'food'
  | 'market'
  | 'vjw';

interface CollapsibleInfoSectionProps {
  title: string;
  subtitle?: string;
  subtitleClass?: string;
  icon: React.ReactNode;
  iconBgClass: string;
  borderClass?: string;
  shadowClass?: string;
  badge?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function CollapsibleInfoSection({
  title,
  subtitle,
  subtitleClass = 'text-[#6b7280]',
  icon,
  iconBgClass,
  borderClass = 'border-[#e7e2d8]',
  shadowClass = 'shadow-[0_2px_10px_rgba(12,74,110,0.04)]',
  badge,
  isOpen,
  onToggle,
  children,
}: CollapsibleInfoSectionProps) {
  return (
    <section className={`rounded-3xl border bg-white p-4 ${borderClass} ${shadowClass}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl ${iconBgClass}`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[17.5px] font-bold text-[#0f293a]">{title}</h3>
            {subtitle && (
              <p className={`truncate text-[12px] font-semibold ${subtitleClass}`}>
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {badge}
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#f4f0e8] text-[#57534e]">
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </div>
      </button>
      {isOpen && <div className="mt-3">{children}</div>}
    </section>
  );
}

// ============================================================================
// 5.10 大翅鯨圖鑑 (WhaleGuideTab - 生態、行為辨識、觀察禮儀與狀態測驗)
// ============================================================================

type WhaleGuideSection = 'behaviors' | 'biology' | 'etiquette' | 'quiz';
type WhaleSafetyCategory = 'all' | 'swim' | 'caution' | 'boat';

interface WhaleBehaviorEntry {
  id: string;
  zhName: string;
  enName: string;
  zoneLabel: string;
  safetyCategory: Exclude<WhaleSafetyCategory, 'all'>;
  statusText: string;
  statusTone: 'safe' | 'caution' | 'boat';
  imageFile: string;
  photoCredit: string;
  summary: string;
  meaning: string;
  underwaterCue: string;
  photoTip: string;
}

const WHALE_ASSET_BASE = `${import.meta.env.BASE_URL}src/assets/images/`;

const WHALE_HERO_IMAGE = `${WHALE_ASSET_BASE}whale_hero_noaa.jpg`;

const WHALE_BEHAVIORS: WhaleBehaviorEntry[] = [
  {
    id: 'breaching',
    zhName: '躍身擊浪',
    enName: 'Breaching',
    zoneLabel: '水面高能量行為',
    safetyCategory: 'boat',
    statusText: '船上遠觀・勿貿然下水',
    statusTone: 'boat',
    imageFile: `${WHALE_ASSET_BASE}whale_breaching_noaa.jpg`,
    photoCredit: '實景攝影：NOAA HIHWNMS（公眾領域）',
    summary: '將身體大幅（常見超過 40% 至近全身）躍出水面並在空中翻轉重擊海面，激起數公尺高浪花。',
    meaning:
      '學界對躍身的確切功能尚無單一定論，常見假說包括：水面撞擊聲可能有助於遠距離聲學聯繫、展示體型或能量、協助脫落老廢角質或體表寄生生物，或屬於幼鯨活動與探索表現。',
    underwaterCue:
      '成鯨體重可達數十噸、落水能量極高；若水下觀察到鯨魚突然加速垂直上衝，可能即將躍出水面，應立即拉開水平距離。',
    photoTip:
      '以船上拍攝最安全清楚：快門拉高至 1/1600s 以上並開啟連拍；有時個體會連續躍身數次，第一跳後可先將鏡頭保持在附近海域觀察。',
  },
  {
    id: 'lobtailing',
    zhName: '鯨尾擊浪',
    enName: 'Lobtailing / Tail Slap',
    zoneLabel: '高能量水面拍擊',
    safetyCategory: 'boat',
    statusText: '高衝擊風險・勿靠近',
    statusTone: 'boat',
    imageFile: `${WHALE_ASSET_BASE}whale_lobtailing_wikimedia.jpg`,
    photoCredit: '實景攝影：Giles Laurent / Wikimedia（CC BY-SA 4.0）',
    summary: '倒立或側身將寬約 4–5 公尺的尾鰭舉出水面，用力拍擊海面發出巨響。',
    meaning:
      '學界推測此行為可能與聲學訊號傳遞、社交或雄性競爭互動有關；若於船隻或泳客接近時出現，亦可能反映干擾或警戒反應（大翅鯨並非固定領地性動物，實際意涵需視情境判讀）。',
    underwaterCue:
      '若原本平緩游動的鯨魚突然連續甩尾、猛拍尾柄或朝人群方向噴出大量氣泡，可能代表受到干擾或進入警戒狀態；安全起見應立刻停止靠近並依教練手勢撤回船邊。',
    photoTip:
      '船上拍攝有機會清楚記錄尾鰭腹面具高度個體辨識度的黑白斑紋與缺刻；水下切勿停留在鯨尾後方擺動與尾流範圍內。',
  },
  {
    id: 'pec-slap',
    zhName: '胸鰭拍水',
    enName: 'Pectoral Fin Slap',
    zoneLabel: '水面拍擊行為',
    safetyCategory: 'caution',
    statusText: '謹慎觀察・保持側距',
    statusTone: 'caution',
    imageFile: `${WHALE_ASSET_BASE}whale_pec_slap_noaa.jpg`,
    photoCredit: '實景攝影：NOAA HIHWNMS（公眾領域）',
    summary: '側躺或仰躺於海面，將可達體長約三分之一的長胸鰭高舉空中並反覆拍擊水面。',
    meaning:
      '目前多推測與近距離聲學訊號或社交互動有關，在獨行個體、求偶競爭群體或母子鯨皆曾觀察到，但確切生物學功能仍未完全定論。',
    underwaterCue:
      '此時個體動作幅度大且胸鰭拍擊具潛在衝擊風險；須待船長與教練確認周遭無其他高速靠近個體後，再決定是否由側前方保持安全距離緩慢入水觀察。',
    photoTip:
      '水下拍攝可由側面廣角捕捉長胸鰭展開與光影層次，務必避開胸鰭拍擊的正上方與正下方。',
  },
  {
    id: 'spyhopping',
    zhName: '浮窺行為',
    enName: 'Spyhopping',
    zoneLabel: '垂直探頭行為',
    safetyCategory: 'swim',
    statusText: '動作緩慢・適合靜止觀察',
    statusTone: 'safe',
    imageFile: `${WHALE_ASSET_BASE}whale_spyhop_noaa.jpg`,
    photoCredit: '實景攝影：NOAA National Marine Sanctuaries（公眾領域）',
    summary: '身體垂直上浮，緩慢將頭部與眼睛探出水面停留數秒後，再垂直沉回水中。',
    meaning:
      '研究普遍推測可能與觀察水面周遭環境、辨識船隻或聲音來源有關；不過鯨魚的實際動機難以直接證實，仍須將其視為大型野生動物並維持安全距離。',
    underwaterCue:
      '水下若見鯨魚放慢速度、側身望向泳客並緩緩靠近，保持靜止、減少動作與噪音通常較不易造成驚擾，也較有機會自然延長相遇時間。',
    photoTip:
      '雙手穩住相機、停止踢蛙鞋並輕柔呼吸，用廣角鏡預留周圍藍水空間，有機會拍到自然對視的構圖。',
  },
  {
    id: 'mother-calf',
    zhName: '母子靜止休息',
    enName: 'Resting Mother & Calf',
    zoneLabel: '育幼期低干擾觀察',
    safetyCategory: 'swim',
    statusText: '高度敏感・嚴禁下潛打擾',
    statusTone: 'safe',
    imageFile: `${WHALE_ASSET_BASE}whale_mother_calf_noaa.jpg`,
    photoCredit: '實景攝影：NOAA HIHWNMS（公眾領域）',
    summary: '常見母鯨懸停於約 5–15 公尺深處休息，幼鯨多停留在母鯨胸鰭附近，每隔數分鐘（約 3–6 分鐘）自行浮上水面換氣。',
    meaning:
      '新生幼鯨閉氣能力仍在發展且需頻繁哺乳與休息；沖繩慶良間一帶冬季水溫較暖、部分珊瑚礁周圍風浪相對平緩，被認為較有利於母子鯨減少能量消耗。',
    underwaterCue:
      '沖繩規範全程禁止自潛下潛（No Skin Dive），面對母子鯨更對人為干擾高度敏感。母鯨會隨時留意周遭動靜保護幼鯨；任何下潛或逼近動作都容易引發護幼反應，或促使母鯨帶離幼鯨而結束相遇。',
    photoTip:
      '全程維持水面水平浮潛、與團隊集中停留並減少水花與動作，待幼鯨自然浮上水面換氣時以自然光平視拍攝，切勿主動游近。',
  },
  {
    id: 'fluke-dive',
    zhName: '舉尾深潛',
    enName: 'Fluke-Up Deep Dive',
    zoneLabel: '換氣週期結束',
    safetyCategory: 'swim',
    statusText: '即將下潛・停留時間不一',
    statusTone: 'safe',
    imageFile: `${WHALE_ASSET_BASE}whale_fluke_dive_noaa.jpg`,
    photoCredit: '實景攝影：NOAA HIHWNMS（公眾領域）',
    summary: '連續數次水面換氣後，明顯高拱背部（Peduncle Arch），隨後將整個尾鰭舉出水面並以較陡角度下潛。',
    meaning:
      '通常表示這輪水面換氣結束、個體準備進行角度較陡的下潛，之後可能在水下停留數分鐘至十餘分鐘以上，實際時間依活動狀態而異。',
    underwaterCue:
      '水下看到鯨魚頭部下壓、背部大幅彎曲準備下潛時，保持水面原位目送即可；若視線內已看不到鯨魚，依指示盡速回船上準備下一次機會。',
    photoTip:
      '舉尾那 2–3 秒是拍攝尾鰭腹面紋路（Fluke ID）與水下光束的絕佳時機，建議提前將快門設在 1/320s 以上等待。',
  },
  {
    id: 'heat-run',
    zhName: '競爭追逐群',
    enName: 'Competitive Group / Heat Run',
    zoneLabel: '多鯨高速競逐',
    safetyCategory: 'caution',
    statusText: '高速移動・嚴格聽從教練',
    statusTone: 'caution',
    imageFile: `${WHALE_ASSET_BASE}whale_heat_run_noaa.png`,
    photoCredit: '實景攝影：Ed Lyman / NOAA HIHWNMS（公眾領域）',
    summary: '數頭（有時可達 5–10 頭以上）雄鯨高速追逐一頭核心雌鯨，常伴隨頻繁噴氣、身體推擠與大量氣泡。',
    meaning:
      '冬季繁殖季常見的雄性競爭群體，多頭雄鯨彼此競逐，爭取成為緊隨核心雌鯨身旁的「主護衛鯨（Primary Escort）」。',
    underwaterCue:
      '通常移動速度快、方向可能突變且具碰撞風險，難以跟游；是否適合下水須由船長與教練評估，僅在允許時由側前方保持安全距離短暫觀察並迅速上船。',
    photoTip:
      '提前確認相機已開機並切換廣角錄影或高速連拍，入水後身體貼近水面、絕不阻擋行進路徑，專注記錄多頭個體通過的畫面。',
  },
];

const WHALE_BIOLOGY_FACTS = [
  { label: '成鯨體長', value: '約 12–16 m', note: '雌鯨平均略大於雄鯨（約多 1 公尺左右）' },
  { label: '成鯨體重', value: '約 25–35 t', note: '大型個體可達近 40 噸；新生幼鯨約 4 m、1 噸上下' },
  { label: '胸鰭長度', value: '約 4–5 m', note: '可達體長約三分之一；屬名 Megaptera 意為「大翼」' },
  { label: '常見潛水時間', value: '約 5–20 min', note: '依活動狀態而異；幼鯨多每 3–6 分鐘浮上換氣' },
];

const WHALE_ETIQUETTE_RULES = [
  {
    num: '01.',
    title: '全程水面團隊觀察・嚴禁自潛下潛（No Skin Dive）',
    body: '依沖繩船家規範，禁止主動追著鯨魚游、全程嚴禁自由潛水下壓（No skin dive）；入水後一律維持水面浮潛，與團隊集中停留觀察。',
  },
  {
    num: '02.',
    title: '先於船上尋鯨 → 船尾集合待命、統一入水',
    body: '出海後先在船上尋找並觀察鯨魚動向；經船長評估有機會入水時，全隊迅速至船尾（Boat back side）著裝待命並一起入水。',
  },
  {
    num: '03.',
    title: '慢了沒跟上請留船，禁止獨自游出去',
    body: '若穿裝較慢沒跟上團隊入水時機，嚴禁自己單獨下水或游出去追趕！請留在船上等待下一次下水機會，確保全隊安全與節奏一致。',
  },
  {
    num: '04.',
    title: '嚴禁跳水，輕緩滑入式安靜靠近',
    body: '禁止跳水、跨步入水或翻滾落水，避免巨大水花與氣泡驚擾鯨魚；請輕柔滑入水中、放慢動作並溫和觀察。',
  },
  {
    num: '05.',
    title: '看不到鯨魚立即回船，先不脫蛙鞋隨時待命',
    body: '若入水後看不到鯨魚蹤跡，請盡速返回船上準備下一回合；等待下一次機會期間請勿脫下蛙鞋（Keep fins on），以利反覆快速再次入水。',
  },
  {
    num: '06.',
    title: '全程關閉閃光燈，留意警戒徵兆即退開',
    body: '嚴禁使用閃光燈（Strobe）或強力補光燈，絕不觸碰鯨魚；若出現連續拍尾、噴出大量氣泡或突然轉向加速等變化，立刻配合退開。',
  },
  {
    num: '07.',
    title: '尊重野生自然，不保證 100% 下水相遇',
    body: '大翅鯨為野生海洋動物，並非 100% 保證能下水觀察；每次入水人數、停留與撤離時機一律聽從船長與教練指示（全團禁用長蛙鞋）。',
  },
];

interface WhaleQuizItem {
  id: string;
  question: string;
  options: string[];
  correctIdx: number;
  explanation: string;
}

const WHALE_QUIZ_ITEMS: WhaleQuizItem[] = [
  {
    id: 'q1',
    question: '水下看到母鯨停在約 10 公尺深處休息、幼鯨自行浮上水面換氣時，最合適的做法是？',
    options: [
      '立刻自由潛水下壓到母鯨正上方近距離自拍',
      '保持水面水平靜止浮潛，與團隊集中停留並保持安全距離',
      '大力踢蛙鞋游到幼鯨與母鯨中間',
    ],
    correctIdx: 1,
    explanation:
      '沖繩船家規範全程嚴禁自潛下潛（No Skin Dive），且母子鯨休息時對上方干擾與水花特別敏感。維持水面平穩浮潛、與團隊一起安靜觀察才能安全延續相遇時間。',
  },
  {
    id: 'q2',
    question: '原本平穩游動的大翅鯨突然大力拍尾（Lobtailing）並朝人群吐出一大片氣泡幕，最謹慎的判讀是？',
    options: [
      '牠正在開心邀請大家游更近一起玩',
      '可能代表受到干擾或處於高警戒狀態，應停止靠近並依教練指示退開',
      '牠正準備在原地睡覺',
    ],
    correctIdx: 1,
    explanation:
      '在近距離接觸時突然出現頻繁拍尾或大量氣泡噴吐，學界與現場實務多視為可能的干擾或警戒徵兆；不論實際動機為何，主動拉開距離都是保護人鯨安全的正確做法。',
  },
  {
    id: 'q3',
    question: '船邊看到大翅鯨連續躍身擊浪（Breaching），這時候應該怎麼做？',
    options: [
      '趁浪花很大立刻跳下水游到落水點旁拍攝',
      '先留在船上安全觀賞與拍攝，絕不貿然靠近落水範圍',
      '開閃光燈朝海面吸引牠游向船邊',
    ],
    correctIdx: 1,
    explanation:
      '成鯨體重可達 25–35 噸以上，躍身落水能量極高且可能再次跳躍，留在船上遠距觀賞並以高速快門拍攝最安全。',
  },
  {
    id: 'q4',
    question: '看到大翅鯨高拱背部並將整個尾鰭垂直舉出水面（Fluke-up），代表接下來最可能發生什麼？',
    options: [
      '牠多半準備進行角度較陡的下潛，此時也適合記錄尾鰭腹面花紋',
      '牠準備停在原地不動讓大家摸背',
      '牠受傷了需要人類靠近協助',
    ],
    correctIdx: 0,
    explanation:
      '拱背舉尾通常表示這輪水面換氣結束、準備下潛（停留時間從數分鐘到十餘分鐘不等）；成鯨尾鰭腹面的黑白斑紋與後緣缺刻具高度個體辨識度，也是海洋研究常用的紀錄部位。',
  },
  {
    id: 'q5',
    question: '船長宣布可以從船尾入水，但你還沒戴好面鏡慢了一步、團隊已經游出去了，這時候應該怎麼辦？',
    options: [
      '趕快從船邊跳水，自己全速游過去追上大家',
      '留在船上等待下一次下水機會，禁止單獨下水追趕',
      '請船長開船直接撞向鯨魚旁邊讓你下水',
    ],
    correctIdx: 1,
    explanation:
      '依沖繩船家規範：沒跟上團隊入水時機時，嚴禁自己單獨游出去，請乖乖留在船上等待下一次入水機會，避免落單風險或驚擾鯨群。',
  },
  {
    id: 'q6',
    question: '入水後發現鯨魚已經游遠看不到，依指示回到船上準備下一回合時，蛙鞋該怎麼處理？',
    options: [
      '立刻脫掉蛙鞋收進裝備袋，等下一次找到鯨魚再慢慢穿',
      '先不要脫下蛙鞋，在船尾保持隨時可快速再次下水的狀態',
      '把蛙鞋換成自由潛水長蛙鞋以便下潛追趕',
    ],
    correctIdx: 1,
    explanation:
      '追鯨常需反覆上下船把握短暫窗口，依船家指示回船後先不要脫蛙鞋（Keep fins on），才能在下次機會來臨時全隊迅速從船尾入水；且本行程全程禁用長蛙鞋。',
  },
];

function WhaleGuidePhoto({
  src,
  alt,
  aspectClass = 'aspect-[4/3]',
  credit,
  creditPosition = 'bottom',
}: {
  src: string;
  alt: string;
  aspectClass?: string;
  credit?: string;
  creditPosition?: 'bottom' | 'top';
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex ${aspectClass} w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0c4a6e] via-[#0369a1] to-[#082f49] px-4 text-center text-white`}
      >
        <Waves className="h-7 w-7 text-[#bae6fd]" />
        <span className="text-[13px] font-bold text-[#e0f2fe]">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`relative ${aspectClass} w-full overflow-hidden bg-[#0c4a6e]`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
      {credit && (
        <span
          className={`pointer-events-none absolute right-2 ${
            creditPosition === 'top' ? 'top-2' : 'bottom-2'
          } rounded-md bg-[#061824]/65 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-[2px]`}
        >
          {credit}
        </span>
      )}
    </div>
  );
}

function WhaleGuideTab() {
  const [section, setSection] = useState<WhaleGuideSection>('behaviors');
  const [safetyFilter, setSafetyFilter] = useState<WhaleSafetyCategory>('all');
  const [expandedBehaviorId, setExpandedBehaviorId] = useState<string>('breaching');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  const filteredBehaviors = useMemo(() => {
    if (safetyFilter === 'all') return WHALE_BEHAVIORS;
    return WHALE_BEHAVIORS.filter((b) => b.safetyCategory === safetyFilter);
  }, [safetyFilter]);

  const answeredCount = Object.keys(quizAnswers).length;
  const correctCount = WHALE_QUIZ_ITEMS.filter(
    (q) => quizAnswers[q.id] === q.correctIdx
  ).length;

  const sectionTabs: { id: WhaleGuideSection; label: string }[] = [
    { id: 'behaviors', label: '行為辨識' },
    { id: 'biology', label: '生態檔案' },
    { id: 'etiquette', label: '水下禮儀' },
    { id: 'quiz', label: '狀態測驗' },
  ];

  const filterButtons: { id: WhaleSafetyCategory; label: string }[] = [
    { id: 'all', label: '全部行為' },
    { id: 'swim', label: '適合下水' },
    { id: 'caution', label: '謹慎警戒' },
    { id: 'boat', label: '船上觀賞' },
  ];

  return (
    <div className="space-y-4">
      {/* 視覺主圖 Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-[#0c4a6e]/15 bg-[#082f49] shadow-[0_8px_24px_rgba(8,47,73,0.16)]">
        <WhaleGuidePhoto
          src={WHALE_HERO_IMAGE}
          alt="大翅鯨母子共游水下實景攝影（NOAA）"
          aspectClass="aspect-[16/10]"
          credit="實景攝影：NOAA HIHWNMS（公眾領域）"
          creditPosition="top"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#061824]/92 via-[#061824]/42 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <p className="text-[11.5px] font-semibold tracking-wide text-[#bae6fd]">
            Megaptera novaeangliae · 慶良間追鯨水下攝影手冊
          </p>
          <h1 className="mt-1 text-[22px] font-extrabold leading-tight tracking-tight [text-wrap:balance]">
            大翅鯨生態與行為圖鑑
          </h1>
          <p className="mt-1 text-[13px] leading-relaxed text-[#e0f2fe]/95">
            認識躍身擊浪、鯨尾擊浪與母子休息等常見行為及安全判讀原則，讓水下觀察更安心低干擾。
          </p>
        </div>
      </section>

      {/* 分頁切換 Segmented Control */}
      <div
        role="tablist"
        aria-label="大翅鯨圖鑑章節"
        className="grid grid-cols-4 gap-1 rounded-2xl border border-[#e7e2d8] bg-[#f4f0e8] p-1"
      >
        {sectionTabs.map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.id)}
              className={`min-h-[42px] whitespace-nowrap rounded-xl px-2 text-[13px] font-bold transition-colors ${
                active
                  ? 'bg-[#0369a1] text-white shadow-xs'
                  : 'text-[#57534e] hover:text-[#0f293a]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ==================== 1. 行為辨識 ==================== */}
      {section === 'behaviors' && (
        <div className="space-y-3.5">
          {/* 狀態篩選列 */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {filterButtons.map((btn) => {
              const active = safetyFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setSafetyFilter(btn.id)}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border px-3 text-[12.5px] font-bold transition-colors ${
                    active
                      ? 'border-[#0369a1] bg-[#0f293a] text-white'
                      : 'border-[#e7e2d8] bg-white text-[#57534e]'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          {/* 行為圖鑑卡片清單 */}
          <div className="space-y-3.5">
            {filteredBehaviors.map((item) => {
              const isExpanded = expandedBehaviorId === item.id;
              const statusColorClass =
                item.statusTone === 'safe'
                  ? 'text-[#0f766e]'
                  : item.statusTone === 'caution'
                  ? 'text-[#b45309]'
                  : 'text-[#b91c1c]';

              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-3xl border border-[#e7e2d8] bg-white shadow-[0_2px_10px_rgba(12,74,110,0.05)]"
                >
                  <WhaleGuidePhoto
                    src={item.imageFile}
                    alt={`${item.zhName}（${item.enName}）`}
                    aspectClass="aspect-[4/3]"
                    credit={item.photoCredit}
                  />

                  <div className="p-4">
                    <div className="flex items-baseline justify-between gap-2 text-[12px] font-semibold text-[#64748b]">
                      <span className="truncate">
                        {item.enName} · {item.zoneLabel}
                      </span>
                      <span className={`shrink-0 font-extrabold ${statusColorClass}`}>
                        {item.statusText}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2">
                      <h2 className="text-[19px] font-extrabold text-[#0f293a]">
                        {item.zhName}
                      </h2>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBehaviorId(isExpanded ? '' : item.id)
                        }
                        aria-expanded={isExpanded}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-[#f4f0e8] px-3 text-[12.5px] font-bold text-[#0f293a] transition active:scale-95"
                      >
                        <span>{isExpanded ? '收合解析' : '水下判讀'}</span>
                        <ChevronDown
                          className={`h-4 w-4 transition-transform duration-200 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <p className="mt-2 text-[14px] leading-relaxed text-[#44403c]">
                      {item.summary}
                    </p>

                    {isExpanded && (
                      <div className="mt-3.5 divide-y divide-[#ede8df] border-t border-[#ede8df] pt-1 text-[13.5px] leading-relaxed text-[#334155]">
                        <div className="py-2.5">
                          <h3 className="text-[12.5px] font-extrabold text-[#0f293a]">
                            行為意涵
                          </h3>
                          <p className="mt-1">{item.meaning}</p>
                        </div>
                        <div className="py-2.5">
                          <h3 className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#0369a1]">
                            <Eye className="h-3.5 w-3.5 shrink-0" />
                            <span>水下狀態判讀</span>
                          </h3>
                          <p className="mt-1">{item.underwaterCue}</p>
                        </div>
                        <div className="pt-2.5">
                          <h3 className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#0f766e]">
                            <Camera className="h-3.5 w-3.5 shrink-0" />
                            <span>水下攝影建議</span>
                          </h3>
                          <p className="mt-1">{item.photoTip}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          <p className="px-1 text-[12px] leading-relaxed text-[#64748b]">
            註：多數大翅鯨水面與水下行為的確切生物學功能仍在持續研究中，上列解析以現行海洋生態觀察與研究假說為基礎；實際下水與距離控制請一律以現場船長與教練判斷為準。
          </p>
        </div>
      )}

      {/* ==================== 2. 生態檔案 ==================== */}
      {section === 'biology' && (
        <div className="space-y-4">
          {/* 基本數據 2x2 網格 */}
          <section className="rounded-3xl border border-[#e7e2d8] bg-white p-4">
            <p className="text-[12px] font-semibold text-[#64748b]">
              鬚鯨科 · 北太平洋族群基礎數據
            </p>
            <h2 className="mt-0.5 text-[19px] font-extrabold text-[#0f293a]">
              大翅鯨基本檔案
            </h2>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {WHALE_BIOLOGY_FACTS.map((fact) => (
                <div
                  key={fact.label}
                  className="rounded-2xl border border-[#ede8df] bg-[#faf7f2] p-3"
                >
                  <p className="text-[12px] font-semibold text-[#64748b]">{fact.label}</p>
                  <p className="mt-1 text-[21px] font-extrabold tracking-tight text-[#0369a1] tabular-nums">
                    {fact.value}
                  </p>
                  <p className="mt-1 text-[12px] leading-snug text-[#57534e]">{fact.note}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 慶良間遷徙故事 */}
          <section className="rounded-3xl border border-[#e7e2d8] bg-white p-4">
            <p className="text-[12px] font-semibold text-[#0369a1]">
              每年 1 月至 3 月高峰 · 長達數千公里南下遷徙
            </p>
            <h2 className="mt-0.5 text-[18px] font-extrabold text-[#0f293a]">
              為什麼冬天會來到沖繩慶良間？
            </h2>
            <div className="mt-3 space-y-2.5 text-[14px] leading-relaxed text-[#44403c]">
              <p>
                每年夏秋兩季，西北太平洋族群的大翅鯨主要在堪察加半島、阿留申群島、白令海與阿拉斯加周邊等高緯度海域大量進食磷蝦與小型魚群，儲存厚實的皮下脂肪。
              </p>
              <p>
                入冬後牠們南下數千公里至水溫約 20–22°C、珊瑚礁地形相對平緩的沖繩慶良間諸島周邊海域，進行<strong>繁殖互動、分娩與育幼</strong>。冬季繁殖期間成鯨極少進食，主要仰賴夏季儲存的脂肪能量，因此降低干擾、減少母子鯨額外體力消耗相當重要。
              </p>
            </div>
          </section>

          {/* 三大辨識特徵 */}
          <section className="rounded-3xl border border-[#e7e2d8] bg-white p-4">
            <p className="text-[12px] font-semibold text-[#64748b]">
              水下觀察與紀錄重點
            </p>
            <h2 className="mt-0.5 text-[18px] font-extrabold text-[#0f293a]">
              三大招牌身體特徵
            </h2>
            <div className="mt-3 divide-y divide-[#ede8df] text-[14px] leading-relaxed text-[#44403c]">
              <div className="pb-3">
                <h3 className="font-extrabold text-[#0f293a]">
                  01. 尾鰭腹面花紋（Photo-ID 個體辨識）
                </h3>
                <p className="mt-1 text-[13.5px]">
                  成鯨尾鰭腹面的黑白斑塊與後緣鋸齒缺刻具高度個體差異，常被海洋研究用於辨識個體與追蹤遷徙；拍攝清晰尾鰭照片也能留下珍貴的生態紀錄。
                </p>
              </div>
              <div className="py-3">
                <h3 className="font-extrabold text-[#0f293a]">
                  02. 超長胸鰭與前緣結節（Tubercles）
                </h3>
                <p className="mt-1 text-[13.5px]">
                  胸鰭可達 4–5 公尺（北太平洋個體常見背面深色、腹面帶白斑），前緣排列著瘤狀結節；流體力學研究顯示其有助於延緩水流失速、提升轉向靈活度。
                </p>
              </div>
              <div className="pt-3">
                <h3 className="font-extrabold text-[#0f293a]">
                  03. 雄鯨水下歌聲（Whale Song）
                </h3>
                <p className="mt-1 text-[13.5px]">
                  冬季在慶良間水下常能聽見雄鯨發出具重複結構的鳴唱，單輪旋律可持續約 5–30 分鐘並反覆循環；學界對歌聲的具體功能（吸引異性或雄性間互動）仍在持續研究中。
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================== 3. 水下禮儀 ==================== */}
      {section === 'etiquette' && (
        <div className="space-y-4">
          <section className="rounded-3xl border border-[#e7e2d8] bg-white p-4">
            <p className="text-[12px] font-semibold text-[#0369a1]">
              Okinawa Whale Swim Etiquette · 尊重野生動物
            </p>
            <h2 className="mt-0.5 text-[19px] font-extrabold text-[#0f293a]">
              沖繩追鯨觀察與水下禮儀
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#57534e]">
              理想的水下紀錄，來自在低干擾前提下與鯨魚自然相遇的時刻。出發前請全團熟記以下 {WHALE_ETIQUETTE_RULES.length} 項沖繩船家與觀察原則：
            </p>

            <ol className="mt-3 divide-y divide-[#ede8df]">
              {WHALE_ETIQUETTE_RULES.map((rule) => (
                <li key={rule.num} className="py-3 first:pt-2 last:pb-0">
                  <h3 className="text-[15px] font-extrabold text-[#0f293a]">
                    <span className="mr-1.5 font-mono text-[#0369a1] tabular-nums">
                      {rule.num}
                    </span>
                    {rule.title}
                  </h3>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-[#57534e]">
                    {rule.body}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-3xl border border-[#e7e2d8] bg-white p-4">
            <p className="text-[12px] font-semibold text-[#0f766e]">
              水下攝影實戰參數參考
            </p>
            <h2 className="mt-0.5 text-[18px] font-extrabold text-[#0f293a]">
              慶良間追鯨拍攝小抄
            </h2>
            <div className="mt-3 divide-y divide-[#ede8df] text-[13.5px] leading-relaxed text-[#44403c]">
              <div className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
                <span className="shrink-0 font-bold text-[#0f293a]">建議焦段</span>
                <span className="text-right">超廣角 14–24mm、魚眼或運動相機超廣角模式</span>
              </div>
              <div className="flex items-start justify-between gap-3 py-2.5">
                <span className="shrink-0 font-bold text-[#0f293a]">快門與光圈</span>
                <span className="text-right tabular-nums">1/250s–1/500s · F5.6–F8 · 自動 ISO 上限 1600</span>
              </div>
              <div className="flex items-start justify-between gap-3 py-2.5">
                <span className="shrink-0 font-bold text-[#0f293a]">光線與構圖</span>
                <span className="text-right">關閃光燈、順光拍清澈細節，或逆光拍慶良間丁達爾光束</span>
              </div>
              <div className="flex items-start justify-between gap-3 pt-2.5">
                <span className="shrink-0 font-bold text-[#0f293a]">裝備與動線</span>
                <span className="text-right">限用一般蛙鞋（禁長蛙鞋）、全程水面觀察禁自潛；回船待命先不脫蛙鞋</span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================== 4. 狀態測驗 ==================== */}
      {section === 'quiz' && (
        <div className="space-y-3.5">
          <section className="rounded-3xl border border-[#e7e2d8] bg-white p-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="text-[12px] font-semibold text-[#0369a1]">
                  出海前實戰情境練習
                </p>
                <h2 className="mt-0.5 text-[19px] font-extrabold text-[#0f293a]">
                  水下鯨魚狀態判讀測驗
                </h2>
              </div>
              <span className="text-[14px] font-extrabold text-[#0369a1] tabular-nums">
                {correctCount} / {WHALE_QUIZ_ITEMS.length}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[#57534e]">
              點選各題最合適的水下應對方式，確認上船前都已掌握大翅鯨訊號。
            </p>
          </section>

          {WHALE_QUIZ_ITEMS.map((q, qIdx) => {
            const picked = quizAnswers[q.id];
            const isAnswered = typeof picked === 'number';
            const isCorrect = picked === q.correctIdx;

            return (
              <section
                key={q.id}
                className="rounded-3xl border border-[#e7e2d8] bg-white p-4"
              >
                <p className="text-[12px] font-bold text-[#64748b] tabular-nums">
                  情境 0{qIdx + 1} / 0{WHALE_QUIZ_ITEMS.length}
                </p>
                <h3 className="mt-1 text-[15.5px] font-extrabold leading-snug text-[#0f293a]">
                  {q.question}
                </h3>

                <div className="mt-3 space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = picked === optIdx;
                    const showRight = isAnswered && optIdx === q.correctIdx;
                    const showWrong = selected && optIdx !== q.correctIdx;

                    let btnClass =
                      'border-[#e7e2d8] bg-[#faf7f2] text-[#0f293a] hover:border-[#0369a1]';
                    if (showRight) {
                      btnClass = 'border-[#0f766e] bg-[#f0fdfa] text-[#115e59]';
                    } else if (showWrong) {
                      btnClass = 'border-[#dc2626] bg-[#fef2f2] text-[#991b1b]';
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                        }
                        className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-[13.5px] font-semibold transition-colors ${btnClass}`}
                      >
                        <span>{opt}</span>
                        {showRight && <Check className="h-4 w-4 shrink-0 text-[#0f766e]" />}
                      </button>
                    );
                  })}
                </div>

                {isAnswered && (
                  <p
                    className={`mt-3 rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      isCorrect
                        ? 'bg-[#f0fdfa] text-[#115e59]'
                        : 'bg-[#fffbeb] text-[#92400e]'
                    }`}
                  >
                    <strong>{isCorrect ? '判讀正確：' : '提醒：'}</strong>
                    {q.explanation}
                  </p>
                )}
              </section>
            );
          })}

          {answeredCount === WHALE_QUIZ_ITEMS.length && (
            <section className="rounded-3xl border border-[#bae6fd] bg-[#f0f9ff] p-4 text-center">
              <p className="text-[16px] font-extrabold text-[#0c4a6e] tabular-nums">
                完成測驗：{correctCount} / {WHALE_QUIZ_ITEMS.length} 題正確
              </p>
              <p className="mt-1 text-[13px] text-[#0369a1]">
                {correctCount === WHALE_QUIZ_ITEMS.length
                  ? '滿分過關！你已經準備好在慶良間優雅迎接大翅鯨了。'
                  : '可以回頭複習「行為辨識」與「水下禮儀」，出海時更有把握。'}
              </p>
              <button
                type="button"
                onClick={() => setQuizAnswers({})}
                className="mt-3 min-h-[42px] rounded-xl bg-[#0369a1] px-5 text-[13.5px] font-bold text-white transition active:scale-95"
              >
                重新測驗
              </button>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. 主應用程式 (App)
// ============================================================================

export default function App() {
  const todayStr = useMemo(() => getLocalTodayStr(), []);
  const [activeGroupId, setActiveGroupId] = useState(() => {
    const matched = TRIP_GROUPS.find((g) => {
      const start = g.daysMeta[0].isoDate;
      const end = g.daysMeta[g.daysMeta.length - 1].isoDate;
      return todayStr >= start && todayStr <= end;
    });
    return matched ? matched.id : TRIP_GROUPS[0].id;
  });

  const activeGroup = useMemo(
    () => TRIP_GROUPS.find((g) => g.id === activeGroupId) || TRIP_GROUPS[0],
    [activeGroupId]
  );

  const tripDays = useMemo(() => buildTripDays(activeGroup), [activeGroup]);
  const tripStatus = useMemo(
    () => getTripStatus(todayStr, tripDays, `${activeGroup.label} ${activeGroup.dateRange}`),
    [todayStr, tripDays, activeGroup]
  );
  const isTripDay1Today = todayStr === tripDays[0]?.isoDate;

  const [activeTab, setActiveTab] = useState<'today' | 'itinerary' | 'map' | 'whales' | 'info' | 'checklist'>('today');
  const [selectedDayIdx, setSelectedDayIdx] = useState(tripStatus.defaultDayIdx);
  const [dismissDay1Banner, setDismissDay1Banner] = useState(false);

  // 雲端登入與跨裝置即時同步狀態
  const [user, setUser] = useState<AppUser | null>(null);
  const [claims, setClaims] = useState<Record<string, MemberClaim>>({});
  const [checkData, setCheckData] = useState<Record<string, MemberChecklistState>>({});
  const [gameScores, setGameScores] = useState<Record<string, GameScoreEntry>>({});
  const [flights, setFlights] = useState<Record<string, MemberFlightInfo>>({});
  const [avatars, setAvatars] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('okinawa_whale_avatars_v1');
      return saved ? (JSON.parse(saved) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });
  const [privateNames, setPrivateNames] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('okinawa_whale_private_names_v1');
      return saved ? (JSON.parse(saved) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });

  // 介面互動與表單狀態
  const [previewMemberId, setPreviewMemberId] = useState<string>(MEMBERS[0].id);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [pendingClaimMemberId, setPendingClaimMemberId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [isNamePublicDraft, setIsNamePublicDraft] = useState(false);
  const [nameSaveFeedback, setNameSaveFeedback] = useState(false);
  const [showGameModal, setShowGameModal] = useState(false);
  const [cropTargetMember, setCropTargetMember] = useState<Member | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [newItemText, setNewItemText] = useState('');
  const [showCoachPanel, setShowCoachPanel] = useState(false);
  const [coachPinInput, setCoachPinInput] = useState('');
  const [coachPinError, setCoachPinError] = useState<string | null>(null);
  const [isCoachUnlocked, setIsCoachUnlocked] = useState(false);
  const [openInfoSections, setOpenInfoSections] = useState<Record<InfoSectionKey, boolean>>({
    calc: true,
    flight: false,
    line: false,
    boatRules: true,
    rental: false,
    hotel: false,
    food: false,
    market: false,
    vjw: false,
  });
  const calcRef = useRef<HTMLElement | null>(null);

  const toggleInfoSection = useCallback((key: InfoSectionKey) => {
    setOpenInfoSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const setAllInfoSections = useCallback((open: boolean) => {
    setOpenInfoSections({
      calc: open,
      flight: open,
      line: open,
      boatRules: open,
      rental: open,
      hotel: open,
      food: open,
      market: open,
      vjw: open,
    });
  }, []);

  // (1) 初始化驗證並監聽登入狀態（若尚未設定 Firebase 則自動切換為本機儲存模式）
  useEffect(() => {
    if (!auth) {
      setUser({ uid: 'local-device' });
      try {
        const savedClaims = localStorage.getItem('okinawa_whale_claims_v1');
        if (savedClaims) setClaims(JSON.parse(savedClaims) as Record<string, MemberClaim>);
        const savedChecks = localStorage.getItem('okinawa_whale_checks_v1');
        if (savedChecks) setCheckData(JSON.parse(savedChecks) as Record<string, MemberChecklistState>);
        const savedScores = localStorage.getItem('okinawa_whale_scores_v1');
        if (savedScores) setGameScores(JSON.parse(savedScores) as Record<string, GameScoreEntry>);
        const savedFlights = localStorage.getItem('okinawa_whale_flights_v1');
        if (savedFlights) setFlights(JSON.parse(savedFlights) as Record<string, MemberFlightInfo>);
      } catch {
        // 忽略本機讀取異常
      }
      return;
    }
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('驗證失敗:', err);
        setSyncError('連線驗證異常，請稍後重新整理頁面。');
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser ? { uid: fbUser.uid } : null);
    });
    return () => unsubscribe();
  }, []);

  // (2) 驗證完成後，即時監聽全團認領狀態與打包清單
  useEffect(() => {
    if (!user || !db) return;

    const claimsCol = collection(db, 'artifacts', appId, 'public', 'data', 'member_claims');
    const unsubClaims = onSnapshot(
      claimsCol,
      (snapshot) => {
        const nextClaims: Record<string, MemberClaim> = {};
        snapshot.forEach((docSnap) => {
          nextClaims[docSnap.id] = docSnap.data() as MemberClaim;
        });
        setClaims(nextClaims);
      },
      (err) => {
        console.error('同步成員認領狀態失敗:', err);
        setSyncError('無法取得最新認領狀態，請確認網路連線。');
      }
    );

    const checklistsCol = collection(db, 'artifacts', appId, 'public', 'data', 'member_checklists');
    const unsubChecklists = onSnapshot(
      checklistsCol,
      (snapshot) => {
        const nextCheckData: Record<string, MemberChecklistState> = {};
        snapshot.forEach((docSnap) => {
          nextCheckData[docSnap.id] = docSnap.data() as MemberChecklistState;
        });
        setCheckData(nextCheckData);
      },
      (err) => {
        console.error('同步裝備清單失敗:', err);
      }
    );

    const scoresCol = collection(db, 'artifacts', appId, 'public', 'data', 'whale_game_scores');
    const unsubScores = onSnapshot(
      scoresCol,
      (snapshot) => {
        const nextScores: Record<string, GameScoreEntry> = {};
        snapshot.forEach((docSnap) => {
          nextScores[docSnap.id] = docSnap.data() as GameScoreEntry;
        });
        setGameScores(nextScores);
      },
      (err) => {
        console.error('同步小遊戲排行榜失敗:', err);
      }
    );

    const avatarsCol = collection(db, 'artifacts', appId, 'public', 'data', 'member_avatars');
    const unsubAvatars = onSnapshot(
      avatarsCol,
      (snapshot) => {
        const nextAvatars: Record<string, string> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (typeof data?.dataUrl === 'string') nextAvatars[docSnap.id] = data.dataUrl;
        });
        setAvatars(nextAvatars);
        try {
          localStorage.setItem('okinawa_whale_avatars_v1', JSON.stringify(nextAvatars));
        } catch {
          // 忽略儲存空間限制
        }
      },
      (err) => {
        console.error('同步火柴人頭像失敗:', err);
      }
    );

    return () => {
      unsubClaims();
      unsubChecklists();
      unsubScores();
      unsubAvatars();
    };
  }, [user]);

  const activeGroupMembers = useMemo(
    () => getGroupMembers(activeGroup),
    [activeGroup]
  );

  // 計算目前團別中，本裝置已認領的成員身分
  const myClaimedMemberId = useMemo(() => {
    if (!user) return null;
    const found = activeGroupMembers.find(
      (m) => claims[`${activeGroupId}_${m.id}`]?.ownerUid === user.uid
    );
    return found ? found.id : null;
  }, [claims, activeGroupId, user, activeGroupMembers]);

  const myClaimedMember = useMemo(
    () =>
      myClaimedMemberId
        ? activeGroupMembers.find((m) => m.id === myClaimedMemberId) || null
        : null,
    [myClaimedMemberId, activeGroupMembers]
  );

  const isLockedCoach = Boolean(myClaimedMemberId && isCoachMember(myClaimedMemberId));
  const isMemberLocked = Boolean(myClaimedMemberId);
  const activeMemberId = myClaimedMemberId || previewMemberId;

  // (3) 航班資訊即時同步：僅兩位已鎖定的帶隊教練會讀取全團總表，一般團員只讀取自己的紀錄
  useEffect(() => {
    if (!user || !db) return;
    if (!myClaimedMemberId) {
      setFlights({});
      return;
    }

    if (isLockedCoach) {
      const flightsCol = collection(db, 'artifacts', appId, 'public', 'data', 'member_flights');
      const unsubAllFlights = onSnapshot(
        flightsCol,
        (snapshot) => {
          const nextFlights: Record<string, MemberFlightInfo> = {};
          snapshot.forEach((docSnap) => {
            nextFlights[docSnap.id] = docSnap.data() as MemberFlightInfo;
          });
          setFlights(nextFlights);
        },
        (err) => {
          console.error('同步全團航班資訊失敗:', err);
        }
      );
      return () => unsubAllFlights();
    }

    const myKey = `${activeGroupId}_${myClaimedMemberId}`;
    const myFlightRef = doc(db, 'artifacts', appId, 'public', 'data', 'member_flights', myKey);
    const unsubMyFlight = onSnapshot(
      myFlightRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setFlights({ [myKey]: docSnap.data() as MemberFlightInfo });
        } else {
          setFlights({});
        }
      },
      (err) => {
        console.error('同步個人航班資訊失敗:', err);
      }
    );
    return () => unsubMyFlight();
  }, [user, myClaimedMemberId, isLockedCoach, activeGroupId]);

  // 儲存個人航班與抵達資訊（團員本人填寫，或帶隊教練代填指定團員）
  const handleSaveFlight = useCallback(
    async (
      form: {
        realName: string;
        arrivalFlight: string;
        arrivalTime: string;
        departureFlight: string;
        departureTime: string;
        checkInNote: string;
      },
      targetMemberId?: string
    ): Promise<boolean> => {
      if (!user) return false;
      const canProxy = Boolean(targetMemberId && (isLockedCoach || isCoachUnlocked));
      const targetMember = canProxy
        ? activeGroupMembers.find((m) => m.id === targetMemberId) || null
        : myClaimedMember;
      if (!targetMember) return false;

      const flightKey = `${activeGroupId}_${targetMember.id}`;
      const payload: MemberFlightInfo = {
        groupId: activeGroupId,
        memberId: targetMember.id,
        memberName: targetMember.name,
        realName: form.realName,
        arrivalFlight: form.arrivalFlight,
        arrivalTime: form.arrivalTime,
        departureFlight: form.departureFlight,
        departureTime: form.departureTime,
        checkInNote: form.checkInNote,
        updatedAt: Date.now(),
      };

      if (!db) {
        setFlights((prev) => {
          const next = { ...prev, [flightKey]: payload };
          try {
            localStorage.setItem('okinawa_whale_flights_v1', JSON.stringify(next));
          } catch {
            // 忽略儲存限制
          }
          return next;
        });
        return true;
      }

      try {
        const flightRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_flights',
          flightKey
        );
        await setDoc(flightRef, payload);
        return true;
      } catch (err) {
        console.error('儲存航班資訊失敗:', err);
        return false;
      }
    },
    [user, myClaimedMember, isLockedCoach, isCoachUnlocked, activeGroupId, activeGroupMembers]
  );

  // 一鍵重置並刪除航班資訊（團員僅清除自己；教練可代清除指定團員）
  const handleResetFlight = useCallback(
    async (targetMemberId?: string): Promise<boolean> => {
      if (!user) return false;
      const canProxy = Boolean(targetMemberId && (isLockedCoach || isCoachUnlocked));
      const resolvedId = canProxy ? targetMemberId : myClaimedMember?.id;
      if (!resolvedId) return false;
      const flightKey = `${activeGroupId}_${resolvedId}`;

      if (!db) {
        setFlights((prev) => {
          const next = { ...prev };
          delete next[flightKey];
          try {
            localStorage.setItem('okinawa_whale_flights_v1', JSON.stringify(next));
          } catch {
            // 忽略儲存限制
          }
          return next;
        });
        return true;
      }

      try {
        const flightRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_flights',
          flightKey
        );
        await deleteDoc(flightRef);
        return true;
      } catch (err) {
        console.error('重置航班資訊失敗:', err);
        return false;
      }
    },
    [user, myClaimedMember, isLockedCoach, isCoachUnlocked, activeGroupId]
  );

  const updatePrivateNameLocal = useCallback((claimKey: string, nextValue: string) => {
    setPrivateNames((prev) => {
      const next = { ...prev };
      if (nextValue) {
        next[claimKey] = nextValue;
      } else {
        delete next[claimKey];
      }
      try {
        localStorage.setItem('okinawa_whale_private_names_v1', JSON.stringify(next));
      } catch {
        // 忽略儲存限制
      }
      return next;
    });
  }, []);

  const openMemberModal = useCallback(
    (preselectMemberId?: string) => {
      setSyncError(null);
      setNameSaveFeedback(false);
      if (myClaimedMemberId) {
        const claimKey = `${activeGroupId}_${myClaimedMemberId}`;
        const rec = claims[claimKey];
        const savedName = rec?.customName?.trim() || privateNames[claimKey]?.trim() || '';
        const isPub = Boolean(rec?.isNamePublic && savedName);
        setPendingClaimMemberId(null);
        setIsNamePublicDraft(isPub);
        setNameDraft(savedName);
      } else {
        setPendingClaimMemberId(preselectMemberId || null);
        setNameDraft('');
        setIsNamePublicDraft(false);
      }
      setShowMemberModal(true);
    },
    [myClaimedMemberId, activeGroupId, claims, privateNames]
  );

  // 認領並鎖定成員身分（跨裝置唯一認領，可自訂名稱並決定是否公開給其他團員）
  const handleClaimMember = useCallback(
    async (
      memberId: string,
      options?: { customName?: string; isNamePublic?: boolean }
    ) => {
      if (!user || isClaiming) return;
      setSyncError(null);

      if (myClaimedMemberId === memberId) {
        setShowMemberModal(false);
        return;
      }

      const claimKey = `${activeGroupId}_${memberId}`;
      const existing = claims[claimKey];
      if (existing && existing.ownerUid !== user.uid) {
        setSyncError('這個身分已經被其他旅伴認領囉，請選擇其他編號！');
        return;
      }
      if (myClaimedMemberId && myClaimedMemberId !== memberId) {
        setSyncError('你已經認領過其他身分，請先按「解除認領」再更換。');
        return;
      }

      const trimmedName = (options?.customName ?? '').trim().slice(0, 12);
      const makePublic = Boolean(options?.isNamePublic && trimmedName);

      // 儲存自訂名稱供本人與教練後台辨識；是否對其他團員公開由 isNamePublic 控制
      const claimPayload: MemberClaim = {
        groupId: activeGroupId,
        memberId,
        ownerUid: user.uid,
        claimedAt: Date.now(),
        isNamePublic: makePublic,
        ...(trimmedName ? { customName: trimmedName } : {}),
      };

      if (!db) {
        setClaims((prev) => {
          const next = { ...prev, [claimKey]: claimPayload };
          try {
            localStorage.setItem('okinawa_whale_claims_v1', JSON.stringify(next));
          } catch {
            // 忽略儲存限制
          }
          return next;
        });
        updatePrivateNameLocal(claimKey, makePublic ? '' : trimmedName);
        setPreviewMemberId(memberId);
        setPendingClaimMemberId(null);
        setShowMemberModal(false);
        return;
      }

      setIsClaiming(true);
      try {
        const claimRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_claims',
          claimKey
        );
        await setDoc(claimRef, claimPayload);
        updatePrivateNameLocal(claimKey, makePublic ? '' : trimmedName);
        setPreviewMemberId(memberId);
        setPendingClaimMemberId(null);
        setShowMemberModal(false);
      } catch (err) {
        console.error('認領身分失敗:', err);
        setSyncError('認領失敗，請確認網路連線後再試一次。');
      } finally {
        setIsClaiming(false);
      }
    },
    [user, isClaiming, activeGroupId, claims, myClaimedMemberId, updatePrivateNameLocal]
  );

  // 已鎖定身分後，隨時調整顯示名稱與公開／不公開設定
  const handleUpdateMyNameSettings = useCallback(
    async (nextName: string, nextPublic: boolean) => {
      if (!user || !myClaimedMemberId || isClaiming) return;
      setSyncError(null);
      const claimKey = `${activeGroupId}_${myClaimedMemberId}`;
      const existing = claims[claimKey];
      const trimmedName = nextName.trim().slice(0, 12);
      const makePublic = Boolean(nextPublic && trimmedName);

      const claimPayload: MemberClaim = {
        groupId: activeGroupId,
        memberId: myClaimedMemberId,
        ownerUid: existing?.ownerUid || user.uid,
        claimedAt: existing?.claimedAt || Date.now(),
        isNamePublic: makePublic,
        ...(trimmedName ? { customName: trimmedName } : {}),
      };

      if (!db) {
        setClaims((prev) => {
          const next = { ...prev, [claimKey]: claimPayload };
          try {
            localStorage.setItem('okinawa_whale_claims_v1', JSON.stringify(next));
          } catch {
            // 忽略儲存限制
          }
          return next;
        });
        updatePrivateNameLocal(claimKey, makePublic ? '' : trimmedName);
        setNameDraft(trimmedName);
        setIsNamePublicDraft(makePublic);
        setNameSaveFeedback(true);
        window.setTimeout(() => setNameSaveFeedback(false), 2200);
        return;
      }

      setIsClaiming(true);
      try {
        const claimRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_claims',
          claimKey
        );
        await setDoc(claimRef, claimPayload);
        updatePrivateNameLocal(claimKey, makePublic ? '' : trimmedName);
        setNameDraft(trimmedName);
        setIsNamePublicDraft(makePublic);
        setNameSaveFeedback(true);
        window.setTimeout(() => setNameSaveFeedback(false), 2200);
      } catch (err) {
        console.error('更新顯示名稱失敗:', err);
        setSyncError('名稱設定儲存失敗，請確認網路連線後再試。');
      } finally {
        setIsClaiming(false);
      }
    },
    [user, myClaimedMemberId, isClaiming, activeGroupId, claims, updatePrivateNameLocal]
  );

  // 解除目前團別的認領鎖定，釋放名額給其他人
  const handleReleaseClaim = useCallback(async () => {
    if (!user || !myClaimedMemberId || isClaiming) return;
    setSyncError(null);
    const claimKey = `${activeGroupId}_${myClaimedMemberId}`;
    if (!db) {
      setClaims((prev) => {
        const next = { ...prev };
        delete next[claimKey];
        try {
          localStorage.setItem('okinawa_whale_claims_v1', JSON.stringify(next));
        } catch {
          // 忽略儲存限制
        }
        return next;
      });
      updatePrivateNameLocal(claimKey, '');
      setNameDraft('');
      setIsNamePublicDraft(false);
      setPendingClaimMemberId(null);
      return;
    }
    setIsClaiming(true);
    try {
      const claimRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'member_claims',
        claimKey
      );
      await deleteDoc(claimRef);
      updatePrivateNameLocal(claimKey, '');
      setNameDraft('');
      setIsNamePublicDraft(false);
      setPendingClaimMemberId(null);
    } catch (err) {
      console.error('解除認領失敗:', err);
      setSyncError('解除鎖定失敗，請稍後再試。');
    } finally {
      setIsClaiming(false);
    }
  }, [user, myClaimedMemberId, isClaiming, activeGroupId, updatePrivateNameLocal]);

  const closeMemberModal = useCallback(() => {
    setShowMemberModal(false);
    setPendingClaimMemberId(null);
    setNameSaveFeedback(false);
    setShowCoachPanel(false);
    setCoachPinInput('');
    setCoachPinError(null);
    setIsCoachUnlocked(false);
  }, []);

  const handleVerifyCoachPin = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (coachPinInput.trim() === '1105') {
        setIsCoachUnlocked(true);
        setCoachPinInput('');
        setCoachPinError(null);
      } else {
        setCoachPinError('密碼錯誤，請重新輸入。');
      }
    },
    [coachPinInput]
  );

  // 教練強制解鎖指定團員的認領名額
  const handleForceReleaseClaim = useCallback(
    async (memberId: string) => {
      if (!isCoachUnlocked || isClaiming) return;
      setSyncError(null);
      const claimKey = `${activeGroupId}_${memberId}`;
      if (!db) {
        setClaims((prev) => {
          const next = { ...prev };
          delete next[claimKey];
          try {
            localStorage.setItem('okinawa_whale_claims_v1', JSON.stringify(next));
          } catch {
            // 忽略儲存限制
          }
          return next;
        });
        return;
      }
      setIsClaiming(true);
      try {
        const claimRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_claims',
          claimKey
        );
        await deleteDoc(claimRef);
      } catch (err) {
        console.error('強制解鎖失敗:', err);
        setSyncError('強制解鎖失敗，請確認網路連線後再試。');
      } finally {
        setIsClaiming(false);
      }
    },
    [isCoachUnlocked, isClaiming, activeGroupId]
  );

  // 教練一鍵解鎖目前團別所有已認領名額
  const handleForceReleaseAllClaims = useCallback(async () => {
    if (!isCoachUnlocked || isClaiming) return;
    const lockedMembers = activeGroupMembers.filter((m) =>
      Boolean(claims[`${activeGroupId}_${m.id}`])
    );
    if (lockedMembers.length === 0) return;
    setSyncError(null);

    if (!db) {
      setClaims((prev) => {
        const next = { ...prev };
        lockedMembers.forEach((m) => {
          delete next[`${activeGroupId}_${m.id}`];
        });
        try {
          localStorage.setItem('okinawa_whale_claims_v1', JSON.stringify(next));
        } catch {
          // 忽略儲存限制
        }
        return next;
      });
      return;
    }

    setIsClaiming(true);
    try {
      await Promise.all(
        lockedMembers.map((m) =>
          deleteDoc(
            doc(
              db,
              'artifacts',
              appId,
              'public',
              'data',
              'member_claims',
              `${activeGroupId}_${m.id}`
            )
          )
        )
      );
    } catch (err) {
      console.error('全部強制解鎖失敗:', err);
      setSyncError('全部解鎖失敗，請確認網路連線後再試。');
    } finally {
      setIsClaiming(false);
    }
  }, [isCoachUnlocked, isClaiming, activeGroupId, claims, activeGroupMembers]);

  const handleSelectGroup = useCallback(
    (groupId: string) => {
      const targetGroup = TRIP_GROUPS.find((g) => g.id === groupId) || TRIP_GROUPS[0];
      const targetMembers = getGroupMembers(targetGroup);
      const targetDays = buildTripDays(targetGroup);
      const targetStatus = getTripStatus(
        todayStr,
        targetDays,
        `${targetGroup.label} ${targetGroup.dateRange}`
      );
      setActiveGroupId(targetGroup.id);
      setSelectedDayIdx(targetStatus.defaultDayIdx);
      setPreviewMemberId((prev) =>
        targetMembers.some((m) => m.id === prev) ? prev : targetMembers[0].id
      );
      setSyncError(null);
    },
    [todayStr]
  );

  const activeMember = useMemo(
    () => activeGroupMembers.find((m) => m.id === activeMemberId) || activeGroupMembers[0],
    [activeGroupMembers, activeMemberId]
  );

  // 公開顯示名稱對照（僅包含團員明確開啟「公開」的自訂名稱，否則回退預設編號）
  const publicDisplayNames = useMemo(() => {
    const map: Record<string, string> = {};
    activeGroupMembers.forEach((m) => {
      const rec = claims[`${activeGroupId}_${m.id}`];
      const pubName = rec?.isNamePublic ? rec.customName?.trim() : '';
      map[m.id] = pubName || m.name;
    });
    return map;
  }, [claims, activeGroupId, activeGroupMembers]);

  // 當前裝置顯示名稱對照（本人自訂名稱對自己永遠可見；其他團員則嚴格依 isNamePublic 決定）
  const memberDisplayNames = useMemo(() => {
    const map: Record<string, string> = { ...publicDisplayNames };
    if (myClaimedMemberId) {
      const claimKey = `${activeGroupId}_${myClaimedMemberId}`;
      const rec = claims[claimKey];
      const ownName = rec?.customName?.trim() || privateNames[claimKey]?.trim();
      if (ownName) {
        map[myClaimedMemberId] = ownName;
      }
    }
    return map;
  }, [publicDisplayNames, myClaimedMemberId, activeGroupId, claims, privateNames]);

  const activeMemberDisplayName = memberDisplayNames[activeMember.id] || activeMember.name;

  const currentDay = tripDays[selectedDayIdx] || tripDays[0];
  const checklistStorageKey = `${activeGroupId}_${activeMemberId}`;

  const groupLeaderboard = useMemo(() => {
    return Object.values(gameScores)
      .filter((s) => s.groupId === activeGroupId)
      .map((s) => ({
        ...s,
        name:
          memberDisplayNames[s.memberId] ||
          MEMBERS.find((m) => m.id === s.memberId)?.name ||
          s.name,
      }))
      .sort((a, b) => (b.score || 0) - (a.score || 0));
  }, [gameScores, activeGroupId, memberDisplayNames]);

  const handleSaveGameScore = useCallback(
    async (finalScore: number) => {
      if (!user || finalScore <= 0) return;
      const scoreKey = `${activeGroupId}_${activeMemberId}`;
      const prevBest = gameScores[scoreKey]?.score || 0;
      if (finalScore <= prevBest) return;

      const payload: GameScoreEntry = {
        groupId: activeGroupId,
        memberId: activeMemberId,
        name: publicDisplayNames[activeMemberId] || activeMember.name,
        emoji: activeMember.emoji,
        score: finalScore,
        updatedAt: Date.now(),
      };
      setGameScores((prev) => {
        const next = { ...prev, [scoreKey]: payload };
        if (!db) {
          try {
            localStorage.setItem('okinawa_whale_scores_v1', JSON.stringify(next));
          } catch {
            // 忽略儲存限制
          }
        }
        return next;
      });
      if (!db) return;
      try {
        const scoreRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'whale_game_scores',
          scoreKey
        );
        await setDoc(scoreRef, payload);
      } catch (err) {
        console.error('儲存小遊戲分數失敗:', err);
      }
    },
    [user, activeGroupId, activeMemberId, activeMember, publicDisplayNames, gameScores]
  );

  // 教練專屬：清除指定成員或目前團別全部追鯨小遊戲排行榜分數
  const handleClearGroupLeaderboard = useCallback(
    async (targetMemberId?: string): Promise<boolean> => {
      if (!user || (!isLockedCoach && !isCoachUnlocked)) return false;

      const keysToDelete = targetMemberId
        ? [`${activeGroupId}_${targetMemberId}`]
        : Object.entries(gameScores)
            .filter(([, entry]) => entry.groupId === activeGroupId)
            .map(([docKey]) => docKey);

      if (keysToDelete.length === 0) return true;

      setGameScores((prev) => {
        const next = { ...prev };
        keysToDelete.forEach((k) => {
          delete next[k];
        });
        if (!db) {
          try {
            localStorage.setItem('okinawa_whale_scores_v1', JSON.stringify(next));
          } catch {
            // 忽略儲存限制
          }
        }
        return next;
      });

      if (!db) return true;

      try {
        await Promise.all(
          keysToDelete.map((docKey) =>
            deleteDoc(
              doc(
                db,
                'artifacts',
                appId,
                'public',
                'data',
                'whale_game_scores',
                docKey
              )
            )
          )
        );
        return true;
      } catch (err) {
        console.error('清除小遊戲排行榜失敗:', err);
        return false;
      }
    },
    [user, isLockedCoach, isCoachUnlocked, activeGroupId, gameScores]
  );

  // 依目前團別解析各成員對應頭像：兩位帶隊教練共用、各團團員各自獨立
  const groupAvatars = useMemo(() => {
    const mapped: Record<string, string> = {};
    activeGroupMembers.forEach((m) => {
      const url = avatars[getAvatarKey(activeGroupId, m.id)];
      if (url) mapped[m.id] = url;
    });
    return mapped;
  }, [avatars, activeGroupId, activeGroupMembers]);

  const handleSaveAvatar = useCallback(
    async (memberId: string, dataUrl: string) => {
      if (!myClaimedMemberId) return;
      if (!isLockedCoach && memberId !== myClaimedMemberId) return;
      const avatarKey = getAvatarKey(activeGroupId, memberId);
      setAvatars((prev) => {
        const next = { ...prev, [avatarKey]: dataUrl };
        try {
          localStorage.setItem('okinawa_whale_avatars_v1', JSON.stringify(next));
        } catch {
          // 忽略儲存空間限制
        }
        return next;
      });
      if (!user || !db) return;
      try {
        const avatarRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_avatars',
          avatarKey
        );
        await setDoc(avatarRef, {
          memberId,
          groupId: isCoachMember(memberId) ? 'shared' : activeGroupId,
          dataUrl,
          updatedAt: Date.now(),
        });
      } catch (err) {
        console.error('同步火柴人頭像失敗:', err);
      }
    },
    [user, activeGroupId, myClaimedMemberId, isLockedCoach]
  );

  const handleRemoveAvatar = useCallback(
    async (memberId: string) => {
      if (!myClaimedMemberId) return;
      if (!isLockedCoach && memberId !== myClaimedMemberId) return;
      const avatarKey = getAvatarKey(activeGroupId, memberId);
      setAvatars((prev) => {
        const next = { ...prev };
        delete next[avatarKey];
        try {
          localStorage.setItem('okinawa_whale_avatars_v1', JSON.stringify(next));
        } catch {
          // 忽略儲存空間限制
        }
        return next;
      });
      if (!user || !db) return;
      try {
        const avatarRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_avatars',
          avatarKey
        );
        await deleteDoc(avatarRef);
      } catch (err) {
        console.error('移除火柴人頭像失敗:', err);
      }
    },
    [user, activeGroupId, myClaimedMemberId, isLockedCoach]
  );

  const openCurrencyConverter = useCallback(() => {
    setActiveTab('info');
    setOpenInfoSections((prev) => ({ ...prev, calc: true }));
    setTimeout(() => {
      if (calcRef.current) {
        calcRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 60);
  }, []);

  const jumpToDay = (idx: number) => {
    setSelectedDayIdx(idx);
    setActiveTab('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const memberChecklistState: MemberChecklistState = checkData[checklistStorageKey] || {
    checked: {},
    custom: [],
  };

  const allMemberItems = useMemo(
    () => [...DEFAULT_CHECKLIST, ...(memberChecklistState.custom || [])],
    [memberChecklistState.custom]
  );

  const completedCount = useMemo(
    () => allMemberItems.filter((it) => memberChecklistState.checked?.[it.id]).length,
    [allMemberItems, memberChecklistState.checked]
  );

  // 寫入雲端同步個人裝備清單（未設 Firebase 時自動存本機）
  const saveMemberChecklist = useCallback(
    async (nextState: MemberChecklistState) => {
      if (!user) return;
      if (!db) {
        try {
          const saved = JSON.parse(localStorage.getItem('okinawa_whale_checks_v1') || '{}');
          saved[checklistStorageKey] = nextState;
          localStorage.setItem('okinawa_whale_checks_v1', JSON.stringify(saved));
        } catch {
          // 忽略儲存限制
        }
        return;
      }
      try {
        const listRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_checklists',
          checklistStorageKey
        );
        await setDoc(listRef, nextState);
      } catch (err) {
        console.error('儲存裝備清單失敗:', err);
        setSyncError('清單同步失敗，請檢查網路連線。');
      }
    },
    [user, checklistStorageKey]
  );

  // 儲存租借裝備勾選與尺寸備註（團員本人填寫，或帶隊教練代填指定團員）
  const handleSaveRental = useCallback(
    async (
      selection: MemberRentalSelection,
      targetMemberId?: string
    ): Promise<boolean> => {
      if (!user) return false;
      const canProxy = Boolean(targetMemberId && (isLockedCoach || isCoachUnlocked));
      const resolvedId = canProxy ? targetMemberId : myClaimedMember?.id;
      if (!resolvedId) return false;

      const targetKey = `${activeGroupId}_${resolvedId}`;
      const cur = checkData[targetKey] || { checked: {}, custom: [] };
      const nextState: MemberChecklistState = {
        ...cur,
        rental: selection,
      };
      setCheckData((prev) => ({ ...prev, [targetKey]: nextState }));

      if (!db) {
        try {
          const saved = JSON.parse(localStorage.getItem('okinawa_whale_checks_v1') || '{}');
          saved[targetKey] = nextState;
          localStorage.setItem('okinawa_whale_checks_v1', JSON.stringify(saved));
        } catch {
          // 忽略儲存限制
        }
        return true;
      }

      try {
        const listRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_checklists',
          targetKey
        );
        await setDoc(listRef, nextState);
        return true;
      } catch (err) {
        console.error('儲存租借裝備失敗:', err);
        return false;
      }
    },
    [user, myClaimedMember, isLockedCoach, isCoachUnlocked, activeGroupId, checkData]
  );

  // 一鍵重置並刪除租借裝備登記（保留原本打包清單項目；教練可代清除指定團員）
  const handleResetRental = useCallback(
    async (targetMemberId?: string): Promise<boolean> => {
      if (!user) return false;
      const canProxy = Boolean(targetMemberId && (isLockedCoach || isCoachUnlocked));
      const resolvedId = canProxy ? targetMemberId : myClaimedMember?.id;
      if (!resolvedId) return false;

      const targetKey = `${activeGroupId}_${resolvedId}`;
      const cur = checkData[targetKey] || { checked: {}, custom: [] };
      const nextState: MemberChecklistState = {
        checked: cur.checked || {},
        custom: cur.custom || [],
      };
      setCheckData((prev) => ({ ...prev, [targetKey]: nextState }));

      if (!db) {
        try {
          const saved = JSON.parse(localStorage.getItem('okinawa_whale_checks_v1') || '{}');
          saved[targetKey] = nextState;
          localStorage.setItem('okinawa_whale_checks_v1', JSON.stringify(saved));
        } catch {
          // 忽略儲存限制
        }
        return true;
      }

      try {
        const listRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'member_checklists',
          targetKey
        );
        await setDoc(listRef, nextState);
        return true;
      } catch (err) {
        console.error('重置租借裝備失敗:', err);
        return false;
      }
    },
    [user, myClaimedMember, isLockedCoach, isCoachUnlocked, activeGroupId, checkData]
  );

  const allGroupRentals = useMemo(() => {
    const map: Record<string, MemberRentalSelection | undefined> = {};
    Object.entries(checkData).forEach(([k, val]) => {
      if (val?.rental) {
        map[k] = val.rental;
      }
    });
    return map;
  }, [checkData]);

  const coachMemberRealNames = useMemo(() => {
    if (!isLockedCoach && !isCoachUnlocked) return {};
    const map: Record<string, string | undefined> = {};
    Object.entries(claims).forEach(([k, rec]) => {
      if (rec?.customName?.trim()) {
        map[k] = rec.customName.trim();
      }
    });
    Object.entries(flights).forEach(([k, val]) => {
      if (val?.realName?.trim()) {
        map[k] = val.realName.trim();
      }
    });
    return map;
  }, [isLockedCoach, isCoachUnlocked, claims, flights]);

  const myRentalSelection = myClaimedMember
    ? checkData[`${activeGroupId}_${myClaimedMember.id}`]?.rental
    : undefined;

  const rentalSubmittedCount = useMemo(
    () =>
      activeGroupMembers.filter((m) => Boolean(checkData[`${activeGroupId}_${m.id}`]?.rental))
        .length,
    [checkData, activeGroupId, activeGroupMembers]
  );

  const toggleCheckItem = (itemId: string) => {
    if (!user) return;
    const cur = checkData[checklistStorageKey] || { checked: {}, custom: [] };
    const nextState: MemberChecklistState = {
      ...cur,
      checked: {
        ...(cur.checked || {}),
        [itemId]: !cur.checked?.[itemId],
      },
    };
    setCheckData((prev) => ({ ...prev, [checklistStorageKey]: nextState }));
    saveMemberChecklist(nextState);
  };

  const handleAddCustomItem = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    const newItem: ChecklistItem = {
      id: `custom-${Date.now()}`,
      cat: '自訂項目',
      text: trimmed,
      isCustom: true,
    };
    const cur = checkData[checklistStorageKey] || { checked: {}, custom: [] };
    const nextState: MemberChecklistState = {
      ...cur,
      custom: [...(cur.custom || []), newItem],
    };
    setCheckData((prev) => ({ ...prev, [checklistStorageKey]: nextState }));
    setNewItemText('');
    saveMemberChecklist(nextState);
  };

  const handleDeleteCustomItem = (itemId: string) => {
    if (!user) return;
    const cur = checkData[checklistStorageKey] || { checked: {}, custom: [] };
    const nextChecked = { ...(cur.checked || {}) };
    delete nextChecked[itemId];
    const nextState: MemberChecklistState = {
      ...cur,
      checked: nextChecked,
      custom: (cur.custom || []).filter((i) => i.id !== itemId),
    };
    setCheckData((prev) => ({ ...prev, [checklistStorageKey]: nextState }));
    saveMemberChecklist(nextState);
  };

  const navItems: {
    id: 'today' | 'itinerary' | 'map' | 'whales' | 'info' | 'checklist';
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'today', label: '今天', Icon: Home },
    { id: 'itinerary', label: '行程', Icon: CalendarDays },
    { id: 'map', label: '地圖', Icon: MapIcon },
    { id: 'whales', label: '鯨圖鑑', Icon: BookOpen },
    { id: 'info', label: '資料', Icon: Info },
    { id: 'checklist', label: '裝備', Icon: ListChecks },
  ];

  return (
    <div className="min-h-screen bg-[#faf7f2] text-[#0f293a] antialiased selection:bg-[#bae6fd] selection:text-[#0c4a6e]">
      {/* ==================== 頂部 Sticky Header (65px) ==================== */}
      <header className="sticky top-0 z-30 h-[65px] border-b border-[#e7e2d8] bg-[#faf7f2]/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-md items-center justify-between gap-2 px-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('today');
              setSelectedDayIdx(tripStatus.defaultDayIdx);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex min-w-0 items-center gap-2 text-left transition active:scale-95"
          >
            <span className="shrink-0 text-2xl leading-none">🐋</span>
            <span className="truncate text-[19px] font-extrabold tracking-tight text-[#0f293a]">
              沖繩大翅鯨之旅
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={openCurrencyConverter}
              aria-label="日圓匯率換算"
              className="grid h-11 w-11 place-items-center rounded-full border border-[#e7e2d8] bg-white text-[16px] font-extrabold text-[#0f293a] shadow-xs transition active:scale-95"
            >
              ¥
            </button>

            <button
              type="button"
              onClick={() => setShowGameModal(true)}
              aria-label="追鯨小遊戲"
              className="grid h-11 w-11 place-items-center rounded-full border border-[#e7e2d8] bg-white text-[#0369a1] shadow-xs transition active:scale-95"
            >
              <Gamepad2 className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => openMemberModal()}
              aria-label={
                isMemberLocked ? `目前身分：${activeMemberDisplayName}` : '認領成員身分'
              }
              title={
                isMemberLocked ? `${activeMemberDisplayName}（已鎖定）` : '點此認領身分'
              }
              className="relative grid h-11 w-11 place-items-center rounded-full border-2 border-white text-[20px] text-white shadow-sm transition active:scale-95"
              style={{ backgroundColor: activeMember.color }}
            >
              {groupAvatars[activeMember.id] ? (
                <img
                  src={groupAvatars[activeMember.id]}
                  alt={activeMemberDisplayName}
                  className="h-10 w-10 rounded-full object-cover"
                />
              ) : (
                <span>{activeMember.emoji}</span>
              )}
              {isMemberLocked ? (
                <span className="absolute -right-0.5 -bottom-0.5 grid h-4 w-4 place-items-center rounded-full border border-white bg-[#0369a1] text-white">
                  <Lock className="h-2.5 w-2.5" />
                </span>
              ) : (
                <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#f59e0b]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* ==================== 追鯨互動小遊戲 Modal ==================== */}
      {showGameModal && (
        <WhaleMiniGameModal
          onClose={() => setShowGameModal(false)}
          activeGroup={activeGroup}
          activeMember={activeMember}
          activeMemberDisplayName={activeMemberDisplayName}
          leaderboard={groupLeaderboard}
          onSaveScore={handleSaveGameScore}
          canClearLeaderboard={isLockedCoach || isCoachUnlocked}
          onClearLeaderboard={handleClearGroupLeaderboard}
        />
      )}

      {/* ==================== 火柴人頭部貼紙裁切 Modal ==================== */}
      {cropTargetMember && myClaimedMemberId && (
        <AvatarCropModal
          members={activeGroupMembers}
          initialMember={cropTargetMember}
          lockedMemberId={myClaimedMemberId}
          canEditAllMembers={isLockedCoach}
          activeGroupLabel={activeGroup.label}
          avatars={groupAvatars}
          displayNames={memberDisplayNames}
          onClose={() => setCropTargetMember(null)}
          onSaveAvatar={handleSaveAvatar}
          onRemoveAvatar={handleRemoveAvatar}
        />
      )}

      {/* ==================== 成員唯一認領與鎖定 Modal ==================== */}
      {showMemberModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-[2px] sm:items-center"
          onClick={closeMemberModal}
        >
          <div
            className="max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-3xl border border-[#e7e2d8] bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-[#0f293a]">
                  {isMemberLocked ? '已認領並鎖定身分' : '認領你的團隊身分'}
                </h2>
                <p className="text-[13px] text-[#6b7280]">
                  {activeGroup.label}（{activeGroup.dateRange}）· 認領後其他人無法重複選取
                </p>
              </div>
              <button
                type="button"
                onClick={closeMemberModal}
                className="grid h-9 w-9 place-items-center rounded-full bg-[#faf7f2] text-[#57534e]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {syncError && (
              <div className="mb-3 rounded-2xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2 text-[12.5px] font-bold text-[#b91c1c]">
                ⚠️ {syncError}
              </div>
            )}

            {isMemberLocked ? (
              <div className="mb-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2 text-[13.5px] font-bold text-[#0c4a6e]">
                    <Lock className="h-4 w-4 shrink-0 text-[#0369a1]" />
                    <span className="truncate">
                      本人已鎖定：{activeMemberDisplayName}
                      {activeMemberDisplayName !== activeMember.name && (
                        <span className="ml-1 text-[11.5px] font-semibold text-[#64748b]">
                          ({activeMember.name})
                        </span>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isClaiming}
                    onClick={handleReleaseClaim}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[12.5px] font-extrabold text-[#c2410c] shadow-xs transition active:scale-95 disabled:opacity-50"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    <span>{isClaiming ? '處理中...' : '解除認領'}</span>
                  </button>
                </div>

                {/* 已鎖定後的自訂名稱與公開／隱私設定 */}
                <div className="space-y-2.5 rounded-2xl border border-[#e7e2d8] bg-[#faf7f2] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-extrabold text-[#0f293a]">
                      ✏️ 自訂顯示名稱與公開設定
                    </span>
                    {nameSaveFeedback && (
                      <span className="flex items-center gap-1 rounded-full bg-[#dcfce7] px-2 py-0.5 text-[11px] font-extrabold text-[#15803d]">
                        <Check className="h-3 w-3" />
                        已更新
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder={`輸入自訂姓名或暱稱（留空顯示「${activeMember.name}」）`}
                    maxLength={12}
                    className="min-h-10 w-full rounded-xl border border-[#d6d3d1] bg-white px-3 text-[13.5px] font-bold text-[#0f293a] placeholder:font-normal placeholder:text-[#9ca3af] focus:border-[#0369a1] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setIsNamePublicDraft((v) => !v)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99] ${
                      isNamePublicDraft
                        ? 'border-[#7dd3fc] bg-[#f0f9ff]'
                        : 'border-[#e7e2d8] bg-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {isNamePublicDraft ? (
                        <Eye className="h-4 w-4 shrink-0 text-[#0369a1]" />
                      ) : (
                        <EyeOff className="h-4 w-4 shrink-0 text-[#64748b]" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-extrabold text-[#0f293a]">
                          {isNamePublicDraft
                            ? '公開顯示給其他團員'
                            : '不公開（僅自己與帶隊教練可見）'}
                        </div>
                        <p className="text-[11px] font-medium text-[#64748b]">
                          {isNamePublicDraft
                            ? '火柴人對話、排行榜與身分列表都會顯示此名稱'
                            : `其他團員看到的仍是「${activeMember.name}」，僅自己與教練後台可見`}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        isNamePublicDraft ? 'bg-[#0369a1]' : 'bg-[#cbd5e1]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          isNamePublicDraft ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isClaiming}
                      onClick={() =>
                        handleUpdateMyNameSettings(nameDraft, isNamePublicDraft)
                      }
                      className="flex min-h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-[#0369a1] text-[12.5px] font-extrabold text-white shadow-2xs transition active:scale-95 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isClaiming ? '儲存中...' : '儲存名稱設定'}</span>
                    </button>
                    {nameDraft.trim() && (
                      <button
                        type="button"
                        disabled={isClaiming}
                        onClick={() => handleUpdateMyNameSettings('', false)}
                        className="min-h-9 rounded-xl border border-[#e7e2d8] bg-white px-3 text-[12px] font-bold text-[#57534e] transition active:scale-95 disabled:opacity-50"
                      >
                        恢復預設
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : pendingClaimMemberId ? (
              (() => {
                const pendingMember =
                  activeGroupMembers.find((m) => m.id === pendingClaimMemberId) ||
                  activeGroupMembers[0];
                return (
                  <div className="mb-3.5 space-y-2.5 rounded-2xl border-2 border-[#0369a1] bg-[#f0f9ff] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[14px] font-extrabold text-[#0c4a6e]">
                        <span>{pendingMember.emoji}</span>
                        <span>準備鎖定：{pendingMember.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingClaimMemberId(null)}
                        className="rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-bold text-[#64748b] shadow-2xs"
                      >
                        重選編號
                      </button>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11.5px] font-bold text-[#0c4a6e]">
                        自訂姓名／暱稱（選填，留空則維持「{pendingMember.name}」）
                      </label>
                      <input
                        type="text"
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        placeholder={`例如：小美、阿翔（留空顯示 ${pendingMember.name}）`}
                        maxLength={12}
                        className="min-h-10 w-full rounded-xl border border-[#bae6fd] bg-white px-3 text-[13.5px] font-bold text-[#0f293a] placeholder:font-normal placeholder:text-[#9ca3af] focus:border-[#0369a1] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsNamePublicDraft((v) => !v)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99] ${
                        isNamePublicDraft
                          ? 'border-[#0369a1] bg-white'
                          : 'border-[#bae6fd] bg-white/80'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isNamePublicDraft ? (
                          <Eye className="h-4 w-4 shrink-0 text-[#0369a1]" />
                        ) : (
                          <EyeOff className="h-4 w-4 shrink-0 text-[#64748b]" />
                        )}
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-extrabold text-[#0f293a]">
                            {isNamePublicDraft
                              ? '公開顯示給其他團員'
                              : '不公開（僅自己與帶隊教練可見）'}
                          </div>
                          <p className="text-[11px] font-medium text-[#64748b]">
                            {isNamePublicDraft
                              ? '火柴人對話、排行榜與名單都會顯示此名稱'
                              : `其他團員看到的仍是「${pendingMember.name}」，僅自己與教練後台可見`}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          isNamePublicDraft ? 'bg-[#0369a1]' : 'bg-[#cbd5e1]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            isNamePublicDraft ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isClaiming}
                      onClick={() =>
                        handleClaimMember(pendingMember.id, {
                          customName: nameDraft,
                          isNamePublic: isNamePublicDraft,
                        })
                      }
                      className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0369a1] text-[14px] font-extrabold text-white shadow-sm transition active:scale-95 disabled:opacity-50"
                    >
                      <Lock className="h-4 w-4" />
                      <span>
                        {isClaiming ? '鎖定中...' : `確認鎖定「${pendingMember.name}」`}
                      </span>
                    </button>
                  </div>
                );
              })()
            ) : (
              <p className="mb-3 rounded-2xl border border-[#e7e2d8] bg-[#faf7f2] px-3 py-2 text-[12px] font-semibold text-[#57534e]">
                👇 先點選下方你的編號，鎖定前可自訂姓名並自由決定是否公開給大家看。
              </p>
            )}

            <div className="grid grid-cols-3 gap-2">
              {activeGroupMembers.map((m) => {
                const mKey = `${activeGroupId}_${m.id}`;
                const claimInfo = claims[mKey];
                const isMine = Boolean(user && claimInfo?.ownerUid === user.uid);
                const isClaimedByOther = Boolean(
                  claimInfo && (!user || claimInfo.ownerUid !== user.uid)
                );
                const isPending = !isMemberLocked && pendingClaimMemberId === m.id;
                const isDisabled =
                  !user || isClaiming || isClaimedByOther || (isMemberLocked && !isMine);

                const mData = checkData[mKey] || { checked: {}, custom: [] };
                const total = DEFAULT_CHECKLIST.length + (mData.custom?.length || 0);
                const done = [...DEFAULT_CHECKLIST, ...(mData.custom || [])].filter(
                  (it) => mData.checked?.[it.id]
                ).length;
                const displayName = memberDisplayNames[m.id] || m.name;
                const isCustomized = displayName !== m.name;

                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      if (isMine) {
                        closeMemberModal();
                        return;
                      }
                      setSyncError(null);
                      setPendingClaimMemberId(m.id);
                    }}
                    className={`relative flex flex-col items-center rounded-2xl border-2 px-2 py-3 transition ${
                      isMine || isPending
                        ? 'border-[#0369a1] bg-[#f0f9ff]'
                        : isClaimedByOther
                        ? 'border-[#e5e7eb] bg-[#f3f4f6] opacity-55'
                        : 'border-[#e7e2d8] bg-[#faf7f2]/60 hover:bg-[#faf7f2]'
                    } ${
                      isDisabled ? 'cursor-not-allowed' : 'active:scale-95'
                    }`}
                  >
                    {m.hasCrown && (
                      <span className="absolute top-1.5 right-1.5 text-[12px]">👑</span>
                    )}
                    {groupAvatars[m.id] ? (
                      <img
                        src={groupAvatars[m.id]}
                        alt={displayName}
                        className="h-11 w-10 object-contain drop-shadow-sm"
                      />
                    ) : (
                      <span
                        className="grid h-10 w-10 place-items-center rounded-full text-[19px] text-white shadow-sm"
                        style={{ backgroundColor: m.color }}
                      >
                        {m.emoji}
                      </span>
                    )}
                    <span className="mt-1.5 max-w-full truncate text-[13.5px] font-bold text-[#0f293a]">
                      {displayName}
                    </span>
                    {isCustomized && (
                      <span className="text-[10px] font-semibold text-[#64748b]">
                        {m.name}
                      </span>
                    )}
                    <span
                      className={`mt-0.5 text-[10.5px] font-bold ${
                        isMine || isPending
                          ? 'text-[#0369a1]'
                          : isClaimedByOther
                          ? 'text-[#6b7280]'
                          : 'text-[#0f766e]'
                      }`}
                    >
                      {isMine
                        ? '🔒 本人'
                        : isPending
                        ? '✨ 已選取'
                        : isClaimedByOther
                        ? '🔒 已認領'
                        : `可認領 · ${done}/${total}`}
                    </span>
                  </button>
                );
              })}
            </div>

            {isMemberLocked && myClaimedMember ? (
              <button
                type="button"
                onClick={() => {
                  closeMemberModal();
                  setCropTargetMember(myClaimedMember);
                }}
                className="mt-3.5 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] text-[13px] font-extrabold text-[#0369a1] transition active:scale-95"
              >
                <Camera className="h-4 w-4" />
                <span>
                  {isLockedCoach
                    ? '設定 / 裁切火柴人照片頭像（教練可協助全團）'
                    : '設定 / 裁切我的火柴人照片頭像'}
                </span>
              </button>
            ) : (
              <div className="mt-3.5 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#d6d3d1] bg-[#faf7f2] px-3 text-[12px] font-bold text-[#78716c]">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>認領並鎖定身分後，即可設定自己的火柴人照片頭像</span>
              </div>
            )}

            {/* 帶隊教練密碼強制解鎖區塊 */}
            <div className="mt-3 rounded-2xl border border-[#e7e2d8] bg-[#faf7f2] p-3">
              {!showCoachPanel ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowCoachPanel(true);
                    setCoachPinError(null);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 text-[12.5px] font-bold text-[#57534e] transition active:scale-95"
                >
                  <Unlock className="h-3.5 w-3.5 text-[#c2410c]" />
                  <span>帶隊教練管理：強制解鎖團員名額</span>
                </button>
              ) : !isCoachUnlocked ? (
                <form onSubmit={handleVerifyCoachPin} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-extrabold text-[#0f293a]">
                      🔐 輸入教練密碼以解鎖名額
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCoachPanel(false);
                        setCoachPinInput('');
                        setCoachPinError(null);
                      }}
                      className="text-[11.5px] font-bold text-[#6b7280]"
                    >
                      取消
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={coachPinInput}
                      onChange={(e) => {
                        setCoachPinInput(e.target.value);
                        if (coachPinError) setCoachPinError(null);
                      }}
                      placeholder="請輸入教練密碼"
                      className="min-h-10 flex-1 rounded-xl border border-[#d6d3d1] bg-white px-3 text-[14px] font-bold text-[#0f293a] focus:border-[#0369a1] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-10 rounded-xl bg-[#0c4a6e] px-4 text-[13px] font-extrabold text-white transition active:scale-95"
                    >
                      驗證
                    </button>
                  </div>
                  {coachPinError && (
                    <p className="text-[12px] font-bold text-[#b91c1c]">{coachPinError}</p>
                  )}
                </form>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-extrabold text-[#c2410c]">
                      🔓 教練強制解鎖模式（{activeGroup.label}）
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCoachUnlocked(false);
                        setShowCoachPanel(false);
                      }}
                      className="text-[11.5px] font-bold text-[#6b7280]"
                    >
                      結束
                    </button>
                  </div>

                  {(() => {
                    const lockedList = activeGroupMembers.filter((m) =>
                      Boolean(claims[`${activeGroupId}_${m.id}`])
                    );
                    if (lockedList.length === 0) {
                      return (
                        <p className="rounded-xl bg-white px-3 py-2 text-center text-[12px] font-semibold text-[#6b7280]">
                          目前沒有已鎖定的名額
                        </p>
                      );
                    }
                    return (
                      <>
                        <div className="space-y-1.5">
                          {lockedList.map((m) => {
                            const rec = claims[`${activeGroupId}_${m.id}`];
                            const customName = rec?.customName?.trim();
                            const coachName = customName || m.name;
                            return (
                              <div
                                key={m.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-[#e7e2d8] bg-white px-3 py-2"
                              >
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] font-bold text-[#0f293a]">
                                  <span>{m.emoji}</span>
                                  <span className="truncate">
                                    {coachName}
                                    {customName && customName !== m.name ? ` (${m.name})` : ''}
                                  </span>
                                  {customName && (
                                    <span
                                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                                        rec?.isNamePublic
                                          ? 'bg-[#e0f2fe] text-[#0369a1]'
                                          : 'bg-[#f3f4f6] text-[#6b7280]'
                                      }`}
                                    >
                                      {rec?.isNamePublic ? '公開' : '未公開'}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={isClaiming}
                                  onClick={() => handleForceReleaseClaim(m.id)}
                                  className="flex shrink-0 items-center gap-1 rounded-full bg-[#fff7ed] px-3 py-1 text-[12px] font-extrabold text-[#c2410c] transition active:scale-95 disabled:opacity-50"
                                >
                                  <Unlock className="h-3 w-3" />
                                  <span>強制解鎖</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        {lockedList.length >= 2 && (
                          <button
                            type="button"
                            disabled={isClaiming}
                            onClick={handleForceReleaseAllClaims}
                            className="flex min-h-9 w-full items-center justify-center gap-1 rounded-xl border border-[#fed7aa] bg-[#fff7ed] text-[12px] font-extrabold text-[#c2410c] transition active:scale-95 disabled:opacity-50"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            <span>一鍵解鎖本團全部（{lockedList.length} 人）</span>
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            {user && (
              <div className="mt-3 rounded-xl bg-[#faf7f2] px-3 py-2 text-[11px] break-all text-[#6b7280]">
                連線代碼：{user.uid}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 主內容區 (max-w-md) ==================== */}
      <main className="mx-auto w-full max-w-md px-4 pt-3.5 pb-28">
        {/* 第 1 天入境提醒卡片 */}
        {isTripDay1Today && !dismissDay1Banner && (
          <div
            role="status"
            className="mb-3.5 flex items-start gap-3 rounded-2xl border border-[#93c5fd] bg-[#eff6ff] px-4 py-3 text-[#1e3a8a] shadow-xs"
          >
            <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#dbeafe] text-[#1d4ed8]">
              <Info className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-extrabold text-[#1d4ed8]">
                Day 1 出發入境提醒
              </p>
              <p className="mt-0.5 text-[14px] font-bold leading-snug text-[#1e3a8a]">
                記得檢查 Visit Japan Web QR Code 並領取行李
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('info');
                  setOpenInfoSections((prev) => ({ ...prev, vjw: true }));
                }}
                className="mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-extrabold text-[#1d4ed8] underline underline-offset-2"
              >
                <span>查看 Visit Japan Web 與入境資訊</span>
              </button>
            </div>
            <button
              type="button"
              aria-label="關閉提醒"
              onClick={() => setDismissDay1Banner(true)}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[#3b82f6] transition hover:bg-[#dbeafe] active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ---------- TAB 1: 今天 ---------- */}
        {activeTab === 'today' && (
          <div className="space-y-4">
            {/* 兩團切換器 */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#e7e2d8] bg-white p-1.5 shadow-xs">
              {TRIP_GROUPS.map((g) => {
                const isActive = g.id === activeGroupId;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleSelectGroup(g.id)}
                    className={`min-h-10 rounded-xl px-2 py-1.5 text-[13.5px] font-extrabold transition ${
                      isActive
                        ? 'bg-[#0369a1] text-white shadow-sm'
                        : 'text-[#57534e] hover:bg-[#faf7f2]'
                    }`}
                  >
                    {g.label} · {g.dateRange}
                  </button>
                );
              })}
            </div>

            <CrewPlayground
              members={activeGroupMembers}
              activeMemberId={activeMemberId}
              isMemberLocked={isMemberLocked}
              avatars={groupAvatars}
              displayNames={memberDisplayNames}
              onRequireLock={() => openMemberModal()}
              onOpenAvatarCrop={() => {
                if (myClaimedMember) {
                  setCropTargetMember(myClaimedMember);
                } else {
                  openMemberModal();
                }
              }}
              onSelectMember={(id) => {
                if (!isMemberLocked) {
                  setPreviewMemberId(id);
                }
              }}
            />

            <div className="rounded-3xl bg-[#0c4a6e] px-5 py-4 text-white shadow-sm">
              {tripStatus.phase === 'before' && tripStatus.daysLeft !== null ? (
                <div className="space-y-2.5">
                  <p className="text-[13.5px] font-bold text-[#bae6fd]">
                    距離【{activeGroup.label} {activeGroup.dateRange}】沖繩大翅鯨出發還有
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-end gap-2">
                      <FlipCountdownDigits value={tripStatus.daysLeft} />
                      <span className="pb-1 text-[16px] font-extrabold text-[#e0f2fe]">
                        天
                      </span>
                    </div>
                    <span className="text-[13.5px] font-bold text-white/95">
                      裝備與人品準備好了嗎 🐋
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-[17px] font-bold leading-snug">
                  {tripStatus.banner}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="前一天"
                disabled={selectedDayIdx === 0}
                onClick={() => setSelectedDayIdx((i) => Math.max(0, i - 1))}
                className="grid h-12 w-12 place-items-center rounded-full border border-[#e7e2d8] bg-white text-[#0f293a] shadow-xs transition active:scale-95 disabled:opacity-30"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>

              <div className="text-center">
                <div className="text-[16px] font-bold text-[#0f293a]">
                  Day {currentDay.day} · {currentDay.shortDate}
                </div>
                {selectedDayIdx !== tripStatus.defaultDayIdx && (
                  <button
                    type="button"
                    onClick={() => setSelectedDayIdx(tripStatus.defaultDayIdx)}
                    className="mt-0.5 text-[12px] font-bold text-[#0369a1] underline underline-offset-2"
                  >
                    {tripStatus.phase === 'during' ? '回到今天' : '回到出發日'}
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-label="後一天"
                disabled={selectedDayIdx === tripDays.length - 1}
                onClick={() =>
                  setSelectedDayIdx((i) => Math.min(tripDays.length - 1, i + 1))
                }
                className="grid h-12 w-12 place-items-center rounded-full border border-[#e7e2d8] bg-white text-[#0f293a] shadow-xs transition active:scale-95 disabled:opacity-30"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </div>

            <div
              className="overflow-hidden rounded-3xl text-white shadow-lg"
              style={{ backgroundColor: currentDay.theme }}
            >
              <div className="bg-gradient-to-br from-white/15 via-transparent to-black/25 p-5">
                <div className="flex items-baseline justify-between gap-3 text-[14px] font-semibold opacity-95">
                  <span>{currentDay.badge}</span>
                  <span>{currentDay.dateLabel}</span>
                </div>
                <h1 className="mt-2 text-[24px] font-extrabold leading-tight">
                  {currentDay.title}
                </h1>
                <p className="mt-1.5 text-[15px] font-medium opacity-90">
                  {currentDay.route}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-[#e7e2d8] bg-white px-3.5 py-3">
                <span className="shrink-0 text-[#ea580c]">
                  <Sunset className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[#6b7280]">日落</div>
                  <div className="truncate text-[15px] font-bold text-[#0f293a]">
                    {currentDay.sunset}
                  </div>
                </div>
              </div>

              <div className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-[#e7e2d8] bg-white px-3.5 py-3">
                <span className="shrink-0 text-[#0369a1]">
                  <Building2 className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[#6b7280]">住宿</div>
                  <div className="truncate text-[15px] font-bold text-[#0f293a]">
                    {currentDay.hotelShort}
                  </div>
                </div>
              </div>

              <OkinawaWeatherMarineCard
                dayWeatherHint={currentDay.weather}
                className="col-span-2"
              />
            </div>

            <section className="rounded-3xl border border-[#e7e2d8] bg-white p-4 shadow-[0_2px_10px_rgba(12,74,110,0.05)]">
              <div className="mb-3.5 flex items-baseline justify-between">
                <h2 className="text-[18px] font-extrabold text-[#0f293a]">
                  預計行程安排
                </h2>
                <span className="text-[11.5px] font-semibold text-[#6b7280]">
                  依現場海況調整
                </span>
              </div>
              <ol className="relative">
                {currentDay.timeline.map((item, idx) => {
                  const isLast = idx === currentDay.timeline.length - 1;
                  return (
                    <li key={idx} className="relative flex gap-3 pb-4 last:pb-0">
                      <div className="flex w-[58px] shrink-0 flex-col items-center">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[12.5px] font-bold text-white"
                          style={{ backgroundColor: currentDay.theme }}
                        >
                          {item.time}
                        </span>
                        {!isLast && (
                          <span className="mt-1.5 w-[2px] flex-1 bg-[#e7e2d8]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className="text-[15.5px] font-medium leading-snug text-[#0f293a]">
                          {item.text}
                        </p>
                        {item.tag && (
                          <span
                            className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[12px] font-bold ${
                              item.tag === '06:10 集合' || item.tag === '出海追鯨'
                                ? 'bg-[#e0f2fe] text-[#0369a1]'
                                : item.tag === '買明日早／午餐'
                                ? 'bg-[#fff7ed] text-[#c2410c]'
                                : 'bg-[#faf7f2] text-[#57534e]'
                            }`}
                          >
                            {item.tag}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className="rounded-3xl border border-[#f5e1b9] bg-[#fffaf0] p-4 shadow-[0_2px_10px_rgba(12,74,110,0.04)]">
              <h2 className="mb-2.5 text-[18px] font-extrabold text-[#9a3412]">
                💡 追鯨與行前小提醒
              </h2>
              <ul className="space-y-2">
                {currentDay.tips.map((tip, idx) => (
                  <li
                    key={idx}
                    className="flex gap-2 text-[15px] font-medium leading-snug text-[#451a03]"
                  >
                    <span className="font-bold text-[#d97706]">•</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {/* ---------- TAB 2: 行程總覽 ---------- */}
        {activeTab === 'itinerary' && (
          <div className="space-y-4">
            <div className="px-1">
              <h1 className="text-[22px] font-extrabold text-[#0f293a]">
                沖繩大翅鯨 4 日行程總覽
              </h1>
              <p className="mt-0.5 text-[14px] text-[#6b7280]">
                {activeGroup.label}（{activeGroup.fullRange}）· 2 教練 + {activeGroup.memberCount} 團員
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#e7e2d8] bg-white p-1.5 shadow-xs">
              {TRIP_GROUPS.map((g) => {
                const isActive = g.id === activeGroupId;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleSelectGroup(g.id)}
                    className={`min-h-10 rounded-xl px-2 py-1.5 text-[13.5px] font-extrabold transition ${
                      isActive
                        ? 'bg-[#0369a1] text-white shadow-sm'
                        : 'text-[#57534e] hover:bg-[#faf7f2]'
                    }`}
                  >
                    {g.label} · {g.dateRange}
                  </button>
                );
              })}
            </div>

            {tripDays.map((day, idx) => {
              const showGroupHeader =
                idx === 0 || tripDays[idx - 1].regionGroup !== day.regionGroup;

              return (
                <div key={day.day} className="space-y-2.5">
                  {showGroupHeader && (
                    <div className="flex items-center gap-2 pt-1 pl-1">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#0369a1]" />
                      <span className="text-[13px] font-extrabold tracking-wide text-[#0369a1]">
                        {day.regionGroup}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => jumpToDay(idx)}
                    className="w-full rounded-3xl border border-[#e7e2d8] bg-white p-4 text-left shadow-[0_2px_10px_rgba(12,74,110,0.04)] transition active:scale-[0.98]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-full px-3 py-0.5 text-[12px] font-bold text-white"
                        style={{ backgroundColor: day.theme }}
                      >
                        Day {day.day} · {day.shortDate}
                      </span>
                      <ChevronRight className="h-5 w-5 text-[#9ca3af]" />
                    </div>

                    <h3 className="mt-2.5 text-[18px] font-extrabold text-[#0f293a]">
                      {day.title}
                    </h3>
                    <p className="mt-1 text-[14px] text-[#57534e]">{day.route}</p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {day.highlights.map((h) => (
                        <span
                          key={h}
                          className="rounded-full bg-[#f0f9ff] px-2.5 py-1 text-[12px] font-semibold text-[#0c4a6e]"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* ---------- TAB 3: 沖繩互動地圖 ---------- */}
        {activeTab === 'map' && <OkinawaMapTab />}

        {/* ---------- TAB 4: 大翅鯨圖鑑 ---------- */}
        {activeTab === 'whales' && <WhaleGuideTab />}

        {/* ---------- TAB 5: 美食、超市與沖繩實用資料 ---------- */}
        {activeTab === 'info' && (
          <div className="space-y-3">
            {/* 全部展開 / 收合快捷列 */}
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-[12.5px] font-bold text-[#57534e]">
                點選各區塊標題可展開／收合
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAllInfoSections(true)}
                  className="rounded-full border border-[#e7e2d8] bg-white px-3 py-1 text-[12px] font-bold text-[#0369a1] shadow-2xs transition active:scale-95"
                >
                  全部展開
                </button>
                <button
                  type="button"
                  onClick={() => setAllInfoSections(false)}
                  className="rounded-full border border-[#e7e2d8] bg-white px-3 py-1 text-[12px] font-bold text-[#57534e] shadow-2xs transition active:scale-95"
                >
                  全部收合
                </button>
              </div>
            </div>

            <JpyCalculator
              calcRef={calcRef}
              isOpen={openInfoSections.calc}
              onToggle={() => toggleInfoSection('calc')}
            />

            {/* 航班與抵達入住回報（鎖定身分填寫，僅兩位教練可見總表） */}
            <FlightInfoCard
              activeGroup={activeGroup}
              activeGroupId={activeGroupId}
              members={activeGroupMembers}
              myClaimedMember={myClaimedMember}
              myCustomName={
                myClaimedMember
                  ? claims[`${activeGroupId}_${myClaimedMember.id}`]?.customName?.trim() ||
                    privateNames[`${activeGroupId}_${myClaimedMember.id}`]?.trim() ||
                    ''
                  : ''
              }
              isLockedCoach={isLockedCoach}
              flights={flights}
              coachMemberNames={coachMemberRealNames}
              isOpen={openInfoSections.flight}
              onToggle={() => toggleInfoSection('flight')}
              onSaveFlight={handleSaveFlight}
              onResetFlight={handleResetFlight}
              onOpenClaimModal={() => openMemberModal()}
            />

            {/* 團隊編成與 LINE 聯繫方式 */}
            <CollapsibleInfoSection
              title="團隊聯繫方式（LINE 為主）"
              subtitle={`${activeGroup.label}（${activeGroup.dateRange}）· 共 ${activeGroupMembers.length} 位成員`}
              subtitleClass="text-[#15803d]"
              icon={<MessageCircle className="h-5 w-5" />}
              iconBgClass="bg-[#dcfce7] text-[#06C755]"
              borderClass="border-[#bbf7d0]"
              shadowClass="shadow-[0_2px_10px_rgba(6,199,85,0.08)]"
              isOpen={openInfoSections.line}
              onToggle={() => toggleInfoSection('line')}
            >
              <div className="space-y-2.5 rounded-2xl bg-[#f0fdf4] p-3.5 text-[14px] text-[#0f293a]">
                <div className="flex items-start gap-2">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#15803d]" />
                  <span>
                    <strong>團隊編成：</strong>2 位帶隊教練（潘潘、家輝）＋ {activeGroup.memberCount} 位團員（團員 1～{activeGroup.memberCount}）
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <span className="rounded-full bg-white px-3 py-1 text-[13px] font-bold text-[#0369a1] shadow-2xs">
                    🐋 潘潘（LINE：潘ᶜʸ）
                  </span>
                  <span className="rounded-full bg-white px-3 py-1 text-[13px] font-bold text-[#0c4a6e] shadow-2xs">
                    🧭 家輝（LINE：輝）
                  </span>
                </div>
                <p className="leading-relaxed text-[#14532d]">
                  <strong>重要通知管道：</strong>
                  每日集合時間、出海碼頭接駁、海況異動與任何緊急聯繫，皆以{' '}
                  <strong>LINE 團隊專屬群組</strong> 為主。
                </p>
                <p className="text-[13px] leading-relaxed text-[#166534]">
                  💡 出發前請確認日本 eSIM / 漫遊已開通且可正常收發 LINE，並請開啟群組通知避免漏接出海集合訊息。
                </p>
              </div>
            </CollapsibleInfoSection>

            {/* 當地船家出海規範與須知 */}
            <CollapsibleInfoSection
              title="當地船家出海規範與須知"
              subtitle="登船 09:00–14:30 · 嚴禁自潛下潛 · 自備午膳飲水"
              subtitleClass="text-[#0369a1]"
              icon={<Waves className="h-5 w-5" />}
              iconBgClass="bg-[#e0f2fe] text-[#0369a1]"
              borderClass="border-[#bae6fd]"
              shadowClass="shadow-[0_2px_10px_rgba(3,105,161,0.08)]"
              isOpen={openInfoSections.boatRules}
              onToggle={() => toggleInfoSection('boatRules')}
            >
              <div className="space-y-3 text-[13.5px] leading-relaxed text-[#0f293a]">
                <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[#f0f9ff] p-3.5">
                  <p>
                    <strong className="text-[#0369a1]">⏰ 登船與返港時間：</strong>
                    登船出海約 <strong>09:00 – 14:30</strong>，預計約 <strong>15:00</strong> 返回港口（視當天氣候與海況調整）。
                  </p>
                  <p>
                    <strong className="text-[#0369a1]">🍱 午餐與飲水：</strong>
                    請務必<strong>自備午餐與飲水</strong>；船上<strong>無固定用餐時間</strong>，肚子餓時於航程空檔自行食用。
                  </p>
                  <p>
                    <strong className="text-[#0369a1]">🚿 船上淋浴與暈船藥：</strong>
                    船上備有<strong>淋浴設備</strong>，活動結束後可先沖洗；容易暈船者請務必於<strong>出海前一天先買好暈船藥</strong>。
                  </p>
                </div>

                <div className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3.5 text-[#78350f]">
                  <p className="mb-2 text-[14px] font-extrabold text-[#92400e]">
                    🐋 Whale Swim Okinawa 必守規範
                  </p>
                  <ul className="space-y-1.5 text-[13.5px]">
                    <li>
                      • <strong>嚴禁下潛（No Skin Dive）與追游：</strong>全程僅能於水面隨團隊一起停留觀察。
                    </li>
                    <li>
                      • <strong>船上尋鯨 → 船尾統一待命：</strong>先於船上搜尋觀察鯨魚，有機會下水時全隊至船尾集合、一起入水。
                    </li>
                    <li>
                      • <strong>慢了沒跟上請留船：</strong>錯過入水時機<strong>禁止單獨游出去</strong>，請留船等下一次機會。
                    </li>
                    <li>
                      • <strong>禁止跳水：</strong>嚴禁跳水或撲通入水，需輕緩安靜滑入水中溫和靠近。
                    </li>
                    <li>
                      • <strong>看不到鯨魚立即回船、先別脫蛙鞋：</strong>回船等待下一次機會期間請保持穿著蛙鞋，以便快速反覆再次下水。
                    </li>
                    <li>
                      • <strong>尊重野生自然：</strong>大翅鯨為野生海洋動物，<strong>不保證 100% 能下水觀察</strong>，請理解並同意行程安排。
                    </li>
                  </ul>
                </div>
              </div>
            </CollapsibleInfoSection>

            {/* 裝備租借費用（一鍵勾選試算＋教練統整表） */}
            <CollapsibleInfoSection
              title="裝備租借試算＆登記"
              subtitle="勾選項目自動試算日幣現金 · 僅限一般蛙鞋"
              subtitleClass="text-[#b45309]"
              icon={<Coins className="h-5 w-5" />}
              iconBgClass="bg-[#fef3c7] text-[#b45309]"
              borderClass="border-[#fde68a]"
              shadowClass="shadow-[0_2px_10px_rgba(217,119,6,0.08)]"
              badge={
                isLockedCoach || isCoachUnlocked ? (
                  <span className="rounded-full bg-[#fef3c7] px-2.5 py-1 text-[11px] font-extrabold text-[#92400e]">
                    👑 {rentalSubmittedCount}/{activeGroupMembers.length} 已填
                  </span>
                ) : myRentalSelection ? (
                  <span className="rounded-full bg-[#dcfce7] px-2.5 py-1 text-[11px] font-extrabold text-[#15803d]">
                    ✓ 已登記
                  </span>
                ) : undefined
              }
              isOpen={openInfoSections.rental}
              onToggle={() => toggleInfoSection('rental')}
            >
              <RentalGearCard
                activeGroupId={activeGroupId}
                activeGroupLabel={activeGroup.label}
                activeGroupDateRange={activeGroup.dateRange}
                members={activeGroupMembers}
                myClaimedMember={myClaimedMember}
                isCoachView={isLockedCoach || isCoachUnlocked}
                savedMine={myRentalSelection}
                allGroupRentals={allGroupRentals}
                memberRealNames={coachMemberRealNames}
                fxJpyPerTwd={FALLBACK_JPY_PER_TWD}
                onSaveRental={handleSaveRental}
                onResetRental={handleResetRental}
                onOpenClaimModal={() => openMemberModal()}
              />
            </CollapsibleInfoSection>

            {/* 住宿介紹：Almont Hotel Naha Kenchomae */}
            <CollapsibleInfoSection
              title="住宿：Almont Hotel 那霸縣廳前"
              subtitle="Almont Hotel Naha Kenchomae"
              icon={<Building2 className="h-5 w-5" />}
              iconBgClass="bg-[#e0f2fe] text-[#0369a1]"
              isOpen={openInfoSections.hotel}
              onToggle={() => toggleInfoSection('hotel')}
            >
              <div className="space-y-2 rounded-2xl bg-[#faf7f2] p-3.5 text-[14px] text-[#0f293a]">
                <p>
                  <strong className="text-[#0369a1]">交通極便利：</strong>
                  單軌電車「縣廳前站」步行 3 分鐘、國際通入口 2 分鐘、對面就是 RYUBO 百貨。
                </p>
                <p>
                  <strong className="text-[#0369a1]">追鯨必泡大浴場：</strong>
                  飯店 12F 附設男女分開準天然光明石大浴場，出海吹海風回來泡湯超解疲勞！
                </p>
                <p>
                  <strong className="text-[#0369a1]">地址：</strong>
                  沖繩縣那霸市久茂地 1-3-5
                </p>
              </div>

              <a
                href="https://www.google.com/maps/search/?api=1&query=Almont+Hotel+Naha+Kenchomae"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-[#0369a1] text-[14px] font-bold text-white transition active:scale-95"
              >
                <Navigation className="h-4 w-4" />
                <span>在 Google Maps 查看飯店位置</span>
              </a>
            </CollapsibleInfoSection>

            {/* 沖繩那霸美食推薦 */}
            <CollapsibleInfoSection
              title="沖繩那霸美食推薦"
              subtitle={`那霸市區與飯店周邊精選 · ${OKINAWA_RESTAURANTS.length} 間`}
              icon={<Utensils className="h-5 w-5" />}
              iconBgClass="bg-[#fff7ed] text-[#c2410c]"
              isOpen={openInfoSections.food}
              onToggle={() => toggleInfoSection('food')}
            >
              <div className="space-y-2.5">
                {OKINAWA_RESTAURANTS.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-[#f0ece3] bg-[#faf7f2]/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="rounded-full bg-[#fff7ed] px-2.5 py-0.5 text-[11.5px] font-bold text-[#c2410c]">
                        {r.tag} · {r.walk}
                      </span>
                      <span className="text-[12.5px] font-extrabold text-[#0f293a]">
                        {r.price}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-[16px] font-extrabold text-[#0f293a]">
                      {r.zh}
                    </h4>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-[#57534e]">
                      {r.desc}
                    </p>
                    <a
                      href={
                        r.mapUrl ??
                        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          r.query
                        )}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold text-[#0369a1]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Google Maps 導航</span>
                    </a>
                  </div>
                ))}
              </div>
            </CollapsibleInfoSection>

            {/* 飯店周邊超市、藥妝與市場 */}
            <CollapsibleInfoSection
              title="沖繩超市・藥妝・採買推薦"
              subtitle={`那霸縣廳前＆國際通周邊 · ${OKINAWA_MARKETS.length} 處`}
              icon={<ShoppingBag className="h-5 w-5" />}
              iconBgClass="bg-[#ccfbf1] text-[#0f766e]"
              isOpen={openInfoSections.market}
              onToggle={() => toggleInfoSection('market')}
            >
              <div className="space-y-2.5">
                {OKINAWA_MARKETS.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-[#f0ece3] bg-[#faf7f2]/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="rounded-full bg-[#ccfbf1] px-2.5 py-0.5 text-[11.5px] font-bold text-[#0f766e]">
                        {m.tag} · {m.walk}
                      </span>
                      <span className="text-[12px] font-semibold text-[#57534e]">
                        {m.hours}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-[16px] font-extrabold text-[#0f293a]">
                      {m.zh}
                    </h4>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-[#57534e]">
                      {m.desc}
                    </p>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        m.query
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold text-[#0f766e]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Google Maps 導航</span>
                    </a>
                  </div>
                ))}
              </div>
            </CollapsibleInfoSection>

            {/* Visit Japan Web 與沖繩入境/追鯨須知 */}
            <CollapsibleInfoSection
              title="Visit Japan Web & 沖繩須知"
              subtitle="飯店地址郵遞區號一鍵複製・入境電壓提醒"
              subtitleClass="text-[#1d4ed8]"
              icon={<ShieldAlert className="h-5 w-5" />}
              iconBgClass="bg-[#eff6ff] text-[#1d4ed8]"
              isOpen={openInfoSections.vjw}
              onToggle={() => toggleInfoSection('vjw')}
            >
              <a
                href="https://services.digital.go.jp/zh-cmn-hant/visit-japan-web/"
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 flex min-h-12 items-center justify-between rounded-2xl bg-[#1d4ed8] px-4 text-[14.5px] font-bold text-white shadow-xs transition active:scale-95"
              >
                <span>前往 Visit Japan Web 填寫入境申報</span>
                <ExternalLink className="h-4 w-4 shrink-0" />
              </a>

              <VisitJapanWebCopyBox />

              <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[#fffaf0] p-3.5 text-[13.5px] font-medium text-[#451a03]">
                <div className="flex items-start gap-2">
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#d97706]" />
                  <span>
                    <strong>電壓 100V・A 型兩腳扁平：</strong>
                    與台灣雙孔插頭相同，一般手機/相機充電器<strong>免轉接頭</strong>（三孔筆電才需 3 轉 2）。
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#d97706]" />
                  <span>
                    <strong>時差與簽證：</strong>比台灣快 1 小時（UTC+9）；台灣護照觀光免簽停留 90 天。
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Waves className="mt-0.5 h-4 w-4 shrink-0 text-[#0369a1]" />
                  <span>
                    <strong>3 月追鯨保暖與淋浴：</strong>
                    水溫約 21–22°C、船上風大，請備妥防寒衣、毛巾衣、厚防風外套／雨衣與前一天先買好的暈船藥；活動結束後船上有淋浴可沖洗。
                  </span>
                </div>
              </div>
            </CollapsibleInfoSection>
          </div>
        )}

        {/* ---------- TAB 5: 個人化裝備與打包清單 ---------- */}
        {activeTab === 'checklist' && (
          <div className="space-y-4">
            <section className="rounded-3xl border border-[#e7e2d8] bg-white p-4 shadow-[0_2px_10px_rgba(12,74,110,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-[19px] font-extrabold text-[#0f293a]">
                  {activeMember.emoji} {activeMemberDisplayName} 的清單
                </h1>
                <span className="shrink-0 rounded-full bg-[#e0f2fe] px-3 py-1 text-[13px] font-extrabold text-[#0369a1]">
                  {completedCount} / {allMemberItems.length}
                </span>
              </div>

              {isMemberLocked ? (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#0c4a6e]">
                    <Lock className="h-4 w-4 shrink-0 text-[#0369a1]" />
                    <span>已認領鎖定（其他人無法重複選取）</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openMemberModal()}
                    className="shrink-0 rounded-full bg-white px-3 py-1 text-[12px] font-extrabold text-[#0369a1] shadow-2xs transition active:scale-95"
                  >
                    管理 / 更名
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-1.5">
                  <p className="text-[12px] font-semibold text-[#c2410c]">
                    👇 尚未認領身分，點選你的編號即可自訂名稱並完成唯一鎖定：
                  </p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {activeGroupMembers.map((m) => {
                      const claimInfo = claims[`${activeGroupId}_${m.id}`];
                      const isClaimedByOther = Boolean(
                        claimInfo && (!user || claimInfo.ownerUid !== user.uid)
                      );
                      const displayName = memberDisplayNames[m.id] || m.name;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={isClaimedByOther || isClaiming || !user}
                          onClick={() => openMemberModal(m.id)}
                          className={`flex min-h-10 shrink-0 items-center justify-center gap-1 rounded-full border px-3 text-[13px] font-bold transition ${
                            isClaimedByOther
                              ? 'cursor-not-allowed border-[#e5e7eb] bg-[#f3f4f6] text-[#9ca3af]'
                              : m.id === activeMemberId
                              ? 'border-transparent text-white shadow-xs'
                              : 'border-[#e7e2d8] bg-[#faf7f2] text-[#57534e]'
                          }`}
                          style={
                            !isClaimedByOther && m.id === activeMemberId
                              ? { backgroundColor: m.color }
                              : undefined
                          }
                        >
                          <span>{isClaimedByOther ? '🔒' : m.emoji}</span>
                          <span>
                            {displayName}
                            {isClaimedByOther ? ' (已認領)' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-3.5 h-3 w-full overflow-hidden rounded-full bg-[#f0ece3]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${
                      allMemberItems.length
                        ? Math.round((completedCount / allMemberItems.length) * 100)
                        : 0
                    }%`,
                    backgroundColor: activeMember.color,
                  }}
                />
              </div>
            </section>

            <form onSubmit={handleAddCustomItem} className="flex gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder={`幫「${activeMemberDisplayName}」新增裝備或行李...`}
                className="min-h-12 flex-1 rounded-2xl border border-[#e7e2d8] bg-white px-4 text-[15px] text-[#0f293a] placeholder:text-[#9ca3af] focus:border-[#0369a1] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="新增項目"
                className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#0369a1] text-white shadow-xs transition active:scale-95"
              >
                <Plus className="h-6 w-6" />
              </button>
            </form>

            {CHECKLIST_CATEGORIES.map((category) => {
              const items = allMemberItems.filter((it) => it.cat === category);
              if (items.length === 0) return null;

              return (
                <section
                  key={category}
                  className="rounded-3xl border border-[#e7e2d8] bg-white p-4 shadow-[0_2px_10px_rgba(12,74,110,0.04)]"
                >
                  <h2 className="mb-2.5 text-[16px] font-extrabold text-[#0369a1]">
                    {category}
                  </h2>
                  <ul className="divide-y divide-[#f4f0e8]">
                    {items.map((item) => {
                      const checked = Boolean(memberChecklistState.checked?.[item.id]);
                      return (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 py-2.5 first:pt-0.5 last:pb-0.5"
                        >
                          <button
                            type="button"
                            onClick={() => toggleCheckItem(item.id)}
                            className="flex min-h-9 flex-1 items-center gap-3 text-left"
                          >
                            <span
                              className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2 transition ${
                                checked
                                  ? 'border-transparent text-white'
                                  : 'border-[#d6cfc2] bg-white'
                              }`}
                              style={
                                checked
                                  ? { backgroundColor: activeMember.color }
                                  : undefined
                              }
                            >
                              {checked && <Check className="h-4 w-4 stroke-[3]" />}
                            </span>
                            <span
                              className={`text-[15px] leading-snug transition ${
                                checked
                                  ? 'text-[#9ca3af] line-through'
                                  : 'font-medium text-[#0f293a]'
                              }`}
                            >
                              {item.text}
                            </span>
                          </button>

                          {item.isCustom && (
                            <button
                              type="button"
                              aria-label="刪除項目"
                              onClick={() => handleDeleteCustomItem(item.id)}
                              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#9ca3af] hover:bg-[#fef2f2] hover:text-[#dc2626]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* ==================== 底部 6 分頁導覽列 (68px) ==================== */}
      <nav className="fixed inset-x-0 bottom-0 z-30 h-[68px] border-t border-[#e7e2d8] bg-white/95 backdrop-blur">
        <div className="mx-auto grid h-full max-w-md grid-cols-6">
          {navItems.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(id);
                  if (id === 'today') {
                    setSelectedDayIdx(tripStatus.defaultDayIdx);
                  }
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 py-1 transition ${
                  isActive ? 'text-[#0369a1]' : 'text-[#78716c]'
                }`}
              >
                <span
                  className={`grid h-9 w-11 place-items-center rounded-full transition-colors ${
                    isActive ? 'bg-[#e0f2fe]' : 'bg-transparent'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`}
                  />
                </span>
                <span className="whitespace-nowrap text-[10.5px] font-bold leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
