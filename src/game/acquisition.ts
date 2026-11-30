import {
  BUSINESS_UNIT_NAMES,
  COMPANY_TYPES,
  MAX_BUSINESSES,
  evaluateSynergy,
  getComboKey,
} from './data/companyTypes';
import { getBusinessDirectorMember } from './directors';
import {
  AcquisitionCandidate,
  AcquisitionMemberTemplate,
  BusinessUnit,
  CompanyTypeId,
  EconomyPhase,
  GameState,
  Member,
  ReleasedProduct,
} from './types';

export type RngFn = () => number;

export const ACQUISITION_UNLOCK_YEAR = 3; // 3年目（25ヶ月目）以降に買収市場が開放
export const ACQUISITION_REFRESH_INTERVAL_MONTHS = 3; // 3ヶ月ごとに買収候補を更新

export interface AcquisitionEconomyMeta {
  mult: number;
  shortLabel: string;
  note: string;
  tone: 'bargain' | 'normal' | 'premium';
}

export const ACQUISITION_ECONOMY_META: Record<EconomyPhase, AcquisitionEconomyMeta> = {
  recession: {
    mult: 0.72,
    shortLabel: '不況の買い時 (-28%)',
    note: '不況期のため割安な買い時（通常相場より約28%OFF）',
    tone: 'bargain',
  },
  normal: {
    mult: 1.0,
    shortLabel: '通常相場',
    note: '通常期の標準相場（景気変動による割増・割引なし）',
    tone: 'normal',
  },
  boom: {
    mult: 1.28,
    shortLabel: '好況で割高 (+28%)',
    note: '好況期のため買収競争が激化し割高（通常相場より約28%上乗せ）',
    tone: 'premium',
  },
};

export function getAcquisitionEconomyMeta(phase: EconomyPhase): AcquisitionEconomyMeta {
  return ACQUISITION_ECONOMY_META[phase] ?? ACQUISITION_ECONOMY_META.normal;
}

export function getAcquisitionPrice(
  candidate: Pick<AcquisitionCandidate, 'basePrice'>,
  phase: EconomyPhase,
): number {
  const { mult } = getAcquisitionEconomyMeta(phase);
  return Math.max(1200, Math.round((candidate.basePrice * mult) / 50) * 50);
}

export interface IntegrationStatus {
  active: boolean;
  monthsLeft: number;
  totalMonths: number;
  hasDirector: boolean;
  revenueMult: number;
  monthlyStep: number;
  repPenaltyOnMonthEnd: number;
  label: string;
  detail: string;
}

export function getIntegrationStatus(biz: BusinessUnit): IntegrationStatus {
  const monthsLeft = Math.max(0, Math.round(biz.integrationMonthsLeft ?? 0));
  const totalMonths = Math.max(monthsLeft, Math.round(biz.integrationTotalMonths ?? monthsLeft));
  const hasDirector = Boolean(getBusinessDirectorMember(biz));

  if (monthsLeft <= 0) {
    return {
      active: false,
      monthsLeft: 0,
      totalMonths,
      hasDirector,
      revenueMult: 1.0,
      monthlyStep: 0,
      repPenaltyOnMonthEnd: 0,
      label: '統合完了',
      detail: '買収後の組織統合は完了し安定稼働しています。',
    };
  }

  if (hasDirector) {
    return {
      active: true,
      monthsLeft,
      totalMonths,
      hasDirector: true,
      revenueMult: 0.9,
      monthlyStep: 2,
      repPenaltyOnMonthEnd: 0,
      label: `統合調整中（残り${monthsLeft}ヶ月 · 部長主導で2倍速）`,
      detail: '事業部長が現場の文化摩擦を抑えています（売上影響-10%のみ・評判低下なし・毎月2ヶ月分安定化）。',
    };
  }

  return {
    active: true,
    monthsLeft,
    totalMonths,
    hasDirector: false,
    revenueMult: 0.78,
    monthlyStep: 1,
    repPenaltyOnMonthEnd: -0.1,
    label: `統合調整中（残り${monthsLeft}ヶ月 · 不安定）`,
    detail: '買収直後の文化摩擦で売上(-22%)・評判が不安定です。事業部長を任命すると安定化が2倍速になります。',
  };
}

interface AcquisitionTemplate {
  key: string;
  type: CompanyTypeId;
  targetName: string;
  originLabel: string;
  baseCustomers: number;
  baseReputation: number;
  retentionRate: number;
  basePrice: number; // 万円（ゲーム内最高額帯：2,200万〜4,800万円）
  integrationMonths: number;
  initialProductName: string;
  initialAxisAId: string;
  initialAxisBId: string;
  members: AcquisitionMemberTemplate[];
}

const ACQUISITION_TEMPLATES: Record<CompanyTypeId, AcquisitionTemplate[]> = {
  saas: [
    {
      key: 'saas_cloudops',
      type: 'saas',
      targetName: 'クラウドOPS事業部（買収）',
      originLabel: '独立系B2Bスタートアップ',
      baseCustomers: 260,
      baseReputation: 3.9,
      retentionRate: 84,
      basePrice: 3200,
      integrationMonths: 4,
      initialProductName: 'OPSデスクPro',
      initialAxisAId: 'accounting',
      initialAxisBId: 'team_collab',
      members: [
        {
          name: '佐伯 健一',
          role: 'maker',
          skill: 54,
          speed: 50,
          salary: 38,
          personality: 'steady',
          bio: '買収元SaaSのリード開発者。堅実なアーキテクチャ設計と保守運用に強い。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#1e293b',
            hairStyle: 1,
            shirt: '#2563eb',
            accent: '#38bdf8',
            glasses: true,
            hat: false,
          },
        },
        {
          name: '黒田 彩乃',
          role: 'seller',
          skill: 50,
          speed: 52,
          salary: 36,
          personality: 'efficient',
          bio: '買収元SaaSのカスタマーサクセス責任者。法人顧客の継続率維持が得意。',
          appearance: {
            skin: '#f6d0b1',
            hair: '#3b281c',
            hairStyle: 3,
            shirt: '#1d4ed8',
            accent: '#f59e0b',
            glasses: false,
            hat: false,
          },
        },
        {
          name: '望月 陸',
          role: 'presenter',
          skill: 46,
          speed: 48,
          salary: 33,
          personality: 'moodmaker',
          bio: '製品UIと導入オンボーディングを支えるプロダクトデザイナー。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#334155',
            hairStyle: 2,
            shirt: '#3b82f6',
            accent: '#a7f3d0',
            glasses: false,
            hat: false,
          },
        },
      ],
    },
    {
      key: 'saas_rival_div',
      type: 'saas',
      targetName: 'ネクスト業務支援クラウド部門',
      originLabel: '中堅IT企業のノンコア売却部門',
      baseCustomers: 360,
      baseReputation: 4.1,
      retentionRate: 86,
      basePrice: 4400,
      integrationMonths: 5,
      initialProductName: 'スマート勤怠クラウド',
      initialAxisAId: 'hr_shift',
      initialAxisBId: 'team_collab',
      members: [
        {
          name: '藤原 誠司',
          role: 'maker',
          skill: 58,
          speed: 52,
          salary: 42,
          personality: 'perfectionist',
          bio: '中堅IT企業から移籍した技術責任者。品質と安定稼働へのこだわりが強い。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#0f172a',
            hairStyle: 0,
            shirt: '#1e40af',
            accent: '#93c5fd',
            glasses: true,
            hat: false,
          },
        },
        {
          name: '神谷 美咲',
          role: 'seller',
          skill: 54,
          speed: 55,
          salary: 39,
          personality: 'competitive',
          bio: '法人営業のエース。既存顧客との信頼関係が厚く即戦力の部長候補。',
          appearance: {
            skin: '#f6d0b1',
            hair: '#451a03',
            hairStyle: 4,
            shirt: '#2563eb',
            accent: '#fbbf24',
            glasses: false,
            hat: false,
          },
        },
      ],
    },
  ],
  food: [
    {
      key: 'food_craft_bistro',
      type: 'food',
      targetName: 'クラフト惣菜キッチン事業',
      originLabel: '地域密着の独立系フードブランド',
      baseCustomers: 680,
      baseReputation: 4.0,
      retentionRate: 64,
      basePrice: 2600,
      integrationMonths: 4,
      initialProductName: '自家製スパイスプレート',
      initialAxisAId: 'curry',
      initialAxisBId: 'takeout',
      members: [
        {
          name: '大島 剛',
          role: 'maker',
          skill: 54,
          speed: 49,
          salary: 35,
          personality: 'steady',
          bio: 'セントラルキッチン立ち上げ経験を持つ実力派シェフ。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#451a03',
            hairStyle: 1,
            shirt: '#ea580c',
            accent: '#fde68a',
            glasses: false,
            hat: true,
          },
        },
        {
          name: '川村 優衣',
          role: 'seller',
          skill: 49,
          speed: 53,
          salary: 32,
          personality: 'moodmaker',
          bio: 'リピーターの顔をすべて覚える接客リーダー。店舗の士気を高める。',
          appearance: {
            skin: '#f6d0b1',
            hair: '#5c2d16',
            hairStyle: 3,
            shirt: '#f97316',
            accent: '#ffffff',
            glasses: false,
            hat: false,
          },
        },
      ],
    },
    {
      key: 'food_cafe_chain',
      type: 'food',
      targetName: '都市型カフェ＆スイーツ部門',
      originLabel: '大手外食のスピンアウト部門',
      baseCustomers: 920,
      baseReputation: 4.2,
      retentionRate: 68,
      basePrice: 3800,
      integrationMonths: 5,
      initialProductName: '焙煎ラテ＆焼き菓子セット',
      initialAxisAId: 'cafe',
      initialAxisBId: 'sns_photo',
      members: [
        {
          name: '長谷川 涼',
          role: 'maker',
          skill: 56,
          speed: 54,
          salary: 38,
          personality: 'perfectionist',
          bio: '看板メニュー開発を担ってきたパティシエ兼商品企画リーダー。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#292524',
            hairStyle: 2,
            shirt: '#c2410c',
            accent: '#fed7aa',
            glasses: true,
            hat: false,
          },
        },
        {
          name: '石井 奈々',
          role: 'presenter',
          skill: 52,
          speed: 56,
          salary: 36,
          personality: 'spark',
          bio: '店舗空間とSNS映え演出を得意とするブランドディレクター。',
          appearance: {
            skin: '#f6d0b1',
            hair: '#7c2d12',
            hairStyle: 4,
            shirt: '#ea580c',
            accent: '#fef08a',
            glasses: false,
            hat: false,
          },
        },
        {
          name: '田辺 悟',
          role: 'seller',
          skill: 50,
          speed: 48,
          salary: 34,
          personality: 'efficient',
          bio: '原価管理と複数拠点のオペレーション統括を担う店長経験者。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#1c1917',
            hairStyle: 0,
            shirt: '#9a3412',
            accent: '#fdba74',
            glasses: false,
            hat: false,
          },
        },
      ],
    },
  ],
  ec: [
    {
      key: 'ec_lifestyle_d2c',
      type: 'ec',
      targetName: '暮らし雑貨D2Cストア',
      originLabel: '独立系D2Cブランド',
      baseCustomers: 560,
      baseReputation: 3.9,
      retentionRate: 62,
      basePrice: 2900,
      integrationMonths: 4,
      initialProductName: 'ミニマル卓上オーガナイザー',
      initialAxisAId: 'interior',
      initialAxisBId: 'd2c_story',
      members: [
        {
          name: '吉岡 拓真',
          role: 'maker',
          skill: 53,
          speed: 50,
          salary: 36,
          personality: 'steady',
          bio: '国内外の工場ネットワークを持つ商品企画・生産管理のプロ。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#064e3b',
            hairStyle: 1,
            shirt: '#059669',
            accent: '#a7f3d0',
            glasses: true,
            hat: false,
          },
        },
        {
          name: '西村 玲奈',
          role: 'presenter',
          skill: 51,
          speed: 54,
          salary: 34,
          personality: 'spark',
          bio: '世界観あるECページと商品撮影でファンを増やすクリエイター。',
          appearance: {
            skin: '#f6d0b1',
            hair: '#3f2e21',
            hairStyle: 3,
            shirt: '#10b981',
            accent: '#fef3c7',
            glasses: false,
            hat: false,
          },
        },
      ],
    },
    {
      key: 'ec_gadget_direct',
      type: 'ec',
      targetName: 'スマートガジェット直販部門',
      originLabel: '競合メーカーの直販売却部門',
      baseCustomers: 820,
      baseReputation: 4.1,
      retentionRate: 66,
      basePrice: 4100,
      integrationMonths: 5,
      initialProductName: 'コンパクト急速充電ハブ',
      initialAxisAId: 'gadget',
      initialAxisBId: 'crowdfund',
      members: [
        {
          name: '松田 浩二',
          role: 'maker',
          skill: 57,
          speed: 52,
          salary: 40,
          personality: 'efficient',
          bio: 'ハードウェア量産と在庫最適化に精通したベテランMD。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#1e293b',
            hairStyle: 0,
            shirt: '#047857',
            accent: '#6ee7b7',
            glasses: true,
            hat: false,
          },
        },
        {
          name: '白石 栞',
          role: 'seller',
          skill: 53,
          speed: 55,
          salary: 37,
          personality: 'competitive',
          bio: '定期購入とCRM施策でLTVを引き上げてきたEC運営責任者。',
          appearance: {
            skin: '#f6d0b1',
            hair: '#27272a',
            hairStyle: 4,
            shirt: '#059669',
            accent: '#fcd34d',
            glasses: false,
            hat: false,
          },
        },
        {
          name: '中川 蓮',
          role: 'presenter',
          skill: 48,
          speed: 51,
          salary: 33,
          personality: 'moodmaker',
          bio: 'クラファン動画と商品LP制作が得意なマルチクリエイター。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#422006',
            hairStyle: 2,
            shirt: '#10b981',
            accent: '#e0f2fe',
            glasses: false,
            hat: false,
          },
        },
      ],
    },
  ],
  media: [
    {
      key: 'media_niche_pub',
      type: 'media',
      targetName: '専門テック編集部（買収）',
      originLabel: '独立系Webメディア',
      baseCustomers: 1600,
      baseReputation: 4.0,
      retentionRate: 62,
      basePrice: 2800,
      integrationMonths: 4,
      initialProductName: '週刊スタートアップ深掘り便',
      initialAxisAId: 'tech_news',
      initialAxisBId: 'deep_article',
      members: [
        {
          name: '森本 慶太',
          role: 'maker',
          skill: 54,
          speed: 53,
          salary: 36,
          personality: 'steady',
          bio: '一次取材と特集企画に定評のある元Webメディア編集長。',
          appearance: {
            skin: '#f5cfa0',
            hair: '#3b0764',
            hairStyle: 1,
            shirt: '#9333ea',
            accent: '#e9d5ff',
            glasses: true,
            hat: false,
          },
        },
        {
          name: '野口 華',
          role: 'seller',
          skill: 50,
          speed: 52,
          salary: 34,
          personality: 'efficient',
          bio: 'タイアップ広告と読者コミュニティ運営を担当してきた営業マネージャー。',
          appearance: {
            skin: '#f6d0b1',
            hair: '#4c1d95',
            hairStyle: 3,
            shirt: '#7e22ce',
            accent: '#fde047',
            glasses: false,
            hat: false,
          },
        },
      ],
    },
  ],
};

function estimateTemplateMonthlyRevenue(tpl: AcquisitionTemplate, customers: number): number {
  const cfg = COMPANY_TYPES[tpl.type];
  const a = cfg.axisA.find((x) => x.id === tpl.initialAxisAId) ?? cfg.axisA[0];
  const b = cfg.axisB.find((x) => x.id === tpl.initialAxisBId) ?? cfg.axisB[0];
  const avgPrice = (a?.basePrice ?? 0.25) * (b?.basePrice ?? 1.0);
  const retFactor = tpl.retentionRate / 100;
  const repMult = 0.72 + (tpl.baseReputation / 5) * 0.56;

  let rev = 0;
  if (tpl.type === 'saas') {
    rev = customers * avgPrice * retFactor * 1.15;
  } else if (tpl.type === 'food') {
    rev = customers * avgPrice * (0.45 + retFactor * 0.75) * repMult;
  } else if (tpl.type === 'media') {
    rev = customers * avgPrice * (0.5 + retFactor * 0.65) * repMult;
  } else {
    rev = customers * avgPrice * (0.35 + retFactor * 0.7) * repMult;
  }
  return Math.max(85, Math.round(rev));
}

export function getUnownedTypesForAcquisition(state: Pick<GameState, 'businesses'>): CompanyTypeId[] {
  const owned = new Set(state.businesses.map((b) => b.type));
  return (['saas', 'food', 'ec', 'media'] as CompanyTypeId[]).filter((t) => !owned.has(t));
}

export function canAcquireAnyBusiness(state: Pick<GameState, 'month' | 'businesses'>): {
  ok: boolean;
  reason?: string;
} {
  const year = Math.floor(Math.max(0, state.month - 1) / 12) + 1;
  if (year < ACQUISITION_UNLOCK_YEAR) {
    return {
      ok: false,
      reason: `買収市場は${ACQUISITION_UNLOCK_YEAR}年目から開放されます（現在${year}年目）`,
    };
  }
  if (state.businesses.length >= MAX_BUSINESSES) {
    return {
      ok: false,
      reason: `事業枠（最大${MAX_BUSINESSES}事業）が満杯のため新規買収はできません`,
    };
  }
  if (getUnownedTypesForAcquisition(state).length === 0) {
    return {
      ok: false,
      reason: '全業種をすでに運営中のため買収可能な未保有業種がありません',
    };
  }
  return { ok: true };
}

export function canAcquireCandidate(
  state: Pick<GameState, 'month' | 'businesses'>,
  candidate: Pick<AcquisitionCandidate, 'type'>,
): { ok: boolean; reason?: string } {
  const baseCheck = canAcquireAnyBusiness(state);
  if (!baseCheck.ok) return baseCheck;
  if (state.businesses.some((b) => b.type === candidate.type)) {
    return {
      ok: false,
      reason: `「${BUSINESS_UNIT_NAMES[candidate.type]}」はすでに保有しているため買収できません`,
    };
  }
  return { ok: true };
}

/**
 * Generates 1..3 acquisition candidates from unowned business types (Year 3+, open business slots).
 */
export function generateAcquisitionMarket(
  state: Pick<GameState, 'month' | 'businesses'>,
  rng: RngFn = Math.random,
): AcquisitionCandidate[] {
  const check = canAcquireAnyBusiness(state);
  if (!check.ok) return [];

  const unowned = getUnownedTypesForAcquisition(state);
  if (unowned.length === 0) return [];

  // Shuffle unowned types deterministically via rng
  const shuffled = [...unowned];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // Present 1..3 candidates depending on how many unowned types remain
  const desiredCount =
    shuffled.length >= 3
      ? rng() < 0.65
        ? 3
        : 2
      : shuffled.length;

  const year = Math.floor(Math.max(0, state.month - 1) / 12) + 1;
  // Gentle late-game scale bump so Year 6+ offers slightly larger targets
  const scaleFactor = year >= 7 ? 1.25 : year >= 5 ? 1.12 : 1.0;

  const pickedTypes = shuffled.slice(0, desiredCount);
  return pickedTypes.map((type, idx) => {
    const pool = ACQUISITION_TEMPLATES[type];
    const tpl = pool[Math.floor(rng() * pool.length)] ?? pool[0];
    const variance = 0.92 + rng() * 0.18; // 0.92..1.10
    const customers = Math.max(80, Math.round((tpl.baseCustomers * scaleFactor * variance) / 10) * 10);
    const repJitter = Math.round(((rng() - 0.5) * 0.4) * 10) / 10;
    const reputation = Math.max(3.3, Math.min(4.5, Math.round((tpl.baseReputation + repJitter) * 10) / 10));
    const estimatedMonthlyRevenue = estimateTemplateMonthlyRevenue(tpl, customers);
    const rawBasePrice = tpl.basePrice * scaleFactor * (0.94 + rng() * 0.14);
    const basePrice = Math.max(1800, Math.round(rawBasePrice / 50) * 50);

    return {
      id: `ma_${tpl.key}_m${state.month}_${idx + 1}`,
      targetName: tpl.targetName,
      originLabel: tpl.originLabel,
      type,
      customers,
      reputation,
      retentionRate: tpl.retentionRate,
      estimatedMonthlyRevenue,
      basePrice,
      integrationMonths: tpl.integrationMonths,
      initialProductName: tpl.initialProductName,
      initialAxisAId: tpl.initialAxisAId,
      initialAxisBId: tpl.initialAxisBId,
      members: tpl.members,
      createdMonth: state.month,
      expiresMonth: state.month + ACQUISITION_REFRESH_INTERVAL_MONTHS,
    };
  });
}

export function sanitizeAcquisitionMarket(
  raw: unknown,
  state: Pick<GameState, 'month' | 'businesses'>,
): AcquisitionCandidate[] {
  if (!Array.isArray(raw)) return [];
  const owned = new Set(state.businesses.map((b) => b.type));
  return raw.filter((item): item is AcquisitionCandidate => {
    if (!item || typeof item !== 'object') return false;
    const c = item as Partial<AcquisitionCandidate>;
    if (
      typeof c.id !== 'string' ||
      typeof c.targetName !== 'string' ||
      !c.type ||
      !COMPANY_TYPES[c.type] ||
      owned.has(c.type) ||
      typeof c.basePrice !== 'number' ||
      typeof c.customers !== 'number' ||
      !Array.isArray(c.members) ||
      c.members.length === 0
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Converts an approved AcquisitionCandidate into a fully operational BusinessUnit
 * with customers, skilled employees, initial flagship product, and PMI integration state.
 */
export function buildAcquiredBusinessUnit(
  candidate: AcquisitionCandidate,
  state: Pick<GameState, 'month' | 'businesses' | 'companyName' | 'overseasUnlocked'>,
): BusinessUnit {
  const cfg = COMPANY_TYPES[candidate.type];
  const initialAxisA = cfg.axisA.filter((a) => a.unlockTier === 0);
  const idx = state.businesses.length + 1;
  const bizId = `biz_${idx}_${candidate.type}_ma_${state.month}`;

  const axisAItem = cfg.axisA.find((a) => a.id === candidate.initialAxisAId) ?? initialAxisA[0];
  const axisBItem = cfg.axisB.find((b) => b.id === candidate.initialAxisBId) ?? cfg.axisB[0];
  const synergy = evaluateSynergy(candidate.type, axisAItem.id, axisBItem.id);
  const comboKey = getComboKey(axisAItem.id, axisBItem.id);

  const acquiredMembers: Member[] = candidate.members.map((tpl, mIdx) => ({
    id: `ma_mem_${state.month}_${candidate.type}_${mIdx + 1}`,
    name: tpl.name,
    role: tpl.role,
    skill: tpl.skill,
    speed: tpl.speed,
    level: 2,
    exp: 35,
    fatigue: 12,
    loyalty: 74, // Slightly guarded right after M&A integration
    monthsWithoutRest: 0,
    monthsWithoutRaise: 0,
    salary: tpl.salary,
    hiringFee: 0,
    personality: tpl.personality,
    bio: tpl.bio,
    appearance: tpl.appearance,
    restingMonths: 0,
    isFounder: false,
    hiringTier: 'veteran',
    onboardingMonthsLeft: 0,
    onboardingTotalMonths: 0,
  }));

  const flagshipProduct: ReleasedProduct = {
    id: `ma_prod_${state.month}_${candidate.type}`,
    name: candidate.initialProductName,
    axisAId: axisAItem.id,
    axisBId: axisBItem.id,
    axisALabel: axisAItem.label,
    axisBLabel: axisBItem.label,
    synergy,
    quality: 68,
    appeal: 66,
    rating: candidate.reputation,
    newCustomers: candidate.customers,
    initialRevenue: 0,
    totalRevenue: candidate.estimatedMonthlyRevenue * 3,
    releaseMonth: Math.max(1, state.month - 2),
    wasTrend: false,
    wasBuzz: false,
    wasControversy: false,
    reviews: [
      {
        author: '既存ユーザー',
        stars: Math.round(candidate.reputation),
        text: '買収後もサービス継続に期待しています。今後のアップデートが楽しみ！',
      },
    ],
    freshness: 92,
    lastRefreshedMonth: Math.max(1, state.month - 1),
  };

  return {
    id: bizId,
    type: candidate.type,
    name: candidate.targetName,
    isPrimary: false,
    openedMonth: state.month,
    customers: candidate.customers,
    reputation: candidate.reputation,
    retentionRate: candidate.retentionRate,
    officeLevel: 2, // Acquired unit starts with room for its transferred team + hires
    overseasUnlocked: state.overseasUnlocked,
    members: acquiredMembers,
    activeProjects: [],
    products: [flagshipProduct],
    discoveredCombos: {
      [comboKey]: {
        key: comboKey,
        axisAId: axisAItem.id,
        axisBId: axisBItem.id,
        synergy,
        bestQuality: flagshipProduct.quality,
        timesUsed: 1,
        lastUsedMonth: state.month,
      },
    },
    adPlanId: 'none',
    currentTrendAxisA: initialAxisA[0]?.id ?? axisAItem.id,
    nextTrendAxisA: initialAxisA[2]?.id ?? initialAxisA[1]?.id ?? axisAItem.id,
    trendMonthsLeft: 2,
    competitors: [],
    marketShare: 11,
    industryNews: `【M&A成立】${state.companyName}が「${candidate.targetName}」を買収！統合調整（${candidate.integrationMonths}ヶ月）へ移行`,
    pendingCompetitorEffect: null,
    accountsReceivable: 0,
    lastMonthRevenue: candidate.estimatedMonthlyRevenue,
    lastMonthProfit: Math.round(candidate.estimatedMonthlyRevenue * 0.22),
    lastMonthCashFlow: Math.round(candidate.estimatedMonthlyRevenue * 0.2),
    director: null,
    directorPolicy: 'balanced',
    monthlyBudgetCap: 200,
    delegationPaused: false,
    lastDirectorReport: null,
    acquiredViaMa: true,
    integrationMonthsLeft: candidate.integrationMonths,
    integrationTotalMonths: candidate.integrationMonths,
  };
}
