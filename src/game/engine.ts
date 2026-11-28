import {
  AD_PLANS,
  ANNUAL_UNLOCKS,
  COMPANY_TYPES,
  DEV_PHASE_DURATION_SEC,
  FAME_UNLOCKS,
  FAST_DEV_PHASE_DURATION_SEC,
  IPO_REVIEW_MONTH,
  MA_UNLOCK_YEAR,
  OFFICE_LEVELS,
  STAGE_YEAR_GATES,
  evaluateSynergy,
  generateAutoProductName,
  getComboKey,
  getSynergyMultiplier,
} from './data/companyTypes';
import { CANDIDATE_POOL, PERSONALITY_META, getCandidateUnlockYear } from './data/candidates';
import {
  createInitialCompetitors,
  getInitialNewsHeadline,
  normalizeMarketShares,
  rollCompetitorMonthlyAction,
} from './data/competitors';
import { CHOICE_EVENTS, MACRO_ENVIRONMENTS, buildPoachOrQuitEvent } from './data/events';
import { USER_REVIEWS } from './data/texts';
import {
  ActiveModal,
  ActiveProject,
  AnnualUnlockNotice,
  AwardResult,
  CompanyTypeId,
  EventChoice,
  EventEffectBundle,
  FundingMilestone,
  GameEvent,
  GameSpeed,
  GameState,
  IpoReviewResult,
  Member,
  MemberRole,
  MonthlyRecord,
  NewGamePlusCarryOver,
  PersonalityId,
  ReleasedProduct,
  StockLotLevel,
} from './types';

export const SAVE_VERSION = 3;
export const SAVE_STORAGE_KEY = 'startup_ichidaiki_save_v1';
export const NGPLUS_STORAGE_KEY = 'startup_ichidaiki_ngplus_v1';

export type RngFn = () => number;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getGameYear(month: number): number {
  return Math.floor(Math.max(0, month - 1) / 12) + 1;
}

export function getDevPhaseDurationSec(state: Pick<GameState, 'fastModeUnlocked' | 'fastModeEnabled'>): number {
  return state.fastModeUnlocked && state.fastModeEnabled
    ? FAST_DEV_PHASE_DURATION_SEC
    : DEV_PHASE_DURATION_SEC;
}

export function isAdPlanUnlocked(state: GameState, planId: string): boolean {
  const plan = AD_PLANS.find((a) => a.id === planId);
  if (!plan) return false;
  const year = getGameYear(state.month);
  if (plan.requiredFame <= 0) return true;
  if (state.fame >= plan.requiredFame) return true;
  if (plan.requiredYear !== undefined && year >= plan.requiredYear) return true;
  return false;
}

export function getAvailableCandidates(state: GameState) {
  const year = getGameYear(state.month);
  return CANDIDATE_POOL.filter(
    (c) => !state.recruitedIds.includes(c.id) && getCandidateUnlockYear(c) <= year,
  );
}

export function toggleFastMode(state: GameState): GameState {
  if (!state.fastModeUnlocked) return state;
  return {
    ...state,
    fastModeEnabled: !state.fastModeEnabled,
  };
}

export function getInitialLoyaltyForPersonality(personality: PersonalityId, isFounder = false): number {
  if (isFounder) return 100;
  switch (personality) {
    case 'moodmaker':
      return 88;
    case 'steady':
      return 84;
    case 'perfectionist':
      return 76;
    case 'spark':
      return 72;
    case 'efficient':
      return 68;
    case 'competitive':
      return 62;
  }
}

/**
 * Safely migrates v1 saves (missing phase, loyalty, competitors, market share, burnRate, etc.)
 * into a fully populated v2 GameState without breaking existing progress.
 */
export function migrateGameState(raw: Partial<GameState>): GameState {
  const companyType: CompanyTypeId =
    raw.companyType && COMPANY_TYPES[raw.companyType] ? raw.companyType : 'saas';
  const cfg = COMPANY_TYPES[companyType];

  const competitors =
    Array.isArray(raw.competitors) && raw.competitors.length === 2
      ? raw.competitors.map((c) => ({
          ...c,
          recruitedExMembers: c.recruitedExMembers ?? [],
        }))
      : createInitialCompetitors(companyType);

  const playerMarketShare =
    typeof raw.playerMarketShare === 'number' && !Number.isNaN(raw.playerMarketShare)
      ? clamp(Math.round(raw.playerMarketShare), 1, 88)
      : 10;

  const normalized = normalizeMarketShares(playerMarketShare, competitors);

  const members: Member[] = Array.isArray(raw.members)
    ? raw.members.map((m) => ({
        ...m,
        loyalty:
          typeof m.loyalty === 'number'
            ? clamp(m.loyalty, 0, 100)
            : getInitialLoyaltyForPersonality(m.personality ?? 'steady', !!m.isFounder),
        monthsWithoutRest: typeof m.monthsWithoutRest === 'number' ? m.monthsWithoutRest : 0,
        monthsWithoutRaise: typeof m.monthsWithoutRaise === 'number' ? m.monthsWithoutRaise : 0,
      }))
    : [];

  const activeProjects: ActiveProject[] = Array.isArray(raw.activeProjects)
    ? raw.activeProjects
    : [];

  const phase =
    raw.phase === 'decision' || raw.phase === 'developing'
      ? raw.phase
      : activeProjects.length > 0
        ? 'developing'
        : 'decision';

  const history: MonthlyRecord[] = Array.isArray(raw.history)
    ? raw.history.map((h) => ({
        ...h,
        burnRate:
          typeof h.burnRate === 'number' ? h.burnRate : Math.max(0, -(h.netProfit ?? 0)),
      }))
    : [];

  const month = typeof raw.month === 'number' && raw.month >= 1 ? raw.month : 1;
  const year = getGameYear(month);
  const fastModeUnlocked = Boolean(raw.fastModeUnlocked || raw.hasCleared);
  const fastModeEnabled = Boolean(raw.fastModeEnabled && fastModeUnlocked);
  const maxDevSec = fastModeUnlocked && fastModeEnabled ? FAST_DEV_PHASE_DURATION_SEC : DEV_PHASE_DURATION_SEC;

  const elapsed =
    typeof raw.monthElapsedSec === 'number'
      ? clamp(raw.monthElapsedSec, 0, maxDevSec)
      : 0;

  // Fill already-passed annual unlock years cleanly without spamming past unlock modals
  const defaultUnlockedYears: number[] = [];
  for (let y = 2; y <= Math.min(9, year); y++) {
    defaultUnlockedYears.push(y);
  }
  const unlockedYears = Array.isArray(raw.unlockedYears)
    ? Array.from(new Set([...raw.unlockedYears, ...defaultUnlockedYears])).sort((a, b) => a - b)
    : defaultUnlockedYears;

  const migrated: GameState = {
    version: SAVE_VERSION,
    companyType,
    companyName: raw.companyName || cfg.defaultCompanyNames[0],
    founderName: raw.founderName || '創業者',
    month,
    phase,
    monthElapsedSec: phase === 'decision' ? 0 : elapsed,
    devInterventionsLeft:
      typeof raw.devInterventionsLeft === 'number' ? clamp(raw.devInterventionsLeft, 0, 2) : 2,
    bugRisk: typeof raw.bugRisk === 'number' ? clamp(raw.bugRisk, 0.03, 0.65) : 0.22,
    speed: raw.speed === 2 || raw.speed === 4 ? raw.speed : 1,
    cash: typeof raw.cash === 'number' ? raw.cash : cfg.startingCash,
    customers: typeof raw.customers === 'number' ? raw.customers : 0,
    reputation: typeof raw.reputation === 'number' ? clamp(raw.reputation, 1.0, 5.0) : 3.0,
    fame: typeof raw.fame === 'number' ? raw.fame : 0,
    retentionRate:
      typeof raw.retentionRate === 'number'
        ? raw.retentionRate
        : companyType === 'saas'
          ? 78
          : 54,
    // Existing save stage is preserved strictly as-is (never demoted!)
    stage: raw.stage ?? 'seed',
    officeLevel: raw.officeLevel === 2 || raw.officeLevel === 3 ? raw.officeLevel : 1,
    overseasUnlocked: Boolean(raw.overseasUnlocked || year >= 6),
    members,
    recruitedIds: Array.isArray(raw.recruitedIds) ? raw.recruitedIds : [],
    activeProjects,
    products: Array.isArray(raw.products) ? raw.products : [],
    discoveredCombos: raw.discoveredCombos ?? {},
    history,
    adPlanId: raw.adPlanId ?? 'none',
    currentTrendAxisA: cfg.axisA.some((a) => a.id === raw.currentTrendAxisA)
      ? (raw.currentTrendAxisA as string)
      : cfg.axisA[0].id,
    nextTrendAxisA: cfg.axisA.some((a) => a.id === raw.nextTrendAxisA)
      ? (raw.nextTrendAxisA as string)
      : cfg.axisA[2].id,
    trendMonthsLeft: typeof raw.trendMonthsLeft === 'number' ? raw.trendMonthsLeft : 2,
    environment: raw.environment ?? { ...MACRO_ENVIRONMENTS[0], monthsRemaining: 2 },
    competitors: normalized.competitors,
    playerMarketShare: normalized.playerShare,
    industryNews:
      typeof raw.industryNews === 'string' && raw.industryNews.length > 0
        ? raw.industryNews
        : getInitialNewsHeadline(companyType, normalized.competitors),
    pendingCompetitorEffect: raw.pendingCompetitorEffect ?? null,
    fundingRound: typeof raw.fundingRound === 'number' ? raw.fundingRound : 0,
    valuationPenalty: typeof raw.valuationPenalty === 'number' ? raw.valuationPenalty : 1.0,
    activeMilestone: raw.activeMilestone ?? null,
    pitchAvailableMonth: typeof raw.pitchAvailableMonth === 'number' ? raw.pitchAvailableMonth : 6,
    achievements: Array.isArray(raw.achievements) ? raw.achievements : [],
    seenEvents: Array.isArray(raw.seenEvents) ? raw.seenEvents : [],
    unlockedFameTiers: Array.isArray(raw.unlockedFameTiers) ? raw.unlockedFameTiers : [],
    unlockedYears,
    lastMaOfferYear: typeof raw.lastMaOfferYear === 'number' ? raw.lastMaOfferYear : 0,
    majorCampaignActive: Boolean(raw.majorCampaignActive || year >= 9),
    fastModeUnlocked,
    fastModeEnabled,
    hasCleared: !!raw.hasCleared,
    exitType: raw.exitType ?? null,
    playthroughCount: typeof raw.playthroughCount === 'number' ? raw.playthroughCount : 1,
    tutorialStep: typeof raw.tutorialStep === 'number' ? raw.tutorialStep : 3,
    activeModal: raw.activeModal ?? null,
    pendingEvent: raw.pendingEvent ?? null,
    pendingEventOutcome: raw.pendingEventOutcome ?? null,
    pendingRelease: raw.pendingRelease ?? null,
    pendingSettlement: raw.pendingSettlement ?? null,
    pendingQuarterly: raw.pendingQuarterly ?? null,
    pendingAward: raw.pendingAward ?? null,
    pendingAnnualUnlock: raw.pendingAnnualUnlock ?? null,
    pendingIpoReview: raw.pendingIpoReview ?? null,
    eventQueue: Array.isArray(raw.eventQueue) ? raw.eventQueue : [],
    lastSavedAt: typeof raw.lastSavedAt === 'number' ? raw.lastSavedAt : Date.now(),
    totalRevenueAccum: typeof raw.totalRevenueAccum === 'number' ? raw.totalRevenueAccum : 0,
    consecutiveProfitMonths:
      typeof raw.consecutiveProfitMonths === 'number' ? raw.consecutiveProfitMonths : 0,
    recentLog: Array.isArray(raw.recentLog) ? raw.recentLog : [],
  };

  return migrated;
}

export function createInitialGameState(
  companyType: CompanyTypeId,
  companyName: string,
  founderName: string,
  carryOver?: NewGamePlusCarryOver | null,
  skipTutorial = false,
): GameState {
  const cfg = COMPANY_TYPES[companyType];
  const initialAxisA = cfg.axisA.filter((a) => a.unlockTier === 0);
  const currentTrend = initialAxisA[0].id;
  const nextTrend = initialAxisA[2].id;

  const bonusCash = carryOver?.bonusCash ?? 0;
  const bonusFame = carryOver?.bonusFame ?? 0;
  const inheritedCombos = carryOver?.discoveredCombosByType?.[companyType] ?? {};
  const inheritedAchievements = carryOver?.unlockedAchievements ?? [];
  const playthroughCount = (carryOver?.playthroughCount ?? 0) + 1;

  const competitors = createInitialCompetitors(companyType);
  const initialNews = getInitialNewsHeadline(companyType, competitors);

  const founder: Member = {
    id: 'founder',
    name: founderName.trim() || '創業者',
    role: 'maker',
    skill: 42 + Math.min(18, (playthroughCount - 1) * 6),
    speed: 44 + Math.min(18, (playthroughCount - 1) * 6),
    level: 1,
    exp: 0,
    fatigue: 0,
    loyalty: 100,
    monthsWithoutRest: 0,
    monthsWithoutRaise: 0,
    salary: 0,
    hiringFee: 0,
    personality: 'spark',
    bio: 'この会社の創業者。企画から開発・営業まで何でもこなす熱血リーダー。',
    appearance: {
      skin: '#f5cfa0',
      hair: '#1e1b18',
      hairStyle: 1,
      shirt: cfg.accentColor,
      accent: '#f59e0b',
      hat: false,
    },
    restingMonths: 0,
    isFounder: true,
  };

  const state: GameState = {
    version: SAVE_VERSION,
    companyType,
    companyName: companyName.trim() || cfg.defaultCompanyNames[0],
    founderName: founder.name,
    month: 1,
    phase: 'decision',
    monthElapsedSec: 0,
    devInterventionsLeft: 2,
    bugRisk: 0.22,
    speed: 1,
    cash: cfg.startingCash + bonusCash,
    customers: 0,
    reputation: 3.0,
    fame: bonusFame,
    retentionRate: companyType === 'saas' ? 78 : 54,
    stage: 'seed',
    officeLevel: 1,
    overseasUnlocked: false,
    members: [founder],
    recruitedIds: [],
    activeProjects: [],
    products: [],
    discoveredCombos: { ...inheritedCombos },
    history: [],
    adPlanId: 'none',
    currentTrendAxisA: currentTrend,
    nextTrendAxisA: nextTrend,
    trendMonthsLeft: 2,
    environment: { ...MACRO_ENVIRONMENTS[0], monthsRemaining: 2 },
    competitors,
    playerMarketShare: 10,
    industryNews: initialNews,
    pendingCompetitorEffect: null,
    fundingRound: 0,
    valuationPenalty: 1.0,
    activeMilestone: null,
    pitchAvailableMonth: 6,
    achievements: [...inheritedAchievements],
    seenEvents: [],
    unlockedFameTiers: [],
    unlockedYears: [],
    lastMaOfferYear: 0,
    majorCampaignActive: false,
    fastModeUnlocked: false,
    fastModeEnabled: false,
    hasCleared: false,
    exitType: null,
    playthroughCount,
    tutorialStep: skipTutorial ? 3 : 0,
    activeModal: null,
    pendingEvent: null,
    pendingEventOutcome: null,
    pendingRelease: null,
    pendingSettlement: null,
    pendingQuarterly: null,
    pendingAward: null,
    pendingAnnualUnlock: null,
    pendingIpoReview: null,
    eventQueue: [],
    lastSavedAt: Date.now(),
    totalRevenueAccum: 0,
    consecutiveProfitMonths: 0,
    recentLog: [
      `${companyName.trim() || cfg.defaultCompanyNames[0]}を起業！10年目12月末のIPO審査を目指して経営を始めましょう。`,
    ],
  };

  return applyFameUnlocks(state);
}

export function getMaxMembers(state: GameState): number {
  const lvl = OFFICE_LEVELS.find((o) => o.level === state.officeLevel) ?? OFFICE_LEVELS[0];
  return lvl.maxMembers;
}

export function getMaxProjectSlots(state: GameState): number {
  return getGameYear(state.month) >= 5 || state.stage === 'expansion' || state.stage === 'exit' ? 2 : 1;
}

export function getUnlockedAxisTier(state: GameState): 0 | 1 | 2 {
  const year = getGameYear(state.month);
  if (year >= 6 || state.fame >= 460 || state.overseasUnlocked) return 2;
  if (year >= 3 || state.fame >= 140) return 1;
  return 0;
}

export function getAvailableAxisA(state: GameState) {
  const tier = getUnlockedAxisTier(state);
  return COMPANY_TYPES[state.companyType].axisA.filter((a) => a.unlockTier <= tier);
}

export function getAvailableAxisB(state: GameState) {
  const tier = getUnlockedAxisTier(state);
  return COMPANY_TYPES[state.companyType].axisB.filter((b) => b.unlockTier <= tier);
}

export function getMonthlyFixedCost(state: GameState): {
  salaries: number;
  rent: number;
  adCost: number;
  total: number;
} {
  const cfg = COMPANY_TYPES[state.companyType];
  const office = OFFICE_LEVELS.find((o) => o.level === state.officeLevel) ?? OFFICE_LEVELS[0];
  const ad = AD_PLANS.find((a) => a.id === state.adPlanId) ?? AD_PLANS[0];
  const salaries = state.members.reduce((sum, m) => sum + (m.isFounder ? 0 : m.salary), 0);
  // Mid/late-game operational scale cost keeps burn-rate tension alive across 10 years while Year 1 stays safe
  const scaleOverhead =
    state.stage === 'exit' ? 190 : state.stage === 'expansion' ? 115 : state.stage === 'growth' ? 40 : 0;
  const rent = Math.round((cfg.baseRent + office.rentAdd + scaleOverhead) * state.environment.costMult);
  const adCost = ad.monthlyCost;
  return { salaries, rent, adCost, total: salaries + rent + adCost };
}

export function estimateRecurringMonthlyRevenue(state: GameState): number {
  if (state.products.length === 0 && state.customers === 0) return 0;
  const cfg = COMPANY_TYPES[state.companyType];
  const env = state.environment;
  const overseasMult = state.overseasUnlocked ? 1.35 : 1.0;
  const repMult = 0.72 + (state.reputation / 5) * 0.56;
  const retFactor = state.retentionRate / 100;

  const recentProducts = state.products.slice(-4);
  const avgPrice =
    recentProducts.length > 0
      ? recentProducts.reduce((acc, p) => {
          const a = cfg.axisA.find((x) => x.id === p.axisAId);
          const b = cfg.axisB.find((x) => x.id === p.axisBId);
          return acc + (a?.basePrice ?? 0.25) * (b?.basePrice ?? 1.0);
        }, 0) / recentProducts.length
      : 0.25;

  let rev = 0;
  if (state.companyType === 'saas') {
    rev = state.customers * avgPrice * retFactor * 1.15;
  } else if (state.companyType === 'food') {
    rev = state.customers * avgPrice * (0.45 + retFactor * 0.75) * repMult;
  } else if (state.companyType === 'media') {
    rev = state.customers * avgPrice * (0.5 + retFactor * 0.65) * repMult;
  } else {
    rev = state.customers * avgPrice * (0.35 + retFactor * 0.7) * repMult;
  }

  return Math.round(rev * env.revenueMult * overseasMult);
}

export function estimateMonthlyCogs(state: GameState, grossRevenue: number): number {
  const cfg = COMPANY_TYPES[state.companyType];
  const recent = state.products.slice(-3);
  const avgCostRatio =
    recent.length > 0
      ? recent.reduce((sum, p) => {
          const a = cfg.axisA.find((x) => x.id === p.axisAId);
          const b = cfg.axisB.find((x) => x.id === p.axisBId);
          return sum + clamp((a?.costRatio ?? 0.2) + (b?.costRatio ?? 0), 0.05, 0.55);
        }, 0) / recent.length
      : state.companyType === 'food' || state.companyType === 'ec'
        ? 0.32
        : 0.1;

  return Math.round(grossRevenue * avgCostRatio * state.environment.costMult);
}

export function calculateRunway(state: GameState): {
  months: number | null;
  netBurn: number;
  isProfitable: boolean;
  monthlyFixedCost: number;
  estimatedNetProfit: number;
} {
  const fixed = getMonthlyFixedCost(state);
  const estRev = estimateRecurringMonthlyRevenue(state);
  const estCogs = estimateMonthlyCogs(state, estRev);
  const estimatedNetProfit = estRev - estCogs - fixed.total;

  if (estimatedNetProfit >= 0) {
    return {
      months: null,
      netBurn: 0,
      isProfitable: true,
      monthlyFixedCost: fixed.total,
      estimatedNetProfit,
    };
  }
  const burn = Math.abs(estimatedNetProfit);
  const months = state.cash <= 0 ? 0 : Math.round((state.cash / burn) * 10) / 10;
  return {
    months,
    netBurn: burn,
    isProfitable: false,
    monthlyFixedCost: fixed.total,
    estimatedNetProfit,
  };
}

export function calculateMoMGrowthRate(state: GameState): number | null {
  if (state.history.length < 2) return null;
  const curr = state.history[state.history.length - 1].revenue;
  const prev = state.history[state.history.length - 2].revenue;
  if (prev <= 0) return curr > 0 ? 100 : 0;
  return Math.round(((curr - prev) / prev) * 100);
}

export function getMilestoneProgressPct(state: GameState): number | null {
  if (!state.activeMilestone) return null;
  const m = state.activeMilestone;
  const currentVal =
    m.targetType === 'customers'
      ? state.customers
      : state.history.length > 0
        ? state.history[state.history.length - 1].revenue
        : estimateRecurringMonthlyRevenue(state);
  return clamp(Math.round((currentVal / Math.max(1, m.targetValue)) * 100), 0, 100);
}

export function calculateValuation(state: GameState): number {
  const lastRev =
    state.history.length > 0
      ? state.history[state.history.length - 1].revenue
      : estimateRecurringMonthlyRevenue(state);
  const prevRev =
    state.history.length > 1
      ? state.history[state.history.length - 2].revenue
      : Math.max(40, lastRev * 0.8);
  const growthRate = clamp((lastRev - prevRev) / Math.max(40, prevRev), -0.3, 1.5);

  const stageMult =
    state.stage === 'seed'
      ? 1.0
      : state.stage === 'pmf'
        ? 1.45
        : state.stage === 'growth'
          ? 2.1
          : state.stage === 'expansion'
            ? 2.9
            : 3.6;

  const base =
    600 +
    state.customers * 2.4 +
    Math.max(lastRev, estimateRecurringMonthlyRevenue(state)) * 18 +
    state.fame * 12 +
    state.playerMarketShare * 25;

  const repMult = 0.7 + (state.reputation / 5) * 0.6;
  const growthMult = 1 + growthRate * 0.5;
  const raw = base * stageMult * repMult * growthMult * state.valuationPenalty;
  return Math.max(500, Math.round(raw / 50) * 50);
}

export interface PitchOption {
  id: 'skip' | 'small' | 'medium' | 'large';
  label: string;
  amount: number;
  milestone: FundingMilestone | null;
  desc: string;
}

export function getPitchOptions(state: GameState): PitchOption[] {
  const val = calculateValuation(state);
  const cfg = COMPANY_TYPES[state.companyType];
  const year = getGameYear(state.month);
  const isLateRoundUnlocked = year >= 7;
  const roundNames = [
    'プレシード',
    'シード',
    'シリーズA',
    'シリーズB',
    'シリーズC',
    'シリーズD',
    'プレIPO',
  ];
  const roundName = roundNames[Math.min(state.fundingRound, roundNames.length - 1)];

  const lateBonus = isLateRoundUnlocked ? 1.45 : 1.0;
  const smallAmt = Math.max(200, Math.round((val * 0.12 * lateBonus) / 10) * 10);
  const medAmt = Math.max(400, Math.round((val * 0.22 * lateBonus) / 10) * 10);
  const largeAmt = Math.max(700, Math.round((val * 0.34 * lateBonus) / 10) * 10);

  const baseCust = Math.max(180, state.customers);
  const baseRev = Math.max(120, estimateRecurringMonthlyRevenue(state));

  return [
    {
      id: 'skip',
      label: '今回は調達しない',
      amount: 0,
      milestone: null,
      desc: '自己資金で堅実に経営。マイルストーンの縛りなしで進みます。',
    },
    {
      id: 'small',
      label: `控えめ調達（+${smallAmt.toLocaleString()}万円）`,
      amount: smallAmt,
      milestone: {
        description: `6ヶ月以内に${cfg.customerLabel}${Math.round(baseCust * 1.4).toLocaleString()}${cfg.customerUnit}突破`,
        targetType: 'customers',
        targetValue: Math.round(baseCust * 1.4),
        deadlineMonth: state.month + 6,
        rewardFame: 22,
        roundName,
      },
      desc: '無理のない成長目標で安全にランウェイを延長します。',
    },
    {
      id: 'medium',
      label: `${isLateRoundUnlocked ? '大型成長' : '標準'}調達（+${medAmt.toLocaleString()}万円）`,
      amount: medAmt,
      milestone: {
        description: `6ヶ月以内に月商${Math.round(baseRev * 1.65 + 140).toLocaleString()}万円を達成`,
        targetType: 'revenue',
        targetValue: Math.round(baseRev * 1.65 + 140),
        deadlineMonth: state.month + 6,
        rewardFame: 38,
        roundName,
      },
      desc: '採用や広告を強化して長期スケールを狙う王道プラン。',
    },
    {
      id: 'large',
      label: `${isLateRoundUnlocked ? 'プレIPO特大' : '大型'}調達（+${largeAmt.toLocaleString()}万円）`,
      amount: largeAmt,
      milestone: {
        description: `6ヶ月以内に月商${Math.round(baseRev * 2.15 + 280).toLocaleString()}万円を達成`,
        targetType: 'revenue',
        targetValue: Math.round(baseRev * 2.15 + 280),
        deadlineMonth: state.month + 6,
        rewardFame: 60,
        roundName,
      },
      desc: isLateRoundUnlocked
        ? '7年目解禁の大型ラウンド！巨額資金で10年末IPOへ一気に勝負をかけます。'
        : '巨額の軍資金を獲得！ただし投資家の期待も高く未達時は次回評価減。',
    },
  ];
}

export function getRepetitionDecay(state: GameState, axisAId: string, axisBId: string): number {
  const recent = state.products.slice(-4);
  const key = getComboKey(axisAId, axisBId);
  let repeats = 0;
  for (const p of recent) {
    if (getComboKey(p.axisAId, p.axisBId) === key) {
      repeats += 1;
    }
  }
  if (repeats === 0) return 1.0;
  if (repeats === 1) return 0.78;
  if (repeats === 2) return 0.58;
  return 0.42;
}

export function startProject(
  state: GameState,
  params: {
    slotIndex: number;
    name: string;
    axisAId: string;
    axisBId: string;
    assignedIds: Partial<Record<MemberRole, string>>;
    stockLot?: StockLotLevel;
    deathMarch?: boolean;
    launchDevImmediately?: boolean;
  },
): GameState {
  const maxSlots = getMaxProjectSlots(state);
  if (params.slotIndex >= maxSlots) return state;
  if (state.activeProjects.some((p) => p.slotIndex === params.slotIndex)) return state;

  const autoName = generateAutoProductName(state.companyType, params.axisAId, params.axisBId);
  const finalName = params.name.trim() || autoName;

  const lot: StockLotLevel = params.stockLot ?? 'standard';
  let upfrontCost = 0;
  if (state.companyType === 'ec') {
    upfrontCost = lot === 'low' ? 15 : lot === 'standard' ? 35 : 70;
  }

  const project: ActiveProject = {
    slotIndex: params.slotIndex,
    id: `proj_${state.month}_${Date.now()}_${params.slotIndex}`,
    name: finalName,
    axisAId: params.axisAId,
    axisBId: params.axisBId,
    assignedIds: params.assignedIds,
    progress: 0,
    qualityScore: params.deathMarch ? 30 : 22,
    appealScore: 20,
    bugCount: 0,
    stockLot: lot,
    midEventTriggered: false,
    startedMonth: state.month,
    deathMarch: !!params.deathMarch,
  };

  // Death march costs loyalty & fatigue immediately on assigned non-founder members!
  const assignedSet = new Set(Object.values(params.assignedIds).filter(Boolean));
  const updatedMembers = params.deathMarch
    ? state.members.map((m) =>
        assignedSet.has(m.id) && !m.isFounder
          ? {
              ...m,
              loyalty: clamp(m.loyalty - 12, 0, 100),
              fatigue: clamp(m.fatigue + 16, 0, 100),
            }
          : m,
      )
    : state.members;

  const shouldLaunch = params.launchDevImmediately !== false;
  const nextBase: GameState = {
    ...state,
    cash: Math.max(0, state.cash - upfrontCost),
    members: updatedMembers,
    activeProjects: [...state.activeProjects, project],
    activeModal: null,
    tutorialStep: state.tutorialStep === 0 ? 1 : state.tutorialStep,
    recentLog: [
      params.deathMarch
        ? `「${finalName}」をデスマーチ体制で企画！（品質UP・忠誠度低下注意）`
        : `「${finalName}」を企画しました！`,
      ...state.recentLog.slice(0, 14),
    ],
  };

  return shouldLaunch ? beginDevelopmentPhase(nextBase) : nextBase;
}

export function beginDevelopmentPhase(state: GameState): GameState {
  if (state.activeProjects.length === 0) return state;

  // Calculate base bugRisk from team fatigue, perfectionists, and deathMarch
  const avgFatigue =
    state.members.reduce((sum, m) => sum + m.fatigue, 0) / Math.max(1, state.members.length);
  const hasDeathMarch = state.activeProjects.some((p) => p.deathMarch);
  const hasPerfectionist = state.members.some(
    (m) => m.personality === 'perfectionist' && m.restingMonths === 0,
  );

  let bugRisk = 0.2 + (avgFatigue / 100) * 0.16;
  if (hasDeathMarch) bugRisk += 0.14;
  if (hasPerfectionist) bugRisk -= 0.08;
  bugRisk = clamp(Math.round(bugRisk * 100) / 100, 0.05, 0.6);

  return {
    ...state,
    phase: 'developing',
    monthElapsedSec: 0,
    devInterventionsLeft: 2,
    bugRisk,
    activeModal: null,
    recentLog: [
      `${state.month}ヶ月目の開発フェーズ開始！（バグ発生リスク ${Math.round(bugRisk * 100)}%）`,
      ...state.recentLog.slice(0, 14),
    ],
  };
}

export function useDevIntervention(state: GameState, kind: 'snack' | 'bugfix'): GameState {
  if (state.phase !== 'developing' || state.devInterventionsLeft <= 0) return state;

  if (kind === 'snack') {
    const cost = 15;
    if (state.cash < cost) return state;
    return {
      ...state,
      cash: state.cash - cost,
      devInterventionsLeft: state.devInterventionsLeft - 1,
      members: state.members.map((m) => ({
        ...m,
        fatigue: clamp(m.fatigue - 16, 0, 100),
        loyalty: m.isFounder ? 100 : clamp(m.loyalty + 3, 0, 100),
      })),
      recentLog: [
        '【介入】メンバーに差し入れ！（資金-15万・全員疲労回復・忠誠度+3）',
        ...state.recentLog.slice(0, 14),
      ],
    };
  }

  // kind === 'bugfix'
  return {
    ...state,
    devInterventionsLeft: state.devInterventionsLeft - 1,
    bugRisk: clamp(Math.round((state.bugRisk - 0.18) * 100) / 100, 0.03, 0.65),
    monthElapsedSec: Math.max(0, state.monthElapsedSec - 4.5),
    activeProjects: state.activeProjects.map((p) => ({
      ...p,
      progress: Math.max(5, p.progress - 10),
      qualityScore: p.qualityScore + 6,
    })),
    recentLog: [
      '【介入】バグ即修正を実施！（進捗-10%・品質+6・バグ事故率大幅ダウン）',
      ...state.recentLog.slice(0, 14),
    ],
  };
}

export function skipDevelopmentPhase(state: GameState, rng: RngFn = Math.random): GameState {
  if (state.phase !== 'developing') return state;
  let current = state;
  const devDuration = getDevPhaseDurationSec(current);
  const remainingSimSec = Math.max(0.5, devDuration - current.monthElapsedSec + 1);
  // Step cleanly through remaining simulation (avoid blocking mid-dev event during explicit skip)
  current = {
    ...current,
    activeProjects: current.activeProjects.map((p) => ({ ...p, midEventTriggered: true })),
    activeModal: null,
  };
  return advanceSimulation(current, remainingSimSec / current.speed, rng);
}

function getAssignedMembers(state: GameState, project: ActiveProject): Member[] {
  const ids = Object.values(project.assignedIds).filter(Boolean) as string[];
  const list = state.members.filter((m) => ids.includes(m.id) && m.restingMonths === 0);
  if (list.length === 0) {
    const founder = state.members.find((m) => m.isFounder);
    return founder ? [founder] : [];
  }
  return list;
}

function pickUserReviews(
  companyType: CompanyTypeId,
  rating: number,
  wasControversy: boolean,
  rng: RngFn,
): { author: string; stars: number; text: string }[] {
  const pool = USER_REVIEWS[companyType];
  const primary = rating >= 4.0 ? pool.high : rating >= 3.0 ? pool.mid : pool.low;
  const secondary = rating >= 4.0 ? pool.mid : rating >= 3.0 ? pool.high : pool.mid;

  const picked: { author: string; stars: number; text: string }[] = [];
  const usedIdx = new Set<number>();

  for (let i = 0; i < 2; i++) {
    let idx = Math.floor(rng() * primary.length);
    if (usedIdx.has(idx)) idx = (idx + 1) % primary.length;
    usedIdx.add(idx);
    const stars = clamp(Math.round(rating + (rng() * 0.6 - 0.3)), 1, 5);
    picked.push({ ...primary[idx], stars });
  }

  if (wasControversy) {
    const lowPick = pool.low[Math.floor(rng() * pool.low.length)];
    picked.push({ ...lowPick, stars: 2 });
  } else {
    const secPick = secondary[Math.floor(rng() * secondary.length)];
    const stars = clamp(Math.round(rating + (rng() * 0.8 - 0.4)), 1, 5);
    picked.push({ ...secPick, stars });
  }

  return picked;
}

export function completeProjectRelease(
  state: GameState,
  project: ActiveProject,
  rng: RngFn = Math.random,
): { nextState: GameState; released: ReleasedProduct } {
  const cfg = COMPANY_TYPES[state.companyType];
  const axisA = cfg.axisA.find((a) => a.id === project.axisAId) ?? cfg.axisA[0];
  const axisB = cfg.axisB.find((b) => b.id === project.axisBId) ?? cfg.axisB[0];
  const synergy = evaluateSynergy(state.companyType, project.axisAId, project.axisBId);
  const synergyMult = getSynergyMultiplier(synergy);
  const wasTrend = state.currentTrendAxisA === project.axisAId;
  const trendMult = wasTrend ? 1.35 : 1.0;
  const repeatMult = getRepetitionDecay(state, project.axisAId, project.axisBId);
  const ad = AD_PLANS.find((a) => a.id === state.adPlanId) ?? AD_PLANS[0];
  const overseasMult = state.overseasUnlocked ? 1.35 : 1.0;

  const team = getAssignedMembers(state, project);
  const makerBonus = project.assignedIds.maker ? 1.15 : 0.92;
  const presenterBonus = project.assignedIds.presenter ? 1.15 : 0.92;
  const sellerBonus = project.assignedIds.seller ? 1.18 : 0.9;

  // Check bug accident roll using current bugRisk (reduced by バグ即修正!)
  const hadBugAccident = rng() < state.bugRisk;
  const bugPenalty = hadBugAccident ? 0.78 : 1.0;

  const quality = clamp(Math.round(project.qualityScore * makerBonus * bugPenalty), 15, 160);
  const appeal = clamp(Math.round(project.appealScore * presenterBonus), 15, 160);

  let wasBuzz = false;
  let wasControversy = false;
  let buzzMult = 1.0;
  let inventoryLoss = 0;

  if (state.companyType === 'media') {
    const roll = rng();
    if (roll < 0.26) {
      wasBuzz = true;
      buzzMult = 1.85 + rng() * 0.65;
    } else if (roll > 0.88 && quality < 65) {
      wasControversy = true;
      buzzMult = 0.72;
    }
  } else if (state.companyType === 'food') {
    buzzMult = 0.85 + (state.reputation / 5) * 0.45;
    if (rng() < 0.18 && synergy === 'god') {
      wasBuzz = true;
      buzzMult *= 1.35;
    }
  }

  const campaignMult = state.majorCampaignActive ? 1.2 : 1.0;
  const baseDemand =
    (65 + quality * 1.4 + appeal * 1.3 + state.fame * 0.6) *
    synergyMult *
    trendMult *
    repeatMult *
    ad.customerBoost *
    sellerBonus *
    buzzMult *
    state.environment.customerMult *
    overseasMult *
    campaignMult;

  let newCustomers = Math.max(18, Math.round(baseDemand));

  // Competitor major release pain: rival steals part of new customers!
  let stolenByCompetitorName: string | undefined;
  let stolenCustomers = 0;
  if (state.pendingCompetitorEffect && state.pendingCompetitorEffect.customerStealRatio > 0) {
    const rival = state.competitors.find((c) => c.id === state.pendingCompetitorEffect?.competitorId);
    stolenCustomers = Math.round(newCustomers * state.pendingCompetitorEffect.customerStealRatio);
    newCustomers = Math.max(12, newCustomers - stolenCustomers);
    stolenByCompetitorName = rival?.name;
  }

  // EC inventory lot cap & unsold stock loss
  if (state.companyType === 'ec') {
    const lotCapacity =
      project.stockLot === 'low'
        ? Math.round(160 + state.fame * 1.2)
        : project.stockLot === 'standard'
          ? Math.round(320 + state.fame * 2.2)
          : Math.round(620 + state.fame * 3.8);

    if (newCustomers > lotCapacity) {
      newCustomers = lotCapacity;
    } else {
      const unsold = lotCapacity - newCustomers;
      inventoryLoss = Math.round(unsold * axisA.basePrice * 0.28);
    }
  }

  const unitPrice = axisA.basePrice * axisB.basePrice;
  let initialRevenue = 0;
  if (state.companyType === 'saas') {
    initialRevenue = Math.round(newCustomers * unitPrice * 1.15 * state.environment.revenueMult);
  } else if (state.companyType === 'food') {
    initialRevenue = Math.round(newCustomers * unitPrice * 1.85 * state.environment.revenueMult);
  } else if (state.companyType === 'media') {
    initialRevenue = Math.round(newCustomers * unitPrice * 1.45 * state.environment.revenueMult);
  } else {
    initialRevenue = Math.max(
      10,
      Math.round(newCustomers * unitPrice * 1.65 * state.environment.revenueMult) - inventoryLoss,
    );
  }

  const rawRating =
    2.4 +
    (quality + appeal) / 115 +
    (synergy === 'god' ? 0.65 : synergy === 'good' ? 0.3 : synergy === 'mismatch' ? -0.55 : 0) +
    (wasTrend ? 0.25 : 0) -
    (wasControversy ? 0.75 : 0) -
    (hadBugAccident ? 0.45 : 0);
  const rating = Math.round(clamp(rawRating, 1.2, 5.0) * 10) / 10;

  const reviews = pickUserReviews(state.companyType, rating, wasControversy || hadBugAccident, rng);

  const released: ReleasedProduct = {
    id: project.id,
    name: project.name,
    axisAId: project.axisAId,
    axisBId: project.axisBId,
    axisALabel: axisA.label,
    axisBLabel: axisB.label,
    synergy,
    quality,
    appeal,
    rating,
    newCustomers,
    initialRevenue,
    totalRevenue: initialRevenue,
    releaseMonth: state.month,
    wasTrend,
    wasBuzz,
    wasControversy,
    hadBugAccident,
    stolenByCompetitorName,
    stolenCustomers: stolenCustomers > 0 ? stolenCustomers : undefined,
    reviews,
    inventoryLoss: inventoryLoss > 0 ? inventoryLoss : undefined,
  };

  const comboKey = getComboKey(project.axisAId, project.axisBId);
  const prevCombo = state.discoveredCombos[comboKey];
  const updatedCombos = {
    ...state.discoveredCombos,
    [comboKey]: {
      key: comboKey,
      axisAId: project.axisAId,
      axisBId: project.axisBId,
      synergy,
      bestQuality: Math.max(prevCombo?.bestQuality ?? 0, quality),
      timesUsed: (prevCombo?.timesUsed ?? 0) + 1,
      lastUsedMonth: state.month,
    },
  };

  // Level up, fatigue & loyalty shift for participating members
  const teamIds = new Set(team.map((m) => m.id));
  const updatedMembers = state.members.map((m) => {
    if (!teamIds.has(m.id)) return m;
    const pMeta = PERSONALITY_META[m.personality];
    const gainedExp = 35 + Math.round(quality * 0.35);
    let exp = m.exp + gainedExp;
    let level = m.level;
    let skill = m.skill;
    let speed = m.speed;
    while (exp >= level * 60 && level < 10) {
      exp -= level * 60;
      level += 1;
      skill = Math.min(100, skill + 5);
      speed = Math.min(100, speed + 4);
    }
    const fatigueAdd = Math.round((project.deathMarch ? 22 : 14) * pMeta.fatigueMult);
    const loyaltyDelta = hadBugAccident ? -6 : rating >= 4.2 ? 3 : 0;
    return {
      ...m,
      exp,
      level,
      skill,
      speed,
      fatigue: m.isFounder ? clamp(m.fatigue + 6, 0, 75) : clamp(m.fatigue + fatigueAdd, 0, 100),
      loyalty: m.isFounder ? 100 : clamp(m.loyalty + loyaltyDelta, 0, 100),
    };
  });

  const repDelta =
    (rating - state.reputation) * 0.28 +
    (wasControversy ? -0.3 : 0) +
    (hadBugAccident ? -0.15 : 0);
  const newRep = Math.round(clamp(state.reputation + repDelta, 1.0, 5.0) * 10) / 10;
  const retentionShift =
    (quality >= 65 ? 2.5 : quality >= 45 ? 1.0 : -1.5) +
    (synergy === 'god' ? 2.5 : synergy === 'mismatch' ? -2.0 : 0) +
    (project.assignedIds.presenter ? 1.0 : 0) -
    (hadBugAccident ? 2.0 : 0);
  const maxRetention = state.companyType === 'saas' ? 97 : 90;
  const newRetention = Math.round(clamp(state.retentionRate + retentionShift, 38, maxRetention));
  const fameGain = Math.round(
    6 + rating * 2.5 + (synergy === 'god' ? 10 : 0) + (wasBuzz ? 16 : 0) + (wasTrend ? 5 : 0),
  );

  let nextState: GameState = {
    ...state,
    cash: state.cash + initialRevenue,
    customers: state.customers + newCustomers,
    reputation: newRep,
    retentionRate: newRetention,
    fame: state.fame + fameGain,
    members: updatedMembers,
    activeProjects: state.activeProjects.filter((p) => p.id !== project.id),
    products: [...state.products, released],
    discoveredCombos: updatedCombos,
    totalRevenueAccum: state.totalRevenueAccum + initialRevenue,
    pendingRelease: released,
    activeModal: state.activeModal ?? 'release',
    eventQueue: state.activeModal ? [...state.eventQueue, 'release'] : state.eventQueue,
    recentLog: [
      `「${released.name}」リリース！売上+${initialRevenue}万・新規${cfg.customerLabel}+${newCustomers}${cfg.customerUnit}`,
      ...state.recentLog.slice(0, 14),
    ],
  };

  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);

  return { nextState, released };
}

export function applyFameUnlocks(state: GameState): GameState {
  let officeLevel = state.officeLevel;
  let overseasUnlocked = state.overseasUnlocked;
  const unlocked = new Set(state.unlockedFameTiers);
  const logs = [...state.recentLog];

  for (const u of FAME_UNLOCKS) {
    if (state.fame >= u.fame && !unlocked.has(u.fame)) {
      unlocked.add(u.fame);
      if (u.id === 'office_2' && officeLevel < 2) officeLevel = 2;
      if (u.id === 'office_3' && officeLevel < 3) officeLevel = 3;
      if (u.id === 'overseas') overseasUnlocked = true;
      logs.unshift(`【解放】${u.title}（${u.desc}）`);
    }
  }

  return {
    ...state,
    officeLevel,
    overseasUnlocked,
    unlockedFameTiers: Array.from(unlocked).sort((a, b) => a - b),
    recentLog: logs.slice(0, 16),
  };
}

export function evaluateIpoReview(state: GameState): IpoReviewResult {
  const cfg = COMPANY_TYPES[state.companyType];
  const valuation = calculateValuation(state);
  const valuationTarget = cfg.exitValuationTarget;

  const valuationScore = clamp(Math.round((valuation / valuationTarget) * 40), 0, 40);
  const shareScore = clamp(Math.round((state.playerMarketShare / 35) * 35), 0, 35);
  const reputationScore = clamp(Math.round(((state.reputation - 2.0) / 2.5) * 25), 0, 25);
  const totalScore = clamp(valuationScore + shareScore + reputationScore, 0, 100);

  const grade: 'S' | 'A' | 'B' | 'C' =
    totalScore >= 85 ? 'S' : totalScore >= 65 ? 'A' : totalScore >= 45 ? 'B' : 'C';
  const ipoApproved = totalScore >= 65;

  const summaryComment = ipoApproved
    ? grade === 'S'
      ? '圧巻の評価額・市場シェア・評判！証券取引所の全審査員が絶賛し、歴史的なIPO上場が承認されました！'
      : '10年間の着実な成長が高く評価され、念願の新規株式上場（IPO）が正式に承認されました！'
    : '上場基準（総合65点）まであと一歩届きませんでした…大手からの買収提示を受け入れるか、このまま未上場で継続経営してさらなる成長を目指しましょう！';

  return {
    valuation,
    valuationTarget,
    valuationScore,
    marketShare: state.playerMarketShare,
    shareScore,
    reputation: state.reputation,
    reputationScore,
    totalScore,
    grade,
    ipoApproved,
    summaryComment,
  };
}

export function evaluateStageAndAchievements(state: GameState): GameState {
  const cfg = COMPANY_TYPES[state.companyType];
  let stage = state.stage;
  const year = getGameYear(state.month);
  const logs = [...state.recentLog];
  const lastRev =
    state.history.length > 0
      ? state.history[state.history.length - 1].revenue
      : estimateRecurringMonthlyRevenue(state);
  const bestRev = Math.max(lastRev, estimateRecurringMonthlyRevenue(state));

  // Forward-only stage progression with Year Gates (2Y=PMF, 4Y=Growth, 6Y=Expansion); existing stages NEVER demote!
  if (
    stage === 'seed' &&
    year >= STAGE_YEAR_GATES.pmf &&
    state.retentionRate >= cfg.pmfRetentionTarget &&
    state.customers >= cfg.pmfCustomerTarget
  ) {
    stage = 'pmf';
    logs.unshift('【ステージ昇格】PMF達成！主指標が成長率・評価額に切り替わりました！');
  }
  if (
    stage === 'pmf' &&
    year >= STAGE_YEAR_GATES.growth &&
    bestRev >= cfg.growthRevenueTarget &&
    state.playerMarketShare >= 18
  ) {
    stage = 'growth';
    logs.unshift('【ステージ昇格】急成長フェーズ突入！注目度と評価額が大幅アップ！');
  }
  if (
    stage === 'growth' &&
    year >= STAGE_YEAR_GATES.expansion &&
    bestRev >= cfg.expansionRevenueTarget &&
    state.playerMarketShare >= 28
  ) {
    stage = 'expansion';
    logs.unshift('【ステージ昇格】拡大期突入！本格スケール体制で10年目IPO審査を目指そう！');
  }

  const ach = new Set(state.achievements);
  if (state.products.length >= 1) ach.add('first_release');
  if (state.history.some((h) => h.netProfit > 0)) ach.add('first_profit');
  if (Object.values(state.discoveredCombos).some((c) => c.synergy === 'god')) ach.add('god_synergy');
  if (state.members.length >= 2) ach.add('first_hire');
  if (state.members.length >= 6) ach.add('full_team');
  if (stage !== 'seed') ach.add('pmf_reached');
  if (stage === 'growth' || stage === 'expansion' || stage === 'exit') ach.add('growth_reached');
  if (stage === 'expansion' || stage === 'exit') ach.add('expansion_reached');
  if (state.customers >= 1000) ach.add('customers_1k');
  if (state.customers >= 10000) ach.add('customers_10k');
  if (state.reputation >= 4.5) ach.add('rep_45');
  if (state.fundingRound >= 1) ach.add('first_funding');
  if (Object.keys(state.discoveredCombos).length >= 15) ach.add('encyclopedia_15');
  if (state.overseasUnlocked) ach.add('overseas_unlock');
  if (state.exitType === 'ma') ach.add('ma_clear');
  if (state.exitType === 'ipo') ach.add('ipo_clear');

  return {
    ...state,
    stage,
    achievements: Array.from(ach),
    recentLog: logs.slice(0, 16),
  };
}

function pickAnnualAward(state: GameState): AwardResult {
  const year = Math.floor(state.month / 12);
  const recentYearProducts = state.products.filter((p) => p.releaseMonth > state.month - 12);
  const bestProd =
    recentYearProducts.sort((a, b) => b.rating * 100 + b.quality - (a.rating * 100 + a.quality))[0] ??
    state.products[state.products.length - 1];

  const categories: Record<CompanyTypeId, string> = {
    saas: 'ベスト・クラウドサービス賞',
    food: 'フード・イノベーション大賞',
    media: 'クリエイター・オブ・ザ・イヤー',
    ec: 'グッドブランド＆プロダクト賞',
  };

  if (!bestProd) {
    return {
      year,
      categoryName: categories[state.companyType],
      nominated: false,
      won: false,
      productName: '該当作品なし',
      prizeCash: 0,
      fameGain: 0,
      comment: '今年はノミネート対象のプロダクトがありませんでした。来年に期待しましょう！',
    };
  }

  const score = bestProd.rating * 20 + bestProd.quality * 0.5 + state.fame * 0.15;
  const nominated = score >= 85;
  const won = score >= 118 + (year - 1) * 8;

  if (won) {
    return {
      year,
      categoryName: categories[state.companyType],
      nominated: true,
      won: true,
      productName: bestProd.name,
      prizeCash: 200 + year * 80,
      fameGain: 55,
      comment: `おめでとうございます！「${bestProd.name}」が業界最高の栄誉に輝きました！`,
    };
  }
  if (nominated) {
    return {
      year,
      categoryName: categories[state.companyType],
      nominated: true,
      won: false,
      productName: bestProd.name,
      prizeCash: 50,
      fameGain: 20,
      comment: `「${bestProd.name}」が優秀賞にノミネート！大賞まであと一歩です。`,
    };
  }
  return {
    year,
    categoryName: categories[state.companyType],
    nominated: false,
    won: false,
    productName: bestProd.name,
    prizeCash: 0,
    fameGain: 5,
    comment: '惜しくもノミネートならず。来年は品質と相性を磨いて大賞を狙いましょう！',
  };
}

export function processMonthlySettlement(state: GameState, rng: RngFn = Math.random): GameState {
  const cfg = COMPANY_TYPES[state.companyType];
  const fixed = getMonthlyFixedCost(state);
  const recurringRevenue = estimateRecurringMonthlyRevenue(state);
  const thisMonthProducts = state.products.filter((p) => p.releaseMonth === state.month);
  const productRevenue = thisMonthProducts.reduce((sum, p) => sum + p.initialRevenue, 0);

  const totalRevenue = recurringRevenue + productRevenue;
  const cogsAndInventory = estimateMonthlyCogs(state, recurringRevenue);
  const endMonthCashDelta = recurringRevenue - cogsAndInventory - fixed.total;
  const netProfit = totalRevenue - cogsAndInventory - fixed.total;
  const burnRate = Math.max(0, -netProfit);
  const endingCash = Math.round(state.cash + endMonthCashDelta);

  // Competitor monthly roll & market share tug-of-war (100% zero-sum)
  const trendLabel = cfg.axisA.find((a) => a.id === state.currentTrendAxisA)?.label ?? '';
  const rivalRoll = rollCompetitorMonthlyAction(state.competitors, state.month, trendLabel, rng);
  const rivalEffect = rivalRoll.effect;

  const avgProductRating =
    thisMonthProducts.length > 0
      ? thisMonthProducts.reduce((s, p) => s + p.rating, 0) / thisMonthProducts.length
      : state.reputation;
  const playerShareGain =
    (thisMonthProducts.length > 0 ? (avgProductRating - 2.9) * 2.4 : -0.8) +
    (state.fame > 80 ? 0.8 : 0) +
    rivalEffect.shareShiftPlayer;

  const shareResult = normalizeMarketShares(
    state.playerMarketShare + playerShareGain,
    rivalRoll.updatedCompetitors,
    rivalEffect.competitorId,
    rivalEffect.eventType === 'major_release' ? 3 : rivalEffect.eventType === 'stumble' ? -3 : 1,
  );

  // Customer retention & competitor attack impact
  const churnRate = clamp((100 - state.retentionRate) / 100, 0.03, 0.45);
  const organicGrowth = state.reputation >= 3.8 ? Math.round(state.customers * 0.06) : 0;
  const rivalBaseDrain =
    rivalEffect.eventType === 'major_release'
      ? Math.round(state.customers * 0.05)
      : 0;
  const retainedCustomers = Math.max(
    0,
    Math.round(state.customers * (1 - churnRate * 0.35) + organicGrowth - rivalBaseDrain),
  );

  const ad = AD_PLANS.find((a) => a.id === state.adPlanId) ?? AD_PLANS[0];
  let fame = state.fame + ad.famePerMonth + (netProfit > 0 ? 3 : 0);

  const record: MonthlyRecord = {
    month: state.month,
    revenue: totalRevenue,
    recurringRevenue,
    productRevenue,
    salaries: fixed.salaries,
    rent: fixed.rent,
    adCost: fixed.adCost,
    cogsAndInventory,
    netProfit,
    burnRate,
    endingCash,
    customers: retainedCustomers,
    reputation: state.reputation,
    retentionRate: state.retentionRate,
    fame,
    playerShare: shareResult.playerShare,
    competitorShares: shareResult.competitors.map((c) => ({
      id: c.id,
      name: c.name,
      share: c.marketShare,
    })),
    competitorHeadline: rivalEffect.headline,
    competitorCustomerImpact: rivalBaseDrain > 0 ? -rivalBaseDrain : 0,
  };

  // Update resting, fatigue, and loyalty consequences (改善4)
  const isGrowthOrHigher =
    state.stage === 'growth' || state.stage === 'expansion' || state.stage === 'exit';

  const updatedMembers = state.members.map((m) => {
    if (m.isFounder) {
      return { ...m, fatigue: clamp(m.fatigue - 6, 0, 75), loyalty: 100 };
    }
    if (m.restingMonths > 0) {
      return {
        ...m,
        restingMonths: m.restingMonths - 1,
        fatigue: clamp(m.fatigue - 45, 0, 100),
        monthsWithoutRest: 0,
      };
    }
    const nextNoRest = m.monthsWithoutRest + 1;
    const nextNoRaise = m.monthsWithoutRaise + 1;
    let loyaltyDelta = 0;
    if (m.fatigue >= 70) loyaltyDelta -= 6;
    if (nextNoRest >= 4) loyaltyDelta -= 5;
    if (isGrowthOrHigher && nextNoRaise >= 3) loyaltyDelta -= 5;

    return {
      ...m,
      fatigue: clamp(m.fatigue + 2, 0, 100),
      loyalty: clamp(m.loyalty + loyaltyDelta, 0, 100),
      monthsWithoutRest: nextNoRest,
      monthsWithoutRaise: nextNoRaise,
    };
  });

  // Check funding milestone
  let activeMilestone = state.activeMilestone;
  let valuationPenalty = state.valuationPenalty;
  const achievements = new Set(state.achievements);
  const logs = [...state.recentLog];

  if (activeMilestone) {
    const reached =
      activeMilestone.targetType === 'customers'
        ? retainedCustomers >= activeMilestone.targetValue
        : totalRevenue >= activeMilestone.targetValue;

    if (reached) {
      fame += activeMilestone.rewardFame;
      valuationPenalty = clamp(valuationPenalty + 0.12, 0.7, 1.35);
      achievements.add('milestone_clear');
      logs.unshift(`【マイルストーン達成】${activeMilestone.description}！知名度+${activeMilestone.rewardFame}`);
      activeMilestone = null;
    } else if (state.month >= activeMilestone.deadlineMonth) {
      valuationPenalty = clamp(valuationPenalty - 0.18, 0.65, 1.35);
      logs.unshift('【マイルストーン未達】期限切れにより次回評価額が下がります…');
      activeMilestone = null;
    }
  }

  // Rotate trend
  let currentTrendAxisA = state.currentTrendAxisA;
  let nextTrendAxisA = state.nextTrendAxisA;
  let trendMonthsLeft = state.trendMonthsLeft - 1;
  const availA = getAvailableAxisA({ ...state, fame });
  if (trendMonthsLeft <= 0) {
    currentTrendAxisA = nextTrendAxisA;
    const others = availA.filter((a) => a.id !== currentTrendAxisA);
    nextTrendAxisA = others[Math.floor(rng() * others.length)]?.id ?? availA[0].id;
    trendMonthsLeft = 2;
    const newTrendLabel = availA.find((a) => a.id === currentTrendAxisA)?.label ?? '';
    logs.unshift(`【流行変化】今期の流行は「${newTrendLabel}」に移りました！`);
  }

  // Rotate macro environment
  let environment = { ...state.environment, monthsRemaining: state.environment.monthsRemaining - 1 };
  if (environment.monthsRemaining <= 0) {
    const nextEnv = MACRO_ENVIRONMENTS[Math.floor(rng() * MACRO_ENVIRONMENTS.length)];
    environment = { ...nextEnv, monthsRemaining: 2 + Math.floor(rng() * 2) };
    if (nextEnv.id !== 'steady_market') {
      logs.unshift(`【市場動向】${nextEnv.title}`);
    }
  }

  const nextMonth = state.month + 1;
  const newHistory = [...state.history, record];
  const queue: ActiveModal[] = [...state.eventQueue];

  // Bankruptcy check
  if (endingCash <= 0) {
    return {
      ...state,
      phase: 'decision',
      monthElapsedSec: 0,
      cash: endingCash,
      customers: retainedCustomers,
      fame,
      members: updatedMembers,
      competitors: shareResult.competitors,
      playerMarketShare: shareResult.playerShare,
      industryNews: rivalEffect.headline,
      history: newHistory,
      pendingSettlement: record,
      activeModal: 'gameover',
      eventQueue: [],
      recentLog: ['資金が尽きてしまいました…倒産（ゲームオーバー）', ...logs].slice(0, 16),
    };
  }

  let pendingQuarterly: MonthlyRecord[] | null = state.pendingQuarterly;
  let pendingAward: AwardResult | null = state.pendingAward;
  let pendingAnnualUnlock: AnnualUnlockNotice | null = state.pendingAnnualUnlock;
  let pendingIpoReview: IpoReviewResult | null = state.pendingIpoReview;
  let cashAfterBonus = endingCash;
  let pitchAvailableMonth = state.pitchAvailableMonth;
  let overseasUnlocked = state.overseasUnlocked;
  let majorCampaignActive = state.majorCampaignActive;
  let lastMaOfferYear = state.lastMaOfferYear;
  let fastModeUnlocked = state.fastModeUnlocked;
  const unlockedYears = [...state.unlockedYears];

  if (state.month % 3 === 0) {
    pendingQuarterly = newHistory.slice(-3);
    queue.push('quarterly');
  }
  if (state.month % 6 === 0) {
    pitchAvailableMonth = nextMonth;
    queue.push('pitch');
  }

  if (state.month % 12 === 0) {
    const award = pickAnnualAward({ ...state, fame, history: newHistory });
    pendingAward = award;
    cashAfterBonus += award.prizeCash;
    fame += award.fameGain;
    if (award.won) achievements.add('award_winner');
    queue.push('award');

    const nextYear = getGameYear(nextMonth);
    if (nextYear >= 2 && nextYear <= 9 && !unlockedYears.includes(nextYear)) {
      const unlockDef = ANNUAL_UNLOCKS[state.companyType].find((u) => u.year === nextYear);
      if (unlockDef) {
        unlockedYears.push(nextYear);
        if (nextYear === 6) {
          overseasUnlocked = true;
        }
        if (nextYear === 9) {
          majorCampaignActive = true;
          fame += 60;
        }
        pendingAnnualUnlock = {
          year: unlockDef.year,
          title: unlockDef.title,
          desc: unlockDef.desc,
          effectSummary: unlockDef.effectSummary,
        };
        logs.unshift(`【${nextYear}年目解禁】${unlockDef.title}`);
        queue.push('annual_unlock');
      }
    }
  }

  // Evaluate 10th-Year December IPO Review (Month 120 ONLY!) & Year 8+ M&A Offer
  const tempStateForVal: GameState = {
    ...state,
    month: nextMonth,
    cash: cashAfterBonus,
    customers: retainedCustomers,
    fame,
    overseasUnlocked,
    majorCampaignActive,
    playerMarketShare: shareResult.playerShare,
    history: newHistory,
    valuationPenalty,
  };
  const val = calculateValuation(tempStateForVal);
  const currentYear = getGameYear(state.month);

  if (state.month === IPO_REVIEW_MONTH && !state.hasCleared) {
    pendingIpoReview = evaluateIpoReview(tempStateForVal);
    fastModeUnlocked = true;
    queue.push('ipo_review');
  } else if (
    !state.hasCleared &&
    currentYear >= MA_UNLOCK_YEAR &&
    state.month < IPO_REVIEW_MONTH &&
    lastMaOfferYear < currentYear &&
    (state.stage === 'expansion' || state.stage === 'growth') &&
    val >= cfg.exitValuationTarget * 0.65
  ) {
    lastMaOfferYear = currentYear;
    queue.push('exit_offer');
  }

  // Loyalty <= 30 Rival Poaching / Transfer Event check (改善4)
  let pendingEvent = state.pendingEvent;
  const lowLoyaltyMembers = updatedMembers.filter(
    (m) => !m.isFounder && m.loyalty <= 30 && m.restingMonths === 0,
  );
  if (lowLoyaltyMembers.length > 0 && !pendingEvent) {
    const target = lowLoyaltyMembers.sort((a, b) => a.loyalty - b.loyalty)[0];
    const poachChance = target.loyalty <= 15 ? 0.85 : 0.55;
    if (rng() < poachChance) {
      const rival = shareResult.competitors[rng() < 0.5 ? 0 : 1];
      pendingEvent = buildPoachOrQuitEvent(target, rival);
      queue.push('event');
    }
  }

  let nextState: GameState = {
    ...state,
    month: nextMonth,
    phase: 'decision', // Return cleanly to paused Decision Phase for the new month!
    monthElapsedSec: 0,
    devInterventionsLeft: 2,
    bugRisk: 0.22,
    cash: cashAfterBonus,
    customers: retainedCustomers,
    fame,
    overseasUnlocked,
    majorCampaignActive,
    unlockedYears,
    lastMaOfferYear,
    fastModeUnlocked,
    members: updatedMembers,
    competitors: shareResult.competitors,
    playerMarketShare: shareResult.playerShare,
    industryNews: rivalEffect.headline,
    pendingCompetitorEffect: rivalEffect,
    history: newHistory,
    currentTrendAxisA,
    nextTrendAxisA,
    trendMonthsLeft,
    environment,
    activeMilestone,
    valuationPenalty,
    pitchAvailableMonth,
    achievements: Array.from(achievements),
    pendingSettlement: record,
    pendingQuarterly,
    pendingAward,
    pendingAnnualUnlock,
    pendingIpoReview,
    pendingEvent,
    totalRevenueAccum: state.totalRevenueAccum + recurringRevenue,
    consecutiveProfitMonths: netProfit > 0 ? state.consecutiveProfitMonths + 1 : 0,
    activeModal: state.activeModal ?? 'settlement',
    eventQueue: state.activeModal ? [...queue, 'settlement'] : queue,
    recentLog: [rivalEffect.headline, ...logs].slice(0, 16),
  };

  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);
  return nextState;
}

export function pickRandomEvent(state: GameState, isDevEvent: boolean, rng: RngFn = Math.random): GameEvent {
  const pool = CHOICE_EVENTS.filter(
    (e) =>
      (e.category === 'common' || e.category === state.companyType) &&
      (isDevEvent ? true : !e.isDevEvent),
  );
  // Prioritize 2-choice dilemma events (~65% of the time) for engaging risk/reward tension
  const dilemmas = pool.filter((e) => e.isDilemma && !state.seenEvents.includes(e.id));
  if (dilemmas.length > 0 && rng() < 0.65) {
    return dilemmas[Math.floor(rng() * dilemmas.length)];
  }
  const unseen = pool.filter((e) => !state.seenEvents.includes(e.id));
  const candidates = unseen.length > 0 ? unseen : pool;
  return candidates[Math.floor(rng() * candidates.length)];
}

export function advanceSimulation(
  state: GameState,
  realDeltaSec: number,
  rng: RngFn = Math.random,
): GameState {
  if (realDeltaSec <= 0) return state;
  // 改善1: Decision phase strictly freezes game clock!
  if (state.phase !== 'developing') return state;
  if (state.activeModal !== null) return state;

  const simSec = realDeltaSec * state.speed;
  let nextState: GameState = {
    ...state,
    monthElapsedSec: state.monthElapsedSec + simSec,
  };

  if (nextState.activeProjects.length > 0) {
    const updatedProjects: ActiveProject[] = [];
    const completedProjects: ActiveProject[] = [];
    let triggeredDevEvent: GameEvent | null = null;

    for (const proj of nextState.activeProjects) {
      const team = getAssignedMembers(nextState, proj);
      const avgSpeed =
        team.reduce((sum, m) => {
          const pm = PERSONALITY_META[m.personality];
          const fatigueFactor = m.fatigue >= 80 ? 0.55 : m.fatigue >= 55 ? 0.78 : 1.0;
          const loyaltyFactor = m.loyalty <= 30 ? 0.78 : 1.0;
          return sum + m.speed * pm.speedBonus * fatigueFactor * loyaltyFactor;
        }, 0) / Math.max(1, team.length);

      const avgSkill =
        team.reduce((sum, m) => {
          const pm = PERSONALITY_META[m.personality];
          const fatigueFactor = m.fatigue >= 80 ? 0.65 : m.fatigue >= 55 ? 0.85 : 1.0;
          return sum + m.skill * pm.qualityBonus * fatigueFactor;
        }, 0) / Math.max(1, team.length);

      // Tuned to finish in ~40-45 sim seconds normally, or ~20-22s in post-clear Fast Mode!
      const devDuration = getDevPhaseDurationSec(nextState);
      const fastModeScale = DEV_PHASE_DURATION_SEC / devDuration;
      const crunchBoost = proj.deathMarch ? 1.25 : 1.0;
      const progressPerSec =
        (1.65 + avgSpeed / 65) *
        (team.length >= 3 ? 1.15 : team.length === 2 ? 1.06 : 0.96) *
        crunchBoost *
        fastModeScale;
      const deltaProg = progressPerSec * simSec;
      const newProg = Math.min(100, proj.progress + deltaProg);

      const qualityGain = (avgSkill / 110) * deltaProg * 0.75;
      const appealGain = ((avgSkill * 0.5 + avgSpeed * 0.5) / 110) * deltaProg * 0.72;

      const updated: ActiveProject = {
        ...proj,
        progress: newProg,
        qualityScore: proj.qualityScore + qualityGain,
        appealScore: proj.appealScore + appealGain,
      };

      // Mid-dev dilemma/event around 48% progress
      if (!updated.midEventTriggered && updated.progress >= 48 && updated.progress < 96 && !triggeredDevEvent) {
        updated.midEventTriggered = true;
        if (rng() < 0.85) {
          triggeredDevEvent = pickRandomEvent(nextState, true, rng);
        }
      }

      if (updated.progress >= 100 || nextState.monthElapsedSec >= devDuration) {
        completedProjects.push({ ...updated, progress: 100 });
      } else {
        updatedProjects.push(updated);
      }
    }

    nextState = {
      ...nextState,
      activeProjects: updatedProjects,
    };

    if (triggeredDevEvent && completedProjects.length === 0) {
      nextState = {
        ...nextState,
        pendingEvent: triggeredDevEvent,
        seenEvents: [...nextState.seenEvents.slice(-25), triggeredDevEvent.id],
        activeModal: 'event',
      };
    }

    for (const done of completedProjects) {
      const res = completeProjectRelease(nextState, done, rng);
      nextState = res.nextState;
    }
  }

  // When dev phase finishes (all projects completed or devDuration reached), run Monthly Settlement & return to Decision Phase
  const devDurationEnd = getDevPhaseDurationSec(nextState);
  if (
    nextState.activeProjects.length === 0 ||
    nextState.monthElapsedSec >= devDurationEnd
  ) {
    nextState = processMonthlySettlement(nextState, rng);
  }

  return nextState;
}

export function resolveEventChoice(
  state: GameState,
  choice: EventChoice,
  rng: RngFn = Math.random,
): GameState {
  const ev = state.pendingEvent;
  if (!ev) return state;

  // Determine whether risky dilemma branch triggered an accident!
  const wasAccident =
    typeof choice.riskChance === 'number' &&
    choice.riskEffects !== undefined &&
    rng() < choice.riskChance;

  const eff: EventEffectBundle = wasAccident ? choice.riskEffects! : choice.effects;
  const outcomeText = wasAccident ? (choice.riskOutcomeText ?? choice.outcomeText) : choice.outcomeText;
  const deltas: string[] = [];

  let cash = state.cash;
  let reputation = state.reputation;
  let customers = state.customers;
  let fame = state.fame;
  let retentionRate = state.retentionRate;
  let bugRisk = state.bugRisk;
  let members = [...state.members];
  let activeProjects = [...state.activeProjects];
  let competitors = [...state.competitors];
  let playerMarketShare = state.playerMarketShare;
  let industryNews = state.industryNews;

  if (eff.cash) {
    cash = Math.max(0, cash + eff.cash);
    deltas.push(`資金 ${eff.cash > 0 ? '+' : ''}${eff.cash}万円`);
  }
  if (eff.reputation) {
    reputation = Math.round(clamp(reputation + eff.reputation, 1.0, 5.0) * 10) / 10;
    deltas.push(`評判 ${eff.reputation > 0 ? '+' : ''}${eff.reputation.toFixed(2)}`);
  }
  if (eff.customers) {
    customers = Math.max(0, customers + eff.customers);
    const label = COMPANY_TYPES[state.companyType].customerLabel;
    deltas.push(`${label} ${eff.customers > 0 ? '+' : ''}${eff.customers}`);
  }
  if (eff.fame) {
    fame = Math.max(0, fame + eff.fame);
    deltas.push(`知名度 ${eff.fame > 0 ? '+' : ''}${eff.fame}`);
  }
  if (eff.retention) {
    retentionRate = clamp(retentionRate + eff.retention, 35, 98);
    deltas.push(`${COMPANY_TYPES[state.companyType].retentionLabel} ${eff.retention > 0 ? '+' : ''}${eff.retention}%`);
  }
  if (eff.fatigue) {
    members = members.map((m) => ({
      ...m,
      fatigue: clamp(m.fatigue + eff.fatigue!, 0, m.isFounder ? 75 : 100),
    }));
    deltas.push(`全員の疲労 ${eff.fatigue > 0 ? '+' : ''}${eff.fatigue}`);
  }
  if (eff.loyalty) {
    members = members.map((m) =>
      m.isFounder ? m : { ...m, loyalty: clamp(m.loyalty + eff.loyalty!, 0, 100) },
    );
    deltas.push(`忠誠度 ${eff.loyalty > 0 ? '+' : ''}${eff.loyalty}`);
  }
  if (eff.bugRiskDelta) {
    bugRisk = clamp(Math.round((bugRisk + eff.bugRiskDelta) * 100) / 100, 0.03, 0.65);
    deltas.push(`バグ率 ${eff.bugRiskDelta > 0 ? '+' : ''}${Math.round(eff.bugRiskDelta * 100)}%`);
  }
  if ((eff.projectQuality || eff.projectProgress) && activeProjects.length > 0) {
    activeProjects = activeProjects.map((p, idx) =>
      idx === 0
        ? {
            ...p,
            qualityScore: Math.max(10, p.qualityScore + (eff.projectQuality ?? 0)),
            progress: clamp(p.progress + (eff.projectProgress ?? 0), 5, 98),
          }
        : p,
    );
    if (eff.projectQuality) deltas.push(`開発品質 ${eff.projectQuality > 0 ? '+' : ''}${eff.projectQuality}`);
    if (eff.projectProgress) deltas.push(`開発進捗 ${eff.projectProgress > 0 ? '+' : ''}${eff.projectProgress}%`);
  }
  if (eff.leaveMemberId) {
    const leaving = members.find((m) => m.id === eff.leaveMemberId);
    members = members.filter((m) => m.id !== eff.leaveMemberId);
    // Transfer to rival boosts competitor devSpeed & updates Industry News Ticker! (改善4)
    if (eff.transferToCompetitorId && leaving) {
      const rival = competitors.find((c) => c.id === eff.transferToCompetitorId);
      const speedBoost = Math.max(8, Math.round(leaving.speed * 0.22));
      competitors = competitors.map((c) =>
        c.id === eff.transferToCompetitorId
          ? {
              ...c,
              devSpeed: Math.min(120, c.devSpeed + speedBoost),
              recruitedExMembers: [...(c.recruitedExMembers ?? []), leaving.name],
            }
          : c,
      );
      const norm = normalizeMarketShares(playerMarketShare - 2, competitors, eff.transferToCompetitorId, 3);
      playerMarketShare = norm.playerShare;
      competitors = norm.competitors;
      if (rival) {
        industryNews = `【衝撃移籍】元自社の${leaving.name}が${rival.name}へ移籍！開発スピード+${speedBoost}『${rival.catchphrase}』と${rival.ceoName}社長`;
        deltas.push(`${leaving.name}が${rival.name}へ移籍（競合速度+${speedBoost}）`);
      }
    } else {
      deltas.push(`${ev.targetMemberName ?? 'メンバー'}が退職`);
    }
  }
  if (eff.salaryRaise && ev.targetMemberName) {
    members = members.map((m) =>
      m.name === ev.targetMemberName
        ? { ...m, salary: m.salary + eff.salaryRaise!, monthsWithoutRaise: 0 }
        : m,
    );
    deltas.push(`${ev.targetMemberName}の月給 +${eff.salaryRaise}万円`);
  }

  let nextState: GameState = {
    ...state,
    cash,
    reputation,
    customers,
    fame,
    retentionRate,
    bugRisk,
    members,
    activeProjects,
    competitors,
    playerMarketShare,
    industryNews,
    pendingEventOutcome: {
      eventTitle: ev.title,
      choiceLabel: choice.label,
      outcomeText,
      wasAccident,
      deltas,
    },
    recentLog: [
      `【イベント】${ev.title} → ${choice.label}${wasAccident ? '（事故発生！）' : ''}`,
      ...state.recentLog.slice(0, 14),
    ],
  };

  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);
  return nextState;
}

export function closeCurrentModal(state: GameState): GameState {
  const [nextQueued, ...restQueue] = state.eventQueue;
  const unlockFastOnClose = state.activeModal === 'ipo_review';
  return {
    ...state,
    fastModeUnlocked: state.fastModeUnlocked || unlockFastOnClose,
    pendingEvent: state.activeModal === 'event' ? null : state.pendingEvent,
    pendingEventOutcome: state.activeModal === 'event' ? null : state.pendingEventOutcome,
    pendingRelease: state.activeModal === 'release' ? null : state.pendingRelease,
    pendingSettlement: state.activeModal === 'settlement' ? null : state.pendingSettlement,
    pendingQuarterly: state.activeModal === 'quarterly' ? null : state.pendingQuarterly,
    pendingAward: state.activeModal === 'award' ? null : state.pendingAward,
    pendingAnnualUnlock: state.activeModal === 'annual_unlock' ? null : state.pendingAnnualUnlock,
    pendingIpoReview: state.activeModal === 'ipo_review' ? null : state.pendingIpoReview,
    activeModal: nextQueued ?? null,
    eventQueue: restQueue,
  };
}

export function hireCandidate(state: GameState, candidateId: string): GameState {
  if (state.members.length >= getMaxMembers(state)) return state;
  if (state.recruitedIds.includes(candidateId)) return state;
  const tmpl = CANDIDATE_POOL.find((c) => c.id === candidateId);
  if (!tmpl) return state;
  if (state.cash < tmpl.hiringFee) return state;

  const newMember: Member = {
    ...tmpl,
    level: 1,
    exp: 0,
    fatigue: 0,
    loyalty: getInitialLoyaltyForPersonality(tmpl.personality),
    monthsWithoutRest: 0,
    monthsWithoutRaise: 0,
    restingMonths: 0,
  };

  const nextState: GameState = {
    ...state,
    cash: state.cash - tmpl.hiringFee,
    members: [...state.members, newMember],
    recruitedIds: [...state.recruitedIds, candidateId],
    recentLog: [
      `${tmpl.name}（${COMPANY_TYPES[state.companyType].roleNames[tmpl.role]}・忠誠度${newMember.loyalty}）を採用しました！`,
      ...state.recentLog.slice(0, 14),
    ],
  };

  return evaluateStageAndAchievements(nextState);
}

// 改善4: Trade-off loyalty recovery #1 — Special Paid Leave (slows month's dev, recovers fatigue + loyalty)
export function giveMemberRest(state: GameState, memberId: string): GameState {
  const target = state.members.find((m) => m.id === memberId);
  if (!target || target.isFounder || target.restingMonths > 0) return state;
  return {
    ...state,
    members: state.members.map((m) =>
      m.id === memberId
        ? {
            ...m,
            restingMonths: 1,
            fatigue: clamp(m.fatigue - 30, 0, 100),
            loyalty: clamp(m.loyalty + 18, 0, 100),
            monthsWithoutRest: 0,
          }
        : m,
    ),
    recentLog: [
      `${target.name}に特別休暇を付与（今月開発離脱／忠誠度+18・疲労回復）`,
      ...state.recentLog.slice(0, 14),
    ],
  };
}

// 改善4: Trade-off loyalty recovery #2 — Salary Raise (burns cash & increases fixed cost -> shortens runway)
export function giveMemberRaise(state: GameState, memberId: string): GameState {
  const target = state.members.find((m) => m.id === memberId);
  if (!target || target.isFounder) return state;
  const upfrontCost = 15;
  const salaryAdd = 6;
  if (state.cash < upfrontCost) return state;

  return {
    ...state,
    cash: state.cash - upfrontCost,
    members: state.members.map((m) =>
      m.id === memberId
        ? {
            ...m,
            salary: m.salary + salaryAdd,
            loyalty: clamp(m.loyalty + 22, 0, 100),
            monthsWithoutRaise: 0,
          }
        : m,
    ),
    recentLog: [
      `${target.name}を昇給！（資金-${upfrontCost}万・月給+${salaryAdd}万／忠誠度+22）`,
      ...state.recentLog.slice(0, 14),
    ],
  };
}

export function dismissMember(state: GameState, memberId: string): GameState {
  const target = state.members.find((m) => m.id === memberId);
  if (!target || target.isFounder) return state;
  return {
    ...state,
    members: state.members.filter((m) => m.id !== memberId),
    activeProjects: state.activeProjects.map((p) => {
      const nextAssigned = { ...p.assignedIds };
      (Object.keys(nextAssigned) as MemberRole[]).forEach((role) => {
        if (nextAssigned[role] === memberId) delete nextAssigned[role];
      });
      return { ...p, assignedIds: nextAssigned };
    }),
    recentLog: [`${target.name}が退社しました。`, ...state.recentLog.slice(0, 14)],
  };
}

export function executePitch(state: GameState, optionId: PitchOption['id']): GameState {
  const option = getPitchOptions(state).find((o) => o.id === optionId);
  if (!option) return state;

  if (option.id === 'skip') {
    return closeCurrentModal({
      ...state,
      pitchAvailableMonth: state.month + 6,
      recentLog: ['今回の資金調達は見送りました。', ...state.recentLog.slice(0, 14)],
    });
  }

  let nextState: GameState = {
    ...state,
    cash: state.cash + option.amount,
    fundingRound: state.fundingRound + 1,
    activeMilestone: option.milestone,
    pitchAvailableMonth: state.month + 6,
    fame: state.fame + 10,
    recentLog: [
      `【資金調達】${option.amount.toLocaleString()}万円を調達！目標：${option.milestone?.description}`,
      ...state.recentLog.slice(0, 14),
    ],
  };
  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);
  return closeCurrentModal(nextState);
}

export function executeExit(state: GameState, exitType: 'ipo' | 'ma'): GameState {
  const val = calculateValuation(state);
  const bonusCash = exitType === 'ipo' ? Math.round(val * 0.25) : Math.round(val * 0.4);
  let nextState: GameState = {
    ...state,
    stage: 'exit',
    hasCleared: true,
    exitType,
    fastModeUnlocked: true,
    fastModeEnabled: true,
    activeModal: 'exit_offer',
    pendingIpoReview: null,
    eventQueue: [],
    cash: state.cash + bonusCash,
    fame: state.fame + 120,
    recentLog: [
      exitType === 'ipo'
        ? `🎉 念願のIPO（新規株式上場）を達成！高速モード（約22秒）が解禁されました！`
        : `🎉 大手企業による買収（M&A）が成立！高速モード（約22秒）が解禁されました！`,
      ...state.recentLog.slice(0, 14),
    ],
  };
  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);
  return nextState;
}

export function buildCarryOverFromState(
  state: GameState,
  existing?: NewGamePlusCarryOver | null,
): NewGamePlusCarryOver {
  const mergedCombos = {
    ...(existing?.discoveredCombosByType ?? {}),
    [state.companyType]: {
      ...(existing?.discoveredCombosByType?.[state.companyType] ?? {}),
      ...state.discoveredCombos,
    },
  };
  const mergedAchievements = Array.from(
    new Set([...(existing?.unlockedAchievements ?? []), ...state.achievements]),
  );
  const clearedTypes = Array.from(
    new Set([...(existing?.clearedTypes ?? []), ...(state.hasCleared ? [state.companyType] : [])]),
  );

  return {
    playthroughCount: Math.max(existing?.playthroughCount ?? 0, state.playthroughCount),
    bonusCash: Math.min(400, (existing?.bonusCash ?? 0) + 150),
    bonusFame: Math.min(120, (existing?.bonusFame ?? 0) + 35),
    unlockedAchievements: mergedAchievements,
    discoveredCombosByType: mergedCombos,
    clearedTypes,
  };
}

export function applyOfflineTimeCompensation(
  state: GameState,
  nowMs: number,
  rng: RngFn = Math.random,
): GameState {
  // Decision phase or open modal keeps exact state with clock frozen
  if (state.phase !== 'developing' || state.activeModal !== null) {
    return { ...state, lastSavedAt: nowMs };
  }
  const elapsedSec = Math.max(0, (nowMs - state.lastSavedAt) / 1000);
  if (elapsedSec < 1) {
    return { ...state, lastSavedAt: nowMs };
  }
  const maxRealSec = getDevPhaseDurationSec(state) / state.speed;
  const cappedSec = Math.min(elapsedSec, maxRealSec);

  let current = state;
  let remaining = cappedSec;
  while (remaining > 0 && current.phase === 'developing' && current.activeModal === null) {
    const step = Math.min(remaining, 1.5);
    current = advanceSimulation(current, step, rng);
    remaining -= step;
  }

  return {
    ...current,
    lastSavedAt: nowMs,
  };
}

export function getNextGuideAction(state: GameState): {
  text: string;
  targetDock: 'plan' | 'team' | 'recruit' | 'finance' | 'menu' | null;
  urgent?: boolean;
} {
  const runway = calculateRunway(state);
  const maxMembers = getMaxMembers(state);
  const year = getGameYear(state.month);
  const lowLoyalty = state.members.find((m) => !m.isFounder && m.loyalty <= 35 && m.restingMonths === 0);
  const tiredMember = state.members.find((m) => !m.isFounder && m.fatigue >= 72 && m.restingMonths === 0);

  if (state.phase === 'developing') {
    const active = state.activeProjects[0];
    return {
      text: active
        ? `開発中「${active.name}」(${Math.round(active.progress)}%) 介入残り${state.devInterventionsLeft}回`
        : '開発進行中！介入ボタンや倍速を活用しよう',
      targetDock: null,
    };
  }

  // Decision Phase (clock paused)
  if (lowLoyalty) {
    return {
      text: `危険！${lowLoyalty.name}の忠誠度${lowLoyalty.loyalty}！昇給か休暇を`,
      targetDock: 'team',
      urgent: true,
    };
  }
  if (runway.months !== null && runway.months < 2.5 && state.month >= state.pitchAvailableMonth) {
    return {
      text: '資金ピンチ！ピッチで調達しよう',
      targetDock: 'finance',
      urgent: true,
    };
  }
  if (state.activeProjects.length === 0) {
    if (state.products.length === 0) {
      return {
        text: '10年末IPOを目指し、最初の企画で開発スタート！',
        targetDock: 'plan',
      };
    }
    if (year === 10 && !state.hasCleared) {
      const leftMonths = Math.max(1, IPO_REVIEW_MONTH - state.month + 1);
      return {
        text: `最終10年目！IPO審査まであと${leftMonths}ヶ月・企画しよう`,
        targetDock: 'plan',
      };
    }
    return {
      text: `${year}年目の経営判断：今月の企画を決めて開発開始！`,
      targetDock: 'plan',
    };
  }
  if (tiredMember) {
    return {
      text: `${tiredMember.name}が疲労！特別休暇で回復を`,
      targetDock: 'team',
      urgent: true,
    };
  }
  if (state.members.length < Math.min(3, maxMembers) && state.cash >= 220) {
    return {
      text: '仲間を採用して開発力を上げよう！',
      targetDock: 'recruit',
    };
  }
  return {
    text: '準備完了！オフィス画面から開発スタート',
    targetDock: 'plan',
  };
}

export function exportSaveString(state: GameState): string {
  const json = JSON.stringify({ ...state, lastSavedAt: Date.now() });
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `SUI1:${btoa(binary)}`;
}

export function importSaveString(raw: string): { ok: true; state: GameState } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('SUI1:')) {
    return { ok: false, error: 'セーブ文字列の形式が正しくありません（SUI1: で始まる必要があります）。' };
  }
  try {
    const b64 = trimmed.slice(5);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<GameState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.companyType ||
      !COMPANY_TYPES[parsed.companyType] ||
      typeof parsed.cash !== 'number' ||
      typeof parsed.month !== 'number' ||
      !Array.isArray(parsed.members)
    ) {
      return { ok: false, error: 'セーブデータが破損しているか、必須項目が不足しています。' };
    }
    const migrated = migrateGameState(parsed);
    return {
      ok: true,
      state: {
        ...migrated,
        lastSavedAt: Date.now(),
      },
    };
  } catch {
    return { ok: false, error: 'セーブ文字列の読み込みに失敗しました。文字欠けがないか確認してください。' };
  }
}

export function setGameSpeed(state: GameState, speed: GameSpeed): GameState {
  return { ...state, speed };
}
