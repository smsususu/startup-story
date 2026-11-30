import {
  AD_PLANS,
  ANNUAL_UNLOCKS,
  BUSINESS_LAUNCH_COSTS,
  BUSINESS_UNIT_NAMES,
  BUSINESS_UNLOCK_YEARS,
  COMPANY_TYPES,
  DEV_PHASE_DURATION_SEC,
  FAME_UNLOCKS,
  FAST_DEV_PHASE_DURATION_SEC,
  IPO_REVIEW_MONTH,
  MA_UNLOCK_YEAR,
  MAX_BUSINESSES,
  OFFICE_LEVELS,
  RECEIVABLE_RATIOS,
  SOCIAL_INSURANCE_RATE,
  STAGE_YEAR_GATES,
  evaluateSynergy,
  generateAutoProductName,
  generateNeutralCompanyName,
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
  ActiveView,
  AnnualUnlockNotice,
  AwardResult,
  BusinessPLRecord,
  BusinessUnit,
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
  ApprovalQueueItem,
  BankLoan,
  DirectorMonthlyReport,
  DirectorPolicy,
  WeeklyBusinessLine,
  WeeklyProjectProgressItem,
  WeeklyReport,
} from './types';
import {
  BusinessMaturityStatus,
  appendDirectorWeeklyReportLine,
  executeDirectorAutoManagement,
  executeDirectorWeeklyStep,
  generateMonthlyApprovalItems,
  getBusinessDirectorMember,
  getBusinessMaturityStatus,
  isBusinessDelegatedActive,
  isMinorEventForDirector,
} from './directors';
import {
  BankUnderwritingSummary,
  ECONOMY_CYCLE_META,
  advanceEconomyCycle,
  calculateEquityDilution,
  calculateMonthlyLoanService,
  createInitialEconomyCycle,
  decayBusinessProductsFreshness,
  getBankLoanUnderwriting,
  getBusinessFreshness,
  getCandidateHiringTier,
  getComboCurrentFreshness,
  getEconomyNewsHeadline,
  getEquityControlStatus,
  getEquityIpoDelta,
  getFreshnessRevenueMult,
  getMemberEffectiveMultiplier,
  getMonthlyLoanObligationPreview,
  getOnboardingConfig,
  getProductFreshnessValue,
  getTotalDebt,
  sanitizeEconomyCycle,
} from './realism';
import {
  calculateScandalSpillover,
  getCompanyBrandMetrics,
  getEffectiveHiringFee,
  getMediaReferralPreview,
  maybeCreateCompanyCrisisApproval,
} from './synergyAndCrisis';
import {
  ACQUISITION_REFRESH_INTERVAL_MONTHS,
  buildAcquiredBusinessUnit,
  canAcquireAnyBusiness,
  canAcquireCandidate,
  generateAcquisitionMarket,
  getAcquisitionEconomyMeta,
  getAcquisitionPrice,
  getIntegrationStatus,
  sanitizeAcquisitionMarket,
} from './acquisition';
import {
  HEADHUNT_FAME_GAIN,
  getLegendaryCandidateById,
  isLegendaryCandidateUnlocked,
} from './headhunting';

export const SAVE_VERSION = 8;
export const WEEKLY_INTERVENTIONS_PER_WEEK = 1;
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

// ============================================================
// Multi-Business Unit Helpers (事業制・第1段階)
// ============================================================

export function getActiveBusiness(state: GameState): BusinessUnit {
  return state.businesses.find((b) => b.id === state.activeBusinessId) ?? state.businesses[0];
}

export function getTotalAccountsReceivable(state: GameState): number {
  return state.businesses.reduce((sum, b) => sum + Math.max(0, Math.round(b.accountsReceivable ?? 0)), 0);
}

export function getTotalMemberCount(state: GameState): number {
  return state.businesses.reduce((sum, b) => sum + b.members.length, 0);
}

export function hasAnyQueuedProject(state: GameState): boolean {
  return state.businesses.some((b) => b.activeProjects.length > 0);
}

export function hasAnyActiveDelegatedBusiness(state: GameState): boolean {
  return state.businesses.some((b) => isBusinessDelegatedActive(b));
}

export function canStartDevelopmentPhase(state: GameState): boolean {
  return hasAnyQueuedProject(state) || hasAnyActiveDelegatedBusiness(state);
}

export function getBusinessMaturity(state: GameState, businessId: string): BusinessMaturityStatus | null {
  const biz = state.businesses.find((b) => b.id === businessId);
  if (!biz) return null;
  const estRecurring = estimateBusinessRecurringRevenue(biz, state);
  return getBusinessMaturityStatus(biz, state, estRecurring);
}

export function calculateBusinessSalePrice(biz: BusinessUnit, state: GameState): number {
  const val = calculateBusinessValuation(biz, state);
  return Math.max(200, Math.round(val * 0.85));
}

export function getMaxBusinessCount(state: GameState): number {
  const year = getGameYear(state.month);
  let unlocked = 1;
  for (let i = 1; i < BUSINESS_UNLOCK_YEARS.length; i++) {
    if (year >= BUSINESS_UNLOCK_YEARS[i]) unlocked = i + 1;
  }
  return Math.min(MAX_BUSINESSES, Math.max(unlocked, state.businesses.length));
}

export function getNextBusinessUnlockYear(state: GameState): number | null {
  if (state.businesses.length >= MAX_BUSINESSES) return null;
  return BUSINESS_UNLOCK_YEARS[state.businesses.length] ?? null;
}

export function getNextBusinessLaunchCost(state: GameState): number {
  return BUSINESS_LAUNCH_COSTS[state.businesses.length] ?? 3000;
}

export function getUnopenedBusinessTypes(state: GameState): CompanyTypeId[] {
  const opened = new Set(state.businesses.map((b) => b.type));
  return (['saas', 'food', 'media', 'ec'] as CompanyTypeId[]).filter((t) => !opened.has(t));
}

export function canLaunchNewBusiness(state: GameState): boolean {
  if (state.phase !== 'decision') return false;
  if (state.businesses.length >= getMaxBusinessCount(state)) return false;
  if (getUnopenedBusinessTypes(state).length === 0) return false;
  return state.cash >= getNextBusinessLaunchCost(state);
}

export function syncActiveBusinessMirrors(state: GameState): GameState {
  const active = getActiveBusiness(state);
  if (!active) return state;

  const totalCustomers = state.businesses.reduce((sum, b) => sum + b.customers, 0);
  // Weighted average reputation across businesses (brand reputation)
  const totalWeight = state.businesses.reduce((sum, b) => sum + Math.max(100, b.customers), 0);
  const weightedRep =
    totalWeight > 0
      ? state.businesses.reduce((sum, b) => sum + b.reputation * Math.max(100, b.customers), 0) / totalWeight
      : active.reputation;
  const companyRep = Math.round(clamp(weightedRep, 1.0, 5.0) * 10) / 10;

  return {
    ...state,
    activeBusinessId: active.id,
    companyType: active.type,
    customers: totalCustomers,
    reputation: companyRep,
    retentionRate: active.retentionRate,
    officeLevel: active.officeLevel,
    overseasUnlocked: active.overseasUnlocked,
    members: active.members,
    activeProjects: active.activeProjects,
    products: active.products,
    discoveredCombos: active.discoveredCombos,
    adPlanId: active.adPlanId,
    currentTrendAxisA: active.currentTrendAxisA,
    nextTrendAxisA: active.nextTrendAxisA,
    trendMonthsLeft: active.trendMonthsLeft,
    competitors: active.competitors,
    playerMarketShare: active.marketShare,
    industryNews: active.industryNews,
    pendingCompetitorEffect: active.pendingCompetitorEffect,
  };
}

function updateBusinessById(
  state: GameState,
  businessId: string,
  updater: (biz: BusinessUnit) => BusinessUnit,
): GameState {
  const nextBusinesses = state.businesses.map((b) => (b.id === businessId ? updater(b) : b));
  return syncActiveBusinessMirrors({
    ...state,
    businesses: nextBusinesses,
  });
}

function updateActiveBusiness(state: GameState, updater: (biz: BusinessUnit) => BusinessUnit): GameState {
  const active = getActiveBusiness(state);
  return updateBusinessById(state, active.id, updater);
}

export function selectBusiness(state: GameState, businessId: string): GameState {
  if (!state.businesses.some((b) => b.id === businessId)) return state;
  return syncActiveBusinessMirrors({
    ...state,
    activeBusinessId: businessId,
    activeView: 'office',
  });
}

export function setActiveView(state: GameState, view: ActiveView): GameState {
  return {
    ...state,
    activeView: view,
  };
}

export function dismissMigrationNotice(state: GameState): GameState {
  return {
    ...state,
    migrationNotice: null,
  };
}

export function setActiveBusinessAdPlan(state: GameState, adPlanId: string): GameState {
  if (!isAdPlanUnlocked(state, adPlanId)) return state;
  return updateActiveBusiness(state, (biz) => ({ ...biz, adPlanId }));
}

function createStarterMemberForNewBusiness(type: CompanyTypeId, index: number): Member {
  const cfg = COMPANY_TYPES[type];
  const starters: Record<CompanyTypeId, { name: string; bio: string; hair: string; shirt: string }> = {
    saas: {
      name: '青木 颯',
      bio: '新規SaaS事業の立ち上げ初期メンバー。素早いプロトタイプ開発が得意。',
      hair: '#1e293b',
      shirt: '#2563eb',
    },
    food: {
      name: '赤坂 陽菜',
      bio: '新規フード事業の立ち上げ料理人。味とオペレーションの基礎を支える。',
      hair: '#451a03',
      shirt: '#ea580c',
    },
    media: {
      name: '紫藤 凛',
      bio: '新規メディア事業の立ち上げ編集者。企画と発信で最初のファンを作る。',
      hair: '#3b0764',
      shirt: '#9333ea',
    },
    ec: {
      name: '翠川 匠',
      bio: '新規EC事業の立ち上げ企画担当。商品設計から仕入れまで幅広くこなす。',
      hair: '#064e3b',
      shirt: '#059669',
    },
  };
  const s = starters[type];
  return {
    id: `starter_${type}_${index}`,
    name: s.name,
    role: 'maker',
    skill: 36,
    speed: 38,
    level: 1,
    exp: 0,
    fatigue: 0,
    loyalty: 85,
    monthsWithoutRest: 0,
    monthsWithoutRaise: 0,
    salary: 26,
    hiringFee: 0,
    personality: 'steady',
    bio: s.bio,
    appearance: {
      skin: '#f5cfa0',
      hair: s.hair,
      hairStyle: index % 5,
      shirt: cfg.accentColor,
      accent: s.shirt,
      hat: false,
    },
    restingMonths: 0,
    isFounder: false,
  };
}

export function launchNewBusiness(state: GameState, type: CompanyTypeId): GameState {
  if (state.phase !== 'decision') return state;
  if (state.businesses.length >= getMaxBusinessCount(state)) return state;
  if (state.businesses.some((b) => b.type === type)) return state;

  const cost = getNextBusinessLaunchCost(state);
  if (state.cash < cost) return state;

  const cfg = COMPANY_TYPES[type];
  const initialAxisA = cfg.axisA.filter((a) => a.unlockTier === 0);
  const idx = state.businesses.length + 1;
  const bizId = `biz_${idx}_${type}`;
  const starterMember = createStarterMemberForNewBusiness(type, idx);

  const newBiz: BusinessUnit = {
    id: bizId,
    type,
    name: BUSINESS_UNIT_NAMES[type],
    isPrimary: false,
    openedMonth: state.month,
    customers: 0,
    reputation: 3.0,
    retentionRate: type === 'saas' ? 78 : 54,
    officeLevel: 1,
    overseasUnlocked: state.overseasUnlocked,
    members: [starterMember],
    activeProjects: [],
    products: [],
    discoveredCombos: {},
    adPlanId: 'none',
    currentTrendAxisA: initialAxisA[0].id,
    nextTrendAxisA: initialAxisA[2]?.id ?? initialAxisA[1].id,
    trendMonthsLeft: 2,
    competitors: [], // 2〜4事業目は「市場全体」に対する簡易シェア
    marketShare: 6,
    industryNews: `【新規参入】${state.companyName}が「${BUSINESS_UNIT_NAMES[type]}」を立ち上げ！市場シェア6%から挑戦開始`,
    pendingCompetitorEffect: null,
    accountsReceivable: 0,
    lastMonthRevenue: 0,
    lastMonthProfit: 0,
    lastMonthCashFlow: 0,
    director: null,
    directorPolicy: 'balanced',
    monthlyBudgetCap: 150,
    delegationPaused: false,
    lastDirectorReport: null,
  };

  const nextBusinesses = [...state.businesses, newBiz];
  const nextMarket =
    nextBusinesses.length >= MAX_BUSINESSES
      ? []
      : (state.acquisitionMarket ?? []).filter((c) => c.type !== type);

  let nextState: GameState = syncActiveBusinessMirrors({
    ...state,
    cash: state.cash - cost,
    businesses: nextBusinesses,
    acquisitionMarket: nextMarket,
    activeBusinessId: bizId,
    activeView: 'office',
    fame: state.fame + 20,
    recentLog: [
      `【新規事業開始】「${newBiz.name}」を立ち上げました！（初期投資-${cost.toLocaleString()}万円・初期メンバー${starterMember.name}が合流）`,
      ...state.recentLog.slice(0, 15),
    ],
  });

  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);
  return nextState;
}

function sanitizeBusinessUnit(rawBiz: Partial<BusinessUnit>, idx: number, year: number): BusinessUnit {
  const type: CompanyTypeId =
    rawBiz.type && COMPANY_TYPES[rawBiz.type] ? rawBiz.type : 'saas';
  const cfg = COMPANY_TYPES[type];
  const isPrimary = rawBiz.isPrimary !== undefined ? Boolean(rawBiz.isPrimary) : idx === 0;

  let competitors: BusinessUnit['competitors'] = Array.isArray(rawBiz.competitors)
    ? rawBiz.competitors.map((c) => ({
        ...c,
        recruitedExMembers: c.recruitedExMembers ?? [],
      }))
    : [];

  let marketShare =
    typeof rawBiz.marketShare === 'number' && !Number.isNaN(rawBiz.marketShare)
      ? clamp(Math.round(rawBiz.marketShare), 1, 88)
      : isPrimary
        ? 10
        : 6;

  if (isPrimary) {
    if (competitors.length !== 2) {
      competitors = createInitialCompetitors(type);
    }
    const norm = normalizeMarketShares(marketShare, competitors);
    competitors = norm.competitors;
    marketShare = norm.playerShare;
  }

  const members: Member[] = Array.isArray(rawBiz.members)
    ? rawBiz.members.map((m, mIdx) => ({
        ...m,
        appearance: m.appearance && m.appearance.skin
          ? m.appearance
          : {
              skin: '#f6d0b1',
              hair: m.isFounder ? '#1f2937' : '#3b281c',
              hairStyle: ((mIdx % 4) as 0 | 1 | 2 | 3),
              shirt: m.isFounder ? cfg.accentColor : '#334155',
              accent: '#f59e0b',
              glasses: mIdx % 3 === 1,
              hat: false,
            },
        loyalty:
          typeof m.loyalty === 'number'
            ? clamp(m.loyalty, 0, 100)
            : getInitialLoyaltyForPersonality(m.personality ?? 'steady', !!m.isFounder),
        monthsWithoutRest: typeof m.monthsWithoutRest === 'number' ? m.monthsWithoutRest : 0,
        monthsWithoutRaise: typeof m.monthsWithoutRaise === 'number' ? m.monthsWithoutRaise : 0,
        hiringTier:
          m.hiringTier === 'standard' || m.hiringTier === 'veteran'
            ? m.hiringTier
            : m.isFounder
              ? undefined
              : getCandidateHiringTier(m),
        onboardingMonthsLeft:
          typeof m.onboardingMonthsLeft === 'number' && !m.isFounder
            ? Math.max(0, Math.round(m.onboardingMonthsLeft))
            : 0,
        onboardingTotalMonths:
          typeof m.onboardingTotalMonths === 'number' && !m.isFounder
            ? Math.max(0, Math.round(m.onboardingTotalMonths))
            : 0,
        isLegendary: m.isLegendary ? true : undefined,
        legendaryTitle:
          typeof m.legendaryTitle === 'string' && m.legendaryTitle.length > 0
            ? m.legendaryTitle
            : m.isLegendary
              ? getLegendaryCandidateById(m.id)?.title
              : undefined,
        customSpeechBubbles:
          Array.isArray(m.customSpeechBubbles) && m.customSpeechBubbles.length > 0
            ? m.customSpeechBubbles.filter((s): s is string => typeof s === 'string' && s.length > 0)
            : m.isLegendary
              ? getLegendaryCandidateById(m.id)?.customSpeechBubbles
              : undefined,
      }))
    : [];

  const sanitizedProducts: ReleasedProduct[] = Array.isArray(rawBiz.products)
    ? rawBiz.products.map((p) => ({
        ...p,
        freshness: getProductFreshnessValue(p),
        lastRefreshedMonth:
          typeof p.lastRefreshedMonth === 'number' ? p.lastRefreshedMonth : p.releaseMonth,
      }))
    : [];

  return {
    id: rawBiz.id || `biz_${idx + 1}_${type}`,
    type,
    name: rawBiz.name || BUSINESS_UNIT_NAMES[type],
    isPrimary,
    openedMonth: typeof rawBiz.openedMonth === 'number' ? rawBiz.openedMonth : 1,
    customers: typeof rawBiz.customers === 'number' ? Math.max(0, rawBiz.customers) : 0,
    reputation: typeof rawBiz.reputation === 'number' ? clamp(rawBiz.reputation, 1.0, 5.0) : 3.0,
    retentionRate:
      typeof rawBiz.retentionRate === 'number'
        ? rawBiz.retentionRate
        : type === 'saas'
          ? 78
          : 54,
    officeLevel: rawBiz.officeLevel === 2 || rawBiz.officeLevel === 3 ? rawBiz.officeLevel : 1,
    overseasUnlocked: Boolean(rawBiz.overseasUnlocked || year >= 6),
    members,
    activeProjects: Array.isArray(rawBiz.activeProjects) ? rawBiz.activeProjects : [],
    products: sanitizedProducts,
    discoveredCombos: rawBiz.discoveredCombos ?? {},
    adPlanId: rawBiz.adPlanId ?? 'none',
    currentTrendAxisA: cfg.axisA.some((a) => a.id === rawBiz.currentTrendAxisA)
      ? (rawBiz.currentTrendAxisA as string)
      : cfg.axisA[0].id,
    nextTrendAxisA: cfg.axisA.some((a) => a.id === rawBiz.nextTrendAxisA)
      ? (rawBiz.nextTrendAxisA as string)
      : cfg.axisA[2].id,
    trendMonthsLeft: typeof rawBiz.trendMonthsLeft === 'number' ? rawBiz.trendMonthsLeft : 2,
    competitors,
    marketShare,
    industryNews:
      typeof rawBiz.industryNews === 'string' && rawBiz.industryNews.length > 0
        ? rawBiz.industryNews
        : isPrimary
          ? getInitialNewsHeadline(type, competitors)
          : `${BUSINESS_UNIT_NAMES[type]}が市場シェア拡大へ挑戦中！`,
    pendingCompetitorEffect: rawBiz.pendingCompetitorEffect ?? null,
    accountsReceivable:
      typeof rawBiz.accountsReceivable === 'number' && !Number.isNaN(rawBiz.accountsReceivable)
        ? Math.max(0, Math.round(rawBiz.accountsReceivable))
        : 0,
    lastMonthRevenue: typeof rawBiz.lastMonthRevenue === 'number' ? rawBiz.lastMonthRevenue : 0,
    lastMonthProfit: typeof rawBiz.lastMonthProfit === 'number' ? rawBiz.lastMonthProfit : 0,
    lastMonthCashFlow: typeof rawBiz.lastMonthCashFlow === 'number' ? rawBiz.lastMonthCashFlow : 0,
    director:
      rawBiz.director &&
      typeof rawBiz.director.memberId === 'string' &&
      members.some((m) => m.id === rawBiz.director!.memberId && !m.isFounder)
        ? {
            memberId: rawBiz.director.memberId,
            appointedMonth:
              typeof rawBiz.director.appointedMonth === 'number'
                ? rawBiz.director.appointedMonth
                : 1,
          }
        : null,
    directorPolicy:
      rawBiz.directorPolicy === 'conservative' ||
      rawBiz.directorPolicy === 'balanced' ||
      rawBiz.directorPolicy === 'aggressive'
        ? rawBiz.directorPolicy
        : 'balanced',
    monthlyBudgetCap:
      typeof rawBiz.monthlyBudgetCap === 'number' && !Number.isNaN(rawBiz.monthlyBudgetCap)
        ? clamp(Math.round(rawBiz.monthlyBudgetCap), 0, 1000)
        : 150,
    delegationPaused: Boolean(rawBiz.delegationPaused),
    lastDirectorReport: rawBiz.lastDirectorReport ?? null,
    weeklyAccruedRecurringRev:
      typeof rawBiz.weeklyAccruedRecurringRev === 'number' ? rawBiz.weeklyAccruedRecurringRev : 0,
    weeklyAccruedImmediateCash:
      typeof rawBiz.weeklyAccruedImmediateCash === 'number' ? rawBiz.weeklyAccruedImmediateCash : 0,
    weeklyAccruedNewAR:
      typeof rawBiz.weeklyAccruedNewAR === 'number' ? rawBiz.weeklyAccruedNewAR : 0,
    weeklyAccruedAdCost:
      typeof rawBiz.weeklyAccruedAdCost === 'number' ? rawBiz.weeklyAccruedAdCost : 0,
    weeklyAccruedCustomerDelta:
      typeof rawBiz.weeklyAccruedCustomerDelta === 'number' ? rawBiz.weeklyAccruedCustomerDelta : 0,
    directorAutoRanMonth:
      typeof rawBiz.directorAutoRanMonth === 'number' ? rawBiz.directorAutoRanMonth : undefined,
    directorWeeklyActionWeek:
      typeof rawBiz.directorWeeklyActionWeek === 'number' ? rawBiz.directorWeeklyActionWeek : undefined,
    acquiredViaMa: Boolean(rawBiz.acquiredViaMa),
    integrationMonthsLeft:
      typeof rawBiz.integrationMonthsLeft === 'number' && !Number.isNaN(rawBiz.integrationMonthsLeft)
        ? Math.max(0, Math.round(rawBiz.integrationMonthsLeft))
        : 0,
    integrationTotalMonths:
      typeof rawBiz.integrationTotalMonths === 'number' && !Number.isNaN(rawBiz.integrationTotalMonths)
        ? Math.max(0, Math.round(rawBiz.integrationTotalMonths))
        : 0,
  };
}

/**
 * Safely migrates v1/v2/v3 company-type saves AND v4 business-unit saves
 * without breaking existing progress or ever demoting stage/year.
 */
export function migrateGameState(raw: Partial<GameState>): GameState {
  const month = typeof raw.month === 'number' && raw.month >= 1 ? raw.month : 1;
  const year = getGameYear(month);
  const companyType: CompanyTypeId =
    raw.companyType && COMPANY_TYPES[raw.companyType] ? raw.companyType : 'saas';
  const cfg = COMPANY_TYPES[companyType];

  const isLegacySave = !Array.isArray(raw.businesses) || raw.businesses.length === 0;

  let businesses: BusinessUnit[];
  let migrationNotice: string | null = raw.migrationNotice ?? null;

  if (isLegacySave) {
    const legacyBiz = sanitizeBusinessUnit(
      {
        id: 'biz_1',
        type: companyType,
        name: BUSINESS_UNIT_NAMES[companyType],
        isPrimary: true,
        openedMonth: 1,
        customers: raw.customers,
        reputation: raw.reputation,
        retentionRate: raw.retentionRate,
        officeLevel: raw.officeLevel,
        overseasUnlocked: raw.overseasUnlocked,
        members: raw.members,
        activeProjects: raw.activeProjects,
        products: raw.products,
        discoveredCombos: raw.discoveredCombos,
        adPlanId: raw.adPlanId,
        currentTrendAxisA: raw.currentTrendAxisA,
        nextTrendAxisA: raw.nextTrendAxisA,
        trendMonthsLeft: raw.trendMonthsLeft,
        competitors: raw.competitors,
        marketShare: raw.playerMarketShare,
        industryNews: raw.industryNews,
        pendingCompetitorEffect: raw.pendingCompetitorEffect,
        accountsReceivable: 0,
        lastMonthRevenue:
          Array.isArray(raw.history) && raw.history.length > 0
            ? raw.history[raw.history.length - 1].revenue
            : 0,
        lastMonthProfit:
          Array.isArray(raw.history) && raw.history.length > 0
            ? raw.history[raw.history.length - 1].netProfit
            : 0,
        lastMonthCashFlow:
          Array.isArray(raw.history) && raw.history.length > 0
            ? raw.history[raw.history.length - 1].netProfit
            : 0,
      },
      0,
      year,
    );
    businesses = [legacyBiz];
    migrationNotice =
      '事業制＆ターン制（1ターン＝1週間）へ移行済：既存データは「第1事業」に引き継ぎました。';
  } else {
    businesses = raw.businesses!.map((b, i) => sanitizeBusinessUnit(b, i, year));
    if (typeof raw.version === 'number' && raw.version < SAVE_VERSION) {
      migrationNotice =
        'ターン制（1ターン＝1週間）へ移行しました：現在の年月週・開発進捗を引き継ぎました！';
    }
  }

  const activeBusinessId =
    raw.activeBusinessId && businesses.some((b) => b.id === raw.activeBusinessId)
      ? raw.activeBusinessId
      : businesses[0].id;

  const history: MonthlyRecord[] = Array.isArray(raw.history)
    ? raw.history.map((h) => ({
        ...h,
        burnRate:
          typeof h.burnRate === 'number' ? h.burnRate : Math.max(0, -(h.cashChange ?? h.netProfit ?? 0)),
      }))
    : [];

  const fastModeUnlocked = Boolean(raw.fastModeUnlocked || raw.hasCleared);
  const fastModeEnabled = Boolean(raw.fastModeEnabled && fastModeUnlocked);
  const maxDevSec = fastModeUnlocked && fastModeEnabled ? FAST_DEV_PHASE_DURATION_SEC : DEV_PHASE_DURATION_SEC;

  const elapsed =
    typeof raw.monthElapsedSec === 'number'
      ? clamp(raw.monthElapsedSec, 0, maxDevSec)
      : 0;

  // Convert realtime elapsed seconds into 1..4 week when migrating from pre-v8 saves
  const week: 1 | 2 | 3 | 4 =
    raw.week === 1 || raw.week === 2 || raw.week === 3 || raw.week === 4
      ? raw.week
      : raw.phase === 'developing' && elapsed > 0
        ? (clamp(Math.floor((elapsed / Math.max(1, maxDevSec)) * 4) + 1, 1, 4) as 1 | 2 | 3 | 4)
        : 1;

  // Turn-based mode always sits cleanly in decision phase (no automatic clock!)
  const phase: GameState['phase'] = 'decision';

  const defaultUnlockedYears: number[] = [];
  for (let y = 2; y <= Math.min(9, year); y++) {
    defaultUnlockedYears.push(y);
  }
  const unlockedYears = Array.isArray(raw.unlockedYears)
    ? Array.from(new Set([...raw.unlockedYears, ...defaultUnlockedYears])).sort((a, b) => a - b)
    : defaultUnlockedYears;

  const activeBiz = businesses.find((b) => b.id === activeBusinessId) ?? businesses[0];

  const migrated: GameState = {
    version: SAVE_VERSION,
    businesses,
    activeBusinessId: activeBiz.id,
    activeView: raw.activeView === 'portfolio' ? 'portfolio' : 'office',
    migrationNotice,
    companyType: activeBiz.type,
    companyName: raw.companyName || cfg.defaultCompanyNames[0],
    founderName: raw.founderName || '創業者',
    month,
    week,
    phase,
    monthElapsedSec: 0,
    devInterventionsLeft:
      typeof raw.devInterventionsLeft === 'number'
        ? clamp(raw.devInterventionsLeft, 0, WEEKLY_INTERVENTIONS_PER_WEEK)
        : WEEKLY_INTERVENTIONS_PER_WEEK,
    bugRisk: typeof raw.bugRisk === 'number' ? clamp(raw.bugRisk, 0.03, 0.65) : 0.22,
    speed: 1,
    cash: typeof raw.cash === 'number' ? raw.cash : cfg.startingCash,
    customers: businesses.reduce((s, b) => s + b.customers, 0),
    reputation: activeBiz.reputation,
    fame: typeof raw.fame === 'number' ? raw.fame : 0,
    retentionRate: activeBiz.retentionRate,
    // Existing save stage is preserved strictly as-is (never demoted!)
    stage: raw.stage ?? 'seed',
    officeLevel: activeBiz.officeLevel,
    overseasUnlocked: Boolean(raw.overseasUnlocked || year >= 6),
    members: activeBiz.members,
    recruitedIds: Array.isArray(raw.recruitedIds) ? raw.recruitedIds : [],
    activeProjects: activeBiz.activeProjects,
    products: activeBiz.products,
    discoveredCombos: activeBiz.discoveredCombos,
    history,
    adPlanId: activeBiz.adPlanId,
    currentTrendAxisA: activeBiz.currentTrendAxisA,
    nextTrendAxisA: activeBiz.nextTrendAxisA,
    trendMonthsLeft: activeBiz.trendMonthsLeft,
    environment: raw.environment ?? { ...MACRO_ENVIRONMENTS[0], monthsRemaining: 2 },
    competitors: activeBiz.competitors,
    playerMarketShare: activeBiz.marketShare,
    industryNews: activeBiz.industryNews,
    pendingCompetitorEffect: activeBiz.pendingCompetitorEffect,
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
    pendingWeeklyReport: raw.pendingWeeklyReport ?? null,
    eventQueue: Array.isArray(raw.eventQueue) ? raw.eventQueue : [],
    lastSavedAt: typeof raw.lastSavedAt === 'number' ? raw.lastSavedAt : Date.now(),
    totalRevenueAccum: typeof raw.totalRevenueAccum === 'number' ? raw.totalRevenueAccum : 0,
    consecutiveProfitMonths:
      typeof raw.consecutiveProfitMonths === 'number' ? raw.consecutiveProfitMonths : 0,
    recentLog: Array.isArray(raw.recentLog) ? raw.recentLog : [],
    approvalQueue: Array.isArray(raw.approvalQueue) ? raw.approvalQueue : [],
    lastApprovalOutcome: raw.lastApprovalOutcome ?? null,
    bankLoans: Array.isArray(raw.bankLoans)
      ? raw.bankLoans.filter((l) => l && typeof l.remainingPrincipal === 'number' && l.remainingPrincipal > 0)
      : [],
    founderEquityPct:
      typeof raw.founderEquityPct === 'number' && !Number.isNaN(raw.founderEquityPct)
        ? clamp(Math.round(raw.founderEquityPct * 10) / 10, 5, 100)
        : 100,
    economyCycle: sanitizeEconomyCycle(raw.economyCycle),
    ipoControlOutcome: raw.ipoControlOutcome ?? null,
    lastCompanyCrisisMonth:
      typeof raw.lastCompanyCrisisMonth === 'number' ? raw.lastCompanyCrisisMonth : -99,
    pendingScandalNote: raw.pendingScandalNote ?? null,
    lastApprovalGeneratedMonth:
      typeof raw.lastApprovalGeneratedMonth === 'number' ? raw.lastApprovalGeneratedMonth : -99,
    monthlyEventIds: Array.isArray(raw.monthlyEventIds) ? raw.monthlyEventIds : [],
    acquisitionMarket:
      raw.acquisitionMarket !== undefined
        ? sanitizeAcquisitionMarket(raw.acquisitionMarket, { month, businesses })
        : canAcquireAnyBusiness({ month, businesses }).ok
          ? generateAcquisitionMarket({ month, businesses })
          : [],
    lastAcquisitionMarketRefreshMonth:
      typeof raw.lastAcquisitionMarketRefreshMonth === 'number'
        ? raw.lastAcquisitionMarketRefreshMonth
        : raw.acquisitionMarket === undefined && canAcquireAnyBusiness({ month, businesses }).ok
          ? month
          : 0,
    pendingHeadhuntJoin: raw.pendingHeadhuntJoin ?? null,
    lastHeadhuntRejection: raw.lastHeadhuntRejection ?? null,
  };

  return syncActiveBusinessMirrors(migrated);
}

export function createInitialGameState(
  firstBusinessType: CompanyTypeId = 'media',
  companyName = '',
  founderName = 'ミナト',
  carryOver?: NewGamePlusCarryOver | null,
  skipTutorial = false,
): GameState {
  const cfg = COMPANY_TYPES[firstBusinessType];
  const initialAxisA = cfg.axisA.filter((a) => a.unlockTier === 0);
  const currentTrend = initialAxisA[0].id;
  const nextTrend = initialAxisA[2].id;

  const bonusCash = carryOver?.bonusCash ?? 0;
  const bonusFame = carryOver?.bonusFame ?? 0;
  const inheritedCombos = carryOver?.discoveredCombosByType?.[firstBusinessType] ?? {};
  const inheritedAchievements = carryOver?.unlockedAchievements ?? [];
  const playthroughCount = (carryOver?.playthroughCount ?? 0) + 1;

  const competitors = createInitialCompetitors(firstBusinessType);
  const initialNews = getInitialNewsHeadline(firstBusinessType, competitors);
  const finalCompanyName = companyName.trim() || generateNeutralCompanyName(0);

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

  const primaryBusiness: BusinessUnit = {
    id: 'biz_1',
    type: firstBusinessType,
    name: BUSINESS_UNIT_NAMES[firstBusinessType],
    isPrimary: true,
    openedMonth: 1,
    customers: 0,
    reputation: 3.0,
    retentionRate: firstBusinessType === 'saas' ? 78 : 54,
    officeLevel: 1,
    overseasUnlocked: false,
    members: [founder],
    activeProjects: [],
    products: [],
    discoveredCombos: { ...inheritedCombos },
    adPlanId: 'none',
    currentTrendAxisA: currentTrend,
    nextTrendAxisA: nextTrend,
    trendMonthsLeft: 2,
    competitors,
    marketShare: 10,
    industryNews: initialNews,
    pendingCompetitorEffect: null,
    accountsReceivable: 0,
    lastMonthRevenue: 0,
    lastMonthProfit: 0,
    lastMonthCashFlow: 0,
    director: null,
    directorPolicy: 'balanced',
    monthlyBudgetCap: 150,
    delegationPaused: false,
    lastDirectorReport: null,
  };

  const state: GameState = {
    version: SAVE_VERSION,
    businesses: [primaryBusiness],
    activeBusinessId: primaryBusiness.id,
    activeView: 'office',
    migrationNotice: null,
    companyType: firstBusinessType,
    companyName: finalCompanyName,
    founderName: founder.name,
    month: 1,
    week: 1,
    phase: 'decision',
    monthElapsedSec: 0,
    devInterventionsLeft: WEEKLY_INTERVENTIONS_PER_WEEK,
    bugRisk: 0.22,
    speed: 1,
    cash: cfg.startingCash + bonusCash,
    customers: 0,
    reputation: 3.0,
    fame: bonusFame,
    retentionRate: primaryBusiness.retentionRate,
    stage: 'seed',
    officeLevel: 1,
    overseasUnlocked: false,
    members: primaryBusiness.members,
    recruitedIds: [],
    activeProjects: [],
    products: [],
    discoveredCombos: primaryBusiness.discoveredCombos,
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
    pendingWeeklyReport: null,
    eventQueue: [],
    lastSavedAt: Date.now(),
    totalRevenueAccum: 0,
    consecutiveProfitMonths: 0,
    recentLog: [
      firstBusinessType === 'media'
        ? `${finalCompanyName}を起業！最初の事業は「メディア事業」です。読者・視聴者の基盤を作ることが、5年目以降の新規事業（送客シナジー）の土台になります。`
        : `${finalCompanyName}を起業！第1事業「${primaryBusiness.name}」から10年目12月末のIPO審査を目指しましょう。`,
    ],
    approvalQueue: [],
    lastApprovalOutcome: null,
    bankLoans: [],
    founderEquityPct: 100,
    economyCycle: createInitialEconomyCycle(),
    ipoControlOutcome: null,
    lastCompanyCrisisMonth: -99,
    pendingScandalNote: null,
    lastApprovalGeneratedMonth: -99,
    monthlyEventIds: [],
    acquisitionMarket: [],
    lastAcquisitionMarketRefreshMonth: 0,
    pendingHeadhuntJoin: null,
    lastHeadhuntRejection: null,
  };

  return applyFameUnlocks(syncActiveBusinessMirrors(state));
}

export function getMaxMembers(state: GameState, biz?: BusinessUnit): number {
  const target = biz ?? getActiveBusiness(state);
  const lvl = OFFICE_LEVELS.find((o) => o.level === target.officeLevel) ?? OFFICE_LEVELS[0];
  return lvl.maxMembers;
}

export function getMaxProjectSlots(state: GameState): number {
  // 5年目の旧「第2スロット」は第2事業開放に統合。各事業1枠（旧セーブで2件進行中の場合のみ2維持）
  const active = getActiveBusiness(state);
  return active.activeProjects.length >= 2 ? 2 : 1;
}

export function getUnlockedAxisTier(state: GameState): 0 | 1 | 2 {
  const year = getGameYear(state.month);
  if (year >= 6 || state.fame >= 460 || state.overseasUnlocked) return 2;
  if (year >= 3 || state.fame >= 140) return 1;
  return 0;
}

export function getAvailableAxisA(state: GameState, bizType?: CompanyTypeId) {
  const tier = getUnlockedAxisTier(state);
  const type = bizType ?? getActiveBusiness(state).type;
  return COMPANY_TYPES[type].axisA.filter((a) => a.unlockTier <= tier);
}

export function getAvailableAxisB(state: GameState, bizType?: CompanyTypeId) {
  const tier = getUnlockedAxisTier(state);
  const type = bizType ?? getActiveBusiness(state).type;
  return COMPANY_TYPES[type].axisB.filter((b) => b.unlockTier <= tier);
}

// ============================================================
// Accounting, Simple P&L, Social Insurance (+15%), Cash Runway
// ============================================================

export function getBusinessFixedCost(
  biz: BusinessUnit,
  state: Pick<GameState, 'stage' | 'environment'>,
): {
  baseSalaries: number;
  socialInsurance: number;
  laborCost: number;
  rent: number;
  adCost: number;
  total: number;
} {
  const cfg = COMPANY_TYPES[biz.type];
  const office = OFFICE_LEVELS.find((o) => o.level === biz.officeLevel) ?? OFFICE_LEVELS[0];
  const ad = AD_PLANS.find((a) => a.id === biz.adPlanId) ?? AD_PLANS[0];
  const baseSalaries = biz.members.reduce((sum, m) => sum + (m.isFounder ? 0 : m.salary), 0);
  const socialInsurance = Math.round(baseSalaries * SOCIAL_INSURANCE_RATE);
  const laborCost = baseSalaries + socialInsurance;
  const scaleOverhead = biz.isPrimary
    ? state.stage === 'exit'
      ? 190
      : state.stage === 'expansion'
        ? 115
        : state.stage === 'growth'
          ? 40
          : 0
    : 0;
  const rent = Math.round((cfg.baseRent + office.rentAdd + scaleOverhead) * state.environment.costMult);
  const adCost = ad.monthlyCost;
  return {
    baseSalaries,
    socialInsurance,
    laborCost,
    rent,
    adCost,
    total: laborCost + rent + adCost,
  };
}

export function getMonthlyFixedCost(state: GameState): {
  baseSalaries: number;
  socialInsurance: number;
  salaries: number; // total laborCost (baseSalaries + socialInsurance)
  rent: number;
  adCost: number;
  total: number;
} {
  let baseSalaries = 0;
  let socialInsurance = 0;
  let rent = 0;
  let adCost = 0;

  for (const biz of state.businesses) {
    const c = getBusinessFixedCost(biz, state);
    baseSalaries += c.baseSalaries;
    socialInsurance += c.socialInsurance;
    rent += c.rent;
    adCost += c.adCost;
  }

  const salaries = baseSalaries + socialInsurance;
  return {
    baseSalaries,
    socialInsurance,
    salaries,
    rent,
    adCost,
    total: salaries + rent + adCost,
  };
}

export function estimateBusinessRecurringRevenue(
  biz: BusinessUnit,
  state: Pick<GameState, 'environment'> & Partial<Pick<GameState, 'economyCycle'>>,
): number {
  if (biz.products.length === 0 && biz.customers === 0) return 0;
  const cfg = COMPANY_TYPES[biz.type];
  const env = state.environment;
  const ecoPhase = state.economyCycle?.phase ?? 'normal';
  const ecoRevMult = ECONOMY_CYCLE_META[ecoPhase].revenueMult;
  const freshnessMult = getFreshnessRevenueMult(getBusinessFreshness(biz));
  const overseasMult = biz.overseasUnlocked ? 1.35 : 1.0;
  const repMult = 0.72 + (biz.reputation / 5) * 0.56;
  const retFactor = biz.retentionRate / 100;

  const recentProducts = biz.products.slice(-4);
  const avgPrice =
    recentProducts.length > 0
      ? recentProducts.reduce((acc, p) => {
          const a = cfg.axisA.find((x) => x.id === p.axisAId);
          const b = cfg.axisB.find((x) => x.id === p.axisBId);
          return acc + (a?.basePrice ?? 0.25) * (b?.basePrice ?? 1.0);
        }, 0) / recentProducts.length
      : 0.25;

  let rev = 0;
  if (biz.type === 'saas') {
    rev = biz.customers * avgPrice * retFactor * 1.15;
  } else if (biz.type === 'food') {
    rev = biz.customers * avgPrice * (0.45 + retFactor * 0.75) * repMult;
  } else if (biz.type === 'media') {
    rev = biz.customers * avgPrice * (0.5 + retFactor * 0.65) * repMult;
  } else {
    rev = biz.customers * avgPrice * (0.35 + retFactor * 0.7) * repMult;
  }

  const pmiMult = getIntegrationStatus(biz).revenueMult;
  return Math.round(rev * env.revenueMult * ecoRevMult * freshnessMult * overseasMult * pmiMult);
}

export function estimateRecurringMonthlyRevenue(state: GameState): number {
  return state.businesses.reduce((sum, biz) => sum + estimateBusinessRecurringRevenue(biz, state), 0);
}

export function estimateBusinessCogs(
  biz: BusinessUnit,
  grossRevenue: number,
  state: Pick<GameState, 'environment'>,
): number {
  const cfg = COMPANY_TYPES[biz.type];
  const recent = biz.products.slice(-3);
  const avgCostRatio =
    recent.length > 0
      ? recent.reduce((sum, p) => {
          const a = cfg.axisA.find((x) => x.id === p.axisAId);
          const b = cfg.axisB.find((x) => x.id === p.axisBId);
          return sum + clamp((a?.costRatio ?? 0.2) + (b?.costRatio ?? 0), 0.05, 0.55);
        }, 0) / recent.length
      : biz.type === 'food' || biz.type === 'ec'
        ? 0.32
        : 0.1;

  return Math.round(grossRevenue * avgCostRatio * state.environment.costMult);
}

export function estimateMonthlyCogs(state: GameState, grossRevenue?: number): number {
  if (typeof grossRevenue === 'number' && state.businesses.length === 1) {
    return estimateBusinessCogs(state.businesses[0], grossRevenue, state);
  }
  return state.businesses.reduce((sum, biz) => {
    const rev = estimateBusinessRecurringRevenue(biz, state);
    return sum + estimateBusinessCogs(biz, rev, state);
  }, 0);
}

export function calculateRunway(state: GameState): {
  months: number | null;
  netBurn: number;
  isProfitable: boolean;
  monthlyFixedCost: number;
  estimatedNetProfit: number;
  estimatedCashFlow: number;
} {
  const fixed = getMonthlyFixedCost(state);
  let totalEstRev = 0;
  let totalEstCogs = 0;
  let totalCashIn = 0;

  for (const biz of state.businesses) {
    const bizRev = estimateBusinessRecurringRevenue(biz, state);
    const bizCogs = estimateBusinessCogs(biz, bizRev, state);
    const immediateCash = Math.round(bizRev * (1 - RECEIVABLE_RATIOS[biz.type]));
    const arCollect = Math.max(0, Math.round(biz.accountsReceivable ?? 0));
    totalEstRev += bizRev;
    totalEstCogs += bizCogs;
    totalCashIn += arCollect + immediateCash;
  }

  const loanObl = getMonthlyLoanObligationPreview(state.bankLoans ?? []);
  const estimatedNetProfit = totalEstRev - totalEstCogs - fixed.total - loanObl.monthlyInterest;
  const estimatedCashFlow = totalCashIn - totalEstCogs - fixed.total - loanObl.totalCashOut;

  // Runway is strictly cash-based!
  if (estimatedCashFlow >= 0) {
    return {
      months: null,
      netBurn: 0,
      isProfitable: true,
      monthlyFixedCost: fixed.total,
      estimatedNetProfit,
      estimatedCashFlow,
    };
  }
  const burn = Math.abs(estimatedCashFlow);
  const months = state.cash <= 0 ? 0 : Math.round((state.cash / burn) * 10) / 10;
  return {
    months,
    netBurn: burn,
    isProfitable: false,
    monthlyFixedCost: fixed.total,
    estimatedNetProfit,
    estimatedCashFlow,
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

export function calculateBusinessValuation(biz: BusinessUnit, state: GameState): number {
  const estRev = estimateBusinessRecurringRevenue(biz, state);
  const bizRev = Math.max(biz.lastMonthRevenue, estRev);
  const base =
    (biz.isPrimary ? 400 : 250) +
    biz.customers * 2.4 +
    bizRev * 18 +
    biz.marketShare * 18;
  const repMult = 0.7 + (biz.reputation / 5) * 0.6;
  return Math.round(base * repMult);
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

  // Sum valuation across all businesses + company fame
  const sumBizBase = state.businesses.reduce((sum, biz) => {
    const bizRev = Math.max(biz.lastMonthRevenue, estimateBusinessRecurringRevenue(biz, state));
    const base =
      (biz.isPrimary ? 600 : 300) +
      biz.customers * 2.4 +
      bizRev * 18 +
      biz.marketShare * 25;
    return sum + base;
  }, 0);

  const totalBase = sumBizBase + state.fame * 12;
  const repMult = 0.7 + (state.reputation / 5) * 0.6;
  const growthMult = 1 + growthRate * 0.5;
  const ecoValMult = ECONOMY_CYCLE_META[state.economyCycle?.phase ?? 'normal'].valuationMult;
  const raw = totalBase * stageMult * repMult * growthMult * ecoValMult * state.valuationPenalty;
  return Math.max(500, Math.round(raw / 50) * 50);
}

export interface PitchOption {
  id: 'skip' | 'small' | 'medium' | 'large';
  label: string;
  amount: number;
  dilutionPct: number;
  equityAfterPct: number;
  milestone: FundingMilestone | null;
  desc: string;
}

export function getPitchOptions(state: GameState): PitchOption[] {
  const val = calculateValuation(state);
  const year = getGameYear(state.month);
  const isLateRoundUnlocked = year >= 7;
  const currentEquity = state.founderEquityPct ?? 100;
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

  const smallDil = calculateEquityDilution(currentEquity, smallAmt, val);
  const medDil = calculateEquityDilution(currentEquity, medAmt, val);
  const largeDil = calculateEquityDilution(currentEquity, largeAmt, val);

  const baseCust = Math.max(180, state.customers);
  const baseRev = Math.max(120, estimateRecurringMonthlyRevenue(state));

  return [
    {
      id: 'skip',
      label: '今回は調達しない',
      amount: 0,
      dilutionPct: 0,
      equityAfterPct: currentEquity,
      milestone: null,
      desc: '自己資金で堅実に経営。株式も薄まらずマイルストーンの縛りなしで進みます。',
    },
    {
      id: 'small',
      label: `控えめ調達（+${smallAmt.toLocaleString()}万円）`,
      amount: smallAmt,
      dilutionPct: smallDil.dilutionPct,
      equityAfterPct: smallDil.nextEquityPct,
      milestone: {
        description: `6ヶ月以内に全社顧客数${Math.round(baseCust * 1.4).toLocaleString()}突破`,
        targetType: 'customers',
        targetValue: Math.round(baseCust * 1.4),
        deadlineMonth: state.month + 6,
        rewardFame: 22,
        roundName,
      },
      desc: '希薄化を抑えつつ無理のない成長目標で安全にランウェイを延長します。',
    },
    {
      id: 'medium',
      label: `${isLateRoundUnlocked ? '大型成長' : '標準'}調達（+${medAmt.toLocaleString()}万円）`,
      amount: medAmt,
      dilutionPct: medDil.dilutionPct,
      equityAfterPct: medDil.nextEquityPct,
      milestone: {
        description: `6ヶ月以内に全社月商${Math.round(baseRev * 1.65 + 140).toLocaleString()}万円を達成`,
        targetType: 'revenue',
        targetValue: Math.round(baseRev * 1.65 + 140),
        deadlineMonth: state.month + 6,
        rewardFame: 38,
        roundName,
      },
      desc: '採用や新規事業投資に使える王道の成長調達プラン。',
    },
    {
      id: 'large',
      label: `${isLateRoundUnlocked ? 'プレIPO特大' : '大型'}調達（+${largeAmt.toLocaleString()}万円）`,
      amount: largeAmt,
      dilutionPct: largeDil.dilutionPct,
      equityAfterPct: largeDil.nextEquityPct,
      milestone: {
        description: `6ヶ月以内に全社月商${Math.round(baseRev * 2.15 + 280).toLocaleString()}万円を達成`,
        targetType: 'revenue',
        targetValue: Math.round(baseRev * 2.15 + 280),
        deadlineMonth: state.month + 6,
        rewardFame: 60,
        roundName,
      },
      desc: isLateRoundUnlocked
        ? '7年目解禁の大型ラウンド！巨額資金で多角化＆10年末IPOへ勝負をかけます。'
        : '巨額の軍資金を獲得！ただし株式希薄化が大きく未達時は次回評価減。',
    },
  ];
}

export function getCompanyBankUnderwriting(state: GameState): BankUnderwritingSummary {
  return getBankLoanUnderwriting(state, estimateRecurringMonthlyRevenue(state));
}

export function requestBankLoanApproval(state: GameState, offerId: string): GameState {
  const uw = getCompanyBankUnderwriting(state);
  const offer = uw.offers.find((o) => o.id === offerId);
  if (!offer || !offer.eligible) return state;

  const alreadyQueued = state.approvalQueue.some(
    (item) =>
      item.kind === 'bank_loan' &&
      item.options.some((opt) => opt.bankLoanOffer?.id === offerId),
  );
  if (alreadyQueued) return state;

  const ratePct = (offer.annualRate * 100).toFixed(1);
  const item: ApprovalQueueItem = {
    id: `bank_loan_${offer.tier}_m${state.month}_${state.approvalQueue.length + 1}`,
    kind: 'bank_loan',
    title: `【銀行融資】${offer.lenderName}「${offer.label}」（${offer.amount.toLocaleString()}万円）`,
    description: `金利 年${ratePct}%・返済期間 ${offer.termMonths}ヶ月（毎月の元本返済 約${offer.monthlyPrincipal}万＋初月利息 約${offer.firstMonthInterest}万）。株式の希薄化は一切ありません。`,
    costAmount: offer.amount,
    urgency: 'normal',
    createdMonth: state.month,
    reasonBadge: '銀行融資・株式希薄化なし',
    options: [
      {
        id: `approve_loan_${offer.tier}`,
        label: `融資を実行する（現金+${offer.amount.toLocaleString()}万）`,
        hint: `借入残高+${offer.amount.toLocaleString()}万 / 毎月返済 約${offer.monthlyPrincipal + offer.firstMonthInterest}万 / 持株比率維持`,
        bankLoanOffer: offer,
        outcomeText: `${offer.lenderName}から${offer.amount.toLocaleString()}万円の融資が着金しました！株式は一切薄まらず（持株比率 ${state.founderEquityPct.toFixed(1)}%維持）、来月から利息と元本返済が始まります。`,
      },
      {
        id: `reject_loan_${offer.tier}`,
        label: '融資申込を取り下げる',
        hint: '借入なし / 利息負担なし',
        outcomeText: '今回の銀行融資は見送り、自己資金ベースで経営を続けます。',
      },
    ],
  };

  return {
    ...state,
    approvalQueue: [item, ...state.approvalQueue].slice(0, 6),
    recentLog: [
      `【融資起案】${offer.lenderName}（${offer.amount.toLocaleString()}万・年${ratePct}%）を決裁キューへ送りました。`,
      ...state.recentLog.slice(0, 15),
    ],
  };
}

export function refreshAcquisitionMarket(
  state: GameState,
  rng: RngFn = Math.random,
): GameState {
  if (!canAcquireAnyBusiness(state).ok) {
    return {
      ...state,
      acquisitionMarket: [],
    };
  }
  const generated = generateAcquisitionMarket(state, rng);
  return {
    ...state,
    acquisitionMarket: generated,
    lastAcquisitionMarketRefreshMonth: state.month,
  };
}

export function requestAcquisitionApproval(state: GameState, candidateId: string): GameState {
  const candidate = (state.acquisitionMarket ?? []).find((c) => c.id === candidateId);
  if (!candidate) return state;

  const eligibility = canAcquireCandidate(state, candidate);
  if (!eligibility.ok) return state;

  const alreadyQueued = state.approvalQueue.some(
    (item) =>
      item.kind === 'acquisition' &&
      item.options.some((opt) => opt.acquisitionOffer?.candidate.id === candidateId),
  );
  if (alreadyQueued) return state;

  const ecoPhase = state.economyCycle?.phase ?? 'normal';
  const finalPrice = getAcquisitionPrice(candidate, ecoPhase);
  const ecoMeta = getAcquisitionEconomyMeta(ecoPhase);
  const cfg = COMPANY_TYPES[candidate.type];

  const item: ApprovalQueueItem = {
    id: `ma_appr_${candidate.id}_m${state.month}_${state.approvalQueue.length + 1}`,
    kind: 'acquisition',
    title: `【M&A買収】${candidate.targetName}（${finalPrice.toLocaleString()}万円）`,
    description: `${candidate.originLabel}の「${BUSINESS_UNIT_NAMES[candidate.type]}」を買収し、顧客（${candidate.customers.toLocaleString()}${cfg.customerUnit}）と社員${candidate.members.length}名を自社へ組み込みます。買収直後は${candidate.integrationMonths}ヶ月の統合調整（PMI摩擦）が発生しますが、買収直後から事業部長を任命すると安定化が2倍速になります。`,
    costAmount: finalPrice,
    urgency: 'normal',
    createdMonth: state.month,
    reasonBadge: ecoPhase === 'recession' ? 'M&A買収・不況の買い時' : 'M&A買収決裁',
    acquisitionPreview: {
      targetName: candidate.targetName,
      originLabel: candidate.originLabel,
      type: candidate.type,
      price: finalPrice,
      customers: candidate.customers,
      estimatedMonthlyRevenue: candidate.estimatedMonthlyRevenue,
      reputation: candidate.reputation,
      memberCount: candidate.members.length,
      integrationMonths: candidate.integrationMonths,
      economyPhase: ecoPhase,
      economyPriceNote: ecoMeta.note,
    },
    options: [
      {
        id: `approve_ma_${candidate.id}`,
        label: `買収を承認・実行する（-${finalPrice.toLocaleString()}万円）`,
        hint: `獲得見込み：顧客+${candidate.customers.toLocaleString()}${cfg.customerUnit} / 月商目安 約${candidate.estimatedMonthlyRevenue.toLocaleString()}万 / 社員${candidate.members.length}名`,
        cashDelta: -finalPrice,
        acquisitionOffer: {
          candidate,
          finalPrice,
          economyPhase: ecoPhase,
          economyPriceNote: ecoMeta.note,
        },
        outcomeText: `「${candidate.targetName}」の買収が完了しました！顧客${candidate.customers.toLocaleString()}${cfg.customerUnit}と社員${candidate.members.length}名が自社に合流しました。統合摩擦を抑えるため、決裁・部長管理から即座に事業部長を任命できます。`,
      },
      {
        id: `reject_ma_${candidate.id}`,
        label: '今回は買収を見送る',
        hint: '現金温存 / 買収なし',
        outcomeText: `「${candidate.targetName}」の買収は見送り、手元資金を温存します。`,
      },
    ],
  };

  return {
    ...state,
    approvalQueue: [item, ...state.approvalQueue].slice(0, 6),
    recentLog: [
      `【M&A起案】「${candidate.targetName}」（${finalPrice.toLocaleString()}万・${ecoMeta.shortLabel}）を決裁キューへ送りました。`,
      ...state.recentLog.slice(0, 15),
    ],
  };
}

export function getRepetitionDecay(state: GameState, axisAId: string, axisBId: string, biz?: BusinessUnit): number {
  const target = biz ?? getActiveBusiness(state);
  // Selecting a stale existing combo (< 75% freshness) is treated as a Renewal and waives repetition penalty!
  const comboFreshness = getComboCurrentFreshness(target, axisAId, axisBId);
  if (comboFreshness !== null && comboFreshness < 75) {
    return 1.0;
  }
  const recent = target.products.slice(-4);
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
  const active = getActiveBusiness(state);
  const maxSlots = getMaxProjectSlots(state);
  if (params.slotIndex >= maxSlots) return state;
  if (active.activeProjects.some((p) => p.slotIndex === params.slotIndex)) return state;

  const autoName = generateAutoProductName(active.type, params.axisAId, params.axisBId);
  const finalName = params.name.trim() || autoName;
  const isRenewal = getComboCurrentFreshness(active, params.axisAId, params.axisBId) !== null;

  const lot: StockLotLevel = params.stockLot ?? 'standard';
  let upfrontCost = 0;
  if (active.type === 'ec') {
    upfrontCost = lot === 'low' ? 15 : lot === 'standard' ? 35 : 70;
  }

  const project: ActiveProject = {
    slotIndex: params.slotIndex,
    id: `proj_${active.id}_${state.month}_${Date.now()}_${params.slotIndex}`,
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
    isRenewal,
  };

  const assignedSet = new Set(Object.values(params.assignedIds).filter(Boolean));
  const updatedMembers = params.deathMarch
    ? active.members.map((m) =>
        assignedSet.has(m.id) && !m.isFounder
          ? {
              ...m,
              loyalty: clamp(m.loyalty - 12, 0, 100),
              fatigue: clamp(m.fatigue + 16, 0, 100),
            }
          : m,
      )
    : active.members;

  const nextBase = updateActiveBusiness(
    {
      ...state,
      cash: Math.max(0, state.cash - upfrontCost),
      phase: 'decision',
      activeModal: null,
      tutorialStep: state.tutorialStep === 0 ? 1 : state.tutorialStep,
      recentLog: [
        params.deathMarch
          ? `【${active.name}】「${finalName}」をデスマーチ体制で企画！（目安3〜4週・忠誠度低下注意）`
          : isRenewal
            ? `【${active.name}】「${finalName}」をリニューアル企画！（目安約4週・完了時に鮮度100%へ回復）`
            : `【${active.name}】「${finalName}」を企画しました！（目安約4週・「次の週へ」で開発進行）`,
        ...state.recentLog.slice(0, 14),
      ],
    },
    (biz) => ({
      ...biz,
      members: updatedMembers,
      activeProjects: [...biz.activeProjects, project],
    }),
  );

  // Compute baseline bugRisk right when project is queued so weekly interventions work immediately
  const computedBugRisk = computeCompanyBugRisk(nextBase, 0);
  return {
    ...nextBase,
    bugRisk: computedBugRisk,
  };
}

function computeCompanyBugRisk(state: GameState, directorBugRiskDelta = 0): number {
  const allMembers = state.businesses.flatMap((b) => b.members);
  const allProjects = state.businesses.flatMap((b) => b.activeProjects);
  const avgFatigue =
    allMembers.reduce((sum, m) => sum + m.fatigue, 0) / Math.max(1, allMembers.length);
  const hasDeathMarch = allProjects.some((p) => p.deathMarch);
  const hasPerfectionist = allMembers.some(
    (m) => m.personality === 'perfectionist' && m.restingMonths === 0,
  );
  let bugRisk = 0.2 + (avgFatigue / 100) * 0.16 + directorBugRiskDelta;
  if (hasDeathMarch) bugRisk += 0.14;
  if (hasPerfectionist) bugRisk -= 0.08;
  return clamp(Math.round(bugRisk * 100) / 100, 0.05, 0.6);
}

/**
 * Executes autonomous monthly management for every actively delegated business
 * that does not yet have an active project and hasn't run its director pass this month.
 */
export function runDelegatedDirectorsForMonth(
  state: GameState,
  rng: RngFn = Math.random,
): { nextState: GameState; directorLogs: string[]; directorBugRiskDelta: number } {
  let workingState = state;
  let directorBugRiskDelta = 0;
  const directorLogs: string[] = [];

  for (const biz of workingState.businesses) {
    if (!isBusinessDelegatedActive(biz) || biz.activeProjects.length > 0) continue;
    if (biz.directorAutoRanMonth === workingState.month) continue;

    const availA = getAvailableAxisA(workingState, biz.type);
    const availB = getAvailableAxisB(workingState, biz.type);
    const maxMembers = getMaxMembers(workingState, biz);
    const unlockedAdPlans = AD_PLANS.filter((p) => isAdPlanUnlocked(workingState, p.id));

    const autoRes = executeDirectorAutoManagement({
      state: workingState,
      biz,
      maxMembers,
      availA,
      availB,
      unlockedAdPlans,
      rng,
    });

    directorBugRiskDelta += autoRes.bugRiskDelta;
    const nextRecruited = autoRes.hiredCandidateId
      ? [...workingState.recruitedIds, autoRes.hiredCandidateId]
      : workingState.recruitedIds;

    const updatedBizWithMark: BusinessUnit = {
      ...autoRes.updatedBiz,
      directorAutoRanMonth: workingState.month,
    };

    workingState = syncActiveBusinessMirrors({
      ...workingState,
      cash: Math.max(0, workingState.cash - autoRes.cashSpent),
      recruitedIds: nextRecruited,
      businesses: workingState.businesses.map((b) =>
        b.id === biz.id ? updatedBizWithMark : b,
      ),
    });

    directorLogs.push(
      `【部長自動経営】${biz.name}（${autoRes.report.directorName}部長）：「${autoRes.report.plannedProjectName}」起案（予算消化 ${autoRes.report.budgetSpent}/${autoRes.report.budgetCap}万）`,
    );
  }

  return { nextState: workingState, directorLogs, directorBugRiskDelta };
}

/**
 * Runs delegated Business Directors on EVERY weekly turn (W1..W4):
 * - First idle pass in the month performs full planning / hiring / ad adjustment within monthlyBudgetCap
 * - Subsequent weeks in the same month perform weekly follow-up planning, minor care, or progress supervision
 * - Every weekly action is aggregated into biz.lastDirectorReport so Month-End Director Reports lose nothing.
 */
export function runDelegatedDirectorsForWeek(
  state: GameState,
  week: 1 | 2 | 3 | 4,
  rng: RngFn = Math.random,
): { nextState: GameState; directorLogs: string[]; directorBugRiskDelta: number } {
  let workingState = state;
  let directorBugRiskDelta = 0;
  const directorLogs: string[] = [];

  for (const biz of workingState.businesses) {
    if (!isBusinessDelegatedActive(biz)) continue;
    if (biz.directorWeeklyActionWeek === week && biz.lastDirectorReport?.month === workingState.month) {
      continue;
    }

    const availA = getAvailableAxisA(workingState, biz.type);
    const availB = getAvailableAxisB(workingState, biz.type);

    if (biz.directorAutoRanMonth !== workingState.month && biz.activeProjects.length === 0) {
      const maxMembers = getMaxMembers(workingState, biz);
      const unlockedAdPlans = AD_PLANS.filter((p) => isAdPlanUnlocked(workingState, p.id));

      const autoRes = executeDirectorAutoManagement({
        state: workingState,
        biz,
        maxMembers,
        availA,
        availB,
        unlockedAdPlans,
        rng,
        week,
      });

      directorBugRiskDelta += autoRes.bugRiskDelta;
      const nextRecruited = autoRes.hiredCandidateId
        ? [...workingState.recruitedIds, autoRes.hiredCandidateId]
        : workingState.recruitedIds;

      const updatedBizWithMark: BusinessUnit = {
        ...autoRes.updatedBiz,
        directorAutoRanMonth: workingState.month,
        directorWeeklyActionWeek: week,
      };

      workingState = syncActiveBusinessMirrors({
        ...workingState,
        cash: Math.max(0, workingState.cash - autoRes.cashSpent),
        recruitedIds: nextRecruited,
        businesses: workingState.businesses.map((b) =>
          b.id === biz.id ? updatedBizWithMark : b,
        ),
      });

      directorLogs.push(
        `【部長自動経営】${biz.name}（${autoRes.report.directorName}部長）：「${autoRes.report.plannedProjectName}」起案（予算消化 ${autoRes.report.budgetSpent}/${autoRes.report.budgetCap}万）`,
      );
    } else {
      const weeklyRes = executeDirectorWeeklyStep({
        state: workingState,
        biz,
        week,
        availA,
        availB,
        rng,
      });

      directorBugRiskDelta += weeklyRes.bugRiskDelta;
      workingState = syncActiveBusinessMirrors({
        ...workingState,
        cash: Math.max(0, workingState.cash - weeklyRes.cashSpent),
        businesses: workingState.businesses.map((b) =>
          b.id === biz.id ? weeklyRes.updatedBiz : b,
        ),
      });

      if (weeklyRes.weeklyLogLines.length > 0) {
        directorLogs.push(...weeklyRes.weeklyLogLines);
      }
    }
  }

  return { nextState: workingState, directorLogs, directorBugRiskDelta };
}

export function beginDevelopmentPhase(state: GameState, rng: RngFn = Math.random): GameState {
  if (!canStartDevelopmentPhase(state)) return state;

  const { nextState: workingState, directorLogs, directorBugRiskDelta } =
    runDelegatedDirectorsForMonth(state, rng);

  if (!hasAnyQueuedProject(workingState)) return workingState;

  const bugRisk = computeCompanyBugRisk(workingState, directorBugRiskDelta);

  return {
    ...workingState,
    phase: 'decision',
    monthElapsedSec: 0,
    bugRisk,
    activeModal: null,
    recentLog: [
      `${workingState.month}ヶ月目の開発準備完了！（バグ発生リスク ${Math.round(bugRisk * 100)}%）`,
      ...directorLogs,
      ...workingState.recentLog.slice(0, 14),
    ].slice(0, 18),
  };
}

export function useDevIntervention(state: GameState, kind: 'snack' | 'bugfix'): GameState {
  if (!hasAnyQueuedProject(state) || state.devInterventionsLeft <= 0) return state;

  if (kind === 'snack') {
    const cost = 15;
    if (state.cash < cost) return state;
    const nextBusinesses = state.businesses.map((biz) => ({
      ...biz,
      members: biz.members.map((m) => ({
        ...m,
        fatigue: clamp(m.fatigue - 16, 0, 100),
        loyalty: m.isFounder ? 100 : clamp(m.loyalty + 3, 0, 100),
      })),
    }));
    return syncActiveBusinessMirrors({
      ...state,
      cash: state.cash - cost,
      devInterventionsLeft: state.devInterventionsLeft - 1,
      businesses: nextBusinesses,
      recentLog: [
        '【週次介入】全社メンバーに差し入れ！（資金-15万・全員疲労回復・忠誠度+3）',
        ...state.recentLog.slice(0, 14),
      ],
    });
  }

  // kind === 'bugfix'
  const nextBusinesses = state.businesses.map((biz) => ({
    ...biz,
    activeProjects: biz.activeProjects.map((p) => ({
      ...p,
      progress: Math.max(0, p.progress - 10),
      qualityScore: p.qualityScore + 6,
    })),
  }));
  return syncActiveBusinessMirrors({
    ...state,
    devInterventionsLeft: state.devInterventionsLeft - 1,
    bugRisk: clamp(Math.round((state.bugRisk - 0.18) * 100) / 100, 0.03, 0.65),
    businesses: nextBusinesses,
    recentLog: [
      '【週次介入】バグ即修正を実施！（進捗-10%・品質+6・バグ事故率大幅ダウン）',
      ...state.recentLog.slice(0, 14),
    ],
  });
}

export function skipDevelopmentPhase(state: GameState, rng: RngFn = Math.random): GameState {
  // Turn-based bridge: advances through the remainder of the month (up to 4 weeks)
  return advanceFourWeeks(state, rng);
}

function getAssignedMembers(biz: BusinessUnit, project: ActiveProject): Member[] {
  const ids = Object.values(project.assignedIds).filter(Boolean) as string[];
  const list = biz.members.filter((m) => ids.includes(m.id) && m.restingMonths === 0);
  if (list.length === 0) {
    const fallback = biz.members.find((m) => m.isFounder) ?? biz.members[0];
    return fallback ? [fallback] : [];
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
  businessId?: string,
): { nextState: GameState; released: ReleasedProduct } {
  const targetBiz =
    (businessId ? state.businesses.find((b) => b.id === businessId) : null) ??
    state.businesses.find((b) => b.activeProjects.some((p) => p.id === project.id)) ??
    getActiveBusiness(state);

  const cfg = COMPANY_TYPES[targetBiz.type];
  const axisA = cfg.axisA.find((a) => a.id === project.axisAId) ?? cfg.axisA[0];
  const axisB = cfg.axisB.find((b) => b.id === project.axisBId) ?? cfg.axisB[0];
  const synergy = evaluateSynergy(targetBiz.type, project.axisAId, project.axisBId);
  const synergyMult = getSynergyMultiplier(synergy);
  const wasTrend = targetBiz.currentTrendAxisA === project.axisAId;
  const trendMult = wasTrend ? 1.35 : 1.0;
  const repeatMult = getRepetitionDecay(state, project.axisAId, project.axisBId, targetBiz);
  const ad = AD_PLANS.find((a) => a.id === targetBiz.adPlanId) ?? AD_PLANS[0];
  const overseasMult = targetBiz.overseasUnlocked ? 1.35 : 1.0;

  const team = getAssignedMembers(targetBiz, project);
  const makerBonus = project.assignedIds.maker ? 1.15 : 0.92;
  const presenterBonus = project.assignedIds.presenter ? 1.15 : 0.92;
  const sellerBonus = project.assignedIds.seller ? 1.18 : 0.9;

  const hadBugAccident = rng() < state.bugRisk;
  const bugPenalty = hadBugAccident ? 0.78 : 1.0;

  const quality = clamp(Math.round(project.qualityScore * makerBonus * bugPenalty), 15, 160);
  const appeal = clamp(Math.round(project.appealScore * presenterBonus), 15, 160);

  let wasBuzz = false;
  let wasControversy = false;
  let buzzMult = 1.0;
  let inventoryLoss = 0;

  if (targetBiz.type === 'media') {
    const roll = rng();
    if (roll < 0.26) {
      wasBuzz = true;
      buzzMult = 1.85 + rng() * 0.65;
    } else if (roll > 0.88 && quality < 65) {
      wasControversy = true;
      buzzMult = 0.72;
    }
  } else if (targetBiz.type === 'food') {
    buzzMult = 0.85 + (targetBiz.reputation / 5) * 0.45;
    if (rng() < 0.18 && synergy === 'god') {
      wasBuzz = true;
      buzzMult *= 1.35;
    }
  }

  const campaignMult = state.majorCampaignActive ? 1.2 : 1.0;
  const ecoMeta = ECONOMY_CYCLE_META[state.economyCycle?.phase ?? 'normal'];
  const brand = getCompanyBrandMetrics(state);
  const baseDemand =
    (65 + quality * 1.4 + appeal * 1.3 + state.fame * 0.6) *
    synergyMult *
    trendMult *
    repeatMult *
    ad.customerBoost *
    sellerBonus *
    buzzMult *
    state.environment.customerMult *
    ecoMeta.customerMult *
    brand.customerMult *
    overseasMult *
    campaignMult;

  let newCustomers = Math.max(18, Math.round(baseDemand));

  let stolenByCompetitorName: string | undefined;
  let stolenCustomers = 0;
  if (
    targetBiz.competitors.length > 0 &&
    targetBiz.pendingCompetitorEffect &&
    targetBiz.pendingCompetitorEffect.customerStealRatio > 0
  ) {
    const rival = targetBiz.competitors.find(
      (c) => c.id === targetBiz.pendingCompetitorEffect?.competitorId,
    );
    stolenCustomers = Math.round(newCustomers * targetBiz.pendingCompetitorEffect.customerStealRatio);
    newCustomers = Math.max(12, newCustomers - stolenCustomers);
    stolenByCompetitorName = rival?.name;
  }

  if (targetBiz.type === 'ec') {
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
  const revMacroMult = state.environment.revenueMult * ecoMeta.revenueMult;
  let initialRevenue = 0;
  if (targetBiz.type === 'saas') {
    initialRevenue = Math.round(newCustomers * unitPrice * 1.15 * revMacroMult);
  } else if (targetBiz.type === 'food') {
    initialRevenue = Math.round(newCustomers * unitPrice * 1.85 * revMacroMult);
  } else if (targetBiz.type === 'media') {
    initialRevenue = Math.round(newCustomers * unitPrice * 1.45 * revMacroMult);
  } else {
    initialRevenue = Math.max(
      10,
      Math.round(newCustomers * unitPrice * 1.65 * revMacroMult) - inventoryLoss,
    );
  }

  // Profit vs Cash separation: only immediate cash ratio hits cash now; the rest is collected next month!
  const immediateCash = Math.round(initialRevenue * (1 - RECEIVABLE_RATIOS[targetBiz.type]));

  const rawRating =
    2.4 +
    (quality + appeal) / 115 +
    (synergy === 'god' ? 0.65 : synergy === 'good' ? 0.3 : synergy === 'mismatch' ? -0.55 : 0) +
    (wasTrend ? 0.25 : 0) -
    (wasControversy ? 0.75 : 0) -
    (hadBugAccident ? 0.45 : 0);
  const rating = Math.round(clamp(rawRating, 1.2, 5.0) * 10) / 10;

  const reviews = pickUserReviews(targetBiz.type, rating, wasControversy || hadBugAccident, rng);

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
    freshness: 100,
    lastRefreshedMonth: state.month,
    isRenewal: !!project.isRenewal,
  };

  const comboKey = getComboKey(project.axisAId, project.axisBId);
  const prevCombo = targetBiz.discoveredCombos[comboKey];
  const updatedCombos = {
    ...targetBiz.discoveredCombos,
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

  const teamIds = new Set(team.map((m) => m.id));
  const updatedMembers = targetBiz.members.map((m) => {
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
    (rating - targetBiz.reputation) * 0.28 +
    (wasControversy ? -0.3 : 0) +
    (hadBugAccident ? -0.15 : 0);
  const newRep = Math.round(clamp(targetBiz.reputation + repDelta, 1.0, 5.0) * 10) / 10;
  const retentionShift =
    (quality >= 65 ? 2.5 : quality >= 45 ? 1.0 : -1.5) +
    (synergy === 'god' ? 2.5 : synergy === 'mismatch' ? -2.0 : 0) +
    (project.assignedIds.presenter ? 1.0 : 0) -
    (hadBugAccident ? 2.0 : 0);
  const maxRetention = targetBiz.type === 'saas' ? 97 : 90;
  const newRetention = Math.round(clamp(targetBiz.retentionRate + retentionShift, 38, maxRetention));
  const fameGain = Math.round(
    6 + rating * 2.5 + (synergy === 'god' ? 10 : 0) + (wasBuzz ? 16 : 0) + (wasTrend ? 5 : 0),
  );

  // Gentle, capped reputation spillover to other businesses on scandal/bug accident
  const hasSpillover = (wasControversy || hadBugAccident) && state.businesses.length >= 2;
  const spilloverInfo = hasSpillover
    ? calculateScandalSpillover(targetBiz.type, wasControversy ? 'major' : 'minor')
    : null;

  const releaseLogs = [
    `【${targetBiz.name}】「${released.name}」リリース！売上+${initialRevenue}万（即時入金+${immediateCash}万）・新規${cfg.customerLabel}+${newCustomers}${cfg.customerUnit}`,
    ...(spilloverInfo ? [`【全社影響】${spilloverInfo.label}`] : []),
    ...state.recentLog.slice(0, 14),
  ];

  const updatedBusinessesAfterRelease = state.businesses.map((biz) => {
    if (biz.id === targetBiz.id) {
      // Refresh freshness on matching combo (renewal -> 100%) or mildly revitalize lineup on new release (+12%)
      const refreshedPrev = biz.products.map((p) => {
        const sameCombo = getComboKey(p.axisAId, p.axisBId) === comboKey;
        if (sameCombo) {
          return { ...p, freshness: 100, lastRefreshedMonth: state.month };
        }
        if (!project.isRenewal) {
          return {
            ...p,
            freshness: Math.min(100, getProductFreshnessValue(p) + 12),
          };
        }
        return p;
      });
      return {
        ...biz,
        customers: biz.customers + newCustomers,
        reputation: newRep,
        retentionRate: newRetention,
        members: updatedMembers,
        activeProjects: biz.activeProjects.filter((p) => p.id !== project.id),
        products: [...refreshedPrev, released],
        discoveredCombos: updatedCombos,
      };
    }
    if (spilloverInfo) {
      // Floor at 2.0 so 1 business mistake never kills another business
      const nextOtherRep =
        Math.round(Math.max(2.0, Math.min(5.0, biz.reputation + spilloverInfo.repDeltaOther)) * 100) /
        100;
      return {
        ...biz,
        reputation: nextOtherRep,
      };
    }
    return biz;
  });

  let nextState = syncActiveBusinessMirrors({
    ...state,
    cash: state.cash + immediateCash,
    fame: state.fame + fameGain,
    totalRevenueAccum: state.totalRevenueAccum + initialRevenue,
    pendingRelease: state.pendingRelease ?? released,
    pendingScandalNote: spilloverInfo?.label ?? state.pendingScandalNote ?? null,
    activeModal: state.activeModal ?? 'release',
    eventQueue:
      state.activeModal && state.activeModal !== 'release'
        ? [...state.eventQueue, 'release']
        : state.eventQueue,
    businesses: updatedBusinessesAfterRelease,
    recentLog: releaseLogs.slice(0, 16),
  });

  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);

  return { nextState, released };
}

export function applyFameUnlocks(state: GameState): GameState {
  let targetOfficeLevel: 1 | 2 | 3 = state.officeLevel;
  let overseasUnlocked = state.overseasUnlocked;
  const unlocked = new Set(state.unlockedFameTiers);
  const logs = [...state.recentLog];

  for (const u of FAME_UNLOCKS) {
    if (state.fame >= u.fame && !unlocked.has(u.fame)) {
      unlocked.add(u.fame);
      if (u.id === 'office_2' && targetOfficeLevel < 2) targetOfficeLevel = 2;
      if (u.id === 'office_3' && targetOfficeLevel < 3) targetOfficeLevel = 3;
      if (u.id === 'overseas') overseasUnlocked = true;
      logs.unshift(`【解放】${u.title}（${u.desc}）`);
    }
  }

  const nextBusinesses = state.businesses.map((b) => ({
    ...b,
    officeLevel:
      b.isPrimary && targetOfficeLevel > b.officeLevel
        ? targetOfficeLevel
        : b.officeLevel,
    overseasUnlocked: b.overseasUnlocked || overseasUnlocked,
  }));

  return syncActiveBusinessMirrors({
    ...state,
    businesses: nextBusinesses,
    overseasUnlocked,
    unlockedFameTiers: Array.from(unlocked).sort((a, b) => a - b),
    recentLog: logs.slice(0, 16),
  });
}

export function evaluateIpoReview(state: GameState): IpoReviewResult {
  const primary = state.businesses.find((b) => b.isPrimary) ?? state.businesses[0];
  const cfg = COMPANY_TYPES[primary.type];
  const valuation = calculateValuation(state);
  const valuationTarget = cfg.exitValuationTarget;

  // Company-wide market presence: primary share + bonus from additional businesses
  const maxShare = Math.max(...state.businesses.map((b) => b.marketShare));
  const multiBizBonus = (state.businesses.length - 1) * 4;
  const effectiveShare = clamp(maxShare + multiBizBonus, 1, 95);

  const valuationScore = clamp(Math.round((valuation / valuationTarget) * 40), 0, 40);
  const shareScore = clamp(Math.round((effectiveShare / 35) * 35), 0, 35);
  const reputationScore = clamp(Math.round(((state.reputation - 2.0) / 2.5) * 25), 0, 25);

  const founderEquityPct = state.founderEquityPct ?? 100;
  const equityScoreDelta = getEquityIpoDelta(founderEquityPct);
  const controlStatus = getEquityControlStatus(founderEquityPct).status;
  const totalScore = clamp(valuationScore + shareScore + reputationScore + equityScoreDelta, 0, 100);

  const grade: 'S' | 'A' | 'B' | 'C' =
    totalScore >= 85 ? 'S' : totalScore >= 65 ? 'A' : totalScore >= 45 ? 'B' : 'C';
  const ipoApproved = totalScore >= 65;

  const summaryComment = ipoApproved
    ? controlStatus === 'minority'
      ? `上場審査は通過しましたが、創業者の持株比率が${founderEquityPct.toFixed(1)}%（34%未満）まで低下しており、外部株主・取締役会主導の「経営権委譲型IPO」となります。`
      : grade === 'S'
        ? `全${state.businesses.length}事業の圧巻の企業価値と創業者持株比率${founderEquityPct.toFixed(1)}%の安定経営！全審査員絶賛のオーナーIPO上場が承認されました！`
        : `10年間の着実な事業成長と資本政策が評価され、念願の新規株式上場（IPO）が正式に承認されました！`
    : controlStatus === 'minority'
      ? `持株比率の大幅低下（${founderEquityPct.toFixed(1)}%・減点${equityScoreDelta}）も響き上場基準（65点）に届きませんでした。買収提示か継続経営を選びましょう。`
      : '上場基準（総合65点）まであと一歩届きませんでした…大手からの買収提示を受け入れるか、このまま未上場で継続経営してさらなる成長を目指しましょう！';

  return {
    valuation,
    valuationTarget,
    valuationScore,
    marketShare: effectiveShare,
    shareScore,
    reputation: state.reputation,
    reputationScore,
    totalScore,
    grade,
    ipoApproved,
    summaryComment,
    founderEquityPct,
    equityScoreDelta,
    controlStatus,
  };
}

export function evaluateStageAndAchievements(state: GameState): GameState {
  const primary = state.businesses.find((b) => b.isPrimary) ?? state.businesses[0];
  const cfg = COMPANY_TYPES[primary.type];
  let stage = state.stage;
  const year = getGameYear(state.month);
  const logs = [...state.recentLog];
  const lastRev =
    state.history.length > 0
      ? state.history[state.history.length - 1].revenue
      : estimateRecurringMonthlyRevenue(state);
  const bestRev = Math.max(lastRev, estimateRecurringMonthlyRevenue(state));
  const bestShare = Math.max(...state.businesses.map((b) => b.marketShare));
  const bestRetention = Math.max(...state.businesses.map((b) => b.retentionRate));

  // Forward-only company-wide stage progression with Year Gates (2Y=PMF, 4Y=Growth, 6Y=Expansion)
  if (
    stage === 'seed' &&
    year >= STAGE_YEAR_GATES.pmf &&
    bestRetention >= cfg.pmfRetentionTarget &&
    state.customers >= cfg.pmfCustomerTarget
  ) {
    stage = 'pmf';
    logs.unshift('【全社ステージ昇格】PMF達成！主指標が成長率・企業評価額に切り替わりました！');
  }
  if (
    stage === 'pmf' &&
    year >= STAGE_YEAR_GATES.growth &&
    bestRev >= cfg.growthRevenueTarget &&
    bestShare >= 18
  ) {
    stage = 'growth';
    logs.unshift('【全社ステージ昇格】急成長フェーズ突入！注目度と評価額が大幅アップ！');
  }
  if (
    stage === 'growth' &&
    year >= STAGE_YEAR_GATES.expansion &&
    bestRev >= cfg.expansionRevenueTarget &&
    bestShare >= 28
  ) {
    stage = 'expansion';
    logs.unshift('【全社ステージ昇格】拡大期突入！複数事業と全社スケールで10年目IPO審査を目指そう！');
  }

  const allProducts = state.businesses.flatMap((b) => b.products);
  const allCombos = state.businesses.flatMap((b) => Object.values(b.discoveredCombos));
  const totalMembers = getTotalMemberCount(state);

  const ach = new Set(state.achievements);
  if (allProducts.length >= 1) ach.add('first_release');
  if (state.history.some((h) => h.netProfit > 0)) ach.add('first_profit');
  if (allCombos.some((c) => c.synergy === 'god')) ach.add('god_synergy');
  if (totalMembers >= 2) ach.add('first_hire');
  if (totalMembers >= 6) ach.add('full_team');
  if (stage !== 'seed') ach.add('pmf_reached');
  if (stage === 'growth' || stage === 'expansion' || stage === 'exit') ach.add('growth_reached');
  if (stage === 'expansion' || stage === 'exit') ach.add('expansion_reached');
  if (state.customers >= 1000) ach.add('customers_1k');
  if (state.customers >= 10000) ach.add('customers_10k');
  if (state.reputation >= 4.5) ach.add('rep_45');
  if (state.fundingRound >= 1) ach.add('first_funding');
  if (allCombos.length >= 15) ach.add('encyclopedia_15');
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
  const allProducts = state.businesses.flatMap((b) => b.products);
  const recentYearProducts = allProducts.filter((p) => p.releaseMonth > state.month - 12);
  const bestProd =
    recentYearProducts.sort((a, b) => b.rating * 100 + b.quality - (a.rating * 100 + a.quality))[0] ??
    allProducts[allProducts.length - 1];

  const primary = state.businesses.find((b) => b.isPrimary) ?? state.businesses[0];
  const categories: Record<CompanyTypeId, string> = {
    saas: 'ベスト・クラウドサービス賞',
    food: 'フード・イノベーション大賞',
    media: 'クリエイター・オブ・ザ・イヤー',
    ec: 'グッドブランド＆プロダクト賞',
  };

  if (!bestProd) {
    return {
      year,
      categoryName: categories[primary.type],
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
      categoryName: categories[primary.type],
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
      categoryName: categories[primary.type],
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
    categoryName: categories[primary.type],
    nominated: false,
    won: false,
    productName: bestProd.name,
    prizeCash: 0,
    fameGain: 5,
    comment: '惜しくもノミネートならず。来年は品質と相性を磨いて大賞を狙いましょう！',
  };
}

export function processMonthlySettlement(
  state: GameState,
  rng: RngFn = Math.random,
  options?: { fromWeeklyEngine?: boolean },
): GameState {
  const fromWeeklyEngine = Boolean(options?.fromWeeklyEngine);
  const isGrowthOrHigher =
    state.stage === 'growth' || state.stage === 'expansion' || state.stage === 'exit';

  const businessPLs: BusinessPLRecord[] = [];
  const nextBusinesses: BusinessUnit[] = [];
  const logs = [...state.recentLog];

  let totalRevenue = 0;
  let totalRecurringRevenue = 0;
  let totalProductRevenue = 0;
  let totalCogs = 0;
  let totalBaseSalaries = 0;
  let totalSocialInsurance = 0;
  let totalLaborCost = 0;
  let totalAdCost = 0;
  let totalRent = 0;
  let totalOperatingProfit = 0;
  let totalReceivableCollected = 0;
  let totalNewReceivable = 0;
  let totalMonthlyCashChange = 0;
  let totalEndMonthCashDelta = 0;
  let totalAdFame = 0;

  let primaryHeadline = '';
  let primaryCustomerImpact = 0;
  let primaryShareForRecord = 10;
  let primaryCompShares: { id: string; name: string; share: number }[] = [];

  const mediaRef = getMediaReferralPreview(state);
  const brand = getCompanyBrandMetrics(state);

  for (const biz of state.businesses) {
    const cfg = COMPANY_TYPES[biz.type];
    const fixed = getBusinessFixedCost(biz, state);
    const hasWeeklyAccrual =
      fromWeeklyEngine ||
      (biz.weeklyAccruedRecurringRev ?? 0) > 0 ||
      (biz.weeklyAccruedImmediateCash ?? 0) > 0 ||
      (biz.weeklyAccruedNewAR ?? 0) > 0 ||
      (biz.weeklyAccruedAdCost ?? 0) > 0;

    const recurringRevenue = hasWeeklyAccrual
      ? Math.round(biz.weeklyAccruedRecurringRev ?? 0)
      : estimateBusinessRecurringRevenue(biz, state);
    const thisMonthProducts = biz.products.filter((p) => p.releaseMonth === state.month);
    const productRevenue = thisMonthProducts.reduce((sum, p) => sum + p.initialRevenue, 0);
    const revenue = recurringRevenue + productRevenue;
    const cogs = estimateBusinessCogs(biz, recurringRevenue, state);

    const arRatio = RECEIVABLE_RATIOS[biz.type];
    const receivableCollected = Math.max(0, Math.round(biz.accountsReceivable ?? 0));
    const productImmediateCash = thisMonthProducts.reduce(
      (sum, p) => sum + Math.round(p.initialRevenue * (1 - arRatio)),
      0,
    );
    const productNewAR = productRevenue - productImmediateCash;
    const recurringImmediateCash = hasWeeklyAccrual
      ? Math.round(biz.weeklyAccruedImmediateCash ?? 0)
      : Math.round(recurringRevenue * (1 - arRatio));
    const recurringNewAR = hasWeeklyAccrual
      ? Math.round(biz.weeklyAccruedNewAR ?? 0)
      : recurringRevenue - recurringImmediateCash;
    const newReceivable = productNewAR + recurringNewAR;

    const actualAdCost = hasWeeklyAccrual
      ? Math.round(biz.weeklyAccruedAdCost ?? 0)
      : fixed.adCost;
    const effectiveFixedTotal = fixed.laborCost + actualAdCost + fixed.rent;

    const businessProfit = revenue - cogs - effectiveFixedTotal;
    // Cash change over the entire month = businessProfit + receivableCollected - newReceivable
    const bizCashChange = businessProfit + receivableCollected - newReceivable;
    // Cash delta left to apply at settlement:
    // - productImmediateCash was already added at release
    // - when coming from weekly ticks, recurringImmediateCash and actualAdCost already hit cash during Weeks 1..4
    const bizEndMonthCashDelta = hasWeeklyAccrual
      ? receivableCollected - cogs - fixed.laborCost - fixed.rent
      : receivableCollected + recurringImmediateCash - cogs - effectiveFixedTotal;

    // Market share & rivals
    let nextCompetitors = biz.competitors;
    let nextMarketShare = biz.marketShare;
    let nextHeadline = biz.industryNews;
    let nextPendingRivalEffect = biz.pendingCompetitorEffect;
    let rivalBaseDrain = 0;

    const avgProductRating =
      thisMonthProducts.length > 0
        ? thisMonthProducts.reduce((s, p) => s + p.rating, 0) / thisMonthProducts.length
        : biz.reputation;

    if (biz.competitors.length === 2) {
      const trendLabel = cfg.axisA.find((a) => a.id === biz.currentTrendAxisA)?.label ?? '';
      const rivalRoll = rollCompetitorMonthlyAction(biz.competitors, state.month, trendLabel, rng);
      const rivalEffect = rivalRoll.effect;

      const playerShareGain =
        (thisMonthProducts.length > 0 ? (avgProductRating - 2.9) * 2.4 : -0.8) +
        (state.fame > 80 ? 0.8 : 0) +
        rivalEffect.shareShiftPlayer;

      const shareResult = normalizeMarketShares(
        biz.marketShare + playerShareGain,
        rivalRoll.updatedCompetitors,
        rivalEffect.competitorId,
        rivalEffect.eventType === 'major_release' ? 3 : rivalEffect.eventType === 'stumble' ? -3 : 1,
      );
      nextCompetitors = shareResult.competitors;
      nextMarketShare = shareResult.playerShare;
      nextHeadline = rivalEffect.headline;
      nextPendingRivalEffect = rivalEffect;

      if (rivalEffect.eventType === 'major_release') {
        rivalBaseDrain = Math.round(biz.customers * 0.05);
      }

      if (biz.isPrimary) {
        primaryHeadline = rivalEffect.headline;
        primaryCustomerImpact = rivalBaseDrain > 0 ? -rivalBaseDrain : 0;
        primaryShareForRecord = nextMarketShare;
        primaryCompShares = nextCompetitors.map((c) => ({
          id: c.id,
          name: c.name,
          share: c.marketShare,
        }));
      }
    } else {
      // 2nd-4th businesses: simplified market share vs 市場全体
      const shareDelta =
        (thisMonthProducts.length > 0 ? (avgProductRating - 2.8) * 2.2 : -0.5) +
        (biz.reputation >= 4.0 ? 0.6 : 0);
      nextMarketShare = clamp(Math.round(biz.marketShare + shareDelta), 1, 88);
      nextHeadline = `【${biz.name}】市場全体シェア ${nextMarketShare}%（顧客${biz.customers.toLocaleString()}）`;
      nextPendingRivalEffect = null;
    }

    // Customer retention + Media Cross-Referral Synergy + gentle Company-Wide Brand boost
    const churnRate = clamp((100 - biz.retentionRate) / 100, 0.03, 0.45);
    const organicGrowth = biz.reputation >= 3.8 ? Math.round(biz.customers * 0.06) : 0;
    const referralBonus = mediaRef.perBusinessReferrals[biz.id] ?? 0;
    const brandOrganic =
      brand.customerMult > 1 ? Math.round(biz.customers * (brand.customerMult - 1) * 0.25) : 0;
    // If weekly ticks already applied organic/brand/churn across Weeks 1..4, only apply monthly-only synergy & rival drain
    const retainedCustomers = fromWeeklyEngine
      ? Math.max(0, Math.round(biz.customers + referralBonus - rivalBaseDrain))
      : Math.max(
          0,
          Math.round(
            biz.customers * (1 - churnRate * 0.35) +
              organicGrowth +
              referralBonus +
              brandOrganic -
              rivalBaseDrain,
          ),
        );

    // Members monthly fatigue, loyalty & onboarding countdown update
    const updatedMembers = biz.members.map((m) => {
      if (m.isFounder) {
        return { ...m, fatigue: clamp(m.fatigue - 6, 0, 75), loyalty: 100 };
      }
      const nextOnboardingLeft = Math.max(0, (m.onboardingMonthsLeft ?? 0) - 1);
      if (m.restingMonths > 0) {
        return {
          ...m,
          restingMonths: m.restingMonths - 1,
          fatigue: clamp(m.fatigue - 45, 0, 100),
          monthsWithoutRest: 0,
          onboardingMonthsLeft: nextOnboardingLeft,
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
        onboardingMonthsLeft: nextOnboardingLeft,
      };
    });

    // Gentle product freshness decay (grace period 4 months, floor 35%)
    const decayedProducts = decayBusinessProductsFreshness(biz.products, state.month);

    // Trend rotation per business
    let currentTrendAxisA = biz.currentTrendAxisA;
    let nextTrendAxisA = biz.nextTrendAxisA;
    let trendMonthsLeft = biz.trendMonthsLeft - 1;
    const availA = getAvailableAxisA(state, biz.type);
    if (trendMonthsLeft <= 0) {
      currentTrendAxisA = nextTrendAxisA;
      const others = availA.filter((a) => a.id !== currentTrendAxisA);
      nextTrendAxisA = others[Math.floor(rng() * others.length)]?.id ?? availA[0].id;
      trendMonthsLeft = 2;
      if (biz.id === state.activeBusinessId) {
        const newTrendLabel = availA.find((a) => a.id === currentTrendAxisA)?.label ?? '';
        logs.unshift(`【流行変化・${biz.name}】今期の流行は「${newTrendLabel}」に移りました！`);
      }
    }

    const ad = AD_PLANS.find((a) => a.id === biz.adPlanId) ?? AD_PLANS[0];
    totalAdFame += ad.famePerMonth;

    totalRevenue += revenue;
    totalRecurringRevenue += recurringRevenue;
    totalProductRevenue += productRevenue;
    totalCogs += cogs;
    totalBaseSalaries += fixed.baseSalaries;
    totalSocialInsurance += fixed.socialInsurance;
    totalLaborCost += fixed.laborCost;
    totalAdCost += actualAdCost;
    totalRent += fixed.rent;
    totalOperatingProfit += businessProfit;
    totalReceivableCollected += receivableCollected;
    totalNewReceivable += newReceivable;
    totalMonthlyCashChange += bizCashChange;
    totalEndMonthCashDelta += bizEndMonthCashDelta;

    // Post-Merger Integration (PMI) friction step:
    // Without a director: -1 month/mo & minor reputation wobble (-0.1)
    // With a director appointed: -2 months/mo (2x faster) & no reputation wobble
    const pmi = getIntegrationStatus(biz);
    let nextReputation = biz.reputation;
    let nextIntegrationLeft = biz.integrationMonthsLeft ?? 0;
    if (pmi.active) {
      nextIntegrationLeft = Math.max(0, pmi.monthsLeft - pmi.monthlyStep);
      if (pmi.repPenaltyOnMonthEnd !== 0) {
        nextReputation = Math.round(clamp(biz.reputation + pmi.repPenaltyOnMonthEnd, 1.0, 5.0) * 10) / 10;
        logs.unshift(
          `【統合摩擦・${biz.name}】買収後の文化摩擦により評判が ★${biz.reputation.toFixed(1)}→★${nextReputation.toFixed(1)} に揺らぎ（部長任命で安定化2倍速）`,
        );
      }
      if (nextIntegrationLeft === 0) {
        logs.unshift(`【統合完了・${biz.name}】買収事業の組織統合が完了し、通常稼働へ安定しました！`);
      }
    }

    businessPLs.push({
      businessId: biz.id,
      businessName: biz.name,
      businessType: biz.type,
      revenue,
      recurringRevenue,
      productRevenue,
      cogs,
      baseSalaries: fixed.baseSalaries,
      socialInsurance: fixed.socialInsurance,
      laborCost: fixed.laborCost,
      adCost: actualAdCost,
      rent: fixed.rent,
      businessProfit,
      receivableCollected,
      newReceivable,
      cashChange: bizCashChange,
      customers: retainedCustomers,
      reputation: nextReputation,
      marketShare: nextMarketShare,
      mediaReferralCustomers: referralBonus,
      brandCustomerMult: brand.customerMult,
    });

    nextBusinesses.push({
      ...biz,
      customers: retainedCustomers,
      reputation: nextReputation,
      members: updatedMembers,
      products: decayedProducts,
      competitors: nextCompetitors,
      marketShare: nextMarketShare,
      industryNews: nextHeadline,
      pendingCompetitorEffect: nextPendingRivalEffect,
      currentTrendAxisA,
      nextTrendAxisA,
      trendMonthsLeft,
      accountsReceivable: newReceivable,
      lastMonthRevenue: revenue,
      lastMonthProfit: businessProfit,
      lastMonthCashFlow: bizCashChange,
      weeklyAccruedRecurringRev: 0,
      weeklyAccruedImmediateCash: 0,
      weeklyAccruedNewAR: 0,
      weeklyAccruedAdCost: 0,
      weeklyAccruedCustomerDelta: 0,
      directorAutoRanMonth: undefined,
      directorWeeklyActionWeek: undefined,
      integrationMonthsLeft: nextIntegrationLeft,
    });
  }

  // Bank loan monthly service: interest IS a P&L expense; principal repayment is cash-only (NOT an expense)
  const loanSvc = calculateMonthlyLoanService(state.bankLoans ?? []);
  const netProfitAfterInterest = totalOperatingProfit - loanSvc.totalInterest;
  const totalMonthlyCashChangeAfterLoans =
    totalMonthlyCashChange - loanSvc.totalInterest - loanSvc.totalPrincipal;
  const endingCash = Math.round(
    state.cash + totalEndMonthCashDelta - loanSvc.totalInterest - loanSvc.totalPrincipal,
  );
  const endingDebt = getTotalDebt({ bankLoans: loanSvc.nextLoans });
  const burnRate = Math.max(0, -totalMonthlyCashChangeAfterLoans);
  let fame = state.fame + totalAdFame + (netProfitAfterInterest > 0 ? 3 : 0);

  for (const lenderName of loanSvc.paidOffNames) {
    logs.unshift(`【完済】${lenderName}からの借入を完済しました！`);
  }

  const totalCustomersAfter = nextBusinesses.reduce((s, b) => s + b.customers, 0);
  const totalWeight = nextBusinesses.reduce((s, b) => s + Math.max(100, b.customers), 0);
  const companyRepAfter =
    totalWeight > 0
      ? Math.round(
          clamp(
            nextBusinesses.reduce((s, b) => s + b.reputation * Math.max(100, b.customers), 0) /
              totalWeight,
            1.0,
            5.0,
          ) * 10,
        ) / 10
      : state.reputation;

  const activeBizAfter =
    nextBusinesses.find((b) => b.id === state.activeBusinessId) ?? nextBusinesses[0];

  const directorReports: DirectorMonthlyReport[] = nextBusinesses
    .filter((b) => b.lastDirectorReport && b.lastDirectorReport.month === state.month)
    .map((b) => {
      const rep = b.lastDirectorReport!;
      const dir = getBusinessDirectorMember(b);
      const updatedLoyaltyWarning =
        dir && dir.loyalty <= 45
          ? `要注意：${dir.name}部長の忠誠度が${dir.loyalty}に低下中！引き抜き・独立のリスクが高まっています。`
          : rep.loyaltyWarning;
      return {
        ...rep,
        loyaltyWarning: updatedLoyaltyWarning,
      };
    });

  const record: MonthlyRecord = {
    month: state.month,
    revenue: totalRevenue,
    recurringRevenue: totalRecurringRevenue,
    productRevenue: totalProductRevenue,
    salaries: totalLaborCost,
    baseSalaries: totalBaseSalaries,
    socialInsurance: totalSocialInsurance,
    rent: totalRent,
    adCost: totalAdCost,
    cogsAndInventory: totalCogs,
    netProfit: netProfitAfterInterest,
    cashChange: totalMonthlyCashChangeAfterLoans,
    receivableCollected: totalReceivableCollected,
    newReceivable: totalNewReceivable,
    endingReceivable: totalNewReceivable,
    businessPLs,
    burnRate,
    endingCash,
    customers: totalCustomersAfter,
    reputation: companyRepAfter,
    retentionRate: activeBizAfter.retentionRate,
    fame,
    playerShare: primaryShareForRecord,
    competitorShares: primaryCompShares,
    competitorHeadline: primaryHeadline || activeBizAfter.industryNews,
    competitorCustomerImpact: primaryCustomerImpact,
    directorReports,
    loanInterest: loanSvc.totalInterest,
    loanPrincipalRepayment: loanSvc.totalPrincipal,
    endingDebt,
    economyPhase: state.economyCycle?.phase ?? 'normal',
    totalMediaReferralCustomers: mediaRef.totalMonthlyReferrals,
    companyBrandMultiplier: brand.customerMult,
    brandRecruitDiscountPct: brand.recruitDiscountPct,
    scandalSpilloverNote: state.pendingScandalNote ?? undefined,
  };

  // Check funding milestone
  let activeMilestone = state.activeMilestone;
  let valuationPenalty = state.valuationPenalty;
  const achievements = new Set(state.achievements);

  if (activeMilestone) {
    const reached =
      activeMilestone.targetType === 'customers'
        ? totalCustomersAfter >= activeMilestone.targetValue
        : totalRevenue >= activeMilestone.targetValue;

    if (reached) {
      fame += activeMilestone.rewardFame;
      valuationPenalty = clamp(valuationPenalty + 0.12, 0.7, 1.35);
      achievements.add('milestone_clear');
      logs.unshift(
        `【マイルストーン達成】${activeMilestone.description}！知名度+${activeMilestone.rewardFame}`,
      );
      activeMilestone = null;
    } else if (state.month >= activeMilestone.deadlineMonth) {
      valuationPenalty = clamp(valuationPenalty - 0.18, 0.65, 1.35);
      logs.unshift('【マイルストーン未達】期限切れにより次回評価額が下がります…');
      activeMilestone = null;
    }
  }

  // Rotate macro environment & advance multi-year economy cycle
  let environment = { ...state.environment, monthsRemaining: state.environment.monthsRemaining - 1 };
  if (environment.monthsRemaining <= 0) {
    const nextEnv = MACRO_ENVIRONMENTS[Math.floor(rng() * MACRO_ENVIRONMENTS.length)];
    environment = { ...nextEnv, monthsRemaining: 2 + Math.floor(rng() * 2) };
    if (nextEnv.id !== 'steady_market') {
      logs.unshift(`【市場動向】${nextEnv.title}`);
    }
  }

  const ecoAdv = advanceEconomyCycle(state.economyCycle ?? createInitialEconomyCycle(), rng);
  const nextEconomyCycle = ecoAdv.nextCycle;
  if (ecoAdv.changed || ecoAdv.enteredForecastWindow) {
    const ecoNews = getEconomyNewsHeadline(nextEconomyCycle, ecoAdv.changed);
    logs.unshift(ecoNews);
    for (let i = 0; i < nextBusinesses.length; i++) {
      nextBusinesses[i] = {
        ...nextBusinesses[i],
        industryNews: `${ecoNews} ／ ${nextBusinesses[i].industryNews}`,
      };
    }
  }

  const nextMonth = state.month + 1;
  const newHistory = [...state.history, record];
  const queue: ActiveModal[] = [...state.eventQueue];

  // Bankruptcy check STRICTLY on cash <= 0 (including 黒字倒産 when netProfit > 0!)
  if (endingCash <= 0) {
    const kuroji = netProfitAfterInterest > 0;
    return syncActiveBusinessMirrors({
      ...state,
      phase: 'decision',
      monthElapsedSec: 0,
      cash: endingCash,
      fame,
      bankLoans: loanSvc.nextLoans,
      economyCycle: nextEconomyCycle,
      businesses: nextBusinesses,
      history: newHistory,
      pendingSettlement: record,
      activeModal: 'gameover',
      eventQueue: [],
      recentLog: [
        kuroji
          ? '黒字倒産！利益はプラスでしたが、売掛金回収や借入返済の前に手元の現金が尽きてしまいました…'
          : '現金が尽きてしまいました…倒産（ゲームオーバー）',
        ...logs,
      ].slice(0, 16),
    });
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

  const primaryBizAfter = nextBusinesses.find((b) => b.isPrimary) ?? nextBusinesses[0];

  if (state.month % 12 === 0) {
    const award = pickAnnualAward(
      syncActiveBusinessMirrors({ ...state, businesses: nextBusinesses, fame, history: newHistory }),
    );
    pendingAward = award;
    cashAfterBonus += award.prizeCash;
    fame += award.fameGain;
    if (award.won) achievements.add('award_winner');
    queue.push('award');

    const nextYear = getGameYear(nextMonth);
    if (nextYear >= 2 && nextYear <= 9 && !unlockedYears.includes(nextYear)) {
      const unlockDef = ANNUAL_UNLOCKS[primaryBizAfter.type].find((u) => u.year === nextYear);
      if (unlockDef) {
        unlockedYears.push(nextYear);
        if (nextYear === 6) {
          overseasUnlocked = true;
          for (const b of nextBusinesses) b.overseasUnlocked = true;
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
  const tempStateForVal = syncActiveBusinessMirrors({
    ...state,
    month: nextMonth,
    cash: cashAfterBonus,
    fame,
    overseasUnlocked,
    majorCampaignActive,
    businesses: nextBusinesses,
    history: newHistory,
    valuationPenalty,
  });
  const val = calculateValuation(tempStateForVal);
  const currentYear = getGameYear(state.month);
  const primaryCfg = COMPANY_TYPES[primaryBizAfter.type];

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
    val >= primaryCfg.exitValuationTarget * 0.65
  ) {
    lastMaOfferYear = currentYear;
    queue.push('exit_offer');
  }

  // Loyalty <= 30 Rival Poaching / Transfer Event check (from primary business or any business)
  let pendingEvent = state.pendingEvent;
  const allNonFounders = nextBusinesses.flatMap((b) =>
    b.members
      .filter((m) => !m.isFounder && m.loyalty <= 30 && m.restingMonths === 0)
      .map((m) => ({ member: m, biz: b })),
  );
  if (allNonFounders.length > 0 && !pendingEvent) {
    const targetEntry = allNonFounders.sort((a, b) => a.member.loyalty - b.member.loyalty)[0];
    const poachChance = targetEntry.member.loyalty <= 15 ? 0.85 : 0.55;
    if (rng() < poachChance) {
      const rivalPool =
        targetEntry.biz.competitors.length === 2
          ? targetEntry.biz.competitors
          : primaryBizAfter.competitors;
      const rival = rivalPool[rng() < 0.5 ? 0 : 1];
      if (rival) {
        pendingEvent = buildPoachOrQuitEvent(targetEntry.member, rival);
        queue.push('event');
      }
    }
  }

  // Acquisition Market periodic refresh (Year 3+, open slots, every 3 months or when empty)
  let nextAcquisitionMarket = sanitizeAcquisitionMarket(state.acquisitionMarket, {
    month: nextMonth,
    businesses: nextBusinesses,
  }).filter((c) => c.expiresMonth >= nextMonth);
  let nextLastMaRefresh = state.lastAcquisitionMarketRefreshMonth ?? 0;

  if (!canAcquireAnyBusiness({ month: nextMonth, businesses: nextBusinesses }).ok) {
    nextAcquisitionMarket = [];
  } else if (
    nextAcquisitionMarket.length === 0 ||
    nextMonth - nextLastMaRefresh >= ACQUISITION_REFRESH_INTERVAL_MONTHS
  ) {
    nextAcquisitionMarket = generateAcquisitionMarket(
      { month: nextMonth, businesses: nextBusinesses },
      rng,
    );
    nextLastMaRefresh = nextMonth;
    if (nextAcquisitionMarket.length > 0) {
      const ecoShort = getAcquisitionEconomyMeta(nextEconomyCycle.phase).shortLabel;
      logs.unshift(
        `【買収市場更新】新規の買収候補${nextAcquisitionMarket.length}件が提示されました（${ecoShort}・事業一覧から確認）`,
      );
    }
  }

  const preApprovalState: GameState = syncActiveBusinessMirrors({
    ...state,
    month: nextMonth,
    week: 1,
    phase: 'decision',
    monthElapsedSec: 0,
    devInterventionsLeft: WEEKLY_INTERVENTIONS_PER_WEEK,
    bugRisk: 0.22,
    cash: cashAfterBonus,
    fame,
    overseasUnlocked,
    majorCampaignActive,
    unlockedYears,
    lastMaOfferYear,
    fastModeUnlocked,
    businesses: nextBusinesses,
    history: newHistory,
    environment,
    bankLoans: loanSvc.nextLoans,
    economyCycle: nextEconomyCycle,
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
    pendingScandalNote: null,
    monthlyEventIds: [],
    acquisitionMarket: nextAcquisitionMarket,
    lastAcquisitionMarketRefreshMonth: nextLastMaRefresh,
    totalRevenueAccum: state.totalRevenueAccum + totalRecurringRevenue,
    consecutiveProfitMonths: netProfitAfterInterest > 0 ? state.consecutiveProfitMonths + 1 : 0,
    activeModal: state.activeModal ?? 'settlement',
    eventQueue: state.activeModal ? [...queue, 'settlement'] : queue,
    recentLog: [primaryHeadline || activeBizAfter.industryNews, ...logs].slice(0, 16),
  });

  // Roll high-stakes approval queue items (Large Investments / Director Crises)
  // When driven by the weekly turn engine, respect the 1/month cap and use weekly-scaled RNG
  // so Weeks 1..4 never double-trigger in the same month.
  const approvalAlreadyRolledThisMonth =
    fromWeeklyEngine && (preApprovalState.lastApprovalGeneratedMonth ?? -99) >= state.month;
  const settlementApprovalRng: RngFn = fromWeeklyEngine
    ? () => Math.min(0.9999, rng() * 4)
    : rng;

  const newApprovals: ApprovalQueueItem[] = approvalAlreadyRolledThisMonth
    ? []
    : generateMonthlyApprovalItems(preApprovalState, settlementApprovalRng);
  // Roll low-frequency scale-gated Company-Wide Crisis (0-1/year, never in early small 1-biz stage;
  // cooldown automatically blocks double-firing if already triggered in Weeks 1..3)
  const crisisItem = maybeCreateCompanyCrisisApproval(
    {
      ...preApprovalState,
      approvalQueue: [...preApprovalState.approvalQueue, ...newApprovals],
    },
    settlementApprovalRng,
  );
  if (crisisItem) {
    newApprovals.unshift(crisisItem);
  }

  const combinedApprovalQueue = crisisItem
    ? [
        crisisItem,
        ...preApprovalState.approvalQueue,
        ...newApprovals.filter((a) => a.id !== crisisItem.id),
      ].slice(0, 6)
    : [...preApprovalState.approvalQueue, ...newApprovals].slice(0, 6);

  const generatedNonCrisisApproval = newApprovals.some((a) => a.kind !== 'company_crisis');
  let nextState: GameState =
    newApprovals.length > 0
      ? {
          ...preApprovalState,
          lastCompanyCrisisMonth: crisisItem
            ? state.month
            : (preApprovalState.lastCompanyCrisisMonth ?? -99),
          lastApprovalGeneratedMonth: generatedNonCrisisApproval
            ? state.month
            : (preApprovalState.lastApprovalGeneratedMonth ?? -99),
          approvalQueue: combinedApprovalQueue,
          recentLog: [
            crisisItem
              ? `【全社危機】${crisisItem.title} 社長決裁キューへ起案されました！`
              : `【決裁起案】${newApprovals[0].title}`,
            ...preApprovalState.recentLog.slice(0, 15),
          ],
        }
      : preApprovalState;

  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);
  return nextState;
}

export function pickRandomEvent(state: GameState, isDevEvent: boolean, rng: RngFn = Math.random): GameEvent {
  const active = getActiveBusiness(state);
  const monthlyBlocked = new Set<string>([
    ...(state.monthlyEventIds ?? []),
    ...(state.pendingEvent ? [state.pendingEvent.id] : []),
  ]);
  const pool = CHOICE_EVENTS.filter(
    (e) =>
      (e.category === 'common' || e.category === active.type) &&
      (isDevEvent ? true : !e.isDevEvent),
  );
  const nonRepeatPool = pool.filter((e) => !monthlyBlocked.has(e.id));
  const activePool = nonRepeatPool.length > 0 ? nonRepeatPool : pool;

  const dilemmas = activePool.filter((e) => e.isDilemma && !state.seenEvents.includes(e.id));
  if (dilemmas.length > 0 && rng() < 0.65) {
    return dilemmas[Math.floor(rng() * dilemmas.length)];
  }
  const unseen = activePool.filter((e) => !state.seenEvents.includes(e.id));
  const candidates = unseen.length > 0 ? unseen : activePool;
  return candidates[Math.floor(rng() * candidates.length)];
}

/**
 * Estimates weekly development progress percentage (~25%/week baseline = ~4 weeks to complete).
 */
export function calculateWeeklyProjectProgress(
  biz: BusinessUnit,
  proj: ActiveProject,
): { weeklyProgress: number; avgSpeed: number; avgSkill: number } {
  const team = getAssignedMembers(biz, proj);
  const avgSpeed =
    team.reduce((sum, m) => {
      const pm = PERSONALITY_META[m.personality];
      const fatigueFactor = m.fatigue >= 80 ? 0.55 : m.fatigue >= 55 ? 0.78 : 1.0;
      const loyaltyFactor = m.loyalty <= 30 ? 0.78 : 1.0;
      const onboardFactor = getMemberEffectiveMultiplier(m);
      return sum + m.speed * pm.speedBonus * fatigueFactor * loyaltyFactor * onboardFactor;
    }, 0) / Math.max(1, team.length);

  const avgSkill =
    team.reduce((sum, m) => {
      const pm = PERSONALITY_META[m.personality];
      const fatigueFactor = m.fatigue >= 80 ? 0.65 : m.fatigue >= 55 ? 0.85 : 1.0;
      const onboardFactor = getMemberEffectiveMultiplier(m);
      return sum + m.skill * pm.qualityBonus * fatigueFactor * onboardFactor;
    }, 0) / Math.max(1, team.length);

  const crunchBoost = proj.deathMarch ? 1.25 : 1.0;
  const teamFactor = team.length >= 3 ? 1.12 : team.length === 2 ? 1.04 : 0.96;
  const weeklyProgress = clamp(Math.round((21 + avgSpeed * 0.13) * teamFactor * crunchBoost), 16, 42);
  return { weeklyProgress, avgSpeed, avgSkill };
}

export function estimateProjectWeeksRemaining(biz: BusinessUnit, proj: ActiveProject): number {
  const remaining = Math.max(0, 100 - proj.progress);
  if (remaining <= 0) return 0;
  const { weeklyProgress } = calculateWeeklyProjectProgress(biz, proj);
  return Math.max(1, Math.ceil(remaining / Math.max(1, weeklyProgress)));
}

/**
 * Core Turn-Based Weekly Tick: advances the company by exactly 1 week.
 * - Runs delegated directors once per month if idle
 * - Books weekly recurring revenue (with AR split), weekly ad cost, and weekly customer delta
 * - Advances active projects (~25%/week => ~4 weeks) and releases at 100%
 * - Rolls weekly events/dilemmas
 * - Resets weekly field intervention count to 1
 * - Connects seamlessly to processMonthlySettlement at Week 4 (Month-End)
 */
export function advanceWeek(state: GameState, rng: RngFn = Math.random): GameState {
  if (state.activeModal === 'gameover') return state;

  const currentMonth = state.month;
  const currentWeek: 1 | 2 | 3 | 4 =
    state.week === 1 || state.week === 2 || state.week === 3 || state.week === 4 ? state.week : 1;
  const isWeek4 = currentWeek === 4;

  // Clear modal transient state from previous turn if advancing programmatically
  let workingState: GameState = {
    ...state,
    phase: 'decision',
    activeModal: null,
    pendingWeeklyReport: null,
    eventQueue: state.eventQueue.filter((m) => m !== 'weekly_report'),
  };

  const weekEvents: string[] = [];

  // 1. Delegated Business Directors weekly auto-management (runs every week W1..W4 and aggregates into Monthly Report)
  const dirPass = runDelegatedDirectorsForWeek(workingState, currentWeek, rng);
  workingState = dirPass.nextState;
  if (dirPass.directorLogs.length > 0) {
    weekEvents.push(...dirPass.directorLogs);
    workingState = {
      ...workingState,
      bugRisk: computeCompanyBugRisk(workingState, dirPass.directorBugRiskDelta),
      recentLog: [...dirPass.directorLogs, ...workingState.recentLog].slice(0, 18),
    };
  }

  // 2. Weekly Recurring Revenue, Weekly Ad Cost & Weekly Customer Delta per business
  const brand = getCompanyBrandMetrics(workingState);
  let totalWeeklyRevenue = 0;
  let totalWeeklyAdCost = 0;
  let totalWeeklyImmediateCash = 0;
  let totalWeeklyNewAR = 0;
  let totalWeeklyCustomerDelta = 0;
  const businessLines: WeeklyBusinessLine[] = [];

  const cashBeforeWeeklyOps = workingState.cash;
  const businessesAfterWeeklyOps = workingState.businesses.map((biz) => {
    const estMonthlyRecurring = estimateBusinessRecurringRevenue(biz, workingState);
    const weeklyRecurringRev = Math.round(estMonthlyRecurring / 4);
    const arRatio = RECEIVABLE_RATIOS[biz.type];
    const weeklyImmediateCash = Math.round(weeklyRecurringRev * (1 - arRatio));
    const weeklyNewAR = weeklyRecurringRev - weeklyImmediateCash;

    const adPlan = AD_PLANS.find((a) => a.id === biz.adPlanId) ?? AD_PLANS[0];
    const accruedAd = Math.round(biz.weeklyAccruedAdCost ?? 0);
    const weeklyAdCost = isWeek4
      ? Math.max(0, adPlan.monthlyCost - accruedAd)
      : Math.round(adPlan.monthlyCost / 4);

    // Weekly customer movement (~1/4 of monthly organic + brand - churn)
    const churnRate = clamp((100 - biz.retentionRate) / 100, 0.03, 0.45);
    const weeklyChurn = Math.round((biz.customers * churnRate * 0.35) / 4);
    const weeklyOrganic = biz.reputation >= 3.8 ? Math.round((biz.customers * 0.06) / 4) : 0;
    const weeklyBrandOrganic =
      brand.customerMult > 1 ? Math.round((biz.customers * (brand.customerMult - 1) * 0.25) / 4) : 0;
    const nextCustomers = Math.max(0, biz.customers + weeklyOrganic + weeklyBrandOrganic - weeklyChurn);
    const custDelta = nextCustomers - biz.customers;

    totalWeeklyRevenue += weeklyRecurringRev;
    totalWeeklyAdCost += weeklyAdCost;
    totalWeeklyImmediateCash += weeklyImmediateCash;
    totalWeeklyNewAR += weeklyNewAR;
    totalWeeklyCustomerDelta += custDelta;

    businessLines.push({
      businessId: biz.id,
      businessName: biz.name,
      businessType: biz.type,
      weeklyRevenue: weeklyRecurringRev,
      weeklyAdCost,
      customerDelta: custDelta,
      customersAfter: nextCustomers,
    });

    return {
      ...biz,
      customers: nextCustomers,
      weeklyAccruedRecurringRev: Math.round((biz.weeklyAccruedRecurringRev ?? 0) + weeklyRecurringRev),
      weeklyAccruedImmediateCash: Math.round(
        (biz.weeklyAccruedImmediateCash ?? 0) + weeklyImmediateCash,
      ),
      weeklyAccruedNewAR: Math.round((biz.weeklyAccruedNewAR ?? 0) + weeklyNewAR),
      weeklyAccruedAdCost: accruedAd + weeklyAdCost,
      weeklyAccruedCustomerDelta: Math.round((biz.weeklyAccruedCustomerDelta ?? 0) + custDelta),
    };
  });

  workingState = syncActiveBusinessMirrors({
    ...workingState,
    cash: Math.round(workingState.cash + totalWeeklyImmediateCash - totalWeeklyAdCost),
    businesses: businessesAfterWeeklyOps,
  });

  // 3. Weekly Development Progress (~25%/week => ~4 weeks to 100%)
  const completedPairs: { bizId: string; bizName: string; proj: ActiveProject }[] = [];
  const projectProgress: WeeklyProjectProgressItem[] = [];
  let triggeredDevEvent: GameEvent | null = null;
  const directorHandledEvents: { bizId: string; title: string; detail: string }[] = [];
  const monthlyEventIdSet = new Set<string>(workingState.monthlyEventIds ?? []);

  const businessesAfterDev = workingState.businesses.map((biz) => {
    if (biz.activeProjects.length === 0) return biz;
    const remainingProjects: ActiveProject[] = [];

    for (const proj of biz.activeProjects) {
      const prevProgress = Math.round(proj.progress);
      const { weeklyProgress, avgSpeed, avgSkill } = calculateWeeklyProjectProgress(biz, proj);
      const deltaProg = Math.min(100 - proj.progress, weeklyProgress);
      const nextProgress = Math.min(100, proj.progress + deltaProg);

      const qualityGain = (avgSkill / 110) * deltaProg * 0.75;
      const appealGain = ((avgSkill * 0.5 + avgSpeed * 0.5) / 110) * deltaProg * 0.72;

      const updated: ActiveProject = {
        ...proj,
        progress: nextProgress,
        qualityScore: proj.qualityScore + qualityGain,
        appealScore: proj.appealScore + appealGain,
      };

      const completed = updated.progress >= 100;
      projectProgress.push({
        businessId: biz.id,
        businessName: biz.name,
        projectName: proj.name,
        prevProgress,
        nextProgress: Math.round(nextProgress),
        deltaProgress: Math.round(nextProgress) - prevProgress,
        completed,
        isRenewal: proj.isRenewal,
      });

      // Mid-development event check around 48..99% (max 1 interactive event per week, no duplicate in same month)
      if (
        !completed &&
        !updated.midEventTriggered &&
        updated.progress >= 48 &&
        !triggeredDevEvent &&
        !workingState.pendingEvent
      ) {
        updated.midEventTriggered = true;
        if (rng() < 0.65) {
          const rolled = pickRandomEvent(workingState, true, rng);
          if (!monthlyEventIdSet.has(rolled.id)) {
            monthlyEventIdSet.add(rolled.id);
            if (isBusinessDelegatedActive(biz) && isMinorEventForDirector(rolled, biz, workingState)) {
              const detail = `現場判断で「${rolled.title}」を処理しました。`;
              weekEvents.push(`【現場対応】${biz.name}の部長が「${rolled.title}」を現場判断で処理しました。`);
              directorHandledEvents.push({ bizId: biz.id, title: rolled.title, detail });
            } else {
              triggeredDevEvent = rolled;
            }
          }
        }
      }

      if (completed) {
        completedPairs.push({ bizId: biz.id, bizName: biz.name, proj: { ...updated, progress: 100 } });
      } else {
        remainingProjects.push(updated);
      }
    }

    return {
      ...biz,
      activeProjects: remainingProjects,
    };
  });

  workingState = syncActiveBusinessMirrors({
    ...workingState,
    monthlyEventIds: Array.from(monthlyEventIdSet),
    businesses: businessesAfterDev.map((b) => {
      const handled = directorHandledEvents.filter((h) => h.bizId === b.id);
      if (handled.length === 0) return b;
      return handled.reduce(
        (acc, h) =>
          appendDirectorWeeklyReportLine(acc, currentMonth, currentWeek, `現場判断：${h.detail}`, {
            minorEventHandled: `${h.title}：${h.detail}`,
          }),
        b,
      );
    }),
  });

  // 4. Complete 100% releases immediately (and record delegated business releases in Director Monthly Report)
  const releasedNames: string[] = [];
  for (const done of completedPairs) {
    const res = completeProjectRelease(workingState, done.proj, rng, done.bizId);
    workingState = res.nextState;
    releasedNames.push(res.released.name);
    totalWeeklyRevenue += res.released.initialRevenue;
    totalWeeklyCustomerDelta += res.released.newCustomers;

    const bizLine = businessLines.find((l) => l.businessId === done.bizId);
    if (bizLine) {
      bizLine.weeklyRevenue += res.released.initialRevenue;
      bizLine.customerDelta += res.released.newCustomers;
      const updatedBiz = workingState.businesses.find((b) => b.id === done.bizId);
      if (updatedBiz) bizLine.customersAfter = updatedBiz.customers;
    }

    workingState = syncActiveBusinessMirrors({
      ...workingState,
      businesses: workingState.businesses.map((b) =>
        b.id === done.bizId && isBusinessDelegatedActive(b)
          ? appendDirectorWeeklyReportLine(
              b,
              currentMonth,
              currentWeek,
              `リリース完了：「${res.released.name}」（評価★${res.released.rating.toFixed(1)}・初動売上+${res.released.initialRevenue}万・新規+${res.released.newCustomers}）`,
            )
          : b,
      ),
    });

    weekEvents.push(
      `【リリース完了】${done.bizName}「${res.released.name}」（評価★${res.released.rating.toFixed(1)}・初動売上+${res.released.initialRevenue}万・新規+${res.released.newCustomers}）`,
    );
  }

  // 5. Weekly non-dev event roll (max 1 interactive event per week, skipped when dev event or release occurred)
  if (!triggeredDevEvent && !workingState.pendingEvent && completedPairs.length === 0) {
    if (rng() < 0.16) {
      const rolled = pickRandomEvent(workingState, false, rng);
      if (!monthlyEventIdSet.has(rolled.id)) {
        monthlyEventIdSet.add(rolled.id);
        const activeBiz = getActiveBusiness(workingState);
        if (isBusinessDelegatedActive(activeBiz) && isMinorEventForDirector(rolled, activeBiz, workingState)) {
          const detail = `「${rolled.title}」を自律対応しました。`;
          weekEvents.push(`【現場対応】${activeBiz.name}の部長が${detail}`);
          workingState = syncActiveBusinessMirrors({
            ...workingState,
            monthlyEventIds: Array.from(monthlyEventIdSet),
            businesses: workingState.businesses.map((b) =>
              b.id === activeBiz.id
                ? appendDirectorWeeklyReportLine(b, currentMonth, currentWeek, `現場判断：${detail}`, {
                    minorEventHandled: `${rolled.title}：${detail}`,
                  })
                : b,
            ),
          });
        } else {
          triggeredDevEvent = rolled;
        }
      }
    }
  }

  const resolvedWeeklyEvent = triggeredDevEvent as GameEvent | null;
  if (resolvedWeeklyEvent) {
    monthlyEventIdSet.add(resolvedWeeklyEvent.id);
    workingState = {
      ...workingState,
      pendingEvent: resolvedWeeklyEvent,
      monthlyEventIds: Array.from(monthlyEventIdSet),
      seenEvents: [...workingState.seenEvents.slice(-25), resolvedWeeklyEvent.id],
    };
    weekEvents.push(`【イベント発生】${resolvedWeeklyEvent.title}（判断が必要です）`);
  }

  const netCashDeltaThisWeek = Math.round(workingState.cash - cashBeforeWeeklyOps);

  // 6. Mid-month cash exhaustion check (if not Week 4, since Week 4 runs full settlement bankruptcy check)
  if (!isWeek4 && workingState.cash <= 0) {
    return syncActiveBusinessMirrors({
      ...workingState,
      phase: 'decision',
      devInterventionsLeft: WEEKLY_INTERVENTIONS_PER_WEEK,
      activeModal: 'gameover',
      eventQueue: [],
      pendingWeeklyReport: null,
      recentLog: [
        '週次運転資金（広告費等）の支払いで現金が尽きました…倒産（ゲームオーバー）',
        ...workingState.recentLog.slice(0, 15),
      ],
    });
  }

  // 6.5. Mid-month (Weeks 1..3) Approval Queue & Company-Wide Crisis rolls (strictly capped at 1/month;
  // Week 4 Month-End skips if already rolled this month, and advanceFourWeeks halts immediately on the exact week!)
  if (!isWeek4) {
    const weeklyApprovalRng: RngFn = () => Math.min(0.9999, rng() * 4);
    const weeklyNewApprovals: ApprovalQueueItem[] =
      (workingState.lastApprovalGeneratedMonth ?? -99) < currentMonth
        ? generateMonthlyApprovalItems(workingState, weeklyApprovalRng)
        : [];
    const weeklyCrisis = maybeCreateCompanyCrisisApproval(
      {
        ...workingState,
        approvalQueue: [...workingState.approvalQueue, ...weeklyNewApprovals],
      },
      weeklyApprovalRng,
    );
    if (weeklyCrisis) {
      weeklyNewApprovals.unshift(weeklyCrisis);
    }

    if (weeklyNewApprovals.length > 0) {
      const nextQueue = weeklyCrisis
        ? [
            weeklyCrisis,
            ...workingState.approvalQueue,
            ...weeklyNewApprovals.filter((a) => a.id !== weeklyCrisis.id),
          ].slice(0, 6)
        : [...workingState.approvalQueue, ...weeklyNewApprovals].slice(0, 6);
      const generatedNonCrisis = weeklyNewApprovals.some((a) => a.kind !== 'company_crisis');

      workingState = {
        ...workingState,
        approvalQueue: nextQueue,
        lastCompanyCrisisMonth: weeklyCrisis
          ? currentMonth
          : (workingState.lastCompanyCrisisMonth ?? -99),
        lastApprovalGeneratedMonth: generatedNonCrisis
          ? currentMonth
          : (workingState.lastApprovalGeneratedMonth ?? -99),
        recentLog: [
          weeklyCrisis
            ? `【全社危機】${weeklyCrisis.title} 社長決裁キューへ起案されました！`
            : `【決裁起案】${weeklyNewApprovals[0].title}`,
          ...workingState.recentLog.slice(0, 15),
        ],
      };

      for (const item of weeklyNewApprovals) {
        weekEvents.push(
          item.kind === 'company_crisis'
            ? `【全社危機発生】${item.title}（決裁キューへ登録）`
            : `【決裁起案】${item.title}`,
        );
      }
    }
  }

  // 7. Advance Week OR run Week 4 Month-End Settlement
  const prevApprovalsCount = workingState.approvalQueue.length;
  let finalState: GameState;
  const followUpQueue: ActiveModal[] = [];

  if (!isWeek4) {
    const nextWeek = (currentWeek + 1) as 1 | 2 | 3 | 4;
    if (releasedNames.length > 0 && workingState.pendingRelease) followUpQueue.push('release');
    if (resolvedWeeklyEvent && workingState.pendingEvent) followUpQueue.push('event');

    finalState = syncActiveBusinessMirrors({
      ...workingState,
      week: nextWeek,
      phase: 'decision',
      monthElapsedSec: 0,
      devInterventionsLeft: WEEKLY_INTERVENTIONS_PER_WEEK,
    });
  } else {
    // Week 4 (Month-End): connect seamlessly to existing Monthly Settlement!
    const settled = processMonthlySettlement(
      {
        ...workingState,
        activeModal: null,
        eventQueue: [],
      },
      rng,
      { fromWeeklyEngine: true },
    );

    if (settled.activeModal === 'gameover') {
      return settled;
    }

    if (settled.approvalQueue.length > prevApprovalsCount) {
      const newest = settled.approvalQueue[0];
      if (newest) {
        weekEvents.push(
          newest.kind === 'company_crisis'
            ? `【全社危機発生】${newest.title}（決裁キューへ登録）`
            : `【決裁起案】${newest.title}`,
        );
      }
    }

    if (releasedNames.length > 0 && settled.pendingRelease) followUpQueue.push('release');
    if (resolvedWeeklyEvent && settled.pendingEvent) followUpQueue.push('event');

    // Append settlement & all monthly follow-up modals cleanly without duplicates
    const monthlyModals: ActiveModal[] = [];
    if (settled.activeModal) monthlyModals.push(settled.activeModal);
    for (const m of settled.eventQueue) {
      if (m) monthlyModals.push(m);
    }
    for (const m of monthlyModals) {
      if (!followUpQueue.includes(m)) followUpQueue.push(m);
    }

    finalState = settled;
  }

  const weeklyReport: WeeklyReport = {
    month: currentMonth,
    startWeek: currentWeek,
    endWeek: currentWeek,
    weeksAdvanced: 1,
    isMonthEnd: isWeek4,
    stopReason: null,
    totalRevenue: totalWeeklyRevenue,
    totalAdCost: totalWeeklyAdCost,
    totalImmediateCashIn: totalWeeklyImmediateCash,
    totalNewReceivable: totalWeeklyNewAR,
    netCashDelta: netCashDeltaThisWeek,
    totalCustomerDelta: totalWeeklyCustomerDelta,
    businessLines,
    projectProgress,
    events: weekEvents,
    releasedNames,
    pendingApprovalCount: finalState.approvalQueue.length,
    hasTriggeredEvent: Boolean(resolvedWeeklyEvent || finalState.pendingEvent),
  };

  return {
    ...finalState,
    phase: 'decision',
    devInterventionsLeft: WEEKLY_INTERVENTIONS_PER_WEEK,
    pendingWeeklyReport: weeklyReport,
    activeModal: 'weekly_report',
    eventQueue: followUpQueue,
  };
}

/**
 * Batch-advances up to 4 weeks (through Month-End W4), halting immediately whenever
 * player judgment is needed: Product Release (100%), Pending Approval / Company Crisis,
 * Interactive Event / Dilemma, Bankruptcy, or Month-End Settlement.
 */
export function advanceFourWeeks(state: GameState, rng: RngFn = Math.random): GameState {
  if (state.activeModal === 'gameover') return state;

  const startMonth = state.month;
  const startWeek =
    state.week === 1 || state.week === 2 || state.week === 3 || state.week === 4 ? state.week : 1;
  const maxSteps = Math.max(1, 5 - startWeek);

  let current = state;
  let weeksAdvanced = 0;
  let endWeek = startWeek;
  let stopReason: string | null = null;
  let isMonthEnd = false;

  let aggRevenue = 0;
  let aggAdCost = 0;
  let aggImmediateCash = 0;
  let aggNewAR = 0;
  let aggNetCash = 0;
  let aggCustomerDelta = 0;
  const bizLineMap = new Map<string, WeeklyBusinessLine>();
  const projMap = new Map<string, WeeklyProjectProgressItem>();
  const aggEvents: string[] = [];
  const aggReleased: string[] = [];

  for (let step = 0; step < maxSteps; step++) {
    const prevApprovalCount = current.approvalQueue.length;
    const prevCrisisCount = current.approvalQueue.filter((a) => a.kind === 'company_crisis').length;
    const prevReleaseId = current.pendingRelease?.id ?? null;

    const next = advanceWeek(current, rng);
    weeksAdvanced += 1;

    if (next.activeModal === 'gameover') {
      return next;
    }

    const rep = next.pendingWeeklyReport;
    if (rep) {
      endWeek = rep.endWeek;
      isMonthEnd = rep.isMonthEnd;
      aggRevenue += rep.totalRevenue;
      aggAdCost += rep.totalAdCost;
      aggImmediateCash += rep.totalImmediateCashIn;
      aggNewAR += rep.totalNewReceivable;
      aggNetCash += rep.netCashDelta;
      aggCustomerDelta += rep.totalCustomerDelta;

      for (const line of rep.businessLines) {
        const existing = bizLineMap.get(line.businessId);
        if (!existing) {
          bizLineMap.set(line.businessId, { ...line });
        } else {
          existing.weeklyRevenue += line.weeklyRevenue;
          existing.weeklyAdCost += line.weeklyAdCost;
          existing.customerDelta += line.customerDelta;
          existing.customersAfter = line.customersAfter;
        }
      }

      for (const p of rep.projectProgress) {
        const key = `${p.businessId}::${p.projectName}`;
        const existing = projMap.get(key);
        if (!existing) {
          projMap.set(key, { ...p });
        } else {
          existing.nextProgress = p.nextProgress;
          existing.deltaProgress = existing.nextProgress - existing.prevProgress;
          existing.completed = existing.completed || p.completed;
        }
      }

      for (const ev of rep.events) {
        aggEvents.push(weeksAdvanced > 1 || maxSteps > 1 ? `[W${rep.endWeek}] ${ev}` : ev);
      }
      aggReleased.push(...rep.releasedNames);
    }

    current = next;

    const nextCrisisCount = next.approvalQueue.filter((a) => a.kind === 'company_crisis').length;
    const hasNewCrisis = nextCrisisCount > prevCrisisCount;
    const hasNewApproval = next.approvalQueue.length > prevApprovalCount;
    const hasNewRelease =
      Boolean(next.pendingRelease && next.pendingRelease.id !== prevReleaseId) ||
      Boolean(rep && rep.releasedNames.length > 0);
    const hasInteractiveEvent = Boolean(next.pendingEvent);

    if (hasNewCrisis) {
      stopReason = `第${endWeek}週で停止：全社危機が発生しました（決裁対応が必要です）`;
      break;
    }
    if (hasNewApproval) {
      stopReason = `第${endWeek}週で停止：新たな決裁案件が発生しました`;
      break;
    }
    if (hasNewRelease) {
      stopReason = isMonthEnd
        ? null
        : `第${endWeek}週で停止：商品リリースが完了しました`;
      break;
    }
    if (hasInteractiveEvent) {
      stopReason = isMonthEnd
        ? null
        : `第${endWeek}週で停止：判断が必要なイベントが発生しました`;
      break;
    }
    if (isMonthEnd) {
      break;
    }
  }

  const combinedReport: WeeklyReport = {
    month: startMonth,
    startWeek,
    endWeek,
    weeksAdvanced,
    isMonthEnd,
    stopReason,
    totalRevenue: aggRevenue,
    totalAdCost: aggAdCost,
    totalImmediateCashIn: aggImmediateCash,
    totalNewReceivable: aggNewAR,
    netCashDelta: aggNetCash,
    totalCustomerDelta: aggCustomerDelta,
    businessLines: Array.from(bizLineMap.values()),
    projectProgress: Array.from(projMap.values()),
    events: aggEvents,
    releasedNames: aggReleased,
    pendingApprovalCount: current.approvalQueue.length,
    hasTriggeredEvent: Boolean(current.pendingEvent),
  };

  return {
    ...current,
    pendingWeeklyReport: combinedReport,
    activeModal: 'weekly_report',
  };
}

export function advanceSimulation(
  state: GameState,
  _realDeltaSec: number,
  _rng: RngFn = Math.random,
): GameState {
  // Realtime automatic progression is disabled in turn-based mode.
  // Time only advances when the player triggers advanceWeek / advanceFourWeeks.
  return state;
}

export function resolveEventChoice(
  state: GameState,
  choice: EventChoice,
  rng: RngFn = Math.random,
): GameState {
  const ev = state.pendingEvent;
  if (!ev) return state;

  const wasAccident =
    typeof choice.riskChance === 'number' &&
    choice.riskEffects !== undefined &&
    rng() < choice.riskChance;

  const eff: EventEffectBundle = wasAccident ? choice.riskEffects! : choice.effects;
  const outcomeText = wasAccident ? (choice.riskOutcomeText ?? choice.outcomeText) : choice.outcomeText;
  const deltas: string[] = [];

  const active = getActiveBusiness(state);
  let cash = state.cash;
  let fame = state.fame;
  let bugRisk = state.bugRisk;

  let bizRep = active.reputation;
  let bizCustomers = active.customers;
  let bizRetention = active.retentionRate;
  let bizMembers = [...active.members];
  let bizActiveProjects = [...active.activeProjects];
  let bizCompetitors = [...active.competitors];
  let bizMarketShare = active.marketShare;
  let bizIndustryNews = active.industryNews;

  // Handle cross-business poaching target if member belongs to another business
  let nextBusinesses = [...state.businesses];
  const memberOwnerBiz = eff.leaveMemberId
    ? state.businesses.find((b) => b.members.some((m) => m.id === eff.leaveMemberId))
    : ev.targetMemberName
      ? state.businesses.find((b) => b.members.some((m) => m.name === ev.targetMemberName))
      : null;

  if (eff.cash) {
    cash = Math.max(0, cash + eff.cash);
    deltas.push(`現金 ${eff.cash > 0 ? '+' : ''}${eff.cash}万円`);
  }
  if (eff.reputation) {
    bizRep = Math.round(clamp(bizRep + eff.reputation, 1.0, 5.0) * 10) / 10;
    deltas.push(`評判 ${eff.reputation > 0 ? '+' : ''}${eff.reputation.toFixed(2)}`);
  }
  if (eff.customers) {
    bizCustomers = Math.max(0, bizCustomers + eff.customers);
    const label = COMPANY_TYPES[active.type].customerLabel;
    deltas.push(`${label} ${eff.customers > 0 ? '+' : ''}${eff.customers}`);
  }
  if (eff.fame) {
    fame = Math.max(0, fame + eff.fame);
    deltas.push(`知名度 ${eff.fame > 0 ? '+' : ''}${eff.fame}`);
  }
  if (eff.retention) {
    bizRetention = clamp(bizRetention + eff.retention, 35, 98);
    deltas.push(`${COMPANY_TYPES[active.type].retentionLabel} ${eff.retention > 0 ? '+' : ''}${eff.retention}%`);
  }
  if (eff.fatigue) {
    bizMembers = bizMembers.map((m) => ({
      ...m,
      fatigue: clamp(m.fatigue + eff.fatigue!, 0, m.isFounder ? 75 : 100),
    }));
    deltas.push(`全員の疲労 ${eff.fatigue > 0 ? '+' : ''}${eff.fatigue}`);
  }
  if (eff.loyalty) {
    bizMembers = bizMembers.map((m) =>
      m.isFounder ? m : { ...m, loyalty: clamp(m.loyalty + eff.loyalty!, 0, 100) },
    );
    deltas.push(`忠誠度 ${eff.loyalty > 0 ? '+' : ''}${eff.loyalty}`);
  }
  if (eff.bugRiskDelta) {
    bugRisk = clamp(Math.round((bugRisk + eff.bugRiskDelta) * 100) / 100, 0.03, 0.65);
    deltas.push(`バグ率 ${eff.bugRiskDelta > 0 ? '+' : ''}${Math.round(eff.bugRiskDelta * 100)}%`);
  }
  if ((eff.projectQuality || eff.projectProgress) && bizActiveProjects.length > 0) {
    bizActiveProjects = bizActiveProjects.map((p, idx) =>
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

  // Apply active-business edits first
  nextBusinesses = nextBusinesses.map((b) =>
    b.id === active.id
      ? {
          ...b,
          reputation: bizRep,
          customers: bizCustomers,
          retentionRate: bizRetention,
          members: bizMembers,
          activeProjects: bizActiveProjects,
          competitors: bizCompetitors,
          marketShare: bizMarketShare,
          industryNews: bizIndustryNews,
        }
      : b,
  );

  // Apply leave/transfer or raise on the actual business owning the target member
  if (eff.leaveMemberId) {
    const owner = memberOwnerBiz ?? active;
    const leaving = owner.members.find((m) => m.id === eff.leaveMemberId);
    nextBusinesses = nextBusinesses.map((b) => {
      if (b.id !== owner.id) return b;
      return {
        ...b,
        members: b.members.filter((m) => m.id !== eff.leaveMemberId),
        director: b.director?.memberId === eff.leaveMemberId ? null : b.director,
      };
    });
    if (eff.transferToCompetitorId && leaving) {
      const rivalBiz =
        nextBusinesses.find((b) => b.competitors.some((c) => c.id === eff.transferToCompetitorId)) ??
        nextBusinesses[0];
      const rival = rivalBiz.competitors.find((c) => c.id === eff.transferToCompetitorId);
      const speedBoost = Math.max(8, Math.round(leaving.speed * 0.22));
      nextBusinesses = nextBusinesses.map((b) => {
        if (b.id !== rivalBiz.id) return b;
        const updatedComps = b.competitors.map((c) =>
          c.id === eff.transferToCompetitorId
            ? {
                ...c,
                devSpeed: Math.min(120, c.devSpeed + speedBoost),
                recruitedExMembers: [...(c.recruitedExMembers ?? []), leaving.name],
              }
            : c,
        );
        const norm = normalizeMarketShares(b.marketShare - 2, updatedComps, eff.transferToCompetitorId, 3);
        return {
          ...b,
          competitors: norm.competitors,
          marketShare: norm.playerShare,
          industryNews: rival
            ? `【衝撃移籍】元自社の${leaving.name}が${rival.name}へ移籍！開発スピード+${speedBoost}『${rival.catchphrase}』と${rival.ceoName}社長`
            : b.industryNews,
        };
      });
      if (rival) {
        deltas.push(`${leaving.name}が${rival.name}へ移籍（競合速度+${speedBoost}）`);
      }
    } else {
      deltas.push(`${ev.targetMemberName ?? 'メンバー'}が退職`);
    }
  }
  if (eff.salaryRaise && ev.targetMemberName) {
    nextBusinesses = nextBusinesses.map((b) => ({
      ...b,
      members: b.members.map((m) =>
        m.name === ev.targetMemberName
          ? { ...m, salary: m.salary + eff.salaryRaise!, monthsWithoutRaise: 0 }
          : m,
      ),
    }));
    deltas.push(`${ev.targetMemberName}の月給 +${eff.salaryRaise}万円`);
  }

  let nextState: GameState = syncActiveBusinessMirrors({
    ...state,
    cash,
    fame,
    bugRisk,
    businesses: nextBusinesses,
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
  });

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
    pendingWeeklyReport: state.activeModal === 'weekly_report' ? null : state.pendingWeeklyReport,
    pendingHeadhuntJoin: state.activeModal === 'headhunt_join' ? null : state.pendingHeadhuntJoin,
    lastHeadhuntRejection: state.activeModal === 'recruit' ? null : state.lastHeadhuntRejection,
    activeModal: nextQueued ?? null,
    eventQueue: restQueue,
  };
}

export function hireCandidate(state: GameState, candidateId: string): GameState {
  const active = getActiveBusiness(state);
  if (active.members.length >= getMaxMembers(state, active)) return state;
  if (state.recruitedIds.includes(candidateId)) return state;
  const tmpl = CANDIDATE_POOL.find((c) => c.id === candidateId);
  if (!tmpl) return state;

  const feeInfo = getEffectiveHiringFee(tmpl.hiringFee, state);
  if (state.cash < feeInfo.finalFee) return state;

  const hiringTier = getCandidateHiringTier(tmpl);
  const onboardCfg = getOnboardingConfig(hiringTier);

  const newMember: Member = {
    ...tmpl,
    hiringFee: feeInfo.finalFee,
    level: 1,
    exp: 0,
    fatigue: 0,
    loyalty: getInitialLoyaltyForPersonality(tmpl.personality),
    monthsWithoutRest: 0,
    monthsWithoutRaise: 0,
    restingMonths: 0,
    hiringTier,
    onboardingMonthsLeft: onboardCfg.months,
    onboardingTotalMonths: onboardCfg.months,
  };

  const brandNote = feeInfo.discountPct > 0 ? `・ブランド割-${feeInfo.discountPct}%` : '';

  const nextState = updateActiveBusiness(
    {
      ...state,
      cash: state.cash - feeInfo.finalFee,
      recruitedIds: [...state.recruitedIds, candidateId],
      recentLog: [
        `【${active.name}】${tmpl.name}（${onboardCfg.badge}・${onboardCfg.shortDesc}・紹介費${feeInfo.finalFee}万${brandNote}）を採用しました！`,
        ...state.recentLog.slice(0, 14),
      ],
    },
    (biz) => ({
      ...biz,
      members: [...biz.members, newMember],
    }),
  );

  return evaluateStageAndAchievements(nextState);
}

export function dismissHeadhuntRejection(state: GameState): GameState {
  if (!state.lastHeadhuntRejection) return state;
  return {
    ...state,
    lastHeadhuntRejection: null,
  };
}

export function attemptHeadhuntCandidate(state: GameState, candidateId: string): GameState {
  const candidate = getLegendaryCandidateById(candidateId);
  if (!candidate) return state;

  const active = getActiveBusiness(state);
  if (active.members.length >= getMaxMembers(state, active)) return state;

  const alreadyRecruited =
    state.recruitedIds.includes(candidateId) ||
    state.businesses.some((b) => b.members.some((m) => m.id === candidateId));
  if (alreadyRecruited) return state;

  if (!isLegendaryCandidateUnlocked(candidate, state)) return state;
  if (state.cash < candidate.headhuntFee) return state;

  const currentRep = Math.round(state.reputation * 10) / 10;
  if (currentRep < candidate.minReputation) {
    return {
      ...state,
      lastHeadhuntRejection: {
        candidateId: candidate.id,
        name: candidate.name,
        title: candidate.title,
        currentReputation: currentRep,
        requiredReputation: candidate.minReputation,
        message: candidate.rejectSpeech,
      },
      recentLog: [
        `【ヘッドハンティング辞退】${candidate.name}（${candidate.title}）に評判不足（現在★${currentRep.toFixed(1)}／必要★${candidate.minReputation.toFixed(1)}以上）でオファーを断られました。評判を上げて再挑戦できます。`,
        ...state.recentLog.slice(0, 14),
      ],
    };
  }

  const newMember: Member = {
    id: candidate.id,
    name: candidate.name,
    role: candidate.role,
    skill: candidate.skill,
    speed: candidate.speed,
    level: 3,
    exp: 0,
    fatigue: 0,
    loyalty: 86,
    monthsWithoutRest: 0,
    monthsWithoutRaise: 0,
    salary: candidate.salary,
    hiringFee: candidate.headhuntFee,
    personality: candidate.personality,
    bio: candidate.bio,
    appearance: candidate.appearance,
    restingMonths: 0,
    hiringTier: 'veteran',
    onboardingMonthsLeft: 0,
    onboardingTotalMonths: 0,
    isLegendary: true,
    legendaryTitle: candidate.title,
    customSpeechBubbles: [...candidate.customSpeechBubbles],
  };

  let nextState = updateActiveBusiness(
    {
      ...state,
      cash: state.cash - candidate.headhuntFee,
      fame: state.fame + HEADHUNT_FAME_GAIN,
      recruitedIds: [...state.recruitedIds, candidate.id],
      lastHeadhuntRejection: null,
      pendingHeadhuntJoin: {
        candidateId: candidate.id,
        name: candidate.name,
        title: candidate.title,
        role: candidate.role,
        skill: candidate.skill,
        speed: candidate.speed,
        salary: candidate.salary,
        headhuntFee: candidate.headhuntFee,
        businessName: active.name,
        appearance: candidate.appearance,
        headline: candidate.joinHeadline,
        speech: candidate.joinSpeech,
        fameGain: HEADHUNT_FAME_GAIN,
      },
      activeModal: 'headhunt_join',
      recentLog: [
        `【ヘッドハンティング成功！】伝説級人材・${candidate.name}（${candidate.title}）が${active.name}へ入社！（契約費${candidate.headhuntFee}万・月給${candidate.salary}万・知名度+${HEADHUNT_FAME_GAIN}）`,
        ...state.recentLog.slice(0, 14),
      ],
    },
    (biz) => ({
      ...biz,
      members: [...biz.members, newMember],
    }),
  );

  nextState = applyFameUnlocks(nextState);
  nextState = evaluateStageAndAchievements(nextState);
  return nextState;
}

export function giveMemberRest(state: GameState, memberId: string): GameState {
  const active = getActiveBusiness(state);
  const target = active.members.find((m) => m.id === memberId);
  if (!target || target.isFounder || target.restingMonths > 0) return state;
  return updateActiveBusiness(
    {
      ...state,
      recentLog: [
        `【${active.name}】${target.name}に特別休暇を付与（今月開発離脱／忠誠度+18・疲労回復）`,
        ...state.recentLog.slice(0, 14),
      ],
    },
    (biz) => ({
      ...biz,
      members: biz.members.map((m) =>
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
    }),
  );
}

export function giveMemberRaise(state: GameState, memberId: string): GameState {
  const active = getActiveBusiness(state);
  const target = active.members.find((m) => m.id === memberId);
  if (!target || target.isFounder) return state;
  const upfrontCost = 15;
  const salaryAdd = 6;
  if (state.cash < upfrontCost) return state;

  return updateActiveBusiness(
    {
      ...state,
      cash: state.cash - upfrontCost,
      recentLog: [
        `【${active.name}】${target.name}を昇給！（現金-${upfrontCost}万・月給+${salaryAdd}万／忠誠度+22）`,
        ...state.recentLog.slice(0, 14),
      ],
    },
    (biz) => ({
      ...biz,
      members: biz.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              salary: m.salary + salaryAdd,
              loyalty: clamp(m.loyalty + 22, 0, 100),
              monthsWithoutRaise: 0,
            }
          : m,
      ),
    }),
  );
}

export function dismissMember(state: GameState, memberId: string): GameState {
  const active = getActiveBusiness(state);
  const target = active.members.find((m) => m.id === memberId);
  if (!target || target.isFounder) return state;
  // Prevent emptying a secondary business completely so it always keeps at least 1 member
  if (!active.isPrimary && active.members.length <= 1) return state;

  return updateActiveBusiness(
    {
      ...state,
      recentLog: [`【${active.name}】${target.name}が退社しました。`, ...state.recentLog.slice(0, 14)],
    },
    (biz) => ({
      ...biz,
      members: biz.members.filter((m) => m.id !== memberId),
      director: biz.director?.memberId === memberId ? null : biz.director,
      activeProjects: biz.activeProjects.map((p) => {
        const nextAssigned = { ...p.assignedIds };
        (Object.keys(nextAssigned) as MemberRole[]).forEach((role) => {
          if (nextAssigned[role] === memberId) delete nextAssigned[role];
        });
        return { ...p, assignedIds: nextAssigned };
      }),
    }),
  );
}

// ============================================================
// 事業部長・決裁キュー操作 (CEO Actions)
// ============================================================

export function appointDirector(
  state: GameState,
  businessId: string,
  memberId: string,
  policy?: DirectorPolicy,
  budgetCap?: number,
): GameState {
  const targetBiz = state.businesses.find((b) => b.id === businessId);
  if (!targetBiz) return state;

  const maturity = getBusinessMaturity(state, businessId);
  if (!maturity || !maturity.eligible) return state;

  // Locate candidate across all businesses (same-business preferred, transfer allowed)
  let sourceBiz: BusinessUnit | null = null;
  let candidate: Member | null = null;
  for (const b of state.businesses) {
    const found = b.members.find((m) => m.id === memberId && !m.isFounder);
    if (found) {
      sourceBiz = b;
      candidate = found;
      break;
    }
  }
  if (!sourceBiz || !candidate) return state;

  // Don't leave another business with 0 members on transfer
  if (sourceBiz.id !== targetBiz.id && sourceBiz.members.length <= 1) return state;

  const nextBusinesses = state.businesses.map((b) => {
    if (b.id === sourceBiz!.id && sourceBiz!.id !== targetBiz.id) {
      return {
        ...b,
        members: b.members.filter((m) => m.id !== memberId),
        director: b.director?.memberId === memberId ? null : b.director,
      };
    }
    if (b.id === targetBiz.id) {
      const nextMembers =
        sourceBiz!.id === targetBiz.id ? b.members : [...b.members, candidate!];
      return {
        ...b,
        members: nextMembers,
        director: {
          memberId: candidate!.id,
          appointedMonth: state.month,
        },
        directorPolicy: policy ?? b.directorPolicy,
        monthlyBudgetCap:
          typeof budgetCap === 'number' ? clamp(Math.round(budgetCap), 0, 1000) : b.monthlyBudgetCap,
        delegationPaused: false,
      };
    }
    return b;
  });

  const transferNote = sourceBiz.id !== targetBiz.id ? `（${sourceBiz.name}より異動）` : '';
  return syncActiveBusinessMirrors({
    ...state,
    businesses: nextBusinesses,
    recentLog: [
      `【部長任命】${targetBiz.name}の事業部長に${candidate.name}を任命しました${transferNote}！`,
      ...state.recentLog.slice(0, 15),
    ],
  });
}

export function dismissDirector(state: GameState, businessId: string): GameState {
  const targetBiz = state.businesses.find((b) => b.id === businessId);
  if (!targetBiz || !targetBiz.director) return state;
  const dirMember = getBusinessDirectorMember(targetBiz);

  const nextBusinesses = state.businesses.map((b) =>
    b.id === businessId
      ? {
          ...b,
          director: null,
          delegationPaused: false,
        }
      : b,
  );

  return syncActiveBusinessMirrors({
    ...state,
    businesses: nextBusinesses,
    recentLog: [
      `【部長解任】${targetBiz.name}の${dirMember?.name ?? '事業部長'}を解任し、社長直轄へ戻しました。`,
      ...state.recentLog.slice(0, 15),
    ],
  });
}

export function updateDirectorSettings(
  state: GameState,
  businessId: string,
  settings: { policy?: DirectorPolicy; budgetCap?: number; paused?: boolean },
): GameState {
  const targetBiz = state.businesses.find((b) => b.id === businessId);
  if (!targetBiz) return state;

  const nextBusinesses = state.businesses.map((b) => {
    if (b.id !== businessId) return b;
    return {
      ...b,
      directorPolicy: settings.policy ?? b.directorPolicy,
      monthlyBudgetCap:
        typeof settings.budgetCap === 'number'
          ? clamp(Math.round(settings.budgetCap), 0, 1000)
          : b.monthlyBudgetCap,
      delegationPaused:
        typeof settings.paused === 'boolean' ? settings.paused : b.delegationPaused,
    };
  });

  return syncActiveBusinessMirrors({
    ...state,
    businesses: nextBusinesses,
  });
}

/**
 * Confirmed Q4: Only 2nd-4th businesses can be sold/withdrawn; 1st business is protected.
 */
export function sellBusinessUnit(state: GameState, businessId: string): GameState {
  if (state.phase !== 'decision') return state;
  const targetBiz = state.businesses.find((b) => b.id === businessId);
  if (!targetBiz || targetBiz.isPrimary || state.businesses.length <= 1) return state;

  const salePrice = calculateBusinessSalePrice(targetBiz, state);
  const remaining = state.businesses.filter((b) => b.id !== businessId);
  const nextActiveId =
    state.activeBusinessId === businessId ? remaining[0].id : state.activeBusinessId;

  return syncActiveBusinessMirrors({
    ...state,
    cash: Math.round(state.cash + salePrice),
    businesses: remaining,
    activeBusinessId: nextActiveId,
    approvalQueue: state.approvalQueue.filter((item) => item.businessId !== businessId),
    lastApprovalOutcome: {
      title: `【事業売却完了】${targetBiz.name}`,
      outcomeText: `${targetBiz.name}を売却・撤退しました。売却益を全社現金へ組み入れ、主力事業へ資本を集中します。`,
      deltas: [`全社現金 +${salePrice.toLocaleString()}万円`],
    },
    recentLog: [
      `【事業売却】「${targetBiz.name}」を売却しました！（売却益 +${salePrice.toLocaleString()}万円）`,
      ...state.recentLog.slice(0, 15),
    ],
  });
}

export function resolveApprovalItem(
  state: GameState,
  itemId: string,
  optionId: string,
): GameState {
  const item = state.approvalQueue.find((i) => i.id === itemId);
  if (!item) return state;
  const option = item.options.find((o) => o.id === optionId);
  if (!option) return state;

  // Prevent spending more cash than available when approving an investment option
  if (option.cashDelta && option.cashDelta < 0 && state.cash < Math.abs(option.cashDelta)) {
    return state;
  }

  // Guard acquisition eligibility again at approval time (slots / unowned type / cash)
  if (option.acquisitionOffer) {
    const offer = option.acquisitionOffer;
    const check = canAcquireCandidate(state, offer.candidate);
    if (!check.ok) {
      return {
        ...state,
        approvalQueue: state.approvalQueue.filter((i) => i.id !== itemId),
        lastApprovalOutcome: {
          title: item.title,
          outcomeText: `${check.reason ?? '買収条件を満たしていないため実行できませんでした。'}（現金の引き落としはありません）`,
          deltas: [],
        },
        recentLog: [`【決裁見送り】${item.title}（${check.reason ?? '枠・条件不適合'}）`, ...state.recentLog.slice(0, 15)],
      };
    }
    if (state.cash < offer.finalPrice) {
      return state;
    }
  }

  let cash = state.cash;
  let fame = state.fame;
  let majorCampaignActive = state.majorCampaignActive;
  let bankLoans = [...(state.bankLoans ?? [])];
  let acquisitionMarket = [...(state.acquisitionMarket ?? [])];
  let nextApprovalQueue = state.approvalQueue.filter((i) => i.id !== itemId);
  let acquiredBiz: BusinessUnit | null = null;
  const deltas: string[] = [];

  if (option.bankLoanOffer) {
    const offer = option.bankLoanOffer;
    const newLoan: BankLoan = {
      id: `loan_${state.month}_${offer.tier}_${bankLoans.length + 1}`,
      lenderName: offer.lenderName,
      principal: offer.amount,
      remainingPrincipal: offer.amount,
      annualRate: offer.annualRate,
      termMonths: offer.termMonths,
      remainingMonths: offer.termMonths,
      monthlyPrincipal: offer.monthlyPrincipal,
      startedMonth: state.month,
    };
    bankLoans = [...bankLoans, newLoan];
    cash = Math.round(cash + offer.amount);
    deltas.push(`全社現金 +${offer.amount.toLocaleString()}万円`);
    deltas.push(`借入残高 +${offer.amount.toLocaleString()}万円（持株 ${(state.founderEquityPct ?? 100).toFixed(1)}%維持）`);
  }

  if (option.cashDelta) {
    cash = Math.max(0, Math.round(cash + option.cashDelta));
    deltas.push(`全社現金 ${option.cashDelta > 0 ? '+' : ''}${option.cashDelta.toLocaleString()}万円`);
  }
  if (option.fameDelta) {
    fame = Math.max(0, fame + option.fameDelta);
    deltas.push(`知名度 ${option.fameDelta > 0 ? '+' : ''}${option.fameDelta}`);
  }
  if (option.majorCampaignBoost) {
    majorCampaignActive = true;
  }

  if (option.acquisitionOffer) {
    const offer = option.acquisitionOffer;
    acquiredBiz = buildAcquiredBusinessUnit(offer.candidate, state);
    fame += 35;
    deltas.push(`新事業「${acquiredBiz.name}」を組み込み`);
    deltas.push(
      `顧客 +${acquiredBiz.customers.toLocaleString()}${COMPANY_TYPES[acquiredBiz.type].customerUnit} / 社員 +${acquiredBiz.members.length}名`,
    );
    deltas.push(`統合調整 残り${acquiredBiz.integrationMonthsLeft ?? 0}ヶ月（部長任命で2倍速）`);
  }

  let nextBusinesses = state.businesses.map((b) => {
    const affectsAll = !item.businessId && !option.acquisitionOffer;
    const isTarget = item.businessId === b.id;
    if (!affectsAll && !isTarget) return b;

    let nextRep = b.reputation;
    let nextCust = b.customers;
    let nextOffice = b.officeLevel;
    let nextMembers = b.members;
    let nextDirector = b.director;

    if (option.reputationDelta) {
      nextRep = Math.round(clamp(nextRep + option.reputationDelta, 1.0, 5.0) * 10) / 10;
    }
    if (option.customersDelta) {
      const shareCust = affectsAll
        ? Math.round(option.customersDelta / Math.max(1, state.businesses.length))
        : option.customersDelta;
      nextCust = Math.max(0, nextCust + shareCust);
    }
    if (option.customerLossPct && option.customerLossPct > 0) {
      nextCust = Math.max(0, Math.round(nextCust * (1 - option.customerLossPct)));
    }
    if (option.officeLevelTarget && isTarget && option.officeLevelTarget > nextOffice) {
      nextOffice = option.officeLevelTarget;
    }
    if (option.loyaltyDelta || option.salaryRaise) {
      nextMembers = nextMembers.map((m) => {
        if (m.isFounder) return m;
        if (item.targetMemberId && m.id !== item.targetMemberId) return m;
        return {
          ...m,
          loyalty: option.loyaltyDelta ? clamp(m.loyalty + option.loyaltyDelta, 0, 100) : m.loyalty,
          salary: option.salaryRaise ? m.salary + option.salaryRaise : m.salary,
          monthsWithoutRaise: option.salaryRaise ? 0 : m.monthsWithoutRaise,
        };
      });
    }
    if (option.directorLeave && isTarget && item.targetMemberId) {
      nextMembers = nextMembers.filter((m) => m.id !== item.targetMemberId);
      if (nextDirector?.memberId === item.targetMemberId) {
        nextDirector = null;
      }
    }

    return {
      ...b,
      reputation: nextRep,
      customers: nextCust,
      officeLevel: nextOffice,
      members: nextMembers,
      director: nextDirector,
    };
  });

  if (acquiredBiz) {
    nextBusinesses = [...nextBusinesses, acquiredBiz];
    if (nextBusinesses.length >= MAX_BUSINESSES) {
      acquisitionMarket = [];
      nextApprovalQueue = nextApprovalQueue.filter((q) => q.kind !== 'acquisition');
    } else {
      acquisitionMarket = acquisitionMarket.filter(
        (c) => c.id !== option.acquisitionOffer!.candidate.id && c.type !== acquiredBiz!.type,
      );
      nextApprovalQueue = nextApprovalQueue.filter(
        (q) =>
          q.kind !== 'acquisition' ||
          q.acquisitionPreview?.type !== acquiredBiz!.type,
      );
    }
  }

  if (option.reputationDelta) {
    deltas.push(`評判 ${option.reputationDelta > 0 ? '+' : ''}${option.reputationDelta.toFixed(2)}`);
  }
  if (option.customersDelta) {
    deltas.push(`顧客 ${option.customersDelta > 0 ? '+' : ''}${option.customersDelta}`);
  }
  if (option.customerLossPct && option.customerLossPct > 0) {
    deltas.push(`顧客 -${Math.round(option.customerLossPct * 100)}%`);
  }
  if (option.officeLevelTarget) {
    deltas.push(`拠点Lv.${option.officeLevelTarget}へ拡張`);
  }
  if (option.loyaltyDelta) {
    deltas.push(`忠誠度 ${option.loyaltyDelta > 0 ? '+' : ''}${option.loyaltyDelta}`);
  }
  if (option.directorLeave) {
    deltas.push('部長退任（手動へ切替）');
  }

  let nextState = syncActiveBusinessMirrors({
    ...state,
    cash,
    fame,
    majorCampaignActive,
    bankLoans,
    businesses: nextBusinesses,
    acquisitionMarket,
    approvalQueue: nextApprovalQueue,
    lastApprovalOutcome: {
      title: item.title,
      outcomeText: option.outcomeText,
      deltas,
    },
    recentLog: [
      acquiredBiz
        ? `【M&A成立】「${acquiredBiz.name}」を買収し新事業として組み込みました！`
        : `【決裁完了】${item.title} → ${option.label}`,
      ...state.recentLog.slice(0, 15),
    ],
  });

  if (acquiredBiz) {
    nextState = applyFameUnlocks(nextState);
    nextState = evaluateStageAndAchievements(nextState);
  }
  return nextState;
}

export function dismissApprovalOutcome(state: GameState): GameState {
  return {
    ...state,
    lastApprovalOutcome: null,
  };
}

export function executePitch(state: GameState, optionId: PitchOption['id']): GameState {
  const option = getPitchOptions(state).find((o) => o.id === optionId);
  if (!option) return state;

  if (option.id === 'skip') {
    return closeCurrentModal({
      ...state,
      pitchAvailableMonth: state.month + 6,
      recentLog: ['今回の資金調達は見送りました（持株比率維持）。', ...state.recentLog.slice(0, 14)],
    });
  }

  let nextState: GameState = {
    ...state,
    cash: state.cash + option.amount,
    founderEquityPct: option.equityAfterPct,
    fundingRound: state.fundingRound + 1,
    activeMilestone: option.milestone,
    pitchAvailableMonth: state.month + 6,
    fame: state.fame + 10,
    recentLog: [
      `【VC調達】${option.amount.toLocaleString()}万円を調達！（持株比率 ${(state.founderEquityPct ?? 100).toFixed(1)}%→${option.equityAfterPct.toFixed(1)}%）目標：${option.milestone?.description}`,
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
  const equity = state.founderEquityPct ?? 100;
  const ipoControlOutcome: GameState['ipoControlOutcome'] =
    exitType === 'ma' ? 'ma_exit' : equity < 34 ? 'board_led_ipo' : 'owner_ipo';

  let nextState: GameState = {
    ...state,
    stage: 'exit',
    hasCleared: true,
    exitType,
    ipoControlOutcome,
    fastModeUnlocked: true,
    fastModeEnabled: true,
    activeModal: 'exit_offer',
    pendingIpoReview: null,
    eventQueue: [],
    cash: state.cash + bonusCash,
    fame: state.fame + 120,
    recentLog: [
      exitType === 'ipo'
        ? ipoControlOutcome === 'board_led_ipo'
          ? `🎉 取締役会主導でのIPO上場が成立（創業者持株${equity.toFixed(1)}%）！高速モード解禁！`
          : `🎉 念願のオーナーIPO（新規株式上場・持株${equity.toFixed(1)}%）を達成！高速モード解禁！`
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
  const mergedCombos: Partial<Record<CompanyTypeId, Record<string, typeof state.discoveredCombos[string]>>> = {
    ...(existing?.discoveredCombosByType ?? {}),
  };
  for (const biz of state.businesses) {
    mergedCombos[biz.type] = {
      ...(mergedCombos[biz.type] ?? {}),
      ...biz.discoveredCombos,
    };
  }
  const mergedAchievements = Array.from(
    new Set([...(existing?.unlockedAchievements ?? []), ...state.achievements]),
  );
  const clearedTypes = Array.from(
    new Set([
      ...(existing?.clearedTypes ?? []),
      ...(state.hasCleared ? state.businesses.map((b) => b.type) : []),
    ]),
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

export function buildCarryOverAfterGameOver(
  state: GameState,
  existing?: NewGamePlusCarryOver | null,
): NewGamePlusCarryOver {
  const merged = buildCarryOverFromState({ ...state, hasCleared: false }, existing);
  return {
    ...merged,
    bonusCash: existing?.bonusCash ?? 0,
    bonusFame: existing?.bonusFame ?? 0,
    clearedTypes: existing?.clearedTypes ?? [],
  };
}

export function applyOfflineTimeCompensation(
  state: GameState,
  nowMs: number,
  _rng: RngFn = Math.random,
): GameState {
  // Turn-based mode: time NEVER advances automatically while offline or on reload
  return {
    ...state,
    phase: 'decision',
    lastSavedAt: nowMs,
  };
}

export function getNextGuideAction(state: GameState): {
  text: string;
  targetDock: 'plan' | 'team' | 'recruit' | 'finance' | 'menu' | 'portfolio' | 'approval' | null;
  urgent?: boolean;
} {
  const active = getActiveBusiness(state);
  const runway = calculateRunway(state);
  const maxMembers = getMaxMembers(state, active);
  const year = getGameYear(state.month);
  const lowLoyalty = active.members.find((m) => !m.isFounder && m.loyalty <= 35 && m.restingMonths === 0);
  const tiredMember = active.members.find((m) => !m.isFounder && m.fatigue >= 72 && m.restingMonths === 0);

  // Decision Phase (clock paused) — Priority: ① Unresolved Approvals (Crisis first) ② Cash / Debt ③ Loyalty ④ Freshness ⑤ New Biz ⑥ Plan
  if (state.approvalQueue.length > 0) {
    const hasCrisis = state.approvalQueue.some((i) => i.kind === 'company_crisis');
    const hasUrgent = state.approvalQueue.some((i) => i.urgency === 'high');
    return {
      text: hasCrisis
        ? '全社危機が発生！決裁キューで緊急対応を選んでください'
        : `未処理の決裁が${state.approvalQueue.length}件あります！確認しましょう`,
      targetDock: 'approval',
      urgent: hasCrisis || hasUrgent,
    };
  }

  const loanObl = getMonthlyLoanObligationPreview(state.bankLoans ?? []);
  const estRev = estimateRecurringMonthlyRevenue(state);
  const heavyDebtBurden =
    loanObl.totalCashOut > 0 &&
    (loanObl.totalCashOut >= Math.max(120, estRev * 0.35) ||
      (state.cash > 0 && loanObl.totalCashOut >= state.cash * 0.22));

  if (runway.months !== null && runway.months < 2.8) {
    return {
      text:
        state.month >= state.pitchAvailableMonth
          ? '現金ピンチ！VC調達や銀行融資で資金を確保しましょう'
          : '現金ピンチ！銀行融資やコスト見直しを確認しましょう',
      targetDock: 'finance',
      urgent: true,
    };
  }
  if (heavyDebtBurden) {
    return {
      text: `返済負担が重め（月${loanObl.totalCashOut}万）！資金繰りとキャッシュを確認`,
      targetDock: 'finance',
      urgent: true,
    };
  }
  if (lowLoyalty) {
    return {
      text: `危険！${lowLoyalty.name}の忠誠度${lowLoyalty.loyalty}！昇給か休暇を`,
      targetDock: 'team',
      urgent: true,
    };
  }
  const activeFreshness = getBusinessFreshness(active);
  if (
    active.products.length > 0 &&
    activeFreshness < 55 &&
    !isBusinessDelegatedActive(active) &&
    active.activeProjects.length === 0
  ) {
    return {
      text: `${active.name}の鮮度が${activeFreshness}%に低下！リニューアルか新作投入を`,
      targetDock: 'plan',
    };
  }
  if (canLaunchNewBusiness(state)) {
    const cost = getNextBusinessLaunchCost(state);
    return {
      text: `新規事業を開放できます！（初期投資${cost.toLocaleString()}万・事業一覧へ）`,
      targetDock: 'portfolio',
    };
  }
  if (!hasAnyQueuedProject(state)) {
    if (hasAnyActiveDelegatedBusiness(state)) {
      const manualNeedPlan = state.businesses.find(
        (b) => !isBusinessDelegatedActive(b) && b.activeProjects.length === 0,
      );
      if (manualNeedPlan) {
        return {
          text: `手動事業「${manualNeedPlan.name}」を企画するか、「次の週へ」で進行しよう`,
          targetDock: 'plan',
        };
      }
      return {
        text: '全事業が部長委任中！「次の週へ」または「4週」で自動経営を進めよう',
        targetDock: null,
      };
    }
    if (active.products.length === 0 && state.businesses.length === 1) {
      return {
        text:
          active.type === 'media'
            ? '最初の事業はメディア事業！読者基盤づくりへ、まず企画を決めよう'
            : `${active.name}で最初の企画を決めて「次の週へ」で開発しよう！`,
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
      text: `${year}年目の経営判断：${active.name}で企画を決めて週を進めよう`,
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
  if (active.members.length < Math.min(3, maxMembers) && state.cash >= 220) {
    return {
      text: `${active.name}に仲間を採用して開発力を上げよう！`,
      targetDock: 'recruit',
    };
  }
  const activeProj = active.activeProjects[0] ?? state.businesses.flatMap((b) => b.activeProjects)[0];
  if (activeProj) {
    const ownerBiz =
      state.businesses.find((b) => b.activeProjects.some((p) => p.id === activeProj.id)) ?? active;
    const weeksLeft = estimateProjectWeeksRemaining(ownerBiz, activeProj);
    return {
      text: `開発中「${activeProj.name}」(${Math.round(activeProj.progress)}%・残約${weeksLeft}週) 下の「次の週へ」で進行`,
      targetDock: null,
    };
  }
  return {
    text: '準備完了！下の「次の週へ」または「4週」で進めよう',
    targetDock: null,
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
    const hasBusinesses = Array.isArray(parsed.businesses) && parsed.businesses.length > 0;
    const hasLegacyFields =
      !!parsed.companyType && !!COMPANY_TYPES[parsed.companyType] && Array.isArray(parsed.members);

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.cash !== 'number' ||
      typeof parsed.month !== 'number' ||
      (!hasBusinesses && !hasLegacyFields)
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
