import { getComboKey } from './data/companyTypes';
import {
  BankLoan,
  BankLoanOffer,
  BusinessUnit,
  CandidateTemplate,
  EconomyCycleState,
  EconomyPhase,
  GameState,
  Member,
  ReleasedProduct,
} from './types';

export type RngFn = () => number;

// ============================================================
// 1. 景気サイクル (Multi-Year Economy Cycle)
// ============================================================

export interface EconomyPhaseMeta {
  id: EconomyPhase;
  label: string;
  shortLabel: string;
  desc: string;
  revenueMult: number;
  customerMult: number;
  valuationMult: number;
  loanLimitMult: number;
  loanRateDelta: number; // additive annual rate delta (e.g. -0.008 or +0.015)
}

export const ECONOMY_CYCLE_META: Record<EconomyPhase, EconomyPhaseMeta> = {
  boom: {
    id: 'boom',
    label: '好況期',
    shortLabel: '好況',
    desc: '市場の需要と投資熱が拡大中。売上・評価額・融資枠すべてに追い風。',
    revenueMult: 1.15,
    customerMult: 1.12,
    valuationMult: 1.18,
    loanLimitMult: 1.25,
    loanRateDelta: -0.008,
  },
  normal: {
    id: 'normal',
    label: '通常期',
    shortLabel: '通常',
    desc: '安定した景気水準。堅実なプロダクト開発とキャッシュ管理が効く時期。',
    revenueMult: 1.0,
    customerMult: 1.0,
    valuationMult: 1.0,
    loanLimitMult: 1.0,
    loanRateDelta: 0,
  },
  recession: {
    id: 'recession',
    label: '不況期',
    shortLabel: '不況',
    desc: '顧客の財布が固く投資家も慎重。売上・評価額・銀行融資枠が縮小します。',
    revenueMult: 0.85,
    customerMult: 0.88,
    valuationMult: 0.82,
    loanLimitMult: 0.7,
    loanRateDelta: 0.014,
  },
};

export function createInitialEconomyCycle(): EconomyCycleState {
  return {
    phase: 'normal',
    monthsRemaining: 18,
    nextPhase: 'boom',
  };
}

export function sanitizeEconomyCycle(raw?: Partial<EconomyCycleState> | null): EconomyCycleState {
  const validPhase = (p: unknown): p is EconomyPhase =>
    p === 'boom' || p === 'normal' || p === 'recession';
  const phase: EconomyPhase = validPhase(raw?.phase) ? raw!.phase : 'normal';
  const defaultNext: EconomyPhase =
    phase === 'normal' ? 'boom' : 'normal';
  const nextPhase: EconomyPhase =
    validPhase(raw?.nextPhase) && raw!.nextPhase !== phase ? raw!.nextPhase : defaultNext;
  const monthsRemaining =
    typeof raw?.monthsRemaining === 'number' && !Number.isNaN(raw.monthsRemaining)
      ? Math.max(1, Math.min(36, Math.round(raw.monthsRemaining)))
      : 18;
  return { phase, monthsRemaining, nextPhase };
}

/**
 * Advances economy cycle by 1 month.
 * Smooth wave: normal -> boom -> normal -> recession -> normal (18..26 months per phase).
 */
export function advanceEconomyCycle(
  cycle: EconomyCycleState,
  rng: RngFn = Math.random,
): { nextCycle: EconomyCycleState; changed: boolean; enteredForecastWindow: boolean } {
  const remaining = cycle.monthsRemaining - 1;
  if (remaining > 0) {
    return {
      nextCycle: { ...cycle, monthsRemaining: remaining },
      changed: false,
      enteredForecastWindow: remaining === 4,
    };
  }

  const nextPhase = cycle.nextPhase;
  let upcomingAfter: EconomyPhase;
  if (nextPhase === 'boom' || nextPhase === 'recession') {
    upcomingAfter = 'normal';
  } else {
    // From normal, alternate cleanly between boom & recession based on prior phase
    if (cycle.phase === 'boom') {
      upcomingAfter = rng() < 0.78 ? 'recession' : 'boom';
    } else if (cycle.phase === 'recession') {
      upcomingAfter = rng() < 0.8 ? 'boom' : 'recession';
    } else {
      upcomingAfter = rng() < 0.55 ? 'boom' : 'recession';
    }
  }

  const nextDuration =
    nextPhase === 'normal'
      ? 16 + Math.floor(rng() * 8) // 16..23 months
      : 18 + Math.floor(rng() * 9); // 18..26 months

  return {
    nextCycle: {
      phase: nextPhase,
      monthsRemaining: nextDuration,
      nextPhase: upcomingAfter,
    },
    changed: true,
    enteredForecastWindow: false,
  };
}

export function getEconomyForecastText(cycle: EconomyCycleState): string | null {
  if (cycle.monthsRemaining > 4) return null;
  const nextMeta = ECONOMY_CYCLE_META[cycle.nextPhase];
  return `約${cycle.monthsRemaining}ヶ月後に${nextMeta.shortLabel}へ転換予兆`;
}

export function getEconomyNewsHeadline(cycle: EconomyCycleState, changed: boolean): string {
  const meta = ECONOMY_CYCLE_META[cycle.phase];
  const nextMeta = ECONOMY_CYCLE_META[cycle.nextPhase];
  if (changed) {
    if (cycle.phase === 'boom') {
      return `【景気転換】景気が「好況期」へ突入！需要拡大と融資緩和で攻め時到来`;
    }
    if (cycle.phase === 'recession') {
      return `【景気転換】景気が「不況期」へ減速…売上と融資枠が縮小、現金防衛を重視しよう`;
    }
    return `【景気転換】景気が「通常期」へ落ち着きました。堅実な成長と次の一手を準備しよう`;
  }
  return `【景気予報】現在${meta.label}。約${cycle.monthsRemaining}ヶ月後に「${nextMeta.label}」へ転換する見通し`;
}

// ============================================================
// 2. 銀行融資 (Bank Loans — Underwriting, Interest & Principal)
// ============================================================

export function getTotalDebt(state: Pick<GameState, 'bankLoans'>): number {
  return (state.bankLoans ?? []).reduce(
    (sum, loan) => sum + Math.max(0, Math.round(loan.remainingPrincipal)),
    0,
  );
}

export function getMonthlyLoanObligationPreview(loans: BankLoan[]): {
  monthlyInterest: number;
  monthlyPrincipal: number;
  totalCashOut: number;
} {
  let monthlyInterest = 0;
  let monthlyPrincipal = 0;
  for (const loan of loans) {
    if (loan.remainingPrincipal <= 0) continue;
    const interest = Math.max(1, Math.round((loan.remainingPrincipal * loan.annualRate) / 12));
    const principalPay = Math.min(loan.remainingPrincipal, loan.monthlyPrincipal);
    monthlyInterest += interest;
    monthlyPrincipal += principalPay;
  }
  return {
    monthlyInterest,
    monthlyPrincipal,
    totalCashOut: monthlyInterest + monthlyPrincipal,
  };
}

export interface BankUnderwritingSummary {
  creditGrade: 'A' | 'B' | 'C' | 'D';
  creditLabel: string;
  maxTotalCredit: number;
  currentDebt: number;
  availableCredit: number;
  baseAnnualRate: number;
  economyNote: string;
  offers: BankLoanOffer[];
}

export function getBankLoanUnderwriting(
  state: GameState,
  estimatedRecurringRev: number,
): BankUnderwritingSummary {
  const ecoPhase = state.economyCycle?.phase ?? 'normal';
  const ecoMeta = ECONOMY_CYCLE_META[ecoPhase];
  const currentDebt = getTotalDebt(state);

  const recentRecords = state.history.slice(-3);
  const avgRev =
    recentRecords.length > 0
      ? recentRecords.reduce((s, r) => s + r.revenue, 0) / recentRecords.length
      : estimatedRecurringRev;
  const avgProfit =
    recentRecords.length > 0
      ? recentRecords.reduce((s, r) => s + r.netProfit, 0) / recentRecords.length
      : 0;
  const profitableTrack = recentRecords.filter((r) => r.netProfit > 0).length;

  // Credit score combines track record (revenue, profit, cash, business count, reputation)
  let score = 20;
  score += Math.min(28, Math.round(avgRev / 35));
  score += avgProfit > 0 ? Math.min(20, Math.round(avgProfit / 20)) : -8;
  score += profitableTrack * 4;
  score += Math.min(14, Math.round(Math.max(0, state.cash) / 150));
  score += (state.businesses.length - 1) * 8;
  score += state.reputation >= 4.0 ? 8 : state.reputation >= 3.5 ? 4 : 0;
  if (state.month < 6) score -= 10;

  const creditGrade: 'A' | 'B' | 'C' | 'D' =
    score >= 72 ? 'A' : score >= 50 ? 'B' : score >= 30 ? 'C' : 'D';
  const creditLabel =
    creditGrade === 'A'
      ? '優良格付（低金利・大口可）'
      : creditGrade === 'B'
        ? '標準格付（中口まで可）'
        : creditGrade === 'C'
          ? '創業期格付（小口中心）'
          : '実績不足（少額のみ）';

  // Raw total credit capacity based on real business scale + cash cushion
  const rawCapacity =
    140 +
    avgRev * 4.2 +
    Math.max(0, avgProfit) * 3.0 +
    Math.max(0, state.cash) * 0.35 +
    (state.businesses.length - 1) * 350;

  // Early-stage cap so Month 1-5 can only borrow modest startup amounts
  const earlyStageCap =
    state.month < 6 ? 260 : state.month < 12 ? 600 : 12000;

  const maxTotalCredit = Math.max(
    100,
    Math.round((Math.min(rawCapacity, earlyStageCap) * ecoMeta.loanLimitMult) / 10) * 10,
  );
  const availableCredit = Math.max(0, maxTotalCredit - currentDebt);

  const gradeBaseRate =
    creditGrade === 'A' ? 0.024 : creditGrade === 'B' ? 0.036 : creditGrade === 'C' ? 0.048 : 0.062;
  const baseAnnualRate = Math.max(
    0.015,
    Math.min(0.095, Math.round((gradeBaseRate + ecoMeta.loanRateDelta) * 1000) / 1000),
  );

  const activeLoanCount = (state.bankLoans ?? []).filter((l) => l.remainingPrincipal > 0).length;
  const maxConcurrentLoans = 3;

  const buildOffer = (
    tier: 'small' | 'standard' | 'large',
    lenderName: string,
    label: string,
    targetAmt: number,
    termMonths: number,
    rateSpread: number,
    minMonth: number,
    requireProfitTrack: boolean,
  ): BankLoanOffer => {
    const amount = Math.max(60, Math.round(targetAmt / 10) * 10);
    const annualRate = Math.max(
      0.015,
      Math.min(0.098, Math.round((baseAnnualRate + rateSpread) * 1000) / 1000),
    );
    const monthlyPrincipal = Math.max(1, Math.ceil(amount / termMonths));
    const firstMonthInterest = Math.max(1, Math.round((amount * annualRate) / 12));

    let eligible = true;
    let rejectReason: string | undefined;

    if (activeLoanCount >= maxConcurrentLoans) {
      eligible = false;
      rejectReason = `同時借入上限（${maxConcurrentLoans}本）に達しています`;
    } else if (state.month < minMonth) {
      eligible = false;
      rejectReason = `創業${minMonth}ヶ月目以降の実績で申込可能`;
    } else if (requireProfitTrack && profitableTrack < 1 && state.businesses.length < 2) {
      eligible = false;
      rejectReason = '直近3ヶ月に単月黒字実績が必要です';
    } else if (amount > availableCredit) {
      eligible = false;
      rejectReason =
        ecoPhase === 'recession'
          ? `不況期のため与信枠不足（残枠${availableCredit.toLocaleString()}万）`
          : `与信残枠不足（現在残枠 ${availableCredit.toLocaleString()}万）`;
    }

    return {
      id: `loan_${tier}`,
      tier,
      lenderName,
      label,
      amount,
      annualRate,
      termMonths,
      monthlyPrincipal,
      firstMonthInterest,
      eligible,
      rejectReason,
    };
  };

  const smallAmt = Math.min(240, Math.max(80, Math.round((maxTotalCredit * 0.45) / 10) * 10));
  const stdAmt = Math.min(1200, Math.max(250, Math.round((maxTotalCredit * 0.7) / 10) * 10));
  const largeAmt = Math.min(4000, Math.max(600, Math.round((maxTotalCredit * 0.95) / 10) * 10));

  const offers: BankLoanOffer[] = [
    buildOffer('small', '地域信用金庫', '創業サポート小口融資', smallAmt, 12, 0.004, 1, false),
    buildOffer('standard', '地方銀行', '事業成長スタンダード融資', stdAmt, 24, 0, 4, false),
    buildOffer('large', 'メガバンク協調融資', '大型運転・拡張融資', largeAmt, 36, -0.004, 12, true),
  ];

  const boomPct = Math.round((ECONOMY_CYCLE_META.boom.loanLimitMult - 1) * 100);
  const recPct = Math.round((1 - ECONOMY_CYCLE_META.recession.loanLimitMult) * 100);
  const economyNote =
    ecoPhase === 'boom'
      ? `好況期：銀行の融資姿勢が緩和中（上限+${boomPct}%・金利優遇）`
      : ecoPhase === 'recession'
        ? `不況期：銀行の審査が厳格化中（上限-${recPct}%・金利上昇）`
        : '通常期：売上・黒字実績・現金・事業数に応じて審査されます';

  return {
    creditGrade,
    creditLabel,
    maxTotalCredit,
    currentDebt,
    availableCredit,
    baseAnnualRate,
    economyNote,
    offers,
  };
}

/**
 * Computes monthly interest (PL expense) and monthly principal repayment (cash-only reduction).
 */
export function calculateMonthlyLoanService(loans: BankLoan[]): {
  totalInterest: number;
  totalPrincipal: number;
  nextLoans: BankLoan[];
  paidOffNames: string[];
} {
  let totalInterest = 0;
  let totalPrincipal = 0;
  const nextLoans: BankLoan[] = [];
  const paidOffNames: string[] = [];

  for (const loan of loans) {
    if (loan.remainingPrincipal <= 0) continue;
    const interest = Math.max(1, Math.round((loan.remainingPrincipal * loan.annualRate) / 12));
    const principalPay =
      loan.remainingMonths <= 1
        ? loan.remainingPrincipal
        : Math.min(loan.remainingPrincipal, loan.monthlyPrincipal);
    const nextRemaining = Math.max(0, loan.remainingPrincipal - principalPay);
    const nextMonths = Math.max(0, loan.remainingMonths - 1);

    totalInterest += interest;
    totalPrincipal += principalPay;

    if (nextRemaining > 0 && nextMonths > 0) {
      nextLoans.push({
        ...loan,
        remainingPrincipal: nextRemaining,
        remainingMonths: nextMonths,
      });
    } else {
      paidOffNames.push(loan.lenderName);
    }
  }

  return {
    totalInterest,
    totalPrincipal,
    nextLoans,
    paidOffNames,
  };
}

// ============================================================
// 3. 創業者持株比率 & 希薄化 (Founder Equity Ratio)
// ============================================================

export function calculateEquityDilution(
  currentEquityPct: number,
  raiseAmount: number,
  preMoneyValuation: number,
): { dilutionPct: number; nextEquityPct: number } {
  if (raiseAmount <= 0) {
    return { dilutionPct: 0, nextEquityPct: currentEquityPct };
  }
  const safeVal = Math.max(500, preMoneyValuation);
  const retainedFactor = safeVal / (safeVal + raiseAmount);
  const rawNext = Math.max(5, Math.round(currentEquityPct * retainedFactor * 10) / 10);
  const dilutionPct = Math.max(0.1, Math.round((currentEquityPct - rawNext) * 10) / 10);
  return {
    dilutionPct,
    nextEquityPct: rawNext,
  };
}

export function getEquityControlStatus(equityPct: number): {
  status: 'majority' | 'veto' | 'minority';
  label: string;
  desc: string;
} {
  if (equityPct >= 50) {
    return {
      status: 'majority',
      label: '過半数支配（50%以上）',
      desc: '創業者が経営の主導権を完全に掌握。IPO審査でも安定株主として加点評価。',
    };
  }
  if (equityPct >= 34) {
    return {
      status: 'veto',
      label: '拒否権維持（34〜49.9%）',
      desc: '重要議案への拒否権（1/3超）を維持。投資家と協調しつつ経営を進められる水準。',
    };
  }
  return {
    status: 'minority',
    label: '支配権低下（34%未満）',
    desc: '外部株主の比率が大きく発言力が低下。IPO審査で減点＆エンディングが取締役会主導型に分岐。',
  };
}

export function getEquityIpoDelta(equityPct: number): number {
  if (equityPct >= 51) return 5;
  if (equityPct >= 34) return 0;
  return -12;
}

// ============================================================
// 4. プロダクトの鮮度 (Product Freshness & Renewal)
// ============================================================

export const FRESHNESS_GRACE_MONTHS = 4;
export const FRESHNESS_FLOOR = 35;

export function getProductFreshnessValue(p: ReleasedProduct): number {
  if (typeof p.freshness === 'number' && !Number.isNaN(p.freshness)) {
    return Math.max(FRESHNESS_FLOOR, Math.min(100, Math.round(p.freshness)));
  }
  return 100;
}

/**
 * Returns the latest freshness of a specific Axis A x Axis B combo in a business, or null if never released.
 */
export function getComboCurrentFreshness(
  biz: BusinessUnit,
  axisAId: string,
  axisBId: string,
): number | null {
  const key = getComboKey(axisAId, axisBId);
  for (let i = biz.products.length - 1; i >= 0; i--) {
    const p = biz.products[i];
    if (getComboKey(p.axisAId, p.axisBId) === key) {
      return getProductFreshnessValue(p);
    }
  }
  return null;
}

/**
 * Computes the overall freshness (0..100) of a business's active product lineup (up to 4 latest unique combos).
 * Returns 100 if no products have been released yet.
 */
export function getBusinessFreshness(biz: BusinessUnit): number {
  if (biz.products.length === 0) return 100;
  const seen = new Set<string>();
  const latestUnique: ReleasedProduct[] = [];
  for (let i = biz.products.length - 1; i >= 0 && latestUnique.length < 4; i--) {
    const p = biz.products[i];
    const key = getComboKey(p.axisAId, p.axisBId);
    if (!seen.has(key)) {
      seen.add(key);
      latestUnique.push(p);
    }
  }
  if (latestUnique.length === 0) return 100;
  const avg =
    latestUnique.reduce((sum, p) => sum + getProductFreshnessValue(p), 0) / latestUnique.length;
  return Math.round(avg);
}

/**
 * Gentle recurring revenue multiplier from product freshness:
 * 100% -> 1.00x, 70% -> 0.84x, 35% (floor) -> 0.64x.
 */
export function getFreshnessRevenueMult(freshness: number): number {
  const clamped = Math.max(FRESHNESS_FLOOR, Math.min(100, freshness));
  return 0.45 + 0.55 * (clamped / 100);
}

export function getFreshnessStatusMeta(freshness: number): {
  label: string;
  tone: 'fresh' | 'aging' | 'stale';
} {
  if (freshness >= 75) return { label: '旬', tone: 'fresh' };
  if (freshness >= 55) return { label: 'やや陳腐化', tone: 'aging' };
  return { label: '陳腐化注意', tone: 'stale' };
}

/**
 * Monthly gentle freshness decay for products older than FRESHNESS_GRACE_MONTHS (4 months).
 */
export function decayBusinessProductsFreshness(
  products: ReleasedProduct[],
  currentMonth: number,
): ReleasedProduct[] {
  return products.map((p) => {
    const lastRef = typeof p.lastRefreshedMonth === 'number' ? p.lastRefreshedMonth : p.releaseMonth;
    const curFresh = getProductFreshnessValue(p);
    const age = currentMonth - lastRef;
    if (age < FRESHNESS_GRACE_MONTHS) {
      return { ...p, freshness: curFresh, lastRefreshedMonth: lastRef };
    }
    const decay = age >= 12 ? 4 : 3;
    return {
      ...p,
      freshness: Math.max(FRESHNESS_FLOOR, curFresh - decay),
      lastRefreshedMonth: lastRef,
    };
  });
}

// ============================================================
// 5. 採用のリアルさ (Onboarding Period & Hiring Tier)
// ============================================================

export function getCandidateHiringTier(
  c: Pick<CandidateTemplate, 'salary' | 'skill'>,
): 'standard' | 'veteran' {
  return c.salary >= 46 || c.skill >= 55 ? 'veteran' : 'standard';
}

export function getOnboardingConfig(tier: 'standard' | 'veteran'): {
  months: number;
  mult: number;
  badge: string;
  shortDesc: string;
} {
  if (tier === 'veteran') {
    return {
      months: 1,
      mult: 0.85,
      badge: '即戦力',
      shortDesc: '馴染み1ヶ月（発揮85%→100%）',
    };
  }
  return {
    months: 2,
    mult: 0.7,
    badge: '通常採用',
    shortDesc: '育成2ヶ月（発揮70%→100%）',
  };
}

export function getMemberEffectiveMultiplier(member: Member): number {
  if (member.isFounder) return 1.0;
  const left = member.onboardingMonthsLeft ?? 0;
  if (left <= 0) return 1.0;
  return member.hiringTier === 'veteran' ? 0.85 : 0.7;
}

export function getOnboardingLabel(member: Member): string | null {
  if (member.isFounder) return null;
  const left = member.onboardingMonthsLeft ?? 0;
  if (left <= 0) return null;
  const pct = Math.round(getMemberEffectiveMultiplier(member) * 100);
  const label = member.hiringTier === 'veteran' ? '馴染み中' : '育成中';
  return `${label} あと${left}ヶ月（発揮${pct}%）`;
}
