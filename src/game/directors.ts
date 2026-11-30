import { CANDIDATE_POOL, getCandidateUnlockYear } from './data/candidates';
import {
  AD_PLANS,
  COMPANY_TYPES,
  OFFICE_LEVELS,
  evaluateSynergy,
  generateAutoProductName,
  getComboKey,
} from './data/companyTypes';
import {
  ApprovalOption,
  ApprovalQueueItem,
  BusinessUnit,
  DirectorMonthlyReport,
  DirectorPolicy,
  DirectorStyleId,
  GameEvent,
  GameState,
  Member,
  MemberRole,
  PersonalityId,
  StockLotLevel,
} from './types';
import {
  getBusinessFreshness,
  getCandidateHiringTier,
  getComboCurrentFreshness,
  getOnboardingConfig,
} from './realism';
import { getEffectiveHiringFee } from './synergyAndCrisis';

export type RngFn = () => number;

export const LARGE_INVESTMENT_CASH_RATIO = 0.2;
export const LARGE_INVESTMENT_FIXED_THRESHOLD = 500; // 万円
export const DIRECTOR_MATURITY_MIN_MONTHS = 12; // 開始から12ヶ月以上（第1事業は2年目以降に成熟開放）
export const BUDGET_CAP_PRESETS = [0, 50, 100, 150, 250, 400, 600];

export const DIRECTOR_POLICY_META: Record<
  DirectorPolicy,
  {
    label: string;
    shortDesc: string;
    qualityBonus: number;
    appealBonus: number;
    bugRiskDelta: number;
    wantsHire: boolean;
    maxAdCost: number;
    stockLot: StockLotLevel;
  }
> = {
  conservative: {
    label: '堅実',
    shortDesc: '既存ヒット軸と品質重視。支出と疲労を抑え安定黒字を狙う。',
    qualityBonus: 5,
    appealBonus: -1,
    bugRiskDelta: -0.05,
    wantsHire: false,
    maxAdCost: 25,
    stockLot: 'low',
  },
  balanced: {
    label: 'バランス',
    shortDesc: '流行・実績・育成をバランスよく調整し堅調にスケール。',
    qualityBonus: 2,
    appealBonus: 2,
    bugRiskDelta: -0.02,
    wantsHire: true,
    maxAdCost: 60,
    stockLot: 'standard',
  },
  aggressive: {
    label: '積極',
    shortDesc: '未開拓・高爆発力の企画と採用・広告投資でシェア拡大を狙う。',
    qualityBonus: -1,
    appealBonus: 7,
    bugRiskDelta: 0.04,
    wantsHire: true,
    maxAdCost: 110,
    stockLot: 'high',
  },
};

export const DIRECTOR_STYLE_META: Record<
  DirectorStyleId,
  {
    label: string;
    tendency: string;
    qualityMod: number;
    appealMod: number;
    bugMod: number;
    fatigueCare: number;
  }
> = {
  steady: {
    label: '堅実派',
    tendency: '実績ある高相性企画を好み、品質安定と低バグ率に強い',
    qualityMod: 6,
    appealMod: 0,
    bugMod: -0.05,
    fatigueCare: 4,
  },
  balanced: {
    label: 'バランス派',
    tendency: 'コスト意識が高く、収支と成長を無駄なく両立する',
    qualityMod: 3,
    appealMod: 3,
    bugMod: -0.02,
    fatigueCare: 3,
  },
  challenger: {
    label: '挑戦派',
    tendency: '未開拓の組み合わせに挑み、当たれば大きな訴求力を発揮',
    qualityMod: -1,
    appealMod: 8,
    bugMod: 0.04,
    fatigueCare: 0,
  },
  trend_hunter: {
    label: '流行追随派',
    tendency: '今期の流行テーマを最優先で選び、初動顧客を大きく伸ばす',
    qualityMod: 1,
    appealMod: 6,
    bugMod: 0.01,
    fatigueCare: 1,
  },
  quality_first: {
    label: '品質至上派',
    tendency: '完成度と評判を徹底追求し、バグ事故を大幅に抑える',
    qualityMod: 9,
    appealMod: -1,
    bugMod: -0.08,
    fatigueCare: 1,
  },
  people_first: {
    label: '組織安定派',
    tendency: 'メンバーの疲労と忠誠度をケアし、離職リスクを抑える',
    qualityMod: 2,
    appealMod: 2,
    bugMod: -0.03,
    fatigueCare: 8,
  },
};

export function mapPersonalityToDirectorStyle(personality: PersonalityId): DirectorStyleId {
  switch (personality) {
    case 'steady':
      return 'steady';
    case 'efficient':
      return 'balanced';
    case 'spark':
      return 'challenger';
    case 'competitive':
      return 'trend_hunter';
    case 'perfectionist':
      return 'quality_first';
    case 'moodmaker':
      return 'people_first';
  }
}

export interface DirectorStats {
  judgment: number; // 判断力 (10..100)
  specialty: number; // 専門性 (10..100)
  styleId: DirectorStyleId;
  styleLabel: string;
  styleTendency: string;
  loyaltyRisk: 'low' | 'medium' | 'high';
  loyaltyRiskLabel: string;
}

export function getDirectorStats(member: Member): DirectorStats {
  const styleId = mapPersonalityToDirectorStyle(member.personality);
  const meta = DIRECTOR_STYLE_META[styleId];
  const judgment = Math.min(
    100,
    Math.round(member.speed * 0.55 + member.skill * 0.25 + member.level * 4 + 8),
  );
  const specialty = Math.min(100, Math.round(member.skill));
  const loyaltyRisk: 'low' | 'medium' | 'high' =
    member.loyalty <= 40 ? 'high' : member.loyalty <= 62 ? 'medium' : 'low';
  const loyaltyRiskLabel =
    loyaltyRisk === 'high'
      ? '引き抜き・独立リスク高！'
      : loyaltyRisk === 'medium'
        ? 'やや警戒（昇給・ケア推奨）'
        : '安定';

  return {
    judgment,
    specialty,
    styleId,
    styleLabel: meta.label,
    styleTendency: meta.tendency,
    loyaltyRisk,
    loyaltyRiskLabel,
  };
}

export function getBusinessDirectorMember(biz: BusinessUnit): Member | null {
  if (!biz.director) return null;
  return biz.members.find((m) => m.id === biz.director!.memberId && !m.isFounder) ?? null;
}

export function isBusinessDelegatedActive(biz: BusinessUnit): boolean {
  return Boolean(getBusinessDirectorMember(biz) && !biz.delegationPaused);
}

export interface BusinessMaturityStatus {
  eligible: boolean;
  monthsOperated: number;
  requiredMonths: number;
  customers: number;
  requiredCustomers: number;
  monthlyRevenue: number;
  requiredRevenue: number;
  unmetReasons: string[];
}

export function getBusinessMaturityStatus(
  biz: BusinessUnit,
  state: GameState,
  estimatedBizRecurringRev: number,
): BusinessMaturityStatus {
  const cfg = COMPANY_TYPES[biz.type];
  const monthsOperated = Math.max(0, state.month - biz.openedMonth);
  const requiredMonths = DIRECTOR_MATURITY_MIN_MONTHS;
  const requiredCustomers = cfg.pmfCustomerTarget;
  const requiredRevenue = Math.round(cfg.growthRevenueTarget * 0.45);
  const monthlyRevenue = Math.max(biz.lastMonthRevenue, estimatedBizRecurringRev);

  // 買収で組み込んだ事業は稼働実績を引き継ぐため、買収直後から即座に事業部長を任命可能
  if (biz.acquiredViaMa) {
    return {
      eligible: true,
      monthsOperated,
      requiredMonths: 0,
      customers: biz.customers,
      requiredCustomers: 0,
      monthlyRevenue,
      requiredRevenue: 0,
      unmetReasons: [],
    };
  }

  const unmetReasons: string[] = [];
  if (monthsOperated < requiredMonths) {
    unmetReasons.push(`運営期間 ${monthsOperated}/${requiredMonths}ヶ月（あと${requiredMonths - monthsOperated}ヶ月）`);
  }
  if (biz.customers < requiredCustomers) {
    unmetReasons.push(
      `${cfg.customerLabel} ${biz.customers.toLocaleString()}/${requiredCustomers.toLocaleString()}${cfg.customerUnit}`,
    );
  }
  if (monthlyRevenue < requiredRevenue) {
    unmetReasons.push(`月商規模 ${monthlyRevenue.toLocaleString()}/${requiredRevenue.toLocaleString()}万円`);
  }

  return {
    eligible: unmetReasons.length === 0,
    monthsOperated,
    requiredMonths,
    customers: biz.customers,
    requiredCustomers,
    monthlyRevenue,
    requiredRevenue,
    unmetReasons,
  };
}

export interface DirectorCandidateEntry {
  member: Member;
  sourceBusinessId: string;
  sourceBusinessName: string;
  isSameBusiness: boolean;
  isCurrentDirectorHere: boolean;
  isDirectorElsewhere: boolean;
  stats: DirectorStats;
}

/**
 * Confirmed Q2: Non-founder members across the company; same-business members prioritized,
 * cross-business transfers allowed (preventing stripping another business of its sole member).
 */
export function getDirectorCandidates(
  state: GameState,
  targetBusinessId: string,
): DirectorCandidateEntry[] {
  const targetBiz = state.businesses.find((b) => b.id === targetBusinessId);
  if (!targetBiz) return [];

  const entries: DirectorCandidateEntry[] = [];
  for (const biz of state.businesses) {
    const isSame = biz.id === targetBusinessId;
    for (const m of biz.members) {
      if (m.isFounder) continue;
      const isCurrentDirectorHere = isSame && targetBiz.director?.memberId === m.id;
      const isDirectorElsewhere = !isSame && biz.director?.memberId === m.id;
      // Don't allow transferring the only remaining member out of another business
      if (!isSame && biz.members.length <= 1) continue;
      entries.push({
        member: m,
        sourceBusinessId: biz.id,
        sourceBusinessName: biz.name,
        isSameBusiness: isSame,
        isCurrentDirectorHere,
        isDirectorElsewhere,
        stats: getDirectorStats(m),
      });
    }
  }

  return entries.sort((a, b) => {
    if (a.isCurrentDirectorHere !== b.isCurrentDirectorHere) return a.isCurrentDirectorHere ? -1 : 1;
    if (a.isSameBusiness !== b.isSameBusiness) return a.isSameBusiness ? -1 : 1;
    if (a.isDirectorElsewhere !== b.isDirectorElsewhere) return a.isDirectorElsewhere ? 1 : -1;
    return b.stats.judgment + b.stats.specialty - (a.stats.judgment + a.stats.specialty);
  });
}

/**
 * Large investment threshold: > 20% of cash OR > 500万円.
 */
export function isMajorApprovalCost(cost: number, currentCash: number): boolean {
  if (cost <= 0) return false;
  return cost > LARGE_INVESTMENT_FIXED_THRESHOLD || (currentCash > 0 && cost > currentCash * LARGE_INVESTMENT_CASH_RATIO);
}

/**
 * Clear importance filter: returns true ONLY for minor single-business events that
 * a Business Director can handle autonomously without escalating to the Approval Queue.
 */
export function isMinorEventForDirector(
  event: GameEvent,
  biz: BusinessUnit,
  state: GameState,
): boolean {
  if (event.category === 'poach') return false;
  let maxSpend = 0;
  let maxRepImpact = 0;
  for (const c of event.choices) {
    const spend = Math.max(0, -(c.effects.cash ?? 0), -(c.riskEffects?.cash ?? 0));
    if (spend > maxSpend) maxSpend = spend;
    const rep = Math.max(Math.abs(c.effects.reputation ?? 0), Math.abs(c.riskEffects?.reputation ?? 0));
    if (rep > maxRepImpact) maxRepImpact = rep;
  }
  if (maxRepImpact >= 0.3) return false;
  if (isMajorApprovalCost(maxSpend, state.cash)) return false;
  if (maxSpend > Math.min(biz.monthlyBudgetCap, 150)) return false;
  return true;
}

interface MinorBusinessIncident {
  title: string;
  cost: number;
  reputationDelta: number;
  customerDelta: number;
  fatigueDelta: number;
  loyaltyDelta: number;
  handledText: string;
  skippedText: string;
}

const MINOR_INCIDENTS: MinorBusinessIncident[] = [
  {
    title: '軽微な問い合わせ急増',
    cost: 18,
    reputationDelta: 0.08,
    customerDelta: 12,
    fatigueDelta: -3,
    loyaltyDelta: 1,
    handledText: '軽微な問い合わせ増にスポット対応（-18万）で評判を守りました。',
    skippedText: '問い合わせ対応費が予算不足のため現場の工夫で最小限に抑えました。',
  },
  {
    title: '小規模コラボ・口コミ企画',
    cost: 25,
    reputationDelta: 0.06,
    customerDelta: 24,
    fatigueDelta: 2,
    loyaltyDelta: 2,
    handledText: '小規模コラボ施策を実施（-25万）し、新規顧客を獲得しました。',
    skippedText: '小規模コラボ打診は予算上限のため見送りました。',
  },
  {
    title: '現場ツールの小改善',
    cost: 20,
    reputationDelta: 0.04,
    customerDelta: 6,
    fatigueDelta: -6,
    loyaltyDelta: 3,
    handledText: '現場ツールの改善（-20万）でチームの疲労軽減と品質安定を図りました。',
    skippedText: 'ツール改善案は予算枠の都合で来月以降へ繰り越しました。',
  },
  {
    title: '既存顧客ヒアリング会',
    cost: 12,
    reputationDelta: 0.1,
    customerDelta: 8,
    fatigueDelta: 1,
    loyaltyDelta: 1,
    handledText: '顧客ヒアリングを実施（-12万）し、満足度と評判を底上げしました。',
    skippedText: '顧客ヒアリング会の開催費が予算不足のため簡易アンケートで代替しました。',
  },
];

export interface DirectorAutoRunParams {
  state: GameState;
  biz: BusinessUnit;
  maxMembers: number;
  availA: { id: string; label: string }[];
  availB: { id: string; label: string }[];
  unlockedAdPlans: { id: string; name: string; monthlyCost: number }[];
  rng: RngFn;
  week?: 1 | 2 | 3 | 4;
}

export interface DirectorAutoRunResult {
  updatedBiz: BusinessUnit;
  cashSpent: number;
  hiredCandidateId: string | null;
  report: DirectorMonthlyReport;
  bugRiskDelta: number;
  qualityBonus: number;
  appealBonus: number;
}

/**
 * Pure deterministic/RNG autonomous management pass for 1 delegated business.
 * Strictly respects hardBudget = min(biz.monthlyBudgetCap, max(0, floor(state.cash))).
 */
export function executeDirectorAutoManagement(
  params: DirectorAutoRunParams,
): DirectorAutoRunResult {
  const { state, biz, maxMembers, availA, availB, unlockedAdPlans, rng, week } = params;
  const weekPrefix = week ? `[第${week}週] ` : '';
  const cfg = COMPANY_TYPES[biz.type];
  const directorMember = getBusinessDirectorMember(biz);
  const stats = directorMember ? getDirectorStats(directorMember) : null;
  const policyMeta = DIRECTOR_POLICY_META[biz.directorPolicy];
  const styleMeta = stats ? DIRECTOR_STYLE_META[stats.styleId] : DIRECTOR_STYLE_META.balanced;

  const hardBudget = Math.max(0, Math.min(Math.floor(biz.monthlyBudgetCap), Math.floor(state.cash)));
  let remainingBudget = hardBudget;
  let totalSpent = 0;

  const summaryLines: string[] = [];
  const shortageNotes: string[] = [];
  const bizFreshness = getBusinessFreshness(biz);

  // 1. Choose Axis A x Axis B combo according to director style, policy, judgment & product freshness
  const candidates: {
    aId: string;
    bId: string;
    aLabel: string;
    bLabel: string;
    score: number;
    reason: string;
    isRenewal: boolean;
  }[] = [];

  const judgmentFactor = stats ? stats.judgment / 100 : 0.55;

  for (const a of availA) {
    for (const b of availB) {
      const key = getComboKey(a.id, b.id);
      const discovered = biz.discoveredCombos[key];
      const syn = evaluateSynergy(biz.type, a.id, b.id);
      const synScore = syn === 'god' ? 40 : syn === 'good' ? 24 : syn === 'normal' ? 10 : -18;
      const isTrend = a.id === biz.currentTrendAxisA;
      const comboFreshness = getComboCurrentFreshness(biz, a.id, b.id);
      const isRenewal = comboFreshness !== null;
      const isStaleRenewal = isRenewal && comboFreshness < 68;
      const repeatPenalty = isStaleRenewal
        ? 0
        : discovered && state.month - discovered.lastUsedMonth <= 2
          ? -24
          : discovered
            ? -4
            : 0;

      // Director's judgment determines how accurately they sense synergy even for undiscovered combos
      const perceivedSyn = discovered ? synScore : synScore * (0.35 + judgmentFactor * 0.65);

      let score = perceivedSyn + repeatPenalty + rng() * (14 - judgmentFactor * 8);
      let reason = `「${a.label}×${b.label}」を選定`;

      if (isStaleRenewal && (bizFreshness < 70 || comboFreshness < 58)) {
        const renewBonus =
          discovered && (discovered.synergy === 'god' || discovered.synergy === 'good') ? 28 : 16;
        score += renewBonus;
        reason = `鮮度低下（${comboFreshness}%）を検知し「${a.label}×${b.label}」をリニューアルして100%へ回復`;
      } else if (stats?.styleId === 'trend_hunter') {
        if (isTrend) {
          score += 30;
          reason = `流行「${a.label}」を捉えた「${a.label}×${b.label}」で勝負`;
        }
      } else if (stats?.styleId === 'steady' || biz.directorPolicy === 'conservative') {
        if (discovered && (discovered.synergy === 'god' || discovered.synergy === 'good')) {
          score += 22;
          reason = `実績ある高相性「${a.label}×${b.label}」で堅実に収益確保`;
        }
      } else if (stats?.styleId === 'challenger' || biz.directorPolicy === 'aggressive') {
        if (!discovered) {
          score += 20;
          reason = `未開拓「${a.label}×${b.label}」へ挑戦し上振れを狙う`;
        } else if (isTrend) {
          score += 18;
          reason = `流行×積極方針で「${a.label}×${b.label}」を投入`;
        }
      } else if (stats?.styleId === 'quality_first') {
        score += perceivedSyn * 0.35;
        reason = `完成度最優先で「${a.label}×${b.label}」を磨き上げ`;
      } else if (isTrend) {
        score += 14;
        reason = `流行「${a.label}」とバランスを見て「${a.label}×${b.label}」を選択`;
      }

      candidates.push({
        aId: a.id,
        bId: b.id,
        aLabel: a.label,
        bLabel: b.label,
        score,
        reason,
        isRenewal,
      });
    }
  }

  candidates.sort((x, y) => y.score - x.score);
  const picked = candidates[0] ?? {
    aId: availA[0].id,
    bId: availB[0].id,
    aLabel: availA[0].label,
    bLabel: availB[0].label,
    score: 0,
    reason: `「${availA[0].label}×${availB[0].label}」を企画`,
    isRenewal: getComboCurrentFreshness(biz, availA[0].id, availB[0].id) !== null,
  };

  // EC Stock Lot Deposit strictly capped by remainingBudget
  let stockLot: StockLotLevel = policyMeta.stockLot;
  let ecDeposit = 0;
  if (biz.type === 'ec') {
    const lotCost = (lot: StockLotLevel) => (lot === 'low' ? 15 : lot === 'standard' ? 35 : 70);
    if (lotCost(stockLot) <= remainingBudget) {
      ecDeposit = lotCost(stockLot);
    } else if (lotCost('standard') <= remainingBudget) {
      stockLot = 'standard';
      ecDeposit = lotCost('standard');
      shortageNotes.push('仕入ロットを予算内の標準へ調整');
    } else if (lotCost('low') <= remainingBudget) {
      stockLot = 'low';
      ecDeposit = lotCost('low');
      shortageNotes.push('仕入ロットを予算内の少量へ抑制');
    } else {
      stockLot = 'low';
      ecDeposit = 0;
      shortageNotes.push('予算不足のため在庫前払いなしの最小ロットで対応');
    }
    remainingBudget -= ecDeposit;
    totalSpent += ecDeposit;
  }

  // 2. Optional normal hiring within budget cap
  let hiredCandidateId: string | null = null;
  let hiredMemberName: string | null = null;
  let nextMembers = [...biz.members];

  const desiredMemberTarget =
    biz.directorPolicy === 'aggressive'
      ? Math.min(maxMembers, 5)
      : biz.directorPolicy === 'balanced'
        ? Math.min(maxMembers, 4)
        : Math.min(maxMembers, 3);

  if (nextMembers.length < desiredMemberTarget && nextMembers.length < maxMembers) {
    const year = Math.floor((state.month - 1) / 12) + 1;
    const pool = CANDIDATE_POOL.filter(
      (c) =>
        !state.recruitedIds.includes(c.id) &&
        getCandidateUnlockYear(c) <= year &&
        c.hiringFee <= LARGE_INVESTMENT_FIXED_THRESHOLD,
    );
    const affordablePool = pool.filter(
      (c) => getEffectiveHiringFee(c.hiringFee, state).finalFee <= remainingBudget,
    );
    if (affordablePool.length > 0 && (policyMeta.wantsHire || nextMembers.length < 2)) {
      // Pick best value within budget
      affordablePool.sort((a, b) => b.skill + b.speed - (a.skill + a.speed));
      const chosen = affordablePool[0];
      const feeInfo = getEffectiveHiringFee(chosen.hiringFee, state);
      const hiringTier = getCandidateHiringTier(chosen);
      const onboardCfg = getOnboardingConfig(hiringTier);
      const newMember: Member = {
        id: chosen.id,
        name: chosen.name,
        role: chosen.role,
        skill: chosen.skill,
        speed: chosen.speed,
        level: 1,
        exp: 0,
        fatigue: 5,
        loyalty: 75,
        monthsWithoutRest: 0,
        monthsWithoutRaise: 0,
        salary: chosen.salary,
        hiringFee: feeInfo.finalFee,
        personality: chosen.personality,
        bio: chosen.bio,
        appearance: chosen.appearance,
        restingMonths: 0,
        hiringTier,
        onboardingMonthsLeft: onboardCfg.months,
        onboardingTotalMonths: onboardCfg.months,
      };
      nextMembers = [...nextMembers, newMember];
      hiredCandidateId = chosen.id;
      hiredMemberName = chosen.name;
      remainingBudget -= feeInfo.finalFee;
      totalSpent += feeInfo.finalFee;
      const discountText =
        feeInfo.discountPct > 0 ? `・ブランド割-${feeInfo.discountPct}%` : '';
      summaryLines.push(
        `採用：${chosen.name}（${onboardCfg.badge}・採用費${feeInfo.finalFee}万${discountText}）を予算内で採用。`,
      );
    } else if (pool.length > 0 && policyMeta.wantsHire) {
      shortageNotes.push(`採用見送り（予算残${remainingBudget}万では採用費不足）`);
    }
  }

  // 3. Small-scale ad adjustment within budget cap (never exceeding policyMeta.maxAdCost or remainingBudget)
  let nextAdPlanId = biz.adPlanId;
  let adPlanChangedTo: string | null = null;
  const currentAd = unlockedAdPlans.find((p) => p.id === biz.adPlanId);
  const currentAdCost = currentAd?.monthlyCost ?? 0;

  // Director only manages small/medium ads (<= 110万/月); large campaigns belong to CEO Approval Queue
  if (currentAdCost <= 110) {
    const allowedCap = Math.min(policyMeta.maxAdCost, remainingBudget);
    const eligibleAds = unlockedAdPlans
      .filter((p) => p.monthlyCost <= allowedCap && p.monthlyCost <= 110)
      .sort((a, b) => b.monthlyCost - a.monthlyCost);
    const targetAd = eligibleAds[0];
    if (targetAd && targetAd.id !== biz.adPlanId) {
      const incrementalCost = Math.max(0, targetAd.monthlyCost - currentAdCost);
      if (incrementalCost <= remainingBudget) {
        nextAdPlanId = targetAd.id;
        adPlanChangedTo = `${targetAd.name}（月${targetAd.monthlyCost}万）`;
        // Reserve ad allocation against discretionary budget tracking (actual ad fee settles monthly)
        remainingBudget = Math.max(0, remainingBudget - targetAd.monthlyCost);
        summaryLines.push(`広告：${targetAd.name}（月${targetAd.monthlyCost}万）に調整。`);
      }
    } else if (
      biz.directorPolicy === 'aggressive' &&
      currentAdCost < 50 &&
      remainingBudget < 50
    ) {
      shortageNotes.push('広告拡大は月次予算上限のため据え置き');
    }
  }

  // 4. Assign best non-resting team members to the auto-planned project
  const assignedIds: Partial<Record<MemberRole, string>> = {};
  const roles: MemberRole[] = ['maker', 'presenter', 'seller'];
  for (const role of roles) {
    const best = nextMembers
      .filter((m) => m.role === role && m.restingMonths === 0)
      .sort((a, b) => b.skill + b.speed - (a.skill + a.speed))[0];
    if (best) assignedIds[role] = best.id;
  }
  if (Object.keys(assignedIds).length === 0 && nextMembers.length > 0) {
    assignedIds.maker = nextMembers[0].id;
  }

  const projectName = generateAutoProductName(biz.type, picked.aId, picked.bId);
  const qualityBonus =
    policyMeta.qualityBonus + styleMeta.qualityMod + Math.round((stats?.specialty ?? 50) / 25);
  const appealBonus =
    policyMeta.appealBonus + styleMeta.appealMod + Math.round((stats?.judgment ?? 50) / 25);

  const autoProject = {
    slotIndex: 0,
    id: `proj_auto_${biz.id}_${state.month}_${Math.floor(rng() * 10000)}`,
    name: projectName,
    axisAId: picked.aId,
    axisBId: picked.bId,
    assignedIds,
    progress: 0,
    qualityScore: Math.max(12, 22 + qualityBonus),
    appealScore: Math.max(12, 20 + appealBonus),
    bugCount: 0,
    stockLot,
    midEventTriggered: true, // Delegated business minor events handled by director instead of popping modal
    startedMonth: state.month,
    deathMarch: false,
    isRenewal: picked.isRenewal,
  };

  summaryLines.unshift(`企画：「${projectName}」を起案（${picked.reason}）。`);

  // 5. Minor business incident handled autonomously by Director (NOT sent to Approval Queue!)
  let minorEventHandled: string | null = null;
  let repDelta = 0;
  let custDelta = 0;
  let fatigueDelta = -styleMeta.fatigueCare;
  let loyaltyDelta = 0;

  if (rng() < 0.65) {
    const incident = MINOR_INCIDENTS[Math.floor(rng() * MINOR_INCIDENTS.length)];
    if (incident.cost <= remainingBudget) {
      remainingBudget -= incident.cost;
      totalSpent += incident.cost;
      repDelta += incident.reputationDelta;
      custDelta += incident.customerDelta;
      fatigueDelta += incident.fatigueDelta;
      loyaltyDelta += incident.loyaltyDelta;
      minorEventHandled = `${incident.title}：${incident.handledText}`;
      summaryLines.push(`現場対応：${incident.handledText}`);
    } else {
      minorEventHandled = `${incident.title}：${incident.skippedText}`;
      shortageNotes.push(`${incident.title}の対応費（${incident.cost}万）が予算不足`);
      summaryLines.push(`現場対応：${incident.skippedText}`);
    }
  }

  // Apply director fatigue care & minor incident deltas to business members
  nextMembers = nextMembers.map((m) => ({
    ...m,
    fatigue: Math.max(0, Math.min(100, m.fatigue + fatigueDelta)),
    loyalty: m.isFounder ? 100 : Math.max(0, Math.min(100, m.loyalty + loyaltyDelta)),
  }));

  const budgetShortageNote =
    shortageNotes.length > 0
      ? `予算上限（${biz.monthlyBudgetCap}万）の範囲内で対応：${shortageNotes.join('／')}`
      : null;
  if (budgetShortageNote) {
    summaryLines.push(budgetShortageNote);
  }

  const loyaltyWarning =
    directorMember && directorMember.loyalty <= 45
      ? `要注意：${directorMember.name}部長の忠誠度が${directorMember.loyalty}に低下中！引き抜き・独立のリスクが高まっています。`
      : null;

  const freshnessAlert =
    bizFreshness < 65
      ? `プロダクト鮮度${bizFreshness}%に低下を検知。${
          picked.isRenewal
            ? 'リニューアル企画で鮮度100%へ回復を図ります。'
            : '新作投入でラインナップ鮮度の刷新を進めます。'
        }`
      : null;
  if (freshnessAlert) {
    summaryLines.push(`鮮度対応：${freshnessAlert}`);
  }

  const taggedSummaryLines = weekPrefix
    ? summaryLines.map((line) => (line.startsWith('[第') ? line : `${weekPrefix}${line}`))
    : summaryLines;

  const report: DirectorMonthlyReport = {
    month: state.month,
    businessId: biz.id,
    businessName: biz.name,
    directorName: directorMember?.name ?? '事業部長',
    directorStyleLabel: stats?.styleLabel ?? 'バランス派',
    policy: biz.directorPolicy,
    budgetCap: biz.monthlyBudgetCap,
    budgetSpent: totalSpent,
    plannedProjectName: projectName,
    planReason: picked.reason,
    hiredMemberName,
    adPlanChangedTo,
    budgetShortageNote,
    minorEventHandled,
    loyaltyWarning,
    freshnessAlert,
    summaryLines: taggedSummaryLines,
  };

  const updatedBiz: BusinessUnit = {
    ...biz,
    members: nextMembers,
    adPlanId: nextAdPlanId,
    activeProjects: [...biz.activeProjects, autoProject],
    reputation: Math.max(1.0, Math.min(5.0, Math.round((biz.reputation + repDelta) * 100) / 100)),
    customers: Math.max(0, biz.customers + custDelta),
    lastDirectorReport: report,
  };

  return {
    updatedBiz,
    cashSpent: totalSpent,
    hiredCandidateId,
    report,
    bugRiskDelta: policyMeta.bugRiskDelta + styleMeta.bugMod,
    qualityBonus,
    appealBonus,
  };
}

export interface DirectorWeeklyStepParams {
  state: GameState;
  biz: BusinessUnit;
  week: 1 | 2 | 3 | 4;
  availA: { id: string; label: string }[];
  availB: { id: string; label: string }[];
  rng: RngFn;
}

export interface DirectorWeeklyStepResult {
  updatedBiz: BusinessUnit;
  cashSpent: number;
  weeklyLogLines: string[];
  bugRiskDelta: number;
}

function ensureCurrentMonthDirectorReport(biz: BusinessUnit, month: number): DirectorMonthlyReport {
  if (biz.lastDirectorReport && biz.lastDirectorReport.month === month) {
    return biz.lastDirectorReport;
  }
  const directorMember = getBusinessDirectorMember(biz);
  const stats = directorMember ? getDirectorStats(directorMember) : null;
  const loyaltyWarning =
    directorMember && directorMember.loyalty <= 45
      ? `要注意：${directorMember.name}部長の忠誠度が${directorMember.loyalty}に低下中！引き抜き・独立のリスクが高まっています。`
      : null;

  return {
    month,
    businessId: biz.id,
    businessName: biz.name,
    directorName: directorMember?.name ?? '事業部長',
    directorStyleLabel: stats?.styleLabel ?? 'バランス派',
    policy: biz.directorPolicy,
    budgetCap: biz.monthlyBudgetCap,
    budgetSpent: 0,
    plannedProjectName: biz.activeProjects[0]?.name ?? null,
    planReason: '継続進行中の案件を監督',
    hiredMemberName: null,
    adPlanChangedTo: null,
    budgetShortageNote: null,
    minorEventHandled: null,
    loyaltyWarning,
    freshnessAlert: null,
    summaryLines: [],
  };
}

/**
 * Appends a weekly director action (e.g. autonomous minor event handling or release completion)
 * into the current month's DirectorMonthlyReport so nothing is lost at Month-End.
 */
export function appendDirectorWeeklyReportLine(
  biz: BusinessUnit,
  month: number,
  week: 1 | 2 | 3 | 4,
  line: string,
  options?: { minorEventHandled?: string },
): BusinessUnit {
  if (!isBusinessDelegatedActive(biz)) return biz;
  const base = ensureCurrentMonthDirectorReport(biz, month);
  const prefixed = line.startsWith('[第') ? line : `[第${week}週] ${line}`;
  const nextLines = base.summaryLines.includes(prefixed)
    ? base.summaryLines
    : [...base.summaryLines, prefixed];

  return {
    ...biz,
    lastDirectorReport: {
      ...base,
      minorEventHandled: options?.minorEventHandled ?? base.minorEventHandled,
      summaryLines: nextLines,
    },
  };
}

/**
 * Executes a delegated director's weekly autonomous action (Weeks 2..4 or follow-up weeks
 * within the same month) strictly respecting the remaining monthlyBudgetCap, and aggregates
 * every weekly action into biz.lastDirectorReport for Month-End settlement.
 */
export function executeDirectorWeeklyStep(
  params: DirectorWeeklyStepParams,
): DirectorWeeklyStepResult {
  const { state, biz, week, availA, availB, rng } = params;
  const directorMember = getBusinessDirectorMember(biz);
  const stats = directorMember ? getDirectorStats(directorMember) : null;
  const policyMeta = DIRECTOR_POLICY_META[biz.directorPolicy];
  const styleMeta = stats ? DIRECTOR_STYLE_META[stats.styleId] : DIRECTOR_STYLE_META.balanced;

  const baseReport = ensureCurrentMonthDirectorReport(biz, state.month);
  const remainingCap = Math.max(0, Math.floor(biz.monthlyBudgetCap) - baseReport.budgetSpent);
  let remainingBudget = Math.max(0, Math.min(remainingCap, Math.floor(state.cash)));
  let weeklySpent = 0;

  let nextMembers = [...biz.members];
  let nextActiveProjects = [...biz.activeProjects];
  let repDelta = 0;
  let custDelta = 0;
  let bugRiskDelta = 0;
  let plannedProjectName = baseReport.plannedProjectName;
  let planReason = baseReport.planReason;
  let minorEventHandled = baseReport.minorEventHandled;
  let budgetShortageNote = baseReport.budgetShortageNote;

  const newSummaryLines: string[] = [];
  const weeklyLogLines: string[] = [];

  // 1. If a delegated business finished its previous project mid-month and is now idle, start a follow-up project
  if (nextActiveProjects.length === 0 && availA.length > 0 && availB.length > 0) {
    const pickedA = availA.find((a) => a.id === biz.currentTrendAxisA) ?? availA[0];
    const pickedB = availB[Math.floor(rng() * availB.length)] ?? availB[0];
    let stockLot: StockLotLevel = policyMeta.stockLot;
    let ecDeposit = 0;
    if (biz.type === 'ec') {
      const lotCost = (lot: StockLotLevel) => (lot === 'low' ? 15 : lot === 'standard' ? 35 : 70);
      if (lotCost(stockLot) <= remainingBudget) {
        ecDeposit = lotCost(stockLot);
      } else if (lotCost('low') <= remainingBudget) {
        stockLot = 'low';
        ecDeposit = lotCost('low');
      } else {
        stockLot = 'low';
        ecDeposit = 0;
      }
      remainingBudget -= ecDeposit;
      weeklySpent += ecDeposit;
    }

    const assignedIds: Partial<Record<MemberRole, string>> = {};
    for (const role of ['maker', 'presenter', 'seller'] as MemberRole[]) {
      const best = nextMembers
        .filter((m) => m.role === role && m.restingMonths === 0)
        .sort((a, b) => b.skill + b.speed - (a.skill + a.speed))[0];
      if (best) assignedIds[role] = best.id;
    }
    if (Object.keys(assignedIds).length === 0 && nextMembers.length > 0) {
      assignedIds.maker = nextMembers[0].id;
    }

    const projName = generateAutoProductName(biz.type, pickedA.id, pickedB.id);
    const qualityBonus =
      policyMeta.qualityBonus + styleMeta.qualityMod + Math.round((stats?.specialty ?? 50) / 25);
    const appealBonus =
      policyMeta.appealBonus + styleMeta.appealMod + Math.round((stats?.judgment ?? 50) / 25);

    nextActiveProjects = [
      {
        slotIndex: 0,
        id: `proj_auto_${biz.id}_m${state.month}_w${week}_${Math.floor(rng() * 10000)}`,
        name: projName,
        axisAId: pickedA.id,
        axisBId: pickedB.id,
        assignedIds,
        progress: 0,
        qualityScore: Math.max(12, 22 + qualityBonus),
        appealScore: Math.max(12, 20 + appealBonus),
        bugCount: 0,
        stockLot,
        midEventTriggered: true,
        startedMonth: state.month,
        deathMarch: false,
        isRenewal: getComboCurrentFreshness(biz, pickedA.id, pickedB.id) !== null,
      },
    ];
    plannedProjectName = plannedProjectName ?? projName;
    planReason = `「${pickedA.label}×${pickedB.label}」を追加起案`;
    bugRiskDelta += policyMeta.bugRiskDelta + styleMeta.bugMod;
    const msg = `[第${week}週] 追加企画：「${projName}」を着手（${pickedA.label}×${pickedB.label}）。`;
    newSummaryLines.push(msg);
    weeklyLogLines.push(`【部長週次行動】${biz.name}（${baseReport.directorName}部長）：「${projName}」を追加着手`);
  }

  // 2. Weekly minor operational incident (at most 1 paid minor incident per month, strictly within remaining budget cap)
  if (!minorEventHandled && rng() < 0.35) {
    const incident = MINOR_INCIDENTS[Math.floor(rng() * MINOR_INCIDENTS.length)];
    if (incident.cost <= remainingBudget) {
      remainingBudget -= incident.cost;
      weeklySpent += incident.cost;
      repDelta += incident.reputationDelta;
      custDelta += incident.customerDelta;
      nextMembers = nextMembers.map((m) => ({
        ...m,
        fatigue: Math.max(0, Math.min(100, m.fatigue + incident.fatigueDelta)),
        loyalty: m.isFounder ? 100 : Math.max(0, Math.min(100, m.loyalty + incident.loyaltyDelta)),
      }));
      minorEventHandled = `${incident.title}：${incident.handledText}`;
      newSummaryLines.push(`[第${week}週] 現場対応：${incident.handledText}`);
      weeklyLogLines.push(`【部長週次行動】${biz.name}（${baseReport.directorName}部長）：${incident.handledText}`);
    } else {
      minorEventHandled = `${incident.title}：${incident.skippedText}`;
      budgetShortageNote =
        budgetShortageNote ??
        `予算上限（${biz.monthlyBudgetCap}万）の範囲内で対応：${incident.title}の対応費（${incident.cost}万）が予算不足`;
      newSummaryLines.push(`[第${week}週] 現場対応：${incident.skippedText}`);
      weeklyLogLines.push(`【部長週次行動】${biz.name}（${baseReport.directorName}部長）：${incident.skippedText}`);
    }
  }

  // 3. Weekly team fatigue care or progress supervision (ensures every week is reflected in Monthly Report)
  const tiredThreshold = styleMeta.fatigueCare >= 6 ? 35 : 55;
  const hasTiredMember = nextMembers.some((m) => !m.isFounder && m.restingMonths === 0 && m.fatigue >= tiredThreshold);
  if (hasTiredMember) {
    const careRelief = Math.max(2, Math.round(Math.max(3, styleMeta.fatigueCare) * 0.6));
    nextMembers = nextMembers.map((m) =>
      m.isFounder || m.restingMonths > 0
        ? m
        : { ...m, fatigue: Math.max(0, m.fatigue - careRelief) },
    );
    const careMsg = `[第${week}週] チームケア：メンバー疲労を-${careRelief}軽減し開発品質を維持。`;
    newSummaryLines.push(careMsg);
    if (weeklyLogLines.length === 0) {
      weeklyLogLines.push(`【部長週次行動】${biz.name}（${baseReport.directorName}部長）：チーム疲労ケアを実施`);
    }
  } else if (newSummaryLines.length === 0 && nextActiveProjects.length > 0) {
    const leadProj = nextActiveProjects[0];
    const supMsg = `[第${week}週] 進行管理：「${leadProj.name}」の開発進捗を監督（現在${Math.round(leadProj.progress)}%）。`;
    newSummaryLines.push(supMsg);
    weeklyLogLines.push(
      `【部長週次行動】${biz.name}（${baseReport.directorName}部長）：「${leadProj.name}」の進行を監督`,
    );
  }

  const nextReport: DirectorMonthlyReport = {
    ...baseReport,
    budgetCap: biz.monthlyBudgetCap,
    budgetSpent: baseReport.budgetSpent + weeklySpent,
    plannedProjectName,
    planReason,
    minorEventHandled,
    budgetShortageNote,
    loyaltyWarning:
      directorMember && directorMember.loyalty <= 45
        ? `要注意：${directorMember.name}部長の忠誠度が${directorMember.loyalty}に低下中！引き抜き・独立のリスクが高まっています。`
        : baseReport.loyaltyWarning,
    summaryLines: [...baseReport.summaryLines, ...newSummaryLines],
  };

  const updatedBiz: BusinessUnit = {
    ...biz,
    members: nextMembers,
    activeProjects: nextActiveProjects,
    reputation: Math.max(1.0, Math.min(5.0, Math.round((biz.reputation + repDelta) * 100) / 100)),
    customers: Math.max(0, biz.customers + custDelta),
    lastDirectorReport: nextReport,
    directorWeeklyActionWeek: week,
  };

  return {
    updatedBiz,
    cashSpent: weeklySpent,
    weeklyLogLines,
    bugRiskDelta,
  };
}

/**
 * Generates high-stakes CEO approval items (Large Investments >20% cash or >500万,
 * Company-Wide Crisis events affecting multiple businesses, or Director Poaching/Independence Crises).
 */
export function generateMonthlyApprovalItems(
  state: GameState,
  rng: RngFn = Math.random,
): ApprovalQueueItem[] {
  const existing = state.approvalQueue ?? [];
  const existingIds = new Set(existing.map((i) => i.id));
  const added: ApprovalQueueItem[] = [];

  // Prevent flooding the queue (max 4 pending items at a time)
  if (existing.length >= 4) return [];

  // 1. Director Loyalty Crisis (high priority!) if any appointed director has loyalty <= 40
  for (const biz of state.businesses) {
    const dir = getBusinessDirectorMember(biz);
    if (!dir || dir.loyalty > 40) continue;
    const crisisId = `dir_loyalty_${biz.id}_m${state.month}`;
    if (existing.some((i) => i.kind === 'director_loyalty_crisis' && i.businessId === biz.id)) {
      continue;
    }
    const riskChance = dir.loyalty <= 20 ? 0.8 : 0.45;
    if (rng() < riskChance) {
      const retentionBonus = Math.max(80, Math.round(dir.salary * 3));
      const options: ApprovalOption[] = [
        {
          id: 'retain_bonus',
          label: `特別慰留・大幅昇給（-${retentionBonus}万・月給+10万）`,
          hint: `現金-${retentionBonus}万 / 部長忠誠度+30・慰留確定`,
          cashDelta: -retentionBonus,
          loyaltyDelta: 30,
          salaryRaise: 10,
          outcomeText: `${dir.name}部長と腹を割って話し合い、好条件での慰留に成功した！`,
        },
        {
          id: 'let_go',
          label: '独立・移籍を認めて送り出す（支出0）',
          hint: '部長が退職し事業は手動へ戻る / 評判-0.15',
          reputationDelta: -0.15,
          directorLeave: true,
          outcomeText: `${dir.name}部長が退職・独立した。${biz.name}は一時的に社長直轄へ戻った。`,
        },
      ];
      added.push({
        id: crisisId,
        kind: 'director_loyalty_crisis',
        title: `【部長危機】${biz.name}・${dir.name}部長に引き抜き／独立の兆し`,
        description: `${dir.name}部長（忠誠度${dir.loyalty}）に対し、競合や投資家から破格のオファーが届いています。慰留するか送り出すか、社長の決裁が必要です。`,
        businessId: biz.id,
        businessName: biz.name,
        targetMemberId: dir.id,
        costAmount: retentionBonus,
        urgency: 'high',
        createdMonth: state.month,
        reasonBadge: '部長引き抜き危機',
        options,
      });
      break;
    }
  }

  // 2. Large Investment Proposal (> 20% of cash OR > 500万円)
  const hasLargeInv = existing.some((i) => i.kind === 'large_investment');
  if (!hasLargeInv && state.month >= 6 && rng() < 0.34) {
    // Check office/store expansion first if any business is below level 3
    const upgradeBiz = state.businesses.find((b) => b.officeLevel < 3);
    const nextOffice = upgradeBiz
      ? OFFICE_LEVELS.find((o) => o.level === upgradeBiz.officeLevel + 1)
      : null;

    if (upgradeBiz && nextOffice && state.month >= 12) {
      const investCost = Math.max(550, Math.round(nextOffice.level === 2 ? 550 : 1200));
      if (isMajorApprovalCost(investCost, state.cash)) {
        const badge =
          investCost > LARGE_INVESTMENT_FIXED_THRESHOLD
            ? `${investCost}万円の大型投資`
            : '手元現金20%超の大型投資';
        const id = `large_office_${upgradeBiz.id}_lv${nextOffice.level}_m${state.month}`;
        if (!existingIds.has(id)) {
          added.push({
            id,
            kind: 'large_investment',
            title: `【大型投資】${upgradeBiz.name}の拠点拡張（${nextOffice.name}）`,
            description: `${upgradeBiz.name}の拠点を「${nextOffice.name}」へ拡張する大型投資案です。採用上限が${nextOffice.maxMembers}名に拡大し、全社知名度も上がります。`,
            businessId: upgradeBiz.id,
            businessName: upgradeBiz.name,
            costAmount: investCost,
            urgency: 'normal',
            createdMonth: state.month,
            reasonBadge: badge,
            options: [
              {
                id: 'approve_office',
                label: `承認して拠点拡張（-${investCost.toLocaleString()}万）`,
                hint: `採用上限→${nextOffice.maxMembers}名 / 知名度+25・評判+0.15`,
                cashDelta: -investCost,
                fameDelta: 25,
                reputationDelta: 0.15,
                officeLevelTarget: nextOffice.level as 2 | 3,
                outcomeText: `${upgradeBiz.name}が「${nextOffice.name}」へ移転！チームの士気とブランド力が向上した。`,
              },
              {
                id: 'reject_office',
                label: '今回は見送る（現金温存）',
                hint: '支出0 / 現拠点のまま継続',
                outcomeText: 'キャッシュ温存を優先し、拠点拡張は見送った。',
              },
            ],
          });
        }
      }
    } else {
      // Company-wide brand & infrastructure large investment
      const investCost = Math.max(520, Math.round(Math.max(state.cash * 0.25, 550) / 50) * 50);
      const id = `large_brand_m${state.month}`;
      if (!existingIds.has(id) && isMajorApprovalCost(investCost, state.cash)) {
        const badge =
          investCost > LARGE_INVESTMENT_FIXED_THRESHOLD
            ? `${investCost.toLocaleString()}万の大型投資`
            : '手元現金20%超の大型投資';
        added.push({
          id,
          kind: 'large_investment',
          title: '【大型投資】全社テレビCM・基盤刷新プロジェクト',
          description: `全事業の認知度と顧客獲得力を一気に引き上げる大型投資案（${investCost.toLocaleString()}万円）が上がっています。部長権限を超えるため社長決裁が必要です。`,
          costAmount: investCost,
          urgency: 'normal',
          createdMonth: state.month,
          reasonBadge: badge,
          options: [
            {
              id: 'approve_campaign',
              label: `承認して実行（-${investCost.toLocaleString()}万）`,
              hint: '全社知名度+45 / 全事業顧客+140・評判+0.2',
              cashDelta: -investCost,
              fameDelta: 45,
              customersDelta: 140,
              reputationDelta: 0.2,
              majorCampaignBoost: true,
              outcomeText: '全社プロモーションが大反響！各事業に新規顧客と注目が集まった。',
            },
            {
              id: 'reject_campaign',
              label: '却下して現金を温存',
              hint: '支出0 / ランウェイ維持',
              outcomeText: '大型投資を見送り、手元現金の安全を優先した。',
            },
          ],
        });
      }
    }
  }

  return added;
}
