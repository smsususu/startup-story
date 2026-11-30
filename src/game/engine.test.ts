import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEEKLY_INTERVENTIONS_PER_WEEK,
  advanceFourWeeks,
  advanceSimulation,
  advanceWeek,
  applyOfflineTimeCompensation,
  appointDirector,
  attemptHeadhuntCandidate,
  beginDevelopmentPhase,
  buildCarryOverAfterGameOver,
  calculateBusinessSalePrice,
  calculateMoMGrowthRate,
  calculateRunway,
  calculateValuation,
  calculateWeeklyProjectProgress,
  canLaunchNewBusiness,
  canStartDevelopmentPhase,
  closeCurrentModal,
  completeProjectRelease,
  createInitialGameState,
  dismissDirector,
  dismissHeadhuntRejection,
  dismissMigrationNotice,
  evaluateIpoReview,
  evaluateStageAndAchievements,
  executeExit,
  executePitch,
  exportSaveString,
  getAvailableAxisA,
  getAvailableCandidates,
  getBusinessMaturity,
  getCompanyBankUnderwriting,
  getDevPhaseDurationSec,
  getMaxBusinessCount,
  getMaxProjectSlots,
  getMonthlyFixedCost,
  getNextBusinessLaunchCost,
  getNextGuideAction,
  getPitchOptions,
  getRepetitionDecay,
  giveMemberRaise,
  giveMemberRest,
  hireCandidate,
  importSaveString,
  isAdPlanUnlocked,
  launchNewBusiness,
  migrateGameState,
  estimateBusinessRecurringRevenue,
  processMonthlySettlement,
  refreshAcquisitionMarket,
  requestAcquisitionApproval,
  requestBankLoanApproval,
  resolveApprovalItem,
  resolveEventChoice,
  SAVE_VERSION,
  selectBusiness,
  sellBusinessUnit,
  setActiveBusinessAdPlan,
  skipDevelopmentPhase,
  startProject,
  syncActiveBusinessMirrors,
  toggleFastMode,
  updateDirectorSettings,
  useDevIntervention,
} from './engine';
import {
  canAcquireAnyBusiness,
  getAcquisitionEconomyMeta,
  getAcquisitionPrice,
  getIntegrationStatus,
} from './acquisition';
import {
  LEGENDARY_CANDIDATES,
  evaluateHeadhuntCandidates,
  isLegendaryCandidateUnlocked,
} from './headhunting';
import {
  DIRECTOR_MATURITY_MIN_MONTHS,
  getDirectorCandidates,
  isMajorApprovalCost,
  isMinorEventForDirector,
} from './directors';
import {
  ECONOMY_CYCLE_META,
  FRESHNESS_FLOOR,
  FRESHNESS_GRACE_MONTHS,
  advanceEconomyCycle,
  calculateEquityDilution,
  getBusinessFreshness,
  getComboCurrentFreshness,
  getEconomyForecastText,
  getMemberEffectiveMultiplier,
  getTotalDebt,
} from './realism';
import {
  COMPANY_CRISIS_COOLDOWN_MONTHS,
  getCompanyBrandMetrics,
  getEffectiveHiringFee,
  getMediaReferralPreview,
  isEligibleForCompanyCrisis,
  maybeCreateCompanyCrisisApproval,
} from './synergyAndCrisis';
import {
  ANNUAL_UNLOCKS,
  COMPANY_TYPES,
  DEV_PHASE_DURATION_SEC,
  FAST_DEV_PHASE_DURATION_SEC,
  IPO_REVIEW_MONTH,
  RECEIVABLE_RATIOS,
  SOCIAL_INSURANCE_RATE,
  evaluateSynergy,
} from './data/companyTypes';
import { CANDIDATE_POOL } from './data/candidates';
import { CHOICE_EVENTS, buildPoachOrQuitEvent } from './data/events';
import { ACHIEVEMENTS, SPEECH_BUBBLES } from './data/texts';

test('content volume meets all specifications including business unlock annual milestones', () => {
  for (const typeId of ['saas', 'food', 'media', 'ec'] as const) {
    const cfg = COMPANY_TYPES[typeId];
    assert.equal(cfg.axisA.filter((a) => a.unlockTier === 0).length, 8);
    assert.equal(cfg.axisB.filter((b) => b.unlockTier === 0).length, 8);
    assert.equal(ANNUAL_UNLOCKS[typeId].length, 8); // Years 2..9
    // Years 5, 7, 9 are consolidated into new business unlocks
    assert.ok(ANNUAL_UNLOCKS[typeId].find((u) => u.year === 5)?.title.includes('第2事業'));
    assert.ok(ANNUAL_UNLOCKS[typeId].find((u) => u.year === 7)?.title.includes('第3事業'));
    assert.ok(ANNUAL_UNLOCKS[typeId].find((u) => u.year === 9)?.title.includes('第4事業'));
  }
  assert.ok(CANDIDATE_POOL.length >= 30);
  const dilemmaCount = CHOICE_EVENTS.filter((e) => e.isDilemma).length;
  assert.ok(dilemmaCount >= 15, `Expected >= 15 two-choice dilemmas, got ${dilemmaCount}`);
  assert.ok(CHOICE_EVENTS.length >= 35);
  assert.ok(ACHIEVEMENTS.length >= 15);

  let totalDevLines = 0;
  for (const typeId of ['saas', 'food', 'media', 'ec'] as const) {
    const pool = SPEECH_BUBBLES[typeId];
    totalDevLines += pool.smooth.length + pool.tired.length + pool.bugOmen.length + pool.dissatisfied.length;
  }
  assert.ok(totalDevLines >= 40, `Expected >= 40 dev speech bubbles, got ${totalDevLines}`);
});

test('Phase 1 Business Units: Year 5/7/9 unlocks, initial investment, independent state, and multi-business dev', () => {
  let state = createInitialGameState('saas', 'マルチ事業社', 'ミナト', null, true);
  assert.equal(state.businesses.length, 1);
  assert.equal(state.businesses[0].isPrimary, true);
  assert.equal(state.businesses[0].competitors.length, 2);
  assert.equal(getMaxBusinessCount({ ...state, month: 48 }), 1); // Year 4 -> 1
  assert.equal(getMaxBusinessCount({ ...state, month: 49 }), 2); // Year 5 -> 2
  assert.equal(getMaxBusinessCount({ ...state, month: 73 }), 3); // Year 7 -> 3
  assert.equal(getMaxBusinessCount({ ...state, month: 97 }), 4); // Year 9 -> 4

  // Cannot launch 2nd business in Year 1
  assert.equal(canLaunchNewBusiness(state), false);
  const blocked = launchNewBusiness(state, 'food');
  assert.equal(blocked.businesses.length, 1);

  // At Year 5 (Month 49) with enough cash, can launch 2nd business (Food) for 600万
  state = { ...state, month: 49, cash: 2000 };
  assert.equal(getNextBusinessLaunchCost(state), 600);
  assert.equal(canLaunchNewBusiness(state), true);

  state = launchNewBusiness(state, 'food');
  assert.equal(state.businesses.length, 2);
  assert.equal(state.cash, 1400);
  // Active switches to the newly launched 2nd business
  assert.equal(state.companyType, 'food');
  assert.equal(state.businesses[1].customers, 0);
  assert.equal(state.businesses[1].competitors.length, 0); // Simplified vs whole market!
  assert.equal(state.businesses[1].members.length, 1);

  // Set different ad plan on Business 2; Business 1 stays 'none'
  state = setActiveBusinessAdPlan(state, 'sns_basic');
  assert.equal(state.businesses[1].adPlanId, 'sns_basic');
  assert.equal(state.businesses[0].adPlanId, 'none');

  // Queue project in Business 2 (paused), switch to Business 1, queue & start dev for BOTH businesses simultaneously!
  state = startProject(state, {
    slotIndex: 0,
    name: '極上ラーメン',
    axisAId: 'ramen',
    axisBId: 'lineup',
    assignedIds: { maker: state.businesses[1].members[0].id },
    launchDevImmediately: false,
  });
  assert.equal(state.phase, 'decision');

  state = selectBusiness(state, state.businesses[0].id);
  assert.equal(state.companyType, 'saas');
  state = startProject(state, {
    slotIndex: 0,
    name: 'タスクPro',
    axisAId: 'task',
    axisBId: 'smb',
    assignedIds: { maker: 'founder' },
  });
  assert.equal(state.phase, 'decision');
  assert.equal(state.businesses[0].activeProjects.length, 1);
  assert.equal(state.businesses[1].activeProjects.length, 1);

  const settled = advanceFourWeeks(state, () => 0.9);
  assert.equal(settled.month, 50);
  assert.equal(settled.phase, 'decision');
  // Both businesses released their respective products and appear in Simple P&L!
  assert.equal(settled.businesses[0].products.length, 1);
  assert.equal(settled.businesses[1].products.length, 1);
  assert.equal(settled.pendingSettlement?.businessPLs?.length, 2);
  const sumBizProfit = settled.pendingSettlement!.businessPLs!.reduce((s, b) => s + b.businessProfit, 0);
  assert.equal(sumBizProfit, settled.pendingSettlement!.netProfit);
  // Company-wide customers equals sum of both businesses
  assert.equal(settled.customers, settled.businesses[0].customers + settled.businesses[1].customers);
});

test('Phase 1 Accounting: +15% social insurance, Profit vs Cash AR timing, and Kuroji-Tosan (profitable bankruptcy)', () => {
  let state = createInitialGameState('media', 'メディアキャッシュ社', 'ミナト', null, true);
  state = hireCandidate(state, 'm01'); // salary 28万
  const fixed = getMonthlyFixedCost(state);
  assert.equal(fixed.baseSalaries, 28);
  assert.equal(fixed.socialInsurance, Math.round(28 * SOCIAL_INSURANCE_RATE)); // 4万
  assert.equal(fixed.salaries, fixed.baseSalaries + fixed.socialInsurance); // 32万

  // Release a product in Media (45% accounts receivable -> next month)
  state = startProject(state, {
    slotIndex: 0,
    name: 'テック速報',
    axisAId: 'tech',
    axisBId: 'article',
    assignedIds: { maker: 'founder' },
  });
  const afterM1 = advanceFourWeeks(state, () => 0.9);
  const rec1 = afterM1.pendingSettlement!;
  assert.ok(rec1, '4-week progression through W4 must produce Month 1 settlement record');
  assert.ok(rec1.newReceivable! > 0, 'Media should defer 45% revenue to next-month accounts receivable');
  assert.equal(
    rec1.cashChange,
    rec1.netProfit + (rec1.receivableCollected ?? 0) - (rec1.newReceivable ?? 0),
    'Exact accounting identity: cashChange = operatingProfit + AR collected - new AR',
  );
  assert.equal(afterM1.businesses[0].accountsReceivable, rec1.newReceivable);

  // Month 2 collects Month 1's accounts receivable
  const afterM2 = processMonthlySettlement({ ...afterM1, activeModal: null }, () => 0.5);
  assert.equal(afterM2.pendingSettlement?.receivableCollected, rec1.newReceivable);

  // Kuroji-Tosan (黒字倒産): High Media revenue produces positive operating profit,
  // but 45% AR deferral leaves endingCash <= 0 -> triggers gameover!
  let kurojiBase = createInitialGameState('media', '黒字倒産テスト社', 'ミナト', null, true);
  kurojiBase = hireCandidate(kurojiBase, 'm01'); // salary 28万
  kurojiBase = hireCandidate(kurojiBase, 'm02'); // salary 24万
  kurojiBase = hireCandidate(kurojiBase, 'm03'); // salary 26万 -> base 78 + 15% = 90万, + rent 8 + ad 15 = ~113万
  const kurojiSetup = syncActiveBusinessMirrors({
    ...kurojiBase,
    cash: 15, // Very low cash on hand
    businesses: [
      {
        ...kurojiBase.businesses[0],
        customers: 800,
        reputation: 4.2,
        retentionRate: 80,
        accountsReceivable: 0,
        adPlanId: 'sns_basic',
        products: [
          {
            id: 'p1',
            name: '既存記事',
            axisAId: 'tech',
            axisBId: 'article',
            axisALabel: 'テック',
            axisBLabel: '記事',
            synergy: 'god',
            quality: 80,
            appeal: 80,
            rating: 4.5,
            newCustomers: 800,
            initialRevenue: 200,
            totalRevenue: 200,
            releaseMonth: 0,
            wasTrend: false,
            wasBuzz: false,
            wasControversy: false,
            reviews: [],
          },
        ],
      },
    ],
  });
  // Ensure Media AR ratio is 0.45 and construct a scenario where netProfit > 0 but endingCash <= 0
  assert.equal(RECEIVABLE_RATIOS.media, 0.45);
  const kurojiResult = processMonthlySettlement(kurojiSetup, () => 0.5);
  assert.ok(
    kurojiResult.pendingSettlement!.netProfit > 0,
    `Expected positive operating profit, got ${kurojiResult.pendingSettlement!.netProfit}`,
  );
  assert.ok(
    kurojiResult.pendingSettlement!.endingCash <= 0,
    `Expected endingCash <= 0 due to 45% AR lag, got ${kurojiResult.pendingSettlement!.endingCash}`,
  );
  assert.equal(kurojiResult.activeModal, 'gameover');
});

test('Improvement 1: Turn-based progression pauses auto-time; planning queues project and weekly/4-week turns complete release & settlement', () => {
  let state = createInitialGameState('saas', 'ハイブリッド社', 'ミナト', null, true);
  assert.equal(state.phase, 'decision');
  assert.equal(state.week, 1);

  const afterWait = advanceSimulation(state, 30, () => 0.5);
  assert.equal(afterWait.week, 1);
  assert.equal(afterWait.month, 1);

  state = startProject(state, {
    slotIndex: 0,
    name: 'タスクCloud',
    axisAId: 'task',
    axisBId: 'smb',
    assignedIds: { maker: 'founder' },
  });
  assert.equal(state.phase, 'decision');
  assert.equal(state.activeProjects.length, 1);

  const afterW1 = advanceWeek(state, () => 0.99);
  assert.equal(afterW1.week, 2);
  assert.equal(afterW1.activeModal, 'weekly_report');
  assert.ok(afterW1.activeProjects[0].progress >= 20 && afterW1.activeProjects[0].progress <= 35);

  const settled = advanceFourWeeks(closeCurrentModal(afterW1), () => 0.99);
  assert.equal(settled.month, 2);
  assert.equal(settled.week, 1);
  assert.equal(settled.phase, 'decision');
  assert.equal(settled.products.length, 1);
  assert.equal(settled.history.length, 1);
});

test('Improvement 2: Dev interventions cap at 1 per week, reset on next week, and apply snack & bugfix trade-offs', () => {
  let state = createInitialGameState('food', 'キッチン社', '佐藤', null, true);
  state = hireCandidate(state, 'm01');
  state = syncActiveBusinessMirrors({
    ...state,
    businesses: state.businesses.map((b) => ({
      ...b,
      members: b.members.map((m) => (m.isFounder ? m : { ...m, fatigue: 50, loyalty: 70 })),
    })),
  });
  state = startProject(state, {
    slotIndex: 0,
    name: '極みラーメン',
    axisAId: 'ramen',
    axisBId: 'lineup',
    assignedIds: { maker: 'm01' },
  });
  assert.equal(state.devInterventionsLeft, WEEKLY_INTERVENTIONS_PER_WEEK);

  // Week 1: snack consumes the 1/week allowance
  const cashBefore = state.cash;
  state = useDevIntervention(state, 'snack');
  assert.equal(state.devInterventionsLeft, 0);
  assert.equal(state.cash, cashBefore - 15);
  const m01AfterSnack = state.members.find((m) => m.id === 'm01')!;
  assert.equal(m01AfterSnack.fatigue, 34);
  assert.equal(m01AfterSnack.loyalty, 73);

  // Second attempt in the same week must be blocked
  const cashAfterFirst = state.cash;
  state = useDevIntervention(state, 'snack');
  assert.equal(state.cash, cashAfterFirst);
  assert.equal(state.devInterventionsLeft, 0);

  // Advance to Week 2 -> allowance resets to 1 and bugfix applies trade-off
  state = closeCurrentModal(advanceWeek(state, () => 0.99));
  assert.equal(state.week, 2);
  assert.equal(state.devInterventionsLeft, 1);

  const progBefore = state.activeProjects[0].progress;
  const riskBefore = state.bugRisk;
  state = useDevIntervention(state, 'bugfix');
  assert.equal(state.devInterventionsLeft, 0);
  assert.ok(state.activeProjects[0].progress < progBefore);
  assert.ok(state.bugRisk < riskBefore);
});

test('Improvement 3: 2 named competitors share 100% market share with primary business and update on settlement', () => {
  const state = createInitialGameState('media', 'メディア社', '高橋', null, true);
  assert.equal(state.competitors.length, 2);
  const sumBefore =
    state.playerMarketShare + state.competitors[0].marketShare + state.competitors[1].marketShare;
  assert.equal(sumBefore, 100);
  assert.ok(state.industryNews.length > 0);

  const settled = processMonthlySettlement(state, () => 0.2);
  const sumAfter =
    settled.playerMarketShare +
    settled.competitors[0].marketShare +
    settled.competitors[1].marketShare;
  assert.equal(sumAfter, 100);
  assert.ok(settled.pendingSettlement?.competitorShares?.length === 2);
  assert.ok((settled.pendingSettlement?.competitorHeadline ?? '').length > 0);
});

test('Improvement 4: Member loyalty trade-off recovery, risky 2-choice dilemmas, and rival transfer boost', () => {
  let state = createInitialGameState('saas', '忠誠テスト社', '鈴木', null, true);
  state = hireCandidate(state, 'm01');
  const hired = state.members.find((m) => m.id === 'm01')!;
  assert.ok(hired.loyalty >= 60 && hired.loyalty <= 90);

  state = syncActiveBusinessMirrors({
    ...state,
    businesses: state.businesses.map((b) => ({
      ...b,
      members: b.members.map((m) => (m.id === 'm01' ? { ...m, loyalty: 40, fatigue: 60 } : m)),
    })),
  });
  const salaryBefore = state.members.find((m) => m.id === 'm01')!.salary;
  state = giveMemberRaise(state, 'm01');
  assert.equal(state.members.find((m) => m.id === 'm01')!.salary, salaryBefore + 6);
  assert.equal(state.members.find((m) => m.id === 'm01')!.loyalty, 62);

  state = giveMemberRest(state, 'm01');
  assert.equal(state.members.find((m) => m.id === 'm01')!.restingMonths, 1);
  assert.equal(state.members.find((m) => m.id === 'm01')!.loyalty, 80);

  const dilemma = CHOICE_EVENTS.find((e) => e.id === 'd01_tech_debt')!;
  const riskyChoice = dilemma.choices[1];
  const withEvent = { ...state, pendingEvent: dilemma, activeModal: 'event' as const };
  const accidentResult = resolveEventChoice(withEvent, riskyChoice, () => 0.05);
  assert.equal(accidentResult.pendingEventOutcome?.wasAccident, true);
  assert.ok(accidentResult.members.find((m) => m.id === 'm01')!.loyalty < 80);

  const rival = state.competitors[0];
  const rivalSpeedBefore = rival.devSpeed;
  const poachEv = buildPoachOrQuitEvent(state.members.find((m) => m.id === 'm01')!, rival);
  const transferChoice = poachEv.choices[1];
  const afterTransfer = resolveEventChoice(
    { ...state, pendingEvent: poachEv, activeModal: 'event' },
    transferChoice,
    () => 0.5,
  );
  assert.equal(afterTransfer.members.some((m) => m.id === 'm01'), false);
  assert.ok(afterTransfer.competitors[0].devSpeed > rivalSpeedBefore);
  assert.ok(afterTransfer.industryNews.includes('佐藤 ケンタ'));
});

test('Fix 2: Year 1 food company has safe cash runway, while late-game scale overhead adds tension', () => {
  let food = createInitialGameState('food', 'キッチン一歩', 'ミナト', null, true);
  const y1Cands = getAvailableCandidates(food);
  assert.ok(y1Cands.length >= 15 && y1Cands.length < CANDIDATE_POOL.length);
  food = hireCandidate(food, y1Cands[0].id);
  food = hireCandidate(food, y1Cands[1].id);
  food = startProject(food, {
    slotIndex: 0,
    name: '行列ラーメン',
    axisAId: 'ramen',
    axisBId: 'lineup',
    assignedIds: { maker: 'founder' },
  });
  food = advanceFourWeeks(food, () => 0.9);
  assert.equal(food.month, 2);
  const runway = calculateRunway(food);
  assert.ok(
    runway.isProfitable || (runway.months !== null && runway.months >= 5),
    `Expected healthy Year 1 Month 2 food runway, got ${JSON.stringify(runway)}`,
  );

  const seedCost = getMonthlyFixedCost({ ...food, stage: 'seed' }).total;
  const expCost = getMonthlyFixedCost({ ...food, stage: 'expansion' }).total;
  assert.ok(expCost >= seedCost + 100);
});

test('Fix 2: Stage progression enforces Year 2/4/6 gates company-wide without ever demoting existing saves', () => {
  const base = createInitialGameState('saas', '年次テスト社', 'ミナト', null, true);
  const richBase = syncActiveBusinessMirrors({
    ...base,
    month: 5,
    businesses: [
      {
        ...base.businesses[0],
        customers: 2000,
        retentionRate: 90,
        marketShare: 40,
      },
    ],
    history: [
      {
        month: 4,
        revenue: 5000,
        recurringRevenue: 5000,
        productRevenue: 0,
        salaries: 100,
        rent: 30,
        adCost: 0,
        cogsAndInventory: 50,
        netProfit: 4820,
        burnRate: 0,
        endingCash: 6000,
        customers: 2000,
        reputation: 4.5,
        retentionRate: 90,
        fame: 300,
      },
    ],
  });
  const richY1 = evaluateStageAndAchievements(richBase);
  assert.equal(richY1.stage, 'seed');

  const y2 = evaluateStageAndAchievements({ ...richY1, month: 13 });
  assert.equal(y2.stage, 'pmf');

  const y4 = evaluateStageAndAchievements({ ...y2, month: 37 });
  assert.equal(y4.stage, 'growth');

  const y6 = evaluateStageAndAchievements({ ...y4, month: 61 });
  assert.equal(y6.stage, 'expansion');

  const legacyPmf = evaluateStageAndAchievements({
    ...base,
    month: 5,
    stage: 'pmf',
  });
  assert.equal(legacyPmf.stage, 'pmf');
});

test('Fix 2: Annual unlocks trigger across Years 2-9 and unlock new gameplay elements', () => {
  const base = createInitialGameState('saas', 'アンロック社', 'ミナト', null, true);
  assert.equal(getMaxProjectSlots(base), 1);
  assert.equal(getMaxBusinessCount({ ...base, month: 48 }), 1);
  assert.equal(getMaxBusinessCount({ ...base, month: 49 }), 2); // Year 5 unlocks 2nd business!
  assert.equal(isAdPlanUnlocked({ ...base, month: 36, fame: 10 }, 'web_media'), false);
  assert.equal(isAdPlanUnlocked({ ...base, month: 37, fame: 10 }, 'web_media'), true);
  assert.equal(getAvailableAxisA({ ...base, month: 24, fame: 10 }).length, 8);
  assert.ok(getAvailableAxisA({ ...base, month: 25, fame: 10 }).length > 8);
  assert.ok(getAvailableCandidates({ ...base, month: 13 }).length > getAvailableCandidates({ ...base, month: 12 }).length);

  const afterM12 = processMonthlySettlement({ ...base, month: 12, cash: 800 }, () => 0.9);
  assert.equal(afterM12.month, 13);
  assert.ok(afterM12.pendingAnnualUnlock !== null);
  assert.equal(afterM12.pendingAnnualUnlock?.year, 2);
  assert.ok(afterM12.eventQueue.includes('annual_unlock'));

  const afterM60 = processMonthlySettlement({ ...base, month: 60, cash: 2000, overseasUnlocked: false }, () => 0.9);
  assert.equal(afterM60.overseasUnlocked, true);
  assert.equal(afterM60.pendingAnnualUnlock?.year, 6);
});

test('Fix 2: IPO review occurs ONLY after Month 120 across all businesses; M&A only Year 8+; Fast Mode unlocks on clear', () => {
  const base = createInitialGameState('saas', 'ユニコーン社', 'ミナト', null, true);
  const richHistory = [
    {
      month: 84,
      revenue: 5500,
      recurringRevenue: 5500,
      productRevenue: 0,
      salaries: 400,
      rent: 150,
      adCost: 95,
      cogsAndInventory: 400,
      netProfit: 4455,
      burnRate: 0,
      endingCash: 20000,
      customers: 30000,
      reputation: 4.8,
      retentionRate: 92,
      fame: 600,
    },
  ];
  const richState = syncActiveBusinessMirrors({
    ...base,
    cash: 25000,
    fame: 600,
    stage: 'expansion' as const,
    history: richHistory,
    businesses: [
      {
        ...base.businesses[0],
        customers: 30000,
        reputation: 4.8,
        marketShare: 52,
        lastMonthRevenue: 5500,
      },
    ],
  });

  const m72 = processMonthlySettlement({ ...richState, month: 72 }, () => 0.9);
  assert.equal(m72.eventQueue.includes('exit_offer'), false);
  assert.equal(m72.eventQueue.includes('ipo_review'), false);
  assert.equal(m72.pendingIpoReview, null);

  const m85 = processMonthlySettlement({ ...richState, month: 85 }, () => 0.9);
  assert.equal(m85.eventQueue.includes('exit_offer'), true);
  assert.equal(m85.eventQueue.includes('ipo_review'), false);

  assert.equal(IPO_REVIEW_MONTH, 120);
  const m120 = processMonthlySettlement({ ...richState, month: 120 }, () => 0.9);
  assert.equal(m120.eventQueue.includes('ipo_review'), true);
  assert.ok(m120.pendingIpoReview !== null);
  assert.equal(m120.pendingIpoReview?.ipoApproved, true);
  assert.equal(m120.fastModeUnlocked, true);

  const review = evaluateIpoReview(richState);
  assert.ok(review.totalScore >= 65 && review.totalScore <= 100);
  const expectedTotal = Math.max(
    0,
    Math.min(100, review.valuationScore + review.shareScore + review.reputationScore + (review.equityScoreDelta ?? 0)),
  );
  assert.equal(review.totalScore, expectedTotal);

  const cleared = executeExit(m120, 'ipo');
  assert.equal(cleared.hasCleared, true);
  assert.equal(cleared.exitType, 'ipo');
  assert.equal(cleared.fastModeUnlocked, true);
  assert.equal(cleared.fastModeEnabled, true);
  assert.equal(getDevPhaseDurationSec(cleared), FAST_DEV_PHASE_DURATION_SEC);
  assert.equal(FAST_DEV_PHASE_DURATION_SEC, 22);

  const toggledOff = toggleFastMode(cleared);
  assert.equal(toggledOff.fastModeEnabled, false);
  assert.equal(getDevPhaseDurationSec(toggledOff), 45);

  const resumed = closeCurrentModal(cleared);
  assert.equal(resumed.activeModal, null);
});

test('Legacy v1/v2/v3 save migration wraps company cleanly as 1st Business with migrationNotice and never demotes stage', () => {
  const v1Save = {
    version: 1,
    companyType: 'saas' as const,
    companyName: 'テストカンパニー',
    founderName: 'ヤマダ',
    month: 4,
    monthElapsedSec: 20,
    speed: 1 as const,
    cash: 310,
    customers: 240,
    reputation: 3.6,
    fame: 45,
    retentionRate: 84,
    stage: 'pmf' as const,
    officeLevel: 2 as const,
    overseasUnlocked: false,
    members: [
      {
        id: 'founder',
        name: 'ヤマダ',
        role: 'maker' as const,
        skill: 45,
        speed: 45,
        level: 2,
        exp: 10,
        fatigue: 15,
        salary: 0,
        hiringFee: 0,
        personality: 'spark' as const,
        bio: '創業者',
        appearance: { skin: '#f5cfa0', hair: '#1e1b18', hairStyle: 1, shirt: '#2563eb', accent: '#f59e0b' },
        restingMonths: 0,
        isFounder: true,
      },
      {
        id: 'm01',
        name: '佐藤 ケンタ',
        role: 'maker' as const,
        skill: 34,
        speed: 38,
        level: 1,
        exp: 0,
        fatigue: 20,
        salary: 28,
        hiringFee: 45,
        personality: 'steady' as const,
        bio: '若手',
        appearance: { skin: '#f5cfa0', hair: '#2c221e', hairStyle: 0, shirt: '#3b82f6', accent: '#1d4ed8' },
        restingMonths: 0,
      },
    ],
    recruitedIds: ['m01'],
    activeProjects: [],
    products: [],
    discoveredCombos: {},
    history: [
      {
        month: 1,
        revenue: 100,
        recurringRevenue: 40,
        productRevenue: 60,
        salaries: 28,
        rent: 35,
        adCost: 0,
        cogsAndInventory: 10,
        netProfit: 27,
        endingCash: 350,
        customers: 120,
        reputation: 3.3,
        retentionRate: 80,
        fame: 20,
      },
      {
        month: 2,
        revenue: 140,
        recurringRevenue: 80,
        productRevenue: 60,
        salaries: 28,
        rent: 35,
        adCost: 0,
        cogsAndInventory: 12,
        netProfit: 65,
        endingCash: 415,
        customers: 240,
        reputation: 3.6,
        retentionRate: 84,
        fame: 45,
      },
    ],
    adPlanId: 'none',
    currentTrendAxisA: 'task',
    nextTrendAxisA: 'reserve',
    trendMonthsLeft: 1,
    environment: {
      id: 'steady_market',
      title: '穏やかな市場環境',
      description: '安定',
      revenueMult: 1,
      costMult: 1,
      customerMult: 1,
      monthsRemaining: 2,
    },
    fundingRound: 0,
    valuationPenalty: 1,
    activeMilestone: null,
    pitchAvailableMonth: 6,
    achievements: ['first_release'],
    seenEvents: [],
    unlockedFameTiers: [30],
    hasCleared: false,
    exitType: null,
    playthroughCount: 1,
    tutorialStep: 3,
    activeModal: null,
    pendingEvent: null,
    pendingEventOutcome: null,
    pendingRelease: null,
    pendingSettlement: null,
    pendingQuarterly: null,
    pendingAward: null,
    eventQueue: [],
    lastSavedAt: Date.now() - 10_000,
    totalRevenueAccum: 240,
    consecutiveProfitMonths: 2,
    recentLog: ['旧セーブのログ'],
  };

  const migrated = migrateGameState(v1Save as unknown as Partial<ReturnType<typeof createInitialGameState>>);
  assert.equal(migrated.businesses.length, 1);
  assert.equal(migrated.businesses[0].type, 'saas');
  assert.equal(migrated.businesses[0].customers, 240);
  assert.equal(migrated.businesses[0].reputation, 3.6);
  assert.equal(migrated.companyName, 'テストカンパニー');
  assert.equal(migrated.month, 4);
  assert.equal(migrated.stage, 'pmf'); // Never demoted!
  assert.equal(migrated.phase, 'decision');
  assert.equal(migrated.competitors.length, 2);
  assert.ok(migrated.migrationNotice && migrated.migrationNotice.includes('第1事業'));

  const dismissed = dismissMigrationNotice(migrated);
  assert.equal(dismissed.migrationNotice, null);

  assert.equal(
    migrated.playerMarketShare + migrated.competitors[0].marketShare + migrated.competitors[1].marketShare,
    100,
  );
  assert.equal(migrated.members[0].loyalty, 100);
  assert.equal(migrated.members[1].loyalty, 84);
  assert.equal(calculateMoMGrowthRate(migrated), 40);

  // Legacy v2/v3 Food save
  const v3FoodSave = {
    version: 3,
    companyType: 'food' as const,
    companyName: 'もぐもぐフード',
    founderName: 'ハルカ',
    month: 2,
    phase: 'decision' as const,
    cash: 420,
    customers: 180,
    reputation: 3.4,
    fame: 24,
    retentionRate: 76,
    stage: 'seed' as const,
    officeLevel: 1 as const,
    members: v1Save.members,
    recruitedIds: ['m01'],
  };
  const migratedFood = migrateGameState(v3FoodSave as unknown as Partial<ReturnType<typeof createInitialGameState>>);
  assert.equal(migratedFood.businesses.length, 1);
  assert.equal(migratedFood.businesses[0].type, 'food');
  assert.equal(migratedFood.companyType, 'food');
  assert.equal(migratedFood.companyName, 'もぐもぐフード');
  assert.equal(migratedFood.customers, 180);
  assert.equal(migratedFood.month, 2);
  assert.equal(migratedFood.cash, 420);
  assert.ok(migratedFood.migrationNotice !== null);

  // Export/import round-trip preserves v4 multi-business structure
  const exported = exportSaveString(dismissed);
  const imported = importSaveString(exported);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.state.companyName, 'テストカンパニー');
    assert.equal(imported.state.businesses.length, 1);
    assert.equal(imported.state.competitors.length, 2);
  }
});

test('synergy, repetition decay, runway, bankruptcy, pitch, and offline compensation stay intact', () => {
  assert.equal(evaluateSynergy('saas', 'task', 'smb'), 'god');
  let state = createInitialGameState('ec', 'ものづくり社', '田中', null, true);
  assert.equal(getRepetitionDecay(state, 'cosme', 'subbox'), 1.0);
  const runway = calculateRunway(state);
  assert.equal(runway.isProfitable, false);
  assert.ok(calculateValuation(state) >= 500);

  state = executePitch(state, 'small');
  assert.equal(state.fundingRound, 1);

  state = startProject(state, {
    slotIndex: 0,
    name: 'コスメ便',
    axisAId: 'cosme',
    axisBId: 'subbox',
    assignedIds: { maker: 'founder' },
  });
  const pastMs = Date.now() - 10_000;
  const compensated = applyOfflineTimeCompensation({ ...state, lastSavedAt: pastMs }, Date.now(), () => 0.99);
  // Turn-based mode never auto-advances time while offline
  assert.equal(compensated.month, state.month);
  assert.equal(compensated.week, state.week);
  assert.equal(compensated.activeProjects[0].progress, 0);

  const relRes = completeProjectRelease(state, state.activeProjects[0], () => 0.9);
  assert.equal(relRes.released.reviews.length, 3);

  const broke = processMonthlySettlement({ ...state, cash: 2 }, () => 0.5);
  assert.equal(broke.activeModal, 'gameover');
});

test('Directors: Maturity gate blocks immature businesses and unlocks once operated >= 12m + PMF scale', () => {
  let state = createInitialGameState('saas', '部長成熟テスト社', 'ミナト', null, true);
  state = hireCandidate(state, 'm01');
  const biz = state.businesses[0];

  // Month 1, 0 customers, 0 revenue -> blocked with 3 unmet reasons
  const earlyMaturity = getBusinessMaturity(state, biz.id)!;
  assert.equal(earlyMaturity.eligible, false);
  assert.equal(earlyMaturity.unmetReasons.length, 3);
  const blockedAppoint = appointDirector(state, biz.id, 'm01');
  assert.equal(blockedAppoint.businesses[0].director, null);

  // Advance to Month 13 (operated 12 months >= 12), meet PMF customers & revenue
  const cfg = COMPANY_TYPES.saas;
  const matureState = syncActiveBusinessMirrors({
    ...state,
    month: 1 + DIRECTOR_MATURITY_MIN_MONTHS,
    businesses: [
      {
        ...biz,
        customers: cfg.pmfCustomerTarget + 20,
        lastMonthRevenue: Math.round(cfg.growthRevenueTarget * 0.5),
      },
    ],
  });
  const maturityOk = getBusinessMaturity(matureState, matureState.businesses[0].id)!;
  assert.equal(maturityOk.eligible, true);
  assert.equal(maturityOk.unmetReasons.length, 0);

  // Candidates exclude founder and include m01 with judgment/specialty/style/risk
  const candidates = getDirectorCandidates(matureState, matureState.businesses[0].id);
  assert.equal(candidates.some((c) => c.member.isFounder), false);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].member.id, 'm01');
  assert.ok(candidates[0].stats.judgment >= 20 && candidates[0].stats.judgment <= 99);
  assert.ok(candidates[0].stats.specialty >= 20 && candidates[0].stats.specialty <= 99);

  // Appoint director -> succeeds & can dismiss cleanly
  const appointed = appointDirector(matureState, matureState.businesses[0].id, 'm01');
  assert.equal(appointed.businesses[0].director?.memberId, 'm01');
  const dismissed = dismissDirector(appointed, appointed.businesses[0].id);
  assert.equal(dismissed.businesses[0].director, null);
});

test('Directors: Autonomous management executes on dev start, strictly obeys monthlyBudgetCap, pauses cleanly, and logs Monthly Report', () => {
  let state = createInitialGameState('saas', '自動経営社', 'ミナト', null, true);
  state = hireCandidate(state, 'm01');
  state = hireCandidate(state, 'm02');
  const cfg = COMPANY_TYPES.saas;
  state = syncActiveBusinessMirrors({
    ...state,
    month: 20,
    cash: 1500,
    businesses: [
      {
        ...state.businesses[0],
        customers: cfg.pmfCustomerTarget + 50,
        lastMonthRevenue: Math.round(cfg.growthRevenueTarget * 0.6),
      },
    ],
  });
  state = appointDirector(state, state.businesses[0].id, 'm01');
  // Tight cap of 30万 with Aggressive policy -> must NEVER exceed 30万 and must record shortage note
  state = updateDirectorSettings(state, state.businesses[0].id, {
    policy: 'aggressive',
    budgetCap: 30,
  });

  // Even with 0 manually queued projects, canStartDevelopmentPhase is true!
  assert.equal(state.activeProjects.length, 0);
  assert.equal(canStartDevelopmentPhase(state), true);

  const cashBefore = state.cash;
  const started = beginDevelopmentPhase(state, () => 0.35);
  assert.equal(started.phase, 'decision');
  assert.ok(started.businesses[0].activeProjects.length >= 1, 'Director should auto-queue a project');
  const report = started.businesses[0].lastDirectorReport!;
  assert.ok(report, 'Director report should be populated');
  assert.ok(
    report.budgetSpent <= 30,
    `Director budget spent (${report.budgetSpent}万) MUST NOT exceed monthlyBudgetCap (30万)`,
  );
  assert.ok(cashBefore - started.cash <= 30, 'Cash deducted by director must stay within budget cap');
  assert.ok(report.plannedProjectName !== null);
  assert.ok(report.budgetShortageNote !== null, 'Tight 30万 cap on aggressive policy should log budgetShortageNote');

  // Complete month via weekly turns and confirm directorReports appears in MonthlySettlement record
  let settled = started;
  let guard = 0;
  while (settled.month === 20 && guard < 6) {
    settled = advanceWeek(settled, () => 0.9);
    guard += 1;
  }
  assert.equal(settled.pendingSettlement?.directorReports?.length, 1);
  assert.equal(settled.pendingSettlement?.directorReports?.[0].directorName, '佐藤 ケンタ');
  assert.ok(settled.pendingSettlement!.directorReports![0].budgetSpent <= 30);

  // Pause delegation -> reverts to manual control cleanly
  const paused = updateDirectorSettings(settled, settled.businesses[0].id, { paused: true });
  assert.equal(paused.businesses[0].delegationPaused, true);
  assert.equal(canStartDevelopmentPhase({ ...paused, activeModal: null }), false);
});

test('Approval Queue: Minor vs Major event routing, resolving approvals, 2nd business sale, and v4 -> v5 migration', () => {
  // Cost threshold: > 20% of cash OR > 500万
  assert.equal(isMajorApprovalCost(100, 1000), false); // 10% and <= 500
  assert.equal(isMajorApprovalCost(250, 1000), true); // 25% > 20%
  assert.equal(isMajorApprovalCost(600, 10000), true); // > 500万

  // Launch 2nd business at Year 5 and test sale (1st protected, 2nd sellable for cash)
  let state = createInitialGameState('saas', '売却テスト社', 'ミナト', null, true);
  state = { ...state, month: 49, cash: 2000 };

  // Minor vs Major event classification for delegated businesses
  const minorEvent = {
    id: 'minor_test',
    title: '小さなサーバー遅延',
    description: '軽微な調整が必要',
    category: 'common' as const,
    choices: [
      {
        id: 'a',
        label: '最適化',
        hint: '資金-20万',
        effects: { cash: -20, reputation: 0.1 },
        outcomeText: '改善',
      },
    ],
  };
  const majorEvent = {
    id: 'major_test',
    title: '全社セキュリティ危機',
    description: '大問題',
    category: 'common' as const,
    choices: [
      {
        id: 'a',
        label: '緊急対応',
        hint: '資金-700万',
        effects: { cash: -700, reputation: -0.6 },
        outcomeText: '収束',
      },
    ],
  };
  assert.equal(isMinorEventForDirector(minorEvent, state.businesses[0], state), true);
  assert.equal(isMinorEventForDirector(majorEvent, state.businesses[0], state), false);

  state = launchNewBusiness(state, 'food');
  assert.equal(state.businesses.length, 2);
  const primaryId = state.businesses[0].id;
  const secondId = state.businesses[1].id;

  // Primary business cannot be sold
  const blockedSell = sellBusinessUnit(state, primaryId);
  assert.equal(blockedSell.businesses.length, 2);

  // 2nd business sells cleanly and adds sale price to company cash
  const expectedPrice = calculateBusinessSalePrice(state.businesses[1], state);
  assert.ok(expectedPrice >= 200);
  const cashBeforeSell = state.cash;
  const sold = sellBusinessUnit(state, secondId);
  assert.equal(sold.businesses.length, 1);
  assert.equal(sold.cash, cashBeforeSell + expectedPrice);
  assert.equal(sold.activeBusinessId, primaryId);

  // Resolving an Approval Queue item mutates state and removes item
  const withApproval = {
    ...sold,
    approvalQueue: [
      {
        id: 'test_ap_1',
        kind: 'large_investment' as const,
        createdMonth: 49,
        title: 'テスト大型投資',
        description: 'テスト用の大型投資案件です',
        reasonBadge: '大型投資',
        urgency: 'high' as const,
        costEstimate: 600,
        options: [
          {
            id: 'approve',
            label: '承認する',
            hint: '現金-600万 / 知名度+50',
            cashDelta: -600,
            fameDelta: 50,
            outcomeText: '承認しました',
          },
          {
            id: 'reject',
            label: '見送る',
            hint: 'コスト0',
            outcomeText: '見送りました',
          },
        ],
      },
    ],
  };
  const fameBefore = withApproval.fame;
  const cashBeforeAp = withApproval.cash;
  const resolved = resolveApprovalItem(withApproval, 'test_ap_1', 'approve');
  assert.equal(resolved.approvalQueue.length, 0);
  assert.equal(resolved.cash, cashBeforeAp - 600);
  assert.equal(resolved.fame, fameBefore + 50);
  assert.ok(resolved.lastApprovalOutcome !== null);

  // v4 save migrates cleanly to v5 with default director/budget/approval fields
  const v4Save = {
    ...createInitialGameState('ec', 'v4互換テスト社', 'アオイ', null, true),
    version: 4,
    approvalQueue: undefined,
    businesses: createInitialGameState('ec', 'v4互換テスト社', 'アオイ', null, true).businesses.map((b) => ({
      ...b,
      director: undefined,
      directorPolicy: undefined,
      monthlyBudgetCap: undefined,
      delegationPaused: undefined,
    })),
  };
  const migratedV5 = migrateGameState(v4Save as unknown as Partial<ReturnType<typeof createInitialGameState>>);
  assert.equal(migratedV5.version, SAVE_VERSION);
  assert.equal(migratedV5.businesses[0].director, null);
  assert.equal(migratedV5.businesses[0].directorPolicy, 'balanced');
  assert.equal(migratedV5.businesses[0].monthlyBudgetCap, 150);
  assert.equal(migratedV5.businesses[0].delegationPaused, false);
  assert.deepEqual(migratedV5.approvalQueue, []);
  assert.equal(migratedV5.founderEquityPct, 100);
  assert.deepEqual(migratedV5.bankLoans, []);
  assert.equal(migratedV5.economyCycle.phase, 'normal');
});

test('Bank Loans: underwriting scales with performance & economy, routes via approval queue, zero equity dilution, and separates interest (PL expense) from principal (cash-only)', () => {
  const early = createInitialGameState('saas', '融資テスト社', 'アキラ', null, true);
  const earlyUw = getCompanyBankUnderwriting(early);
  const smallOffer = earlyUw.offers.find((o) => o.tier === 'small')!;
  const largeOffer = earlyUw.offers.find((o) => o.tier === 'large')!;
  assert.equal(smallOffer.eligible, true, 'Early company should qualify for small policy loan');
  assert.equal(largeOffer.eligible, false, 'Early company with zero profit should not qualify for large loan');

  // Recession tightens credit limit & raises interest rate compared to boom
  const strongBase = syncActiveBusinessMirrors({
    ...early,
    month: 36,
    cash: 2500,
    businesses: [
      {
        ...early.businesses[0],
        customers: 800,
        lastMonthRevenue: 1200,
        lastMonthProfit: 450,
      },
    ],
  });
  const boomUw = getCompanyBankUnderwriting({
    ...strongBase,
    economyCycle: { ...strongBase.economyCycle, phase: 'boom' },
  });
  const recUw = getCompanyBankUnderwriting({
    ...strongBase,
    economyCycle: { ...strongBase.economyCycle, phase: 'recession' },
  });
  assert.ok(boomUw.availableCredit > recUw.availableCredit, 'Boom credit limit should exceed recession');
  assert.ok(recUw.offers[0].annualRate > boomUw.offers[0].annualRate, 'Recession rate should exceed boom rate');

  // Apply -> goes to Approval Queue, cash not yet disbursed
  const cashBefore = early.cash;
  const requested = requestBankLoanApproval(early, smallOffer.id);
  assert.equal(requested.cash, cashBefore);
  assert.equal(requested.bankLoans.length, 0);
  const loanItem = requested.approvalQueue.find((q) => q.kind === 'bank_loan');
  assert.ok(loanItem, 'Bank loan application must appear in approvalQueue');

  // Approve in Approval Queue -> disburses cash, adds BankLoan, keeps founderEquityPct at 100%
  const approved = resolveApprovalItem(requested, loanItem!.id, `approve_loan_${smallOffer.tier}`);
  assert.equal(approved.cash, cashBefore + smallOffer.amount);
  assert.equal(approved.bankLoans.length, 1);
  assert.equal(approved.founderEquityPct, 100, 'Bank loan must NOT dilute founder equity');
  assert.equal(getTotalDebt(approved), smallOffer.amount);

  // Settlement: interest is deducted from PL netProfit, while principal repayment reduces ONLY cash
  const settled = processMonthlySettlement(approved, () => 0.9);
  const rec = settled.pendingSettlement!;
  assert.ok((rec.loanInterest ?? 0) > 0, 'Loan interest should be recorded as PL expense');
  assert.ok((rec.loanPrincipalRepayment ?? 0) > 0, 'Principal repayment should be recorded');
  const sumBizProfit = (rec.businessPLs ?? []).reduce((s, b) => s + b.businessProfit, 0);
  assert.equal(rec.netProfit, sumBizProfit - (rec.loanInterest ?? 0), 'netProfit = sumBizProfit - loanInterest');
  const expectedCashChange =
    rec.netProfit + (rec.receivableCollected ?? 0) - (rec.newReceivable ?? 0) - (rec.loanPrincipalRepayment ?? 0);
  assert.equal(rec.cashChange, expectedCashChange, 'Principal repayment reduces cash but NOT PL profit');
  assert.equal(rec.endingDebt, smallOffer.amount - (rec.loanPrincipalRepayment ?? 0));
});

test('Founder Equity: VC pitch dilutes equity accurately, bank loan does not, and low equity (<34%) penalizes IPO & triggers board_led_ipo branch', () => {
  let state = createInitialGameState('saas', '資本政策テスト社', 'ユイ', null, true);
  state = { ...state, month: 6, pitchAvailableMonth: 6 };
  const opts = getPitchOptions(state);
  const large = opts.find((o) => o.id === 'large')!;
  assert.ok(large.dilutionPct > 0);
  assert.ok(large.equityAfterPct < 100);

  const afterPitch = executePitch(state, 'large');
  assert.ok(Math.abs(afterPitch.founderEquityPct - large.equityAfterPct) <= 0.11);

  // Compare IPO Review with >=51% vs <34%
  const richBase = syncActiveBusinessMirrors({
    ...afterPitch,
    month: 120,
    cash: 12000,
    fame: 650,
    stage: 'expansion',
    businesses: [
      {
        ...afterPitch.businesses[0],
        customers: 8000,
        reputation: 4.8,
        marketShare: 72,
        lastMonthRevenue: 5500,
      },
    ],
  });
  const highEqReview = evaluateIpoReview({ ...richBase, founderEquityPct: 60 });
  const lowEqReview = evaluateIpoReview({ ...richBase, founderEquityPct: 28 });
  assert.equal(highEqReview.equityScoreDelta, 5);
  assert.equal(highEqReview.controlStatus, 'majority');
  assert.equal(lowEqReview.equityScoreDelta, -12);
  assert.equal(lowEqReview.controlStatus, 'minority');
  assert.ok(highEqReview.totalScore > lowEqReview.totalScore);

  // Execute IPO with <34% -> board_led_ipo vs >=34% -> owner_ipo
  const boardLed = executeExit({ ...richBase, founderEquityPct: 28 }, 'ipo');
  assert.equal(boardLed.ipoControlOutcome, 'board_led_ipo');
  const ownerIpo = executeExit({ ...richBase, founderEquityPct: 60 }, 'ipo');
  assert.equal(ownerIpo.ipoControlOutcome, 'owner_ipo');
});

test('Economy Cycle: transitions across boom/normal/recession with <=4m forecast and impacts recurring revenue & valuation', () => {
  const base = syncActiveBusinessMirrors({
    ...createInitialGameState('saas', '景気テスト社', 'ハルト', null, true),
    businesses: [
      {
        ...createInitialGameState('saas', '景気テスト社', 'ハルト', null, true).businesses[0],
        customers: 500,
        lastMonthRevenue: 500,
      },
    ],
  });
  const boomVal = calculateValuation({
    ...base,
    economyCycle: { ...base.economyCycle, phase: 'boom' },
  });
  const recVal = calculateValuation({
    ...base,
    economyCycle: { ...base.economyCycle, phase: 'recession' },
  });
  assert.ok(boomVal > recVal, 'Boom valuation must exceed recession valuation');

  // Forecast appears when monthsRemaining <= 4
  const nearShift = {
    phase: 'normal' as const,
    monthsRemaining: 3,
    nextPhase: 'recession' as const,
  };
  const forecastText = getEconomyForecastText(nearShift);
  assert.ok(forecastText && forecastText.includes('不況'));

  // Transition fires when monthsRemaining reaches 0
  const aboutToShift = {
    phase: 'normal' as const,
    monthsRemaining: 1,
    nextPhase: 'boom' as const,
  };
  const adv = advanceEconomyCycle(aboutToShift, () => 0.5);
  assert.equal(adv.changed, true);
  assert.equal(adv.nextCycle.phase, 'boom');
  assert.ok(adv.nextCycle.monthsRemaining >= 16);
});

test('Product Freshness & Renewal: stays 100% during 4-month grace period, decays to floor, auto-renews on same combo, and directors flag freshnessAlert', () => {
  let state = createInitialGameState('saas', '鮮度テスト社', 'レン', null, true);
  const founderId = state.members[0].id;
  state = startProject(state, {
    slotIndex: 0,
    name: '初号機SaaS',
    axisAId: 'chat',
    axisBId: 'smb',
    assignedIds: { maker: founderId },
    launchDevImmediately: false,
  });
  state = completeProjectRelease(state, state.activeProjects[0], () => 0.5).nextState;
  assert.equal(getBusinessFreshness(state.businesses[0]), 100);
  assert.equal(getComboCurrentFreshness(state.businesses[0], 'chat', 'smb'), 100);

  // Within grace period (<= 4 months after release): freshness remains 100
  state = processMonthlySettlement({ ...state, month: 2 }, () => 0.9);
  assert.equal(getBusinessFreshness(state.businesses[0]), 100);

  // After grace period (month 10 -> 9 months since release): freshness decays gently
  state = processMonthlySettlement({ ...state, month: 10 }, () => 0.9);
  const decayed = getComboCurrentFreshness(state.businesses[0], 'chat', 'smb')!;
  assert.ok(decayed < 100 && decayed >= FRESHNESS_FLOOR, `Freshness should decay below 100 (got ${decayed})`);

  // Force freshness to 50% -> repetition decay waived, startProject marks isRenewal: true, release restores to 100%
  const staleBiz = {
    ...state.businesses[0],
    products: state.businesses[0].products.map((p) => ({ ...p, freshness: 50 })),
  };
  let staleState = syncActiveBusinessMirrors({
    ...state,
    businesses: [staleBiz],
    activeModal: null,
    pendingRelease: null,
  });
  assert.equal(getRepetitionDecay(staleState, 'chat', 'smb'), 1.0, 'Stale renewal waives repetition penalty');

  staleState = startProject(staleState, {
    slotIndex: 0,
    name: '初号機SaaS v2',
    axisAId: 'chat',
    axisBId: 'smb',
    assignedIds: { maker: founderId },
    launchDevImmediately: false,
  });
  assert.equal(staleState.activeProjects[0].isRenewal, true);
  staleState = completeProjectRelease(staleState, staleState.activeProjects[0], () => 0.5).nextState;
  assert.equal(staleState.pendingRelease?.isRenewal, true);
  assert.equal(getComboCurrentFreshness(staleState.businesses[0], 'chat', 'smb'), 100);

  // Director detects low freshness (< 65%) and logs freshnessAlert + auto-plans renewal
  const matureBase = createInitialGameState('saas', '部長鮮度テスト社', 'ソラ', null, true);
  const cand = getAvailableCandidates(matureBase)[0];
  let withMember = hireCandidate({ ...matureBase, cash: 5000 }, cand.id);
  const empId = withMember.members.find((m) => !m.isFounder)!.id;
  withMember = syncActiveBusinessMirrors({
    ...withMember,
    month: 20,
    businesses: [
      {
        ...withMember.businesses[0],
        customers: 500,
        lastMonthRevenue: 800,
        products: [
          {
            id: 'old_prod',
            name: '旧型ツール',
            axisAId: 'chat',
            axisBId: 'smb',
            axisALabel: 'チャット',
            axisBLabel: '中小企業',
            synergy: 'good',
            quality: 70,
            appeal: 65,
            initialRevenue: 120,
            totalRevenue: 120,
            newCustomers: 80,
            rating: 4.1,
            releaseMonth: 2,
            wasTrend: false,
            wasBuzz: false,
            wasControversy: false,
            reviews: [],
            freshness: 48,
            lastRefreshedMonth: 2,
          },
        ],
      },
    ],
  });
  const appointed = appointDirector(withMember, withMember.businesses[0].id, empId, 'balanced', 150);
  const started = beginDevelopmentPhase(appointed, () => 0.5);
  assert.ok(started.businesses[0].activeProjects.length > 0, 'Director should auto-plan renewal');
  assert.equal(started.businesses[0].activeProjects[0].isRenewal, true);
  assert.ok(started.businesses[0].lastDirectorReport?.freshnessAlert, 'Director report should include freshnessAlert');
});

test('Recruiting Realism: standard hires get 2m@70% onboarding, veteran hires get 1m@85%, and onboarding counts down monthly to 100%', () => {
  // Year 2 unlocks veteran candidates alongside standard ones
  const baseInit = createInitialGameState('saas', '採用育成テスト社', 'ナオ', null, true);
  const state = syncActiveBusinessMirrors({
    ...baseInit,
    month: 15,
    cash: 5000,
    businesses: [{ ...baseInit.businesses[0], officeLevel: 2 as const }],
  });
  const pool = getAvailableCandidates(state);
  const standardCand = pool.find((c) => c.salary < 46 && c.skill < 55);
  const veteranCand = pool.find((c) => c.salary >= 46 || c.skill >= 55);
  assert.ok(standardCand, 'Standard candidate should exist');
  assert.ok(veteranCand, 'Veteran candidate should exist in Year 2');

  let afterHire = hireCandidate(state, standardCand!.id);
  const stdMember = afterHire.members.find((m) => m.name === standardCand!.name)!;
  assert.equal(stdMember.hiringTier, 'standard');
  assert.equal(stdMember.onboardingMonthsLeft, 2);
  assert.equal(getMemberEffectiveMultiplier(stdMember), 0.7);

  afterHire = hireCandidate(afterHire, veteranCand!.id);
  const vetMember = afterHire.members.find((m) => m.name === veteranCand!.name)!;
  assert.equal(vetMember.hiringTier, 'veteran');
  assert.equal(vetMember.onboardingMonthsLeft, 1);
  assert.equal(getMemberEffectiveMultiplier(vetMember), 0.85);

  // After 1 monthly settlement: veteran reaches 0 (100%), standard reaches 1 (still 70%)
  const afterM1 = processMonthlySettlement(afterHire, () => 0.9);
  const stdM1 = afterM1.members.find((m) => m.name === standardCand!.name)!;
  const vetM1 = afterM1.members.find((m) => m.name === veteranCand!.name)!;
  assert.equal(vetM1.onboardingMonthsLeft, 0);
  assert.equal(getMemberEffectiveMultiplier(vetM1), 1.0);
  assert.equal(stdM1.onboardingMonthsLeft, 1);
  assert.equal(getMemberEffectiveMultiplier(stdM1), 0.7);

  // After 2nd monthly settlement: standard reaches 0 (100%)
  const afterM2 = processMonthlySettlement(afterM1, () => 0.9);
  const stdM2 = afterM2.members.find((m) => m.name === standardCand!.name)!;
  assert.equal(stdM2.onboardingMonthsLeft, 0);
  assert.equal(getMemberEffectiveMultiplier(stdM2), 1.0);
});

// ============================================================
// Phase 4D Tests: Synergies (2 only), Company-Wide Crises, GuideBar & v7 Migration
// ============================================================

test('Phase 4D Synergy 1: Media Cross-Referral boosts other businesses in settlement, and Media controversy spills over gently without killing reputation', () => {
  let state = createInitialGameState('saas', 'シナジー検証社', 'ミナト', null, true);
  state = { ...state, month: 50, cash: 5000 };
  state = launchNewBusiness(state, 'media');
  const saasBiz = state.businesses.find((b) => b.type === 'saas')!;
  const mediaBiz = state.businesses.find((b) => b.type === 'media')!;

  const multiState = syncActiveBusinessMirrors({
    ...state,
    businesses: state.businesses.map((b) =>
      b.id === mediaBiz.id
        ? { ...b, customers: 600, reputation: 4.2 }
        : { ...b, customers: 200, reputation: 3.8 },
    ),
  });

  const preview = getMediaReferralPreview(multiState);
  assert.equal(preview.active, true);
  assert.ok(preview.totalMonthlyReferrals > 0);
  assert.ok((preview.perBusinessReferrals[saasBiz.id] ?? 0) > 0);

  const settled = processMonthlySettlement(multiState, () => 0.9);
  const rec = settled.pendingSettlement!;
  assert.ok((rec.totalMediaReferralCustomers ?? 0) > 0, 'MonthlyRecord should record totalMediaReferralCustomers');
  const saasPL = (rec.businessPLs ?? []).find((p) => p.businessId === saasBiz.id)!;
  assert.ok((saasPL.mediaReferralCustomers ?? 0) > 0, 'SaaS business PL should record media referral synergy');

  // Media controversy (rng = 0.95 -> triggers controversy on media when quality < 65) spills gently to SaaS
  let mediaControvState = selectBusiness(multiState, mediaBiz.id);
  const starterId = mediaControvState.members[0].id;
  mediaControvState = startProject(mediaControvState, {
    slotIndex: 0,
    name: '過激企画',
    axisAId: mediaControvState.businesses.find((b) => b.type === 'media')!.currentTrendAxisA,
    axisBId: getAvailableAxisA(mediaControvState, 'media')[0] ? 'youtube' : 'youtube',
    assignedIds: { maker: starterId },
    launchDevImmediately: false,
  });
  const lowQualProj = {
    ...mediaControvState.activeProjects[0],
    qualityScore: 30,
  };
  const saasRepBefore = mediaControvState.businesses.find((b) => b.type === 'saas')!.reputation;
  const released = completeProjectRelease(
    { ...mediaControvState, bugRisk: 0 },
    lowQualProj,
    () => 0.95,
    mediaBiz.id,
  );
  assert.equal(released.released.wasControversy, true);
  const saasRepAfter = released.nextState.businesses.find((b) => b.type === 'saas')!.reputation;
  assert.ok(saasRepAfter < saasRepBefore, 'Media controversy should gently spill over to SaaS reputation');
  assert.ok(saasRepAfter >= 2.0, 'Spillover must be gentle and capped >= 2.0');
  assert.ok(released.nextState.pendingScandalNote, 'Scandal spillover note should be set for monthly settlement');
});

test('Phase 4D Synergy 2: Company-Wide Brand boosts customer acquisition multiplier and discounts recruiting hiringFee', () => {
  const base = createInitialGameState('saas', 'ブランド検証社', 'サクラ', null, true);
  const highBrandState = syncActiveBusinessMirrors({
    ...base,
    cash: 2000,
    fame: 400,
    businesses: [{ ...base.businesses[0], reputation: 4.8 }],
  });
  const metrics = getCompanyBrandMetrics(highBrandState);
  assert.ok(metrics.customerMult > 1.1, `High brand customerMult should exceed 1.1 (got ${metrics.customerMult})`);
  assert.ok(metrics.recruitDiscountPct >= 10, `High brand recruit discount should be >= 10% (got ${metrics.recruitDiscountPct})`);

  const cand = getAvailableCandidates(highBrandState)[0];
  const feeInfo = getEffectiveHiringFee(cand.hiringFee, highBrandState);
  assert.ok(feeInfo.finalFee < cand.hiringFee, 'Effective hiring fee should be discounted by Company Brand');

  const cashBefore = highBrandState.cash;
  const afterHire = hireCandidate(highBrandState, cand.id);
  assert.equal(afterHire.cash, cashBefore - feeInfo.finalFee, 'hireCandidate must charge discounted brand fee');
});

test('Phase 4D Company-Wide Crises: blocked in early small 1-biz stage, fires into Approval Queue at scale, applies customerLossPct across all businesses, and enforces 9m cooldown', () => {
  // Early single small business -> NEVER eligible
  const early = createInitialGameState('saas', '危機ゲート社', 'リク', null, true);
  assert.equal(isEligibleForCompanyCrisis(early), false);
  assert.equal(maybeCreateCompanyCrisisApproval(early, () => 0.01), null);

  // Multi-business -> eligible
  let scaled = launchNewBusiness({ ...early, month: 50, cash: 4000 }, 'food');
  scaled = syncActiveBusinessMirrors({
    ...scaled,
    businesses: scaled.businesses.map((b) => ({ ...b, customers: 500, reputation: 4.0 })),
  });
  assert.equal(isEligibleForCompanyCrisis(scaled), true);

  const crisis = maybeCreateCompanyCrisisApproval(scaled, () => 0.02);
  assert.ok(crisis, 'Company crisis should roll when eligible and rng < 0.11');
  assert.equal(crisis!.kind, 'company_crisis');
  assert.equal(crisis!.urgency, 'high');

  // Resolve option with customerLossPct (if present) or any negative option across all businesses
  const withCrisis: typeof scaled = {
    ...scaled,
    lastCompanyCrisisMonth: scaled.month,
    approvalQueue: [crisis!],
  };
  // Cooldown check: 5 months later -> still ineligible; 9 months later -> eligible again (once resolved)
  assert.equal(
    isEligibleForCompanyCrisis({ ...withCrisis, approvalQueue: [], month: scaled.month + 5 }),
    false,
    'Crisis cooldown must block re-triggering within 9 months',
  );
  assert.equal(
    isEligibleForCompanyCrisis({
      ...withCrisis,
      approvalQueue: [],
      month: scaled.month + COMPANY_CRISIS_COOLDOWN_MONTHS,
    }),
    true,
    'Crisis should become eligible again after cooldown',
  );

  const lossOption = crisis!.options.find((o) => (o.customerLossPct ?? 0) > 0) ?? crisis!.options[crisis!.options.length - 1];
  const resolved = resolveApprovalItem(withCrisis, crisis!.id, lossOption.id);
  assert.equal(resolved.approvalQueue.length, 0);
  if (lossOption.customerLossPct) {
    assert.ok(
      resolved.businesses.every((b) => b.customers < 500),
      'customerLossPct should apply across ALL businesses',
    );
  }
});

test('Phase 4D GuideBar Priority: Crisis/Approval > Cash/Heavy Debt > Loyalty > Low Freshness > New Business', () => {
  const base = createInitialGameState('saas', 'ガイド優先社', 'カイ', null, true);

  // 1. Low freshness triggers plan renewal guide when no higher-priority alerts exist
  const staleState = syncActiveBusinessMirrors({
    ...base,
    cash: 2000,
    businesses: [
      {
        ...base.businesses[0],
        products: [
          {
            id: 'p_stale',
            name: '古いツール',
            axisAId: 'chat',
            axisBId: 'smb',
            axisALabel: 'チャット',
            axisBLabel: '中小企業',
            synergy: 'good',
            quality: 60,
            appeal: 60,
            rating: 4.0,
            newCustomers: 50,
            initialRevenue: 80,
            totalRevenue: 80,
            releaseMonth: 1,
            wasTrend: false,
            wasBuzz: false,
            wasControversy: false,
            reviews: [],
            freshness: 45,
            lastRefreshedMonth: 1,
          },
        ],
      },
    ],
  });
  const freshGuide = getNextGuideAction(staleState);
  assert.equal(freshGuide.targetDock, 'plan');
  assert.ok(freshGuide.text.includes('鮮度'));

  // 2. Heavy debt burden overrides freshness
  const debtState = {
    ...staleState,
    cash: 400,
    bankLoans: [
      {
        id: 'loan_heavy',
        lenderName: 'メガバンク',
        principal: 1800,
        remainingPrincipal: 1800,
        annualRate: 0.06,
        termMonths: 12,
        remainingMonths: 12,
        monthlyPrincipal: 150,
        startedMonth: 1,
      },
    ],
  };
  const debtGuide = getNextGuideAction(debtState);
  assert.equal(debtGuide.targetDock, 'finance');
  assert.equal(debtGuide.urgent, true);

  // 3. Company Crisis in approvalQueue overrides everything
  const crisisState = {
    ...debtState,
    approvalQueue: [
      {
        id: 'crisis_test',
        kind: 'company_crisis' as const,
        title: '【全社危機】テスト危機',
        description: 'テスト',
        urgency: 'high' as const,
        createdMonth: 20,
        reasonBadge: '全社危機',
        options: [],
      },
    ],
  };
  const crisisGuide = getNextGuideAction(crisisState);
  assert.equal(crisisGuide.targetDock, 'approval');
  assert.equal(crisisGuide.urgent, true);
  assert.ok(crisisGuide.text.includes('全社危機'));
});

test('Phase 4D Save Migration: safely upgrades v1-v3 legacy and v4-v6 saves to v7 without stage/month demotion', () => {
  // v6 partial save missing Phase 4D fields
  const v6Raw = {
    ...createInitialGameState('ec', '移行検証社', 'ユウ', null, true),
    version: 6,
    month: 74,
    stage: 'expansion' as const,
    lastCompanyCrisisMonth: undefined,
    pendingScandalNote: undefined,
  };
  const migratedV6 = migrateGameState(v6Raw);
  assert.equal(migratedV6.version, SAVE_VERSION);
  assert.equal(migratedV6.month, 74, 'Month must never be reset or demoted');
  assert.equal(migratedV6.stage, 'expansion', 'Stage must never be demoted');
  assert.equal(migratedV6.lastCompanyCrisisMonth, -99);
  assert.equal(migratedV6.pendingScandalNote, null);
  assert.ok(migratedV6.migrationNotice, 'Upgrading from v6 to v7 should surface a friendly migration notice');
});

test('Verification 2: Media Cross-Referral Synergy boosts other businesses monthly customers vs baseline without Media', () => {
  const fixedRng = () => 0.9;
  const base = createInitialGameState('saas', '送客対照社', 'ハル', null, true);

  // Pair A: SaaS + Media (600 media customers -> active cross-referral synergy)
  let withMedia = launchNewBusiness({ ...base, month: 50, cash: 5000, fame: 40 }, 'media');
  withMedia = syncActiveBusinessMirrors({
    ...withMedia,
    businesses: withMedia.businesses.map((b) =>
      b.type === 'media'
        ? { ...b, customers: 600, reputation: 4.0 }
        : { ...b, customers: 200, reputation: 4.0 },
    ),
  });

  // Pair B: SaaS + EC (same business count, same reputation/fame/SaaS customers, NO Media business)
  let withoutMedia = launchNewBusiness({ ...base, month: 50, cash: 5000, fame: 40 }, 'ec');
  withoutMedia = syncActiveBusinessMirrors({
    ...withoutMedia,
    businesses: withoutMedia.businesses.map((b) =>
      b.type === 'ec'
        ? { ...b, customers: 0, reputation: 4.0 }
        : { ...b, customers: 200, reputation: 4.0 },
    ),
  });

  const settledWithMedia = processMonthlySettlement(withMedia, fixedRng);
  const settledWithoutMedia = processMonthlySettlement(withoutMedia, fixedRng);

  const recWithMedia = settledWithMedia.pendingSettlement!;
  const recWithoutMedia = settledWithoutMedia.pendingSettlement!;
  assert.ok(recWithMedia && recWithoutMedia, 'Both settlements must produce MonthlyRecord');

  const saasPLWith = recWithMedia.businessPLs?.find((p) => p.businessType === 'saas');
  const saasPLWithout = recWithoutMedia.businessPLs?.find((p) => p.businessType === 'saas');
  assert.ok(saasPLWith && saasPLWithout, 'Both records must include SaaS business P&L');

  const referralBoost = saasPLWith!.mediaReferralCustomers ?? 0;
  assert.ok(referralBoost > 0, `Expected positive Media synergy referral boost, got ${referralBoost}`);
  assert.equal(saasPLWithout!.mediaReferralCustomers ?? 0, 0, 'Baseline without Media must have 0 referral boost');
  assert.equal(
    recWithMedia.totalMediaReferralCustomers,
    referralBoost,
    'MonthlyRecord totalMediaReferralCustomers must match sum of per-business referrals',
  );

  const saasBizWith = settledWithMedia.businesses.find((b) => b.type === 'saas')!;
  const saasBizWithout = settledWithoutMedia.businesses.find((b) => b.type === 'saas')!;
  assert.equal(
    saasBizWith.customers,
    saasBizWithout.customers + referralBoost,
    'SaaS ending customers with Media must equal baseline without Media plus exact synergy referral boost',
  );
});

test('Verification 3: Company-Wide Crisis triggered during processMonthlySettlement registers into approvalQueue with selectable options even when queue is full', () => {
  const base = createInitialGameState('saas', '危機転送社', 'ソウ', null, true);
  let scaled = launchNewBusiness({ ...base, month: 50, cash: 4000, fame: 45 }, 'food');
  scaled = syncActiveBusinessMirrors({
    ...scaled,
    lastCompanyCrisisMonth: -99,
    approvalQueue: [],
    businesses: scaled.businesses.map((b) => ({ ...b, customers: 500, reputation: 4.0 })),
  });

  // Case A: Empty queue -> crisis rolls during monthly settlement and enters approvalQueue
  const settled = processMonthlySettlement(scaled, () => 0.01);
  const crisisItem = settled.approvalQueue.find((item) => item.kind === 'company_crisis');
  assert.ok(crisisItem, 'Company-Wide Crisis must be registered in approvalQueue during processMonthlySettlement');
  assert.equal(crisisItem!.urgency, 'high');
  assert.ok(
    crisisItem!.options.length >= 2,
    `Company-Wide Crisis must have at least 2 response options, got ${crisisItem!.options.length}`,
  );
  assert.ok(
    crisisItem!.options.every((opt) => Boolean(opt.id && opt.label && opt.outcomeText)),
    'Every crisis option must define id, label, and outcomeText',
  );

  // Resolving the crisis removes it from approvalQueue
  const resolved = resolveApprovalItem(settled, crisisItem!.id, crisisItem!.options[0].id);
  assert.equal(
    resolved.approvalQueue.some((item) => item.id === crisisItem!.id),
    false,
    'Resolved Company-Wide Crisis must be removed from approvalQueue',
  );

  // Case B: Full queue (6 existing non-crisis items) -> triggered Company-Wide Crisis must NOT be silently dropped
  const fullQueue = Array.from({ length: 6 }, (_, i) => ({
    id: `existing_item_${i}`,
    kind: 'large_investment' as const,
    title: `既存大型投資案件 #${i + 1}`,
    description: '既存の決裁待ち案件',
    urgency: 'normal' as const,
    createdMonth: 49,
    reasonBadge: '大型投資',
    options: [
      {
        id: 'defer',
        label: '保留',
        hint: '見送る',
        outcomeText: '見送りました。',
      },
    ],
  }));
  const fullQueueState = {
    ...scaled,
    approvalQueue: fullQueue,
  };
  const settledFull = processMonthlySettlement(fullQueueState, () => 0.01);
  const crisisInFull = settledFull.approvalQueue.find((item) => item.kind === 'company_crisis');
  assert.ok(
    crisisInFull,
    'Triggered Company-Wide Crisis must still be registered in approvalQueue even when 6 items already exist',
  );
  assert.ok(
    crisisInFull!.options.length >= 2,
    'Crisis registered into a full queue must retain its selectable response options',
  );
});

test('Batch2 Verification 1: Director delegation auto-starts development in next month, records Monthly Report actions, and strictly obeys monthlyBudgetCap', () => {
  // Set up a mature EC business (stress-tests EC stock deposit + hiring + ads + minor incidents competing for budget)
  const base = createInitialGameState('ec', '部長委任検証社', 'タクミ', null, true);
  const cand = getAvailableCandidates(base)[0];
  let state = hireCandidate({ ...base, cash: 5000 }, cand.id);
  const empId = state.members.find((m) => !m.isFounder)!.id;

  state = syncActiveBusinessMirrors({
    ...state,
    month: 18,
    fame: 60,
    businesses: [
      {
        ...state.businesses[0],
        customers: 600,
        lastMonthRevenue: 900,
        reputation: 4.1,
      },
    ],
  });

  // Verify maturity is satisfied and appoint Director in Month 18 with cap=80, aggressive policy
  const maturity = getBusinessMaturity(state, state.businesses[0].id);
  assert.equal(maturity?.eligible, true, 'Mature business must be eligible for Director appointment');

  state = appointDirector(state, state.businesses[0].id, empId, 'aggressive', 80);
  assert.equal(state.businesses[0].director?.memberId, empId);

  // Advance from Month 18 -> Month 19 via settlement + modal close
  const settledM18 = processMonthlySettlement(state, () => 0.9);
  const nextMonthState = closeCurrentModal(settledM18);
  assert.equal(nextMonthState.month, 19, 'Closing settlement must advance to next month (Month 19)');
  assert.equal(nextMonthState.phase, 'decision');
  assert.equal(nextMonthState.businesses[0].activeProjects.length, 0, 'No manual project queued yet');

  // Next month: canStartDevelopmentPhase must be true WITHOUT manual planning
  assert.equal(
    canStartDevelopmentPhase(nextMonthState),
    true,
    'Delegated business must allow starting dev phase automatically in the next month',
  );

  // Next month turn advance -> director auto-plans project & spends within cap
  const cashBeforeAuto = nextMonthState.cash;
  const startedM19 = beginDevelopmentPhase(nextMonthState, () => 0.25);
  assert.equal(startedM19.phase, 'decision', 'Turn-based mode stays in decision phase after director auto-plan');
  assert.equal(startedM19.businesses[0].activeProjects.length, 1, 'Director must auto-queue a project');
  const spentM19 = cashBeforeAuto - startedM19.cash;
  assert.ok(
    spentM19 <= 80,
    `Director immediate cash spend (${spentM19}万) must never exceed monthlyBudgetCap (80万)`,
  );

  // Advance 4 weeks to settle Month 19 -> Monthly Report must show Director actions
  let curM19 = startedM19;
  for (let w = 0; w < 4 && curM19.month === 19; w++) {
    curM19 = advanceWeek(curM19, () => 0.9);
  }
  const settledM19 = curM19.pendingSettlement;
  assert.ok(settledM19, 'Month 19 must produce a MonthlyRecord');
  const reports = settledM19!.directorReports ?? [];
  assert.equal(reports.length, 1, 'Monthly settlement must contain 1 Director Monthly Report');
  assert.equal(reports[0].month, 19);
  assert.ok(reports[0].plannedProjectName, 'Director report must record the auto-planned project name');
  assert.ok(reports[0].summaryLines.length >= 1, 'Director report must include action summary lines');
  assert.ok(
    reports[0].budgetSpent <= reports[0].budgetCap,
    `Reported budgetSpent (${reports[0].budgetSpent}) must be <= budgetCap (${reports[0].budgetCap})`,
  );

  // Strict budget cap stress check across caps [0, 30, 80, 150] under aggressive EC policy
  for (const cap of [0, 30, 80, 150]) {
    const testState = updateDirectorSettings(nextMonthState, nextMonthState.businesses[0].id, {
      policy: 'aggressive',
      budgetCap: cap,
    });
    const cashBefore = testState.cash;
    // rng = 0.1 triggers minor incident attempt as well
    const ran = beginDevelopmentPhase(testState, () => 0.1);
    const actualCashSpent = cashBefore - ran.cash;
    const rep = ran.businesses[0].lastDirectorReport!;
    assert.ok(rep, `Director report must be produced for cap=${cap}`);
    assert.ok(
      actualCashSpent <= cap,
      `Actual cash spend (${actualCashSpent}万) exceeded budgetCap (${cap}万)`,
    );
    assert.ok(
      rep.budgetSpent <= cap,
      `Reported budgetSpent (${rep.budgetSpent}万) exceeded budgetCap (${cap}万)`,
    );
    assert.equal(actualCashSpent, rep.budgetSpent, 'Actual cash spend must match report.budgetSpent');
  }
});

test('Batch2 Verification 2: VC pitch dilutes founderEquityPct by exact raise formula across tiers & rounds while Bank Loan causes 0% dilution', () => {
  let state = createInitialGameState('saas', '資本希薄化検証社', 'ユカ', null, true);
  state = syncActiveBusinessMirrors({
    ...state,
    month: 12,
    pitchAvailableMonth: 12,
    cash: 1500,
    businesses: [
      {
        ...state.businesses[0],
        customers: 400,
        lastMonthRevenue: 600,
        lastMonthProfit: 200,
      },
    ],
  });

  const val = calculateValuation(state);
  const opts = getPitchOptions(state);
  const small = opts.find((o) => o.id === 'small')!;
  const medium = opts.find((o) => o.id === 'medium')!;
  const large = opts.find((o) => o.id === 'large')!;

  // Verify exact dilution formula for each tier
  for (const opt of [small, medium, large]) {
    const expected = calculateEquityDilution(100, opt.amount, val);
    assert.equal(opt.dilutionPct, expected.dilutionPct, `${opt.id} dilutionPct must match formula`);
    assert.equal(opt.equityAfterPct, expected.nextEquityPct, `${opt.id} equityAfterPct must match formula`);
  }
  // Larger raise -> strictly greater dilution -> lower remaining founderEquityPct
  assert.ok(
    large.equityAfterPct < medium.equityAfterPct &&
      medium.equityAfterPct < small.equityAfterPct &&
      small.equityAfterPct < 100,
    'Larger VC raise must reduce founderEquityPct more than smaller raises',
  );

  // Execute Round 1 VC pitch (medium)
  const afterVc1 = executePitch(state, 'medium');
  assert.equal(afterVc1.founderEquityPct, medium.equityAfterPct);
  assert.equal(afterVc1.cash, state.cash + medium.amount);

  // Execute Bank Loan AFTER VC pitch -> cash & debt increase, founderEquityPct stays strictly unchanged
  const uw = getCompanyBankUnderwriting(afterVc1);
  const eligibleLoan = uw.offers.find((o) => o.eligible)!;
  assert.ok(eligibleLoan, 'An eligible bank loan offer must exist');
  const requestedLoan = requestBankLoanApproval(afterVc1, eligibleLoan.id);
  const loanApproval = requestedLoan.approvalQueue.find((item) => item.kind === 'bank_loan')!;
  assert.ok(loanApproval, 'Bank loan must enter approval queue');

  const afterBankLoan = resolveApprovalItem(
    requestedLoan,
    loanApproval.id,
    `approve_loan_${eligibleLoan.tier}`,
  );
  assert.equal(
    afterBankLoan.founderEquityPct,
    afterVc1.founderEquityPct,
    'Bank loan approval must NOT dilute founderEquityPct',
  );
  assert.equal(afterBankLoan.cash, afterVc1.cash + eligibleLoan.amount);
  assert.equal(getTotalDebt(afterBankLoan), eligibleLoan.amount);

  // Also confirm Bank Loan from clean 100% keeps equity at 100%
  const cleanUw = getCompanyBankUnderwriting(state);
  const cleanOffer = cleanUw.offers.find((o) => o.eligible)!;
  const cleanReq = requestBankLoanApproval(state, cleanOffer.id);
  const cleanApproval = cleanReq.approvalQueue.find((i) => i.kind === 'bank_loan')!;
  const cleanApproved = resolveApprovalItem(cleanReq, cleanApproval.id, `approve_loan_${cleanOffer.tier}`);
  assert.equal(cleanApproved.founderEquityPct, 100, 'Bank loan from 100% must remain 100%');

  // Execute Round 2 VC pitch -> compounds dilution on top of Round 1 equity
  const readyRound2 = { ...afterBankLoan, month: 20, pitchAvailableMonth: 20 };
  const val2 = calculateValuation(readyRound2);
  const opt2 = getPitchOptions(readyRound2).find((o) => o.id === 'large')!;
  const expected2 = calculateEquityDilution(readyRound2.founderEquityPct, opt2.amount, val2);
  const afterVc2 = executePitch(readyRound2, 'large');
  assert.equal(afterVc2.founderEquityPct, expected2.nextEquityPct);
  assert.ok(afterVc2.founderEquityPct < afterVc1.founderEquityPct);
});

test('Batch2 Verification 3: Product freshness holds 100% during 4-month grace period, decays at -3/-4 per month down to 35% floor, and recovers to 100% upon renewal', () => {
  assert.equal(FRESHNESS_GRACE_MONTHS, 4, 'Current design keeps 4-month freshness grace period');

  let state = createInitialGameState('saas', '鮮度精度検証社', 'ミナト', null, true);
  const founderId = state.members[0].id;
  state = startProject(state, {
    slotIndex: 0,
    name: 'コアSaaS v1',
    axisAId: 'chat',
    axisBId: 'smb',
    assignedIds: { maker: founderId },
    launchDevImmediately: false,
  });
  state = completeProjectRelease(state, state.activeProjects[0], () => 0.5).nextState;
  state = { ...state, activeModal: null, pendingRelease: null };
  assert.equal(getComboCurrentFreshness(state.businesses[0], 'chat', 'smb'), 100);

  // Months 1..4 (age 0, 1, 2, 3 < FRESHNESS_GRACE_MONTHS=4): must stay strictly 100%
  for (const m of [1, 2, 3, 4]) {
    state = processMonthlySettlement({ ...state, month: m, cash: 5000 }, () => 0.9);
    assert.equal(
      getComboCurrentFreshness(state.businesses[0], 'chat', 'smb'),
      100,
      `Month ${m} (age ${m - 1}) is within 4-month grace period and must stay 100%`,
    );
  }

  // Month 5 (age 4 >= 4): first decay of -3% -> 97%
  state = processMonthlySettlement({ ...state, month: 5, cash: 5000 }, () => 0.9);
  assert.equal(getComboCurrentFreshness(state.businesses[0], 'chat', 'smb'), 97, 'Month 5 (age 4) decays by -3 to 97%');

  // Month 6 (age 5): second decay of -3% -> 94%
  state = processMonthlySettlement({ ...state, month: 6, cash: 5000 }, () => 0.9);
  assert.equal(getComboCurrentFreshness(state.businesses[0], 'chat', 'smb'), 94, 'Month 6 (age 5) decays by -3 to 94%');

  // Months 7..12 (age 6..11 -> 6 more months at -3%/month = -18% -> 76%)
  for (let m = 7; m <= 12; m++) {
    state = processMonthlySettlement({ ...state, month: m, cash: 5000 }, () => 0.9);
  }
  assert.equal(getComboCurrentFreshness(state.businesses[0], 'chat', 'smb'), 76, 'Month 12 (age 11) must reach 76%');

  // Month 13 (age 12 >= 12): accelerated decay tier of -4%/month -> 72%
  state = processMonthlySettlement({ ...state, month: 13, cash: 5000 }, () => 0.9);
  assert.equal(getComboCurrentFreshness(state.businesses[0], 'chat', 'smb'), 72, 'Month 13 (age 12) decays by -4 to 72%');

  // Continue aging well past floor -> must clamp cleanly at FRESHNESS_FLOOR (35%)
  for (let m = 14; m <= 30; m++) {
    state = processMonthlySettlement({ ...state, month: m, cash: 5000 }, () => 0.9);
  }
  assert.equal(
    getComboCurrentFreshness(state.businesses[0], 'chat', 'smb'),
    FRESHNESS_FLOOR,
    'Aged product must clamp at FRESHNESS_FLOOR (35%)',
  );
  assert.equal(getBusinessFreshness(state.businesses[0]), FRESHNESS_FLOOR);

  // Renewal completion restores freshness to 100% and resets grace period
  let renewState = syncActiveBusinessMirrors({
    ...state,
    month: 31,
    phase: 'decision',
    activeModal: null,
    pendingSettlement: null,
    pendingRelease: null,
  });
  renewState = startProject(renewState, {
    slotIndex: 0,
    name: 'コアSaaS v2 リニューアル',
    axisAId: 'chat',
    axisBId: 'smb',
    assignedIds: { maker: founderId },
    launchDevImmediately: false,
  });
  assert.equal(renewState.activeProjects[0].isRenewal, true, 'Same-combo project must auto-flag isRenewal=true');
  renewState = completeProjectRelease(renewState, renewState.activeProjects[0], () => 0.5).nextState;

  assert.equal(getComboCurrentFreshness(renewState.businesses[0], 'chat', 'smb'), 100, 'Renewal release must restore combo freshness to 100%');
  assert.equal(getBusinessFreshness(renewState.businesses[0]), 100, 'Renewal release must restore business freshness to 100%');

  // Verify grace period reset: Month 33 (age 2 since renewal at Month 31) stays 100%
  const afterRenewGrace = processMonthlySettlement({ ...renewState, month: 33, cash: 5000 }, () => 0.9);
  assert.equal(
    getComboCurrentFreshness(afterRenewGrace.businesses[0], 'chat', 'smb'),
    100,
    'Renewed product must stay 100% during its fresh 4-month grace period',
  );
});

test('Batch2 Verification 4: Economy cycle transitions across normal/boom/recession and recession penalizes new customers and bank loan limits & rates', () => {
  // 1. Verify full wave transition: normal -> boom -> normal -> recession -> normal
  let cycle = { phase: 'normal' as const, monthsRemaining: 1, nextPhase: 'boom' as const };
  const step1 = advanceEconomyCycle(cycle, () => 0.5);
  assert.equal(step1.changed, true);
  assert.equal(step1.nextCycle.phase, 'boom');
  assert.equal(step1.nextCycle.nextPhase, 'normal');

  // Count down boom to 1 month left -> enters normal with nextPhase = recession (rng < 0.78)
  const step2 = advanceEconomyCycle({ ...step1.nextCycle, monthsRemaining: 1 }, () => 0.3);
  assert.equal(step2.changed, true);
  assert.equal(step2.nextCycle.phase, 'normal');
  assert.equal(step2.nextCycle.nextPhase, 'recession');

  // Verify forecast window appears at monthsRemaining === 4
  const stepForecast = advanceEconomyCycle({ ...step2.nextCycle, monthsRemaining: 5 }, () => 0.3);
  assert.equal(stepForecast.enteredForecastWindow, true);
  assert.ok(getEconomyForecastText(stepForecast.nextCycle)?.includes('不況'));

  // Enter recession -> nextPhase must return to normal
  const step3 = advanceEconomyCycle({ ...step2.nextCycle, monthsRemaining: 1 }, () => 0.3);
  assert.equal(step3.changed, true);
  assert.equal(step3.nextCycle.phase, 'recession');
  assert.equal(step3.nextCycle.nextPhase, 'normal');

  // Leave recession -> back to normal with nextPhase = boom (rng < 0.8)
  const step4 = advanceEconomyCycle({ ...step3.nextCycle, monthsRemaining: 1 }, () => 0.3);
  assert.equal(step4.changed, true);
  assert.equal(step4.nextCycle.phase, 'normal');
  assert.equal(step4.nextCycle.nextPhase, 'boom');

  // Verify processMonthlySettlement drives economy transition automatically
  const baseForCycle = createInitialGameState('saas', '景気遷移検証社', 'ハヤト', null, true);
  const settledTransition = processMonthlySettlement(
    {
      ...baseForCycle,
      cash: 5000,
      economyCycle: { phase: 'normal', monthsRemaining: 1, nextPhase: 'recession' },
    },
    () => 0.5,
  );
  assert.equal(
    settledTransition.economyCycle.phase,
    'recession',
    'processMonthlySettlement must advance economyCycle into recession when monthsRemaining reaches 0',
  );

  // 2. Compare new customer acquisition under recession vs normal vs boom (identical project & fixed RNG)
  const makeReadyProjectState = (phase: 'boom' | 'normal' | 'recession') => {
    let s = createInitialGameState('saas', '景気顧客比較社', 'アオイ', null, true);
    s = syncActiveBusinessMirrors({
      ...s,
      month: 24,
      cash: 3000,
      fame: 50,
      economyCycle: { phase, monthsRemaining: 12, nextPhase: phase === 'normal' ? 'boom' : 'normal' },
      businesses: [
        {
          ...s.businesses[0],
          customers: 400,
          lastMonthRevenue: 800,
          lastMonthProfit: 300,
          reputation: 4.0,
        },
      ],
    });
    const founderId = s.members[0].id;
    s = startProject(s, {
      slotIndex: 0,
      name: '景気比較プロダクト',
      axisAId: 'chat',
      axisBId: 'smb',
      assignedIds: { maker: founderId },
      launchDevImmediately: false,
    });
    return s;
  };

  const relRecession = completeProjectRelease(
    makeReadyProjectState('recession'),
    makeReadyProjectState('recession').activeProjects[0],
    () => 0.5,
  ).released;
  const relNormal = completeProjectRelease(
    makeReadyProjectState('normal'),
    makeReadyProjectState('normal').activeProjects[0],
    () => 0.5,
  ).released;
  const relBoom = completeProjectRelease(
    makeReadyProjectState('boom'),
    makeReadyProjectState('boom').activeProjects[0],
    () => 0.5,
  ).released;

  assert.ok(
    relRecession.newCustomers < relNormal.newCustomers &&
      relNormal.newCustomers < relBoom.newCustomers,
    `Expected recession (${relRecession.newCustomers}) < normal (${relNormal.newCustomers}) < boom (${relBoom.newCustomers}) new customers`,
  );

  // 3. Compare bank loan underwriting (limit & interest rate) under recession vs normal vs boom
  const uwRecession = getCompanyBankUnderwriting(makeReadyProjectState('recession'));
  const uwNormal = getCompanyBankUnderwriting(makeReadyProjectState('normal'));
  const uwBoom = getCompanyBankUnderwriting(makeReadyProjectState('boom'));

  assert.ok(
    uwRecession.maxTotalCredit < uwNormal.maxTotalCredit &&
      uwNormal.maxTotalCredit < uwBoom.maxTotalCredit,
    `Expected recession credit (${uwRecession.maxTotalCredit}) < normal (${uwNormal.maxTotalCredit}) < boom (${uwBoom.maxTotalCredit})`,
  );
  assert.ok(
    uwRecession.availableCredit < uwNormal.availableCredit,
    'Recession availableCredit must be strictly lower than normal',
  );
  assert.ok(
    uwRecession.baseAnnualRate > uwNormal.baseAnnualRate &&
      uwNormal.baseAnnualRate > uwBoom.baseAnnualRate,
    `Expected recession rate (${uwRecession.baseAnnualRate}) > normal (${uwNormal.baseAnnualRate}) > boom (${uwBoom.baseAnnualRate})`,
  );
  for (let i = 0; i < uwRecession.offers.length; i++) {
    assert.ok(
      uwRecession.offers[i].annualRate > uwNormal.offers[i].annualRate,
      `Offer ${uwRecession.offers[i].id} recession rate must exceed normal rate`,
    );
  }

  // Economy note copy must accurately reflect loanLimitMult (0.7 -> -30%)
  const expectedRecPct = Math.round((1 - ECONOMY_CYCLE_META.recession.loanLimitMult) * 100);
  assert.ok(
    uwRecession.economyNote.includes(`-${expectedRecPct}%`),
    `Recession economyNote ("${uwRecession.economyNote}") must match actual loanLimitMult (-${expectedRecPct}%)`,
  );
});

test('Batch3 Verification 1: Business unlocks at Years 5/7/9 block pre-unlock launches, charge exact initial investment, and trigger unlock notifications', () => {
  const base = createInitialGameState('saas', '事業開放検証社', 'カイ', null, true);

  const stages: {
    preUnlockMonth: number;
    unlockYear: number;
    targetType: 'food' | 'media' | 'ec';
    expectedCountAfter: number;
    expectedCost: number;
    expectedTitlePart: string;
  }[] = [
    {
      preUnlockMonth: 48, // Year 4 Dec -> next month 49 (Year 5 Jan)
      unlockYear: 5,
      targetType: 'food',
      expectedCountAfter: 2,
      expectedCost: 600,
      expectedTitlePart: '第2事業',
    },
    {
      preUnlockMonth: 72, // Year 6 Dec -> next month 73 (Year 7 Jan)
      unlockYear: 7,
      targetType: 'media',
      expectedCountAfter: 3,
      expectedCost: 1200,
      expectedTitlePart: '第3事業',
    },
    {
      preUnlockMonth: 96, // Year 8 Dec -> next month 97 (Year 9 Jan)
      unlockYear: 9,
      targetType: 'ec',
      expectedCountAfter: 4,
      expectedCost: 2200,
      expectedTitlePart: '第4事業',
    },
  ];

  let state = { ...base, cash: 10000 };

  for (const st of stages) {
    // 1. Before unlock year (Dec of Year 4 / 6 / 8): cannot launch even with 10,000万 cash
    const preState = {
      ...state,
      month: st.preUnlockMonth,
      phase: 'decision' as const,
      cash: 10000,
      activeModal: null,
      eventQueue: [],
    };
    assert.equal(
      getMaxBusinessCount(preState),
      st.expectedCountAfter - 1,
      `Month ${st.preUnlockMonth} must cap businesses at ${st.expectedCountAfter - 1}`,
    );
    assert.equal(
      canLaunchNewBusiness(preState),
      false,
      `Month ${st.preUnlockMonth} must NOT allow launching business #${st.expectedCountAfter}`,
    );
    const blocked = launchNewBusiness(preState, st.targetType);
    assert.equal(blocked.businesses.length, preState.businesses.length, 'Pre-unlock launchNewBusiness must be a no-op');
    assert.equal(blocked.cash, preState.cash, 'Pre-unlock launchNewBusiness must not deduct cash');

    // 2. Monthly settlement across year boundary -> queues annual_unlock notice for Year 5 / 7 / 9
    const settled = processMonthlySettlement(preState, () => 0.9);
    assert.equal(settled.month, st.preUnlockMonth + 1);
    assert.ok(
      settled.eventQueue.includes('annual_unlock') || settled.activeModal === 'annual_unlock',
      `Settling Month ${st.preUnlockMonth} must queue annual_unlock notification for Year ${st.unlockYear}`,
    );
    assert.equal(settled.pendingAnnualUnlock?.year, st.unlockYear);
    assert.ok(
      settled.pendingAnnualUnlock?.title.includes(st.expectedTitlePart),
      `Year ${st.unlockYear} unlock notice must mention ${st.expectedTitlePart} (got "${settled.pendingAnnualUnlock?.title}")`,
    );

    // Clear queued modals to enter decision phase of Year 5 / 7 / 9
    let unlockedState = settled;
    while (unlockedState.activeModal !== null) {
      unlockedState = closeCurrentModal(unlockedState);
    }
    assert.equal(getMaxBusinessCount(unlockedState), st.expectedCountAfter);
    assert.equal(getNextBusinessLaunchCost(unlockedState), st.expectedCost);

    // 3. Insufficient cash blocks launch
    const poorState = { ...unlockedState, cash: st.expectedCost - 1 };
    assert.equal(canLaunchNewBusiness(poorState), false, 'Insufficient cash must block launch');
    assert.equal(launchNewBusiness(poorState, st.targetType).businesses.length, unlockedState.businesses.length);

    // 4. Sufficient cash triggers guide notification & launches business deducting exact cost
    const readyState = { ...unlockedState, cash: st.expectedCost + 500 };
    assert.equal(canLaunchNewBusiness(readyState), true);
    const guide = getNextGuideAction({ ...readyState, approvalQueue: [] });
    assert.equal(guide.targetDock, 'portfolio', 'GuideBar must direct player to portfolio when new business can launch');
    assert.ok(guide.text.includes('新規事業'), `Guide text should announce new business unlock (got "${guide.text}")`);

    const launched = launchNewBusiness(readyState, st.targetType);
    assert.equal(launched.businesses.length, st.expectedCountAfter);
    assert.equal(launched.cash, readyState.cash - st.expectedCost);
    assert.equal(launched.businesses[launched.businesses.length - 1].type, st.targetType);
    state = launched;
  }
});

test('Batch3 Verification 2: IPO review triggers only at Month 120, evaluates total valuation + company brand + founder equity (<34% penalty), and allows endless continuation after failure', () => {
  const base = createInitialGameState('saas', '上場審査検証社', 'リオ', null, true);

  // Build a multi-business company at Month 119 -> IPO review must NOT fire early
  let multi = launchNewBusiness({ ...base, month: 97, cash: 10000 }, 'food');
  multi = launchNewBusiness({ ...multi, cash: 10000 }, 'media');
  multi = syncActiveBusinessMirrors({
    ...multi,
    month: 119,
    cash: 6000,
    fame: 450,
    stage: 'expansion',
    founderEquityPct: 60,
    businesses: multi.businesses.map((b, i) => ({
      ...b,
      customers: i === 0 ? 3500 : 1800,
      reputation: 4.5,
      marketShare: i === 0 ? 50 : 28,
      lastMonthRevenue: i === 0 ? 2800 : 1200,
    })),
  });

  const settledM119 = processMonthlySettlement(multi, () => 0.9);
  assert.equal(settledM119.pendingIpoReview, null, 'IPO review must NOT trigger at Month 119');
  assert.equal(settledM119.eventQueue.includes('ipo_review'), false);

  // 1. Verify all 3 scoring pillars independently affect evaluateIpoReview:
  // (a) Sum of all businesses' valuations
  const singleBizOnly = syncActiveBusinessMirrors({
    ...multi,
    businesses: [multi.businesses[0]],
  });
  const revSingle = evaluateIpoReview(singleBizOnly);
  const revMulti = evaluateIpoReview(multi);
  assert.ok(
    revMulti.valuation > revSingle.valuation,
    `Multi-business total valuation (${revMulti.valuation}) must exceed single-business valuation (${revSingle.valuation})`,
  );

  // (b) Company-wide brand reputation
  const lowBrandState = syncActiveBusinessMirrors({
    ...multi,
    businesses: multi.businesses.map((b) => ({ ...b, reputation: 2.3 })),
  });
  const revHighBrand = evaluateIpoReview(multi);
  const revLowBrand = evaluateIpoReview(lowBrandState);
  assert.ok(
    revHighBrand.reputationScore > revLowBrand.reputationScore &&
      revHighBrand.totalScore > revLowBrand.totalScore,
    'Higher company-wide brand reputation must increase reputationScore and totalScore',
  );

  // (c) Founder equity < 34% penalty (-12) flips a borderline passing company into failure
  const borderlineBase = syncActiveBusinessMirrors({
    ...base,
    month: IPO_REVIEW_MONTH,
    cash: 2000,
    fame: 200,
    stage: 'expansion',
    businesses: [
      {
        ...base.businesses[0],
        customers: 1800,
        reputation: 4.0,
        marketShare: 26,
        lastMonthRevenue: 1800,
      },
    ],
  });
  const borderlineHighEq = evaluateIpoReview({ ...borderlineBase, founderEquityPct: 55 });
  const borderlineMidEq = evaluateIpoReview({ ...borderlineBase, founderEquityPct: 40 });
  const borderlineLowEq = evaluateIpoReview({ ...borderlineBase, founderEquityPct: 28 });

  assert.equal(borderlineHighEq.equityScoreDelta, 5);
  assert.equal(borderlineMidEq.equityScoreDelta, 0);
  assert.equal(borderlineLowEq.equityScoreDelta, -12, 'Founder equity < 34% must incur -12 point penalty');
  assert.equal(borderlineLowEq.controlStatus, 'minority');
  assert.equal(
    borderlineMidEq.totalScore - borderlineLowEq.totalScore,
    12,
    'Penalty below 34% must reduce totalScore by exact 12 points',
  );

  // 2. Trigger Month 120 IPO review for a FAILING company -> verify endless continuation into Year 11 (Month 121 -> 122)
  const failingM120 = syncActiveBusinessMirrors({
    ...base,
    month: IPO_REVIEW_MONTH,
    cash: 3000,
    fame: 60,
    founderEquityPct: 25,
    businesses: [
      {
        ...base.businesses[0],
        customers: 200,
        reputation: 3.1,
        marketShare: 12,
        lastMonthRevenue: 200,
      },
    ],
  });

  let afterM120 = processMonthlySettlement(failingM120, () => 0.9);
  assert.equal(afterM120.month, IPO_REVIEW_MONTH + 1, 'Month must advance to 121 (Year 11 Jan)');
  assert.ok(afterM120.pendingIpoReview, 'Month 120 must populate pendingIpoReview');
  assert.equal(afterM120.pendingIpoReview!.ipoApproved, false, 'Weak company with 25% equity must fail IPO review');
  assert.ok(afterM120.eventQueue.includes('ipo_review'), 'Month 120 must queue ipo_review modal');

  // Step through queued modals until ipo_review is active
  while (afterM120.activeModal && afterM120.activeModal !== 'ipo_review') {
    afterM120 = closeCurrentModal(afterM120);
  }
  assert.equal(afterM120.activeModal, 'ipo_review', 'ipo_review modal must become active');

  // Choose Continue Endless Play (closeCurrentModal on ipo_review)
  const continued = closeCurrentModal(afterM120);
  assert.equal(continued.activeModal, null, 'Closing failed IPO review must return cleanly to decision phase');
  assert.equal(continued.pendingIpoReview, null);
  assert.equal(continued.phase, 'decision');
  assert.equal(continued.fastModeUnlocked, true, 'Fast mode unlocks even when continuing after IPO failure');

  // Confirm Year 11 gameplay works normally (plan -> develop -> settle Month 121 -> 122)
  const founderId = continued.businesses[0].members[0].id;
  const plannedY11 = startProject(continued, {
    slotIndex: 0,
    name: '11年目リベンジ作',
    axisAId: 'chat',
    axisBId: 'smb',
    assignedIds: { maker: founderId },
  });
  assert.equal(plannedY11.phase, 'decision', 'Planning returns to decision phase in turn-based mode');
  assert.equal(plannedY11.businesses[0].activeProjects.length, 1, 'Player must be able to queue projects after IPO failure');
  const afterOneWeekY11 = advanceWeek(plannedY11, () => 0.9);
  assert.ok(afterOneWeekY11.businesses[0].activeProjects[0].progress > 0, 'Project must progress weekly after IPO failure');
  const settledM121 = processMonthlySettlement(afterOneWeekY11, () => 0.9);
  assert.equal(settledM121.month, 122, 'Monthly cycle must continue seamlessly into Month 122');
});

test('Batch3 Verification 3: 18-month 4-business accounting stays strictly consistent with business PL sums & cash continuity, and profitable bankruptcy (黒字倒産) triggers gameover', () => {
  // 1. Set up all 4 businesses (SaaS, Food, Media, EC) + an active Bank Loan
  let state = createInitialGameState('saas', '長期会計監査社', 'ケント', null, true);
  state = launchNewBusiness({ ...state, month: 97, cash: 15000, fame: 120 }, 'food');
  state = launchNewBusiness({ ...state, cash: 15000 }, 'media');
  state = launchNewBusiness({ ...state, cash: 15000 }, 'ec');
  state = syncActiveBusinessMirrors({
    ...state,
    month: 97,
    cash: 6000,
    fame: 120,
    businesses: state.businesses.map((b) => ({
      ...b,
      customers: b.type === 'media' ? 500 : 250,
      reputation: 4.1,
      lastMonthRevenue: 400,
      lastMonthProfit: 150,
      accountsReceivable: 80,
    })),
  });

  // Add a real bank loan via underwriting + approval queue
  const uw = getCompanyBankUnderwriting(state);
  const loanOffer = uw.offers.find((o) => o.eligible)!;
  assert.ok(loanOffer, 'Eligible bank loan must exist for 4-business company');
  const req = requestBankLoanApproval(state, loanOffer.id);
  const loanItem = req.approvalQueue.find((q) => q.kind === 'bank_loan')!;
  state = resolveApprovalItem(req, loanItem.id, `approve_loan_${loanOffer.tier}`);
  assert.equal(state.businesses.length, 4);
  assert.equal(state.bankLoans.length, 1);

  // Run 18 consecutive months including periodic releases across businesses + annual award boundary
  for (let step = 0; step < 18; step++) {
    // Ensure we are in clean decision state with cash buffer so we test 18 full months without premature bankruptcy
    while (state.activeModal !== null) {
      state = closeCurrentModal(state);
    }

    const cashAtMonthStart = state.cash;
    let upfrontPlanDeposit = 0;

    // Every 3rd month, release a product on rotating business to test productRevenue + immediateCash + AR split
    if (step % 3 === 0) {
      const targetBiz = state.businesses[step % 4];
      state = selectBusiness(state, targetBiz.id);
      const cfg = COMPANY_TYPES[targetBiz.type];
      const memberId = targetBiz.members[0].id;
      const cashBeforeStart = state.cash;
      state = startProject(state, {
        slotIndex: 0,
        name: `監査プロダクト#${step}`,
        axisAId: cfg.axisA[0].id,
        axisBId: cfg.axisB[0].id,
        assignedIds: { maker: memberId },
        launchDevImmediately: false,
      });
      upfrontPlanDeposit = cashBeforeStart - state.cash;
      const proj = state.businesses.find((b) => b.id === targetBiz.id)!.activeProjects[0];
      state = completeProjectRelease(state, proj, () => 0.5).nextState;
      while (state.activeModal !== null) {
        state = closeCurrentModal(state);
      }
    }

    const settled = processMonthlySettlement(state, () => 0.85);
    const rec = settled.pendingSettlement!;
    assert.ok(rec, `Month step ${step} must produce MonthlyRecord`);
    const pls = rec.businessPLs ?? [];
    assert.equal(pls.length, 4, `Month step ${step} must report all 4 business P&Ls`);

    // Assert NO NaN or Infinity anywhere in company or business P&L
    for (const val of [
      rec.revenue,
      rec.recurringRevenue,
      rec.productRevenue,
      rec.cogsAndInventory,
      rec.salaries,
      rec.rent,
      rec.adCost,
      rec.netProfit,
      rec.cashChange ?? 0,
      rec.endingCash,
      settled.cash,
    ]) {
      assert.ok(Number.isFinite(val), `Non-finite accounting value detected at step ${step}: ${val}`);
    }

    // Exact sum identities: Sum(businessPLs) === Company-wide MonthlyRecord
    const sum = (fn: (b: (typeof pls)[number]) => number) => pls.reduce((acc, b) => acc + fn(b), 0);
    assert.equal(rec.revenue, sum((b) => b.revenue), `Step ${step}: company revenue must equal sum of business revenues`);
    assert.equal(rec.recurringRevenue, sum((b) => b.recurringRevenue), `Step ${step}: recurringRevenue mismatch`);
    assert.equal(rec.productRevenue, sum((b) => b.productRevenue), `Step ${step}: productRevenue mismatch`);
    assert.equal(rec.revenue, rec.recurringRevenue + rec.productRevenue, `Step ${step}: revenue = recurring + product`);
    assert.equal(rec.cogsAndInventory, sum((b) => b.cogs), `Step ${step}: cogs mismatch`);
    assert.equal(rec.baseSalaries, sum((b) => b.baseSalaries), `Step ${step}: baseSalaries mismatch`);
    assert.equal(rec.socialInsurance, sum((b) => b.socialInsurance), `Step ${step}: socialInsurance mismatch`);
    assert.equal(rec.salaries, sum((b) => b.laborCost), `Step ${step}: laborCost mismatch`);
    assert.equal(rec.adCost, sum((b) => b.adCost), `Step ${step}: adCost mismatch`);
    assert.equal(rec.rent, sum((b) => b.rent), `Step ${step}: rent mismatch`);
    assert.equal(rec.receivableCollected, sum((b) => b.receivableCollected), `Step ${step}: receivableCollected mismatch`);
    assert.equal(rec.newReceivable, sum((b) => b.newReceivable), `Step ${step}: newReceivable mismatch`);

    const loanInterest = rec.loanInterest ?? 0;
    const loanPrincipal = rec.loanPrincipalRepayment ?? 0;
    assert.equal(
      rec.netProfit,
      sum((b) => b.businessProfit) - loanInterest,
      `Step ${step}: company netProfit must equal sum(businessProfit) - loanInterest`,
    );
    assert.equal(
      rec.cashChange,
      sum((b) => b.cashChange) - loanInterest - loanPrincipal,
      `Step ${step}: company cashChange must equal sum(bizCashChange) - loanInterest - loanPrincipal`,
    );
    assert.equal(
      rec.cashChange,
      rec.netProfit + (rec.receivableCollected ?? 0) - (rec.newReceivable ?? 0) - loanPrincipal,
      `Step ${step}: cashChange = netProfit + AR_collected - new_AR - loanPrincipal`,
    );

    // Balance-sheet & customer consistency between businesses[] and company totals
    const sumEndingAR = settled.businesses.reduce((s, b) => s + b.accountsReceivable, 0);
    const sumCustomers = settled.businesses.reduce((s, b) => s + b.customers, 0);
    assert.equal(rec.endingReceivable, sumEndingAR, `Step ${step}: endingReceivable must equal sum of business AR`);
    assert.equal(rec.customers, sumCustomers, `Step ${step}: company customers must equal sum of business customers`);

    // Exact cash continuity across month start -> EC upfront deposit -> release immediate cash -> settlement -> annual award prize
    const awardPrize =
      settled.pendingAward && state.month % 12 === 0 ? settled.pendingAward.prizeCash : 0;
    assert.equal(
      rec.endingCash,
      Math.round(cashAtMonthStart - upfrontPlanDeposit + (rec.cashChange ?? 0)),
      `Step ${step}: rec.endingCash must equal cashAtMonthStart - upfrontPlanDeposit + rec.cashChange`,
    );
    assert.equal(
      settled.cash,
      rec.endingCash + awardPrize,
      `Step ${step}: settled.cash must equal rec.endingCash + awardPrize`,
    );

    state = settled;
  }

  // 2. Profitable Bankruptcy (黒字倒産): PL netProfit > 0, yet cash drains <= 0 due to high AR deferral (SaaS 45% AR)
  const kurojiBase = createInitialGameState('saas', '黒字倒産検証社', 'タク', null, true);
  const kurojiSetup = syncActiveBusinessMirrors({
    ...kurojiBase,
    month: 10,
    cash: 10,
    businesses: [
      {
        ...kurojiBase.businesses[0],
        customers: 1200,
        reputation: 4.2,
        retentionRate: 85,
        accountsReceivable: 0,
        adPlanId: 'none',
        products: [
          {
            id: 'prod_kuroji_1',
            name: '主力クラウド',
            axisAId: 'b2b',
            axisBId: 'analytics',
            axisALabel: '法人向け',
            axisBLabel: '分析機能',
            synergy: 'god',
            quality: 82,
            appeal: 80,
            rating: 4.5,
            newCustomers: 1200,
            initialRevenue: 240,
            totalRevenue: 240,
            releaseMonth: 5,
            wasTrend: false,
            wasBuzz: false,
            wasControversy: false,
            reviews: [],
            freshness: 100,
          },
        ],
        members: [
          ...kurojiBase.businesses[0].members,
          {
            id: 'emp_kuroji_1',
            name: '高給エンジニア',
            role: 'maker',
            skill: 60,
            speed: 60,
            level: 1,
            exp: 0,
            fatigue: 10,
            loyalty: 80,
            monthsWithoutRest: 0,
            monthsWithoutRaise: 0,
            salary: 172,
            hiringFee: 50,
            personality: 'steady',
            bio: '',
            appearance: kurojiBase.businesses[0].members[0].appearance,
            restingMonths: 0,
          },
        ],
      },
    ],
  });

  const kurojiResult = processMonthlySettlement(kurojiSetup, () => 0.9);
  const kurojiRec = kurojiResult.pendingSettlement!;
  assert.ok(kurojiRec.netProfit > 0, `Expected positive PL netProfit for 黒字倒産 (got ${kurojiRec.netProfit})`);
  assert.ok(kurojiRec.endingCash <= 0, `Expected endingCash <= 0 for 黒字倒産 (got ${kurojiRec.endingCash})`);
  assert.equal(kurojiResult.activeModal, 'gameover', 'Cash <= 0 must trigger gameover even when profitable');
  assert.ok(
    kurojiResult.recentLog[0].includes('黒字倒産'),
    `Log must explicitly report 黒字倒産 (got "${kurojiResult.recentLog[0]}")`,
  );
});

test('Phase 6A Turn-Based 1: No auto-progression; 1-week ticks progress ~25%/wk, release at ~4 weeks, and open Weekly Report + Month-End Settlement', () => {
  let state = createInitialGameState('saas', 'ターン制開発社', 'ミナト', null, true);
  assert.equal(state.week, 1);
  assert.equal(state.month, 1);
  assert.equal(state.devInterventionsLeft, 1);

  // Realtime advanceSimulation is a no-op
  const afterIdle = advanceSimulation(state, 120, () => 0.5);
  assert.equal(afterIdle.week, 1);
  assert.equal(afterIdle.month, 1);

  // Confirming a project queues it and returns to decision phase without advancing a week
  state = startProject(state, {
    slotIndex: 0,
    name: '週次タスクPro',
    axisAId: 'task',
    axisBId: 'smb',
    assignedIds: { maker: 'founder' },
  });
  assert.equal(state.phase, 'decision');
  assert.equal(state.week, 1);
  assert.equal(state.activeProjects.length, 1);

  const est = calculateWeeklyProjectProgress(state.businesses[0], state.activeProjects[0]);
  assert.ok(est.weeklyProgress >= 20 && est.weeklyProgress <= 32, `Baseline weekly progress should be ~25%, got ${est.weeklyProgress}`);

  // Step Weeks 1 -> 2 -> 3 -> 4 (Month-End + Release)
  const w1 = advanceWeek(state, () => 0.99);
  assert.equal(w1.week, 2);
  assert.equal(w1.month, 1);
  assert.equal(w1.activeModal, 'weekly_report');
  assert.equal(w1.pendingWeeklyReport?.isMonthEnd, false);
  assert.equal(w1.pendingWeeklyReport?.projectProgress[0].nextProgress, est.weeklyProgress);

  const w2 = advanceWeek(closeCurrentModal(w1), () => 0.99);
  assert.equal(w2.week, 3);
  assert.equal(w2.activeModal, 'weekly_report');

  const w3 = advanceWeek(closeCurrentModal(w2), () => 0.99);
  assert.equal(w3.week, 4);
  assert.equal(w3.activeModal, 'weekly_report');

  const w4 = advanceWeek(closeCurrentModal(w3), () => 0.99);
  assert.equal(w4.month, 2, 'Week 4 must advance into Month 2');
  assert.equal(w4.week, 1, 'Month 2 must start on Week 1');
  assert.equal(w4.products.length, 1, 'Project must complete and release at 100% on Week 4');
  assert.equal(w4.activeModal, 'weekly_report');
  assert.equal(w4.pendingWeeklyReport?.isMonthEnd, true);
  assert.ok(w4.pendingWeeklyReport?.releasedNames.includes('週次タスクPro'));
  assert.ok(w4.eventQueue.includes('release'), 'Release modal must follow Weekly Report');
  assert.ok(w4.eventQueue.includes('settlement'), 'Monthly Settlement modal must follow Week 4 Weekly Report');

  // Closing weekly_report -> release -> settlement transitions cleanly
  const afterWeekly = closeCurrentModal(w4);
  assert.equal(afterWeekly.activeModal, 'release');
  const afterRelease = closeCurrentModal(afterWeekly);
  assert.equal(afterRelease.activeModal, 'settlement');
  const afterSettlement = closeCurrentModal(afterRelease);
  assert.equal(afterSettlement.activeModal, null);
  assert.equal(afterSettlement.phase, 'decision');
});

test('Phase 6A Turn-Based 2: Weekly recurring revenue, ad cost, and AR reconcile with Month-End P&L with zero double-counting', () => {
  let state = createInitialGameState('saas', '週次会計監査社', 'サクラ', null, true);
  state = hireCandidate(state, 'm01');
  state = setActiveBusinessAdPlan(state, 'sns_basic'); // 15万/month
  state = syncActiveBusinessMirrors({
    ...state,
    month: 3,
    week: 1,
    cash: 1500,
    businesses: [
      {
        ...state.businesses[0],
        customers: 400,
        reputation: 4.1,
        retentionRate: 86,
        accountsReceivable: 60,
        products: [
          {
            id: 'p_weekly_acc',
            name: '定番SaaS',
            axisAId: 'task',
            axisBId: 'smb',
            axisALabel: 'タスク',
            axisBLabel: '中小企業',
            synergy: 'god',
            quality: 75,
            appeal: 75,
            rating: 4.3,
            newCustomers: 400,
            initialRevenue: 120,
            totalRevenue: 120,
            releaseMonth: 1,
            wasTrend: false,
            wasBuzz: false,
            wasControversy: false,
            reviews: [],
            freshness: 100,
          },
        ],
      },
    ],
  });

  const cashStart = state.cash;
  let cur = state;
  let sumWeeklyRev = 0;
  let sumWeeklyAd = 0;
  for (let w = 1; w <= 4; w++) {
    cur = advanceWeek(cur, () => 0.99);
    const rep = cur.pendingWeeklyReport!;
    assert.ok(rep.totalRevenue > 0, `Week ${w} should book recurring revenue`);
    assert.ok(rep.totalAdCost > 0, `Week ${w} should deduct weekly ad cost`);
    sumWeeklyRev += rep.totalRevenue;
    sumWeeklyAd += rep.totalAdCost;
    if (w < 4) cur = closeCurrentModal(cur);
  }

  const pl = cur.pendingSettlement!;
  assert.ok(pl, 'Week 4 must finalize Monthly Settlement');
  assert.equal(sumWeeklyAd, 18, '4 weekly ad deductions must equal exact monthly ad plan cost (18万)');
  assert.equal(pl.adCost, sumWeeklyAd, 'Monthly P&L adCost must match sum of weekly ad deductions');
  assert.equal(pl.recurringRevenue, sumWeeklyRev, 'Monthly P&L recurringRevenue must match sum of weekly recurring revenues');

  // Exact cash continuity across the entire 4-week month (proves zero double-counting of adCost or recurring cash!)
  const actualMonthCashDelta = cur.cash - cashStart;
  assert.equal(
    actualMonthCashDelta,
    pl.cashChange,
    `Actual cash change over 4 weeks (${actualMonthCashDelta}万) must equal Monthly PL cashChange (${pl.cashChange}万)`,
  );
  assert.equal(
    pl.cashChange,
    pl.netProfit + (pl.receivableCollected ?? 0) - (pl.newReceivable ?? 0),
    'Cash change must satisfy netProfit + AR collected - new AR',
  );
});

test('Phase 6A Turn-Based 3: advanceFourWeeks stops immediately on mid-month Release (100%), Interactive Event, Approval/Crisis, and Bankruptcy', () => {
  // 1. Mid-month Release halt (project already at 60% on W1 -> releases on W2, stops before W4!)
  let relState = createInitialGameState('saas', '途中停止テスト社', 'ハルト', null, true);
  relState = startProject(relState, {
    slotIndex: 0,
    name: '高速リリース作',
    axisAId: 'task',
    axisBId: 'smb',
    assignedIds: { maker: 'founder' },
  });
  relState = syncActiveBusinessMirrors({
    ...relState,
    businesses: [
      {
        ...relState.businesses[0],
        activeProjects: [{ ...relState.businesses[0].activeProjects[0], progress: 60, midEventTriggered: true }],
      },
    ],
  });
  const afterRelBatch = advanceFourWeeks(relState, () => 0.99);
  assert.equal(afterRelBatch.month, 1, 'Must halt mid-month before Month-End when product releases on W2');
  assert.equal(afterRelBatch.week, 3, 'Released during W2 -> ready at W3');
  assert.equal(afterRelBatch.products.length, 1);
  assert.ok(
    afterRelBatch.pendingWeeklyReport?.stopReason?.includes('リリース'),
    `Expected release stopReason, got "${afterRelBatch.pendingWeeklyReport?.stopReason}"`,
  );
  assert.ok(afterRelBatch.eventQueue.includes('release'));

  // 2. Mid-month Interactive Event halt (rng=0.05 triggers mid-dev event on W2 when progress crosses 48%)
  let evState = createInitialGameState('saas', 'イベント停止社', 'ハルト', null, true);
  evState = startProject(evState, {
    slotIndex: 0,
    name: 'イベント検証作',
    axisAId: 'task',
    axisBId: 'smb',
    assignedIds: { maker: 'founder' },
  });
  const afterEvBatch = advanceFourWeeks(evState, () => 0.05);
  assert.equal(afterEvBatch.month, 1, 'Must halt before Month-End on interactive event');
  assert.ok(afterEvBatch.pendingEvent, 'Interactive event must be queued for player decision');
  assert.ok(
    afterEvBatch.pendingWeeklyReport?.stopReason?.includes('イベント'),
    `Expected event stopReason, got "${afterEvBatch.pendingWeeklyReport?.stopReason}"`,
  );

  // 3. Mid-month Bankruptcy halt (cash drops <= 0 from weekly ad cost on W1)
  let brokeState = createInitialGameState('saas', '週次倒産テスト社', 'ハルト', null, true);
  brokeState = setActiveBusinessAdPlan(brokeState, 'media_pr'); // 40万/month -> 10万/week
  brokeState = { ...brokeState, cash: 5 };
  const afterBrokeBatch = advanceFourWeeks(brokeState, () => 0.99);
  assert.equal(afterBrokeBatch.activeModal, 'gameover', 'Mid-month cash <= 0 must halt immediately with gameover');
});

test('Phase 6A Turn-Based 4: Save migration v7 (realtime) -> v8 (turn-based) preserves progress, converts elapsed seconds to week 1..4, and shows notice', () => {
  const base = createInitialGameState('saas', '旧リアルタイム社', 'ユイ', null, true);
  const v7Save = {
    ...base,
    version: 7,
    month: 38,
    stage: 'growth' as const,
    phase: 'developing' as const,
    monthElapsedSec: 26, // ~58% into 45s realtime month -> Week 3
    week: undefined as unknown as 1 | 2 | 3 | 4,
    cash: 2345,
    businesses: [
      {
        ...base.businesses[0],
        activeProjects: [
          {
            slotIndex: 0,
            id: 'proj_v7_1',
            name: '進行中プロダクト',
            axisAId: 'task',
            axisBId: 'smb',
            assignedIds: { maker: 'founder' },
            progress: 58,
            qualityScore: 45,
            appealScore: 42,
            bugCount: 0,
            stockLot: 'standard' as const,
            midEventTriggered: true,
            startedMonth: 38,
          },
        ],
      },
    ],
  };

  const migrated = migrateGameState(v7Save);
  assert.equal(migrated.version, SAVE_VERSION);
  assert.equal(SAVE_VERSION, 8);
  assert.equal(migrated.month, 38, 'Month must never demote on migration');
  assert.equal(migrated.stage, 'growth', 'Stage must never demote on migration');
  assert.equal(migrated.phase, 'decision', 'Turn-based migration always enters decision phase');
  assert.equal(migrated.week, 3, '26s/45s elapsed must map cleanly to Week 3');
  assert.equal(migrated.cash, 2345, 'Cash must be preserved exactly');
  assert.equal(migrated.businesses[0].activeProjects.length, 1, 'In-flight project must be preserved');
  assert.equal(migrated.businesses[0].activeProjects[0].progress, 58, 'In-flight project progress must be preserved');
  assert.equal(migrated.devInterventionsLeft, 1, 'Weekly interventions initialized to 1');
  assert.ok(
    migrated.migrationNotice && migrated.migrationNotice.includes('ターン制'),
    `Expected turn-based migration notice, got "${migrated.migrationNotice}"`,
  );

  // Export -> Import round-trip keeps v8 turn-based state intact
  const exported = exportSaveString(migrated);
  const imported = importSaveString(exported);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.state.version, 8);
    assert.equal(imported.state.month, 38);
    assert.equal(imported.state.week, 3);
    assert.equal(imported.state.businesses[0].activeProjects[0].progress, 58);
  }
});

test('Game over keeps encyclopedia & achievements but grants no new cash/fame bonus', () => {
  const base = createInitialGameState('saas', '倒産社', 'ミナト', null, true);
  const failed = {
    ...base,
    achievements: [...base.achievements, 'first_release'],
    businesses: base.businesses.map((biz, idx) =>
      idx === 0
        ? {
            ...biz,
            discoveredCombos: {
              ...biz.discoveredCombos,
              'task+smb': {
                key: 'task+smb',
                axisAId: 'task',
                axisBId: 'smb',
                synergy: 'good' as const,
                bestQuality: 80,
                timesUsed: 1,
                lastUsedMonth: 1,
              },
            },
          }
        : biz,
    ),
  };

  const carry = buildCarryOverAfterGameOver(failed, null);
  assert.equal(carry.bonusCash, 0);
  assert.equal(carry.bonusFame, 0);
  assert.deepEqual(carry.clearedTypes, []);
  assert.ok(carry.unlockedAchievements.includes('first_release'));
  assert.ok(carry.discoveredCombosByType.saas?.['task+smb']);
  assert.ok(carry.playthroughCount >= 1);

  const existingCarry = {
    playthroughCount: 2,
    bonusCash: 150,
    bonusFame: 35,
    unlockedAchievements: [],
    discoveredCombosByType: {},
    clearedTypes: ['food' as const],
  };
  const merged = buildCarryOverAfterGameOver(failed, existingCarry);
  assert.equal(merged.bonusCash, 150);
  assert.equal(merged.bonusFame, 35);
  assert.deepEqual(merged.clearedTypes, ['food']);
  assert.ok(merged.unlockedAchievements.includes('first_release'));
  assert.ok(merged.discoveredCombosByType.saas?.['task+smb']);
  assert.ok(merged.playthroughCount >= 2);
});

test('Phase 6B 1: Delegated director runs weekly actions across W1..W4 and aggregates ALL weekly logs into Month-End DirectorMonthlyReport within budgetCap', () => {
  const base = createInitialGameState('media', '週次部長検証社', 'ミナト', null, true);
  const cand = getAvailableCandidates(base)[0];
  let state = hireCandidate({ ...base, cash: 5000 }, cand.id);
  const emp = state.members.find((m) => !m.isFounder)!;

  state = syncActiveBusinessMirrors({
    ...state,
    month: 18,
    week: 1,
    fame: 60,
    businesses: [
      {
        ...state.businesses[0],
        customers: 1200,
        lastMonthRevenue: 900,
        reputation: 4.1,
      },
    ],
  });
  state = appointDirector(state, state.businesses[0].id, emp.id, 'balanced', 80);

  // Advance W1 -> W2 -> W3 -> W4 via advanceWeek
  let cur = state;
  const cashStart = cur.cash;
  for (let w = 1; w <= 4; w++) {
    cur = advanceWeek(cur, () => (w === 2 ? 0.1 : 0.9));
    // Clear modal between weeks as the player closes WeeklyReport
    while (cur.activeModal && cur.activeModal !== 'settlement') {
      cur = closeCurrentModal(cur);
    }
  }

  assert.equal(cur.month, 19, '4 weekly turns must settle Month 18 and advance to Month 19');
  const settlement = cur.pendingSettlement;
  assert.ok(settlement, 'Month-End settlement record must exist');
  const dirReport = settlement!.directorReports?.[0];
  assert.ok(dirReport, 'DirectorMonthlyReport must be present in Month-End settlement');
  assert.equal(dirReport!.month, 18);
  assert.ok(dirReport!.plannedProjectName, 'Director must have auto-planned a project');
  assert.ok(
    dirReport!.budgetSpent <= dirReport!.budgetCap,
    `Aggregated weekly director spend (${dirReport!.budgetSpent}) must never exceed cap (${dirReport!.budgetCap})`,
  );

  // Verify ALL 4 weeks of director actions are aggregated without loss
  const joined = dirReport!.summaryLines.join('\n');
  for (const tag of ['[第1週]', '[第2週]', '[第3週]', '[第4週]']) {
    assert.ok(
      joined.includes(tag),
      `Director monthly report must preserve ${tag} action log. Got:\n${joined}`,
    );
  }
  assert.ok(cashStart > 0 && cur.cash > 0);
});

test('Phase 6B 2: Mid-month Approval & Company-Wide Crisis halt advanceFourWeeks on the exact week and never double-trigger in the same month', () => {
  // 1. Mid-month Company-Wide Crisis halt on Week 1 (month 50) + no duplicate crisis in W2..W4
  const base = createInitialGameState('media', '週次危機停止社', 'ユイ', null, true);
  let scaled = launchNewBusiness({ ...base, month: 50, week: 1, cash: 5000, fame: 50 }, 'saas');
  scaled = syncActiveBusinessMirrors({
    ...scaled,
    lastCompanyCrisisMonth: -99,
    lastApprovalGeneratedMonth: 50, // isolate company_crisis check first
    approvalQueue: [],
    businesses: scaled.businesses.map((b) => ({ ...b, customers: 600, reputation: 4.0 })),
  });

  const haltedCrisis = advanceFourWeeks(scaled, () => 0.01);
  assert.equal(haltedCrisis.month, 50, 'Must halt mid-month in Month 50 on Company-Wide Crisis');
  assert.equal(haltedCrisis.week, 2, 'Crisis fired during W1 -> halted before W2');
  assert.equal(haltedCrisis.pendingWeeklyReport?.endWeek, 1);
  assert.ok(
    haltedCrisis.pendingWeeklyReport?.stopReason?.includes('全社危機'),
    `Expected company crisis stopReason, got "${haltedCrisis.pendingWeeklyReport?.stopReason}"`,
  );
  assert.equal(
    haltedCrisis.approvalQueue.filter((a) => a.kind === 'company_crisis').length,
    1,
    'Exactly 1 company crisis must be queued',
  );
  assert.equal(haltedCrisis.lastCompanyCrisisMonth, 50);

  // Resolve the crisis and finish W2..W4 with low rng -> must NOT re-trigger crisis in the same month
  const crisisItem = haltedCrisis.approvalQueue.find((a) => a.kind === 'company_crisis')!;
  let afterResolve = resolveApprovalItem(
    { ...haltedCrisis, activeModal: null, pendingWeeklyReport: null, pendingEvent: null, eventQueue: [] },
    crisisItem.id,
    crisisItem.options[0].id,
  );
  for (let w = 2; w <= 4; w++) {
    afterResolve = advanceWeek({ ...afterResolve, pendingEvent: null }, () => 0.01);
    while (afterResolve.activeModal) afterResolve = closeCurrentModal(afterResolve);
  }
  assert.equal(
    afterResolve.approvalQueue.filter((a) => a.kind === 'company_crisis').length,
    0,
    'Company crisis must NOT double-trigger in W2..W4 of the same month',
  );

  // 2. Mid-month Approval Queue (Large Investment / Director Crisis) halts advanceFourWeeks on W1 and caps at 1/month
  let apprState = createInitialGameState('media', '週次決裁停止社', 'カイ', null, true);
  apprState = syncActiveBusinessMirrors({
    ...apprState,
    month: 18,
    week: 1,
    cash: 3000,
    lastApprovalGeneratedMonth: -99,
    lastCompanyCrisisMonth: 18, // isolate non-crisis approval
    approvalQueue: [],
  });
  const haltedAppr = advanceFourWeeks(apprState, () => 0.01);
  assert.equal(haltedAppr.month, 18, 'Must halt mid-month in Month 18 on new Approval item');
  assert.equal(haltedAppr.week, 2, 'Approval fired during W1 -> halted before W2');
  assert.ok(
    haltedAppr.pendingWeeklyReport?.stopReason?.includes('決裁'),
    `Expected approval stopReason, got "${haltedAppr.pendingWeeklyReport?.stopReason}"`,
  );
  assert.equal(haltedAppr.lastApprovalGeneratedMonth, 18);
  const apprCountW1 = haltedAppr.approvalQueue.length;
  assert.ok(apprCountW1 >= 1, 'At least 1 approval item must be queued');

  // Advancing W2..W4 of Month 18 must NOT generate a duplicate non-crisis approval in the same month
  let curAppr: typeof haltedAppr = {
    ...haltedAppr,
    activeModal: null,
    pendingWeeklyReport: null,
    pendingEvent: null,
    eventQueue: [],
  };
  for (let w = 2; w <= 4; w++) {
    curAppr = advanceWeek({ ...curAppr, pendingEvent: null }, () => 0.01);
    while (curAppr.activeModal) curAppr = closeCurrentModal(curAppr);
  }
  assert.equal(
    curAppr.approvalQueue.length,
    apprCountW1,
    'Non-crisis approval must NOT double-trigger in W2..W4 of the same month',
  );
});

test('Phase 6B 3: Freshness decay, bank loan repayment, economy transition, and Media cross-referral synergy execute ONLY at Week 4 Month-End with zero double-counting', () => {
  const base = createInitialGameState('media', '月末精算整合社', 'ハル', null, true);
  let state = launchNewBusiness({ ...base, month: 50, week: 1, cash: 6000, fame: 60 }, 'saas');
  const agedProduct = {
    id: 'prod_aged_m40',
    name: '定番企画',
    axisAId: 'tech',
    axisBId: 'biz',
    axisALabel: 'テック',
    axisBLabel: 'ビジネス層',
    synergy: 'good' as const,
    quality: 72,
    appeal: 70,
    rating: 4.2,
    newCustomers: 300,
    initialRevenue: 120,
    totalRevenue: 120,
    releaseMonth: 40, // age 10 >= 4 grace months -> decays -3 at Month 50 settlement ONLY
    wasTrend: false,
    wasBuzz: false,
    wasControversy: false,
    reviews: [],
    freshness: 100,
    lastRefreshedMonth: 40,
  };

  state = syncActiveBusinessMirrors({
    ...state,
    month: 50,
    week: 1,
    cash: 6000,
    economyCycle: { phase: 'normal', monthsRemaining: 1, nextPhase: 'boom' },
    bankLoans: [
      {
        id: 'loan_w4_only',
        lenderName: 'テスト銀行',
        principal: 1200,
        remainingPrincipal: 1200,
        annualRate: 0.06,
        termMonths: 12,
        remainingMonths: 12,
        monthlyPrincipal: 100,
        startedMonth: 49,
      },
    ],
    businesses: state.businesses.map((b) =>
      b.type === 'media'
        ? { ...b, customers: 800, reputation: 4.2, adPlanId: 'sns_basic', products: [agedProduct] }
        : { ...b, customers: 200, reputation: 4.0, adPlanId: 'none' },
    ),
  });

  const expectedReferralPreview = getMediaReferralPreview(state);
  assert.ok(expectedReferralPreview.totalMonthlyReferrals > 0, 'Media synergy preview must be positive');

  // Weeks 1, 2, 3: freshness, bank loan, economy cycle must NOT tick early
  let cur = state;
  for (let w = 1; w <= 3; w++) {
    cur = advanceWeek(cur, () => 0.99);
    while (cur.activeModal) cur = closeCurrentModal(cur);

    assert.equal(cur.month, 50, `After W${w}, month must remain 50`);
    assert.equal(cur.week, (w + 1) as 2 | 3 | 4);
    assert.equal(
      cur.businesses[0].products[0].freshness,
      100,
      `Product freshness must NOT decay during W${w}`,
    );
    assert.equal(
      cur.bankLoans[0].remainingMonths,
      12,
      `Bank loan must NOT repay during W${w}`,
    );
    assert.equal(
      cur.bankLoans[0].remainingPrincipal,
      1200,
      `Bank loan principal must stay 1200 during W${w}`,
    );
    assert.equal(
      cur.economyCycle.phase,
      'normal',
      `Economy cycle must NOT transition during W${w}`,
    );
  }

  const saasCustomersBeforeW4 = cur.businesses.find((b) => b.type === 'saas')!.customers;
  const mediaAdAccruedBeforeW4 = cur.businesses[0].weeklyAccruedAdCost ?? 0;

  // Week 4 (Month-End): ALL 4 monthly systems fire ONCE cleanly
  const afterW4 = advanceWeek(cur, () => 0.99);
  assert.equal(afterW4.month, 51, 'W4 must settle Month 50 and advance to Month 51');
  assert.equal(afterW4.businesses[0].products[0].freshness, 97, 'Freshness must decay by -3 ONCE at W4');
  assert.equal(afterW4.bankLoans[0].remainingMonths, 11, 'Bank loan remainingMonths must decrement ONCE at W4');
  assert.equal(afterW4.bankLoans[0].remainingPrincipal, 1100, 'Bank loan principal must drop by 100 ONCE at W4');
  assert.equal(afterW4.economyCycle.phase, 'boom', 'Economy cycle must transition to boom ONCE at W4');

  const rec = afterW4.pendingSettlement!;
  assert.ok(rec, 'Month 50 settlement record must exist');
  assert.equal(rec.adCost, 18, 'Weekly accrued sns_basic ad cost must reconcile to exact 18万 (zero double-counting)');
  assert.ok(mediaAdAccruedBeforeW4 > 0 && mediaAdAccruedBeforeW4 <= 18);
  assert.ok((rec.totalMediaReferralCustomers ?? 0) > 0, 'Media cross-referral synergy must be recorded at W4');
  const saasPL = rec.businessPLs?.find((p) => p.businessType === 'saas');
  assert.ok((saasPL?.mediaReferralCustomers ?? 0) > 0, 'SaaS business must receive Media referral customers at W4');
  assert.ok(
    afterW4.businesses.find((b) => b.type === 'saas')!.customers >= saasCustomersBeforeW4,
    'SaaS customers must reflect Media cross-referral boost at W4',
  );
  // Reset weekly ledgers cleanly
  assert.equal(afterW4.businesses[0].weeklyAccruedAdCost, 0);
  assert.equal(afterW4.businesses[0].weeklyAccruedRecurringRev, 0);
});

test('Phase 6B 4: Default new startup begins as Media with synergy log & guide, Years 5/7/9 unlock all types, and legacy non-Media saves resume unchanged', () => {
  // 1. Default new startup is Media
  const mediaStart = createInitialGameState(undefined, 'メディア新社', 'ミナト', null, true);
  assert.equal(mediaStart.companyType, 'media');
  assert.equal(mediaStart.businesses[0].type, 'media');
  assert.ok(
    mediaStart.recentLog[0].includes('メディア事業') && mediaStart.recentLog[0].includes('送客シナジー'),
    `Opening log must explain Media foundation & synergy, got "${mediaStart.recentLog[0]}"`,
  );
  const initialGuide = getNextGuideAction(mediaStart);
  assert.ok(initialGuide.text.includes('メディア事業'), `Initial guide must mention Media, got "${initialGuide.text}"`);
  assert.equal(initialGuide.targetDock, 'plan');

  // 2. Years 5 / 7 / 9 unlock launching SaaS, Food, EC freely
  let expanded = launchNewBusiness({ ...mediaStart, month: 49, cash: 10000 }, 'saas');
  expanded = launchNewBusiness({ ...expanded, month: 73, cash: 10000 }, 'food');
  expanded = launchNewBusiness({ ...expanded, month: 97, cash: 10000 }, 'ec');
  assert.deepEqual(
    expanded.businesses.map((b) => b.type),
    ['media', 'saas', 'food', 'ec'],
    'Years 5/7/9 must allow launching all remaining business types',
  );

  // 3. Existing non-Media first-business save (e.g. SaaS) resumes untouched through migrateGameState & export/import
  const legacySaas = createInitialGameState('saas', '既存SaaS社', 'ケン', null, true);
  const migrated = migrateGameState({ ...legacySaas, month: 24, cash: 1850 });
  assert.equal(migrated.companyType, 'saas', 'Legacy SaaS save must NOT be converted to Media');
  assert.equal(migrated.businesses[0].type, 'saas', 'Legacy SaaS 1st business must remain SaaS');
  assert.equal(migrated.month, 24);
  assert.equal(migrated.cash, 1850);

  const exported = exportSaveString(migrated);
  const imported = importSaveString(exported);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.state.companyType, 'saas');
    assert.equal(imported.state.businesses[0].type, 'saas');
  }
});

test('M&A 1: Acquisition candidates appear from Year 3 monthly settlement and require Approval Queue to acquire with customers & employees', () => {
  // Year 1..2: market stays empty
  const y1 = createInitialGameState('media', '買収検証社', 'ミナト', null, true);
  const settledY2 = processMonthlySettlement({ ...y1, month: 14, cash: 8000 }, () => 0.5);
  assert.equal((settledY2.acquisitionMarket ?? []).length, 0, 'Year 2 must NOT generate acquisition candidates');

  // Transition into Year 3 (Month 24 -> Month 25): generates 1..3 unowned candidates
  const settledY3 = processMonthlySettlement(
    { ...y1, month: 24, cash: 9000, economyCycle: { phase: 'normal', monthsRemaining: 10, nextPhase: 'boom' } },
    () => 0.5,
  );
  assert.equal(settledY3.month, 25);
  const market = settledY3.acquisitionMarket ?? [];
  assert.ok(market.length >= 1 && market.length <= 3, `Expected 1..3 M&A candidates, got ${market.length}`);
  assert.ok(
    market.every((c) => c.type !== 'media'),
    'M&A market must only offer unowned business types',
  );

  const target = market[0];
  const price = getAcquisitionPrice(target, 'normal');
  assert.ok(price >= 1800, `Expected high-tier M&A price >= 1800万, got ${price}`);

  // Step 1: Requesting acquisition queues it into approvalQueue — does NOT execute immediately
  const queued = requestAcquisitionApproval({ ...settledY3, activeModal: null, eventQueue: [] }, target.id);
  assert.equal(queued.businesses.length, 1, 'Requesting M&A must NOT add business before approval');
  assert.equal(queued.cash, settledY3.cash, 'Requesting M&A must NOT deduct cash before approval');
  const maItem = queued.approvalQueue.find((i) => i.kind === 'acquisition');
  assert.ok(maItem, 'M&A item must be queued in approvalQueue');
  assert.equal(maItem.acquisitionPreview?.price, price);
  assert.equal(maItem.acquisitionPreview?.customers, target.customers);
  assert.equal(maItem.acquisitionPreview?.estimatedMonthlyRevenue, target.estimatedMonthlyRevenue);

  // Step 2: Approving in approvalQueue deducts cash and incorporates the target as a new BusinessUnit
  const approveOpt = maItem.options.find((o) => Boolean(o.acquisitionOffer))!;
  const afterBuy = resolveApprovalItem(queued, maItem.id, approveOpt.id);
  assert.equal(afterBuy.businesses.length, 2, 'Approved M&A must add a new BusinessUnit');
  assert.equal(afterBuy.cash, queued.cash - price, 'Approved M&A must deduct exact acquisition price');

  const newBiz = afterBuy.businesses[1];
  assert.equal(newBiz.type, target.type);
  assert.equal(newBiz.name, target.targetName);
  assert.equal(newBiz.customers, target.customers, 'Acquired business must carry over customers');
  assert.equal(newBiz.members.length, target.members.length, 'Acquired business must carry over employees');
  assert.equal(newBiz.acquiredViaMa, true);
  assert.equal(newBiz.integrationMonthsLeft, target.integrationMonths);
  assert.ok(
    !(afterBuy.acquisitionMarket ?? []).some((c) => c.type === target.type),
    'Acquired type must be removed from acquisition market',
  );
});

test('M&A 2: Acquisition is blocked when all 4 business slots are full (both queueing and pre-queued approval)', () => {
  let state = createInitialGameState('media', '満枠検証社', 'カイ', null, true);
  state = { ...state, month: 30, cash: 25000 };
  state = refreshAcquisitionMarket(state, () => 0.4);
  const cand = state.acquisitionMarket![0];
  assert.ok(cand, 'Candidate must exist while slots are open');

  // Queue an acquisition while only 1 business exists
  const queued = requestAcquisitionApproval(state, cand.id);
  const maItem = queued.approvalQueue.find((i) => i.kind === 'acquisition')!;
  assert.ok(maItem);

  // Fill all 4 business slots before resolving the queued approval
  let full = launchNewBusiness({ ...queued, month: 49, cash: 25000 }, 'saas');
  full = launchNewBusiness({ ...full, month: 73, cash: 25000 }, 'food');
  full = launchNewBusiness({ ...full, month: 97, cash: 25000 }, 'ec');
  assert.equal(full.businesses.length, 4);
  assert.equal(canAcquireAnyBusiness(full).ok, false, 'canAcquireAnyBusiness must be false at 4/4 businesses');

  // Attempting to refresh market at 4/4 yields empty market
  const refreshedFull = refreshAcquisitionMarket(full, () => 0.4);
  assert.equal((refreshedFull.acquisitionMarket ?? []).length, 0);

  // Attempting to approve the stale pre-queued M&A item at 4/4 must NOT add a 5th business or deduct cash
  const cashBefore = full.cash;
  const approveOpt = maItem.options.find((o) => Boolean(o.acquisitionOffer))!;
  const afterAttempt = resolveApprovalItem(full, maItem.id, approveOpt.id);
  assert.equal(afterAttempt.businesses.length, 4, 'Must NEVER exceed 4 businesses via M&A');
  assert.equal(afterAttempt.cash, cashBefore, 'Blocked M&A approval must NOT deduct cash');
});

test('M&A 3: Economy cycle adjusts acquisition prices (Recession is cheaper than Normal, Boom is higher)', () => {
  let state = createInitialGameState('media', '景気価格検証社', 'ハル', null, true);
  state = refreshAcquisitionMarket({ ...state, month: 30, cash: 20000 }, () => 0.3);
  const cand = state.acquisitionMarket![0];
  assert.ok(cand);

  const recessionPrice = getAcquisitionPrice(cand, 'recession');
  const normalPrice = getAcquisitionPrice(cand, 'normal');
  const boomPrice = getAcquisitionPrice(cand, 'boom');

  assert.ok(
    recessionPrice < normalPrice && normalPrice < boomPrice,
    `Expected recession (${recessionPrice}) < normal (${normalPrice}) < boom (${boomPrice})`,
  );
  assert.equal(getAcquisitionEconomyMeta('recession').tone, 'bargain');
  assert.equal(getAcquisitionEconomyMeta('boom').tone, 'premium');

  // Queueing during recession locks in the discounted recession price and note
  const recState: typeof state = {
    ...state,
    economyCycle: { phase: 'recession', monthsRemaining: 12, nextPhase: 'normal' },
  };
  const queuedRec = requestAcquisitionApproval(recState, cand.id);
  const item = queuedRec.approvalQueue.find((i) => i.kind === 'acquisition')!;
  assert.equal(item.costAmount, recessionPrice);
  assert.equal(item.acquisitionPreview?.economyPhase, 'recession');
  assert.ok(item.acquisitionPreview?.economyPriceNote.includes('不況'));
});

test('M&A 4: Post-merger integration (PMI) friction causes revenue/reputation instability, and immediate Business Director appointment accelerates stabilization 2x', () => {
  let state = createInitialGameState('media', '統合摩擦検証社', 'レン', null, true);
  state = {
    ...state,
    month: 30,
    cash: 15000,
    economyCycle: { phase: 'normal', monthsRemaining: 15, nextPhase: 'boom' },
  };
  state = refreshAcquisitionMarket(state, () => 0.25);
  const cand = state.acquisitionMarket![0];
  const queued = requestAcquisitionApproval(state, cand.id);
  const maItem = queued.approvalQueue.find((i) => i.kind === 'acquisition')!;
  const approveOpt = maItem.options.find((o) => Boolean(o.acquisitionOffer))!;
  const acquiredState = resolveApprovalItem(queued, maItem.id, approveOpt.id);

  const acqBiz = acquiredState.businesses[1];
  const initialIntegration = acqBiz.integrationMonthsLeft ?? 0;
  assert.ok(initialIntegration >= 4, `Expected >= 4 PMI months, got ${initialIntegration}`);

  // 1. Acquired business is immediately eligible for Business Director appointment (no 12-month wait)
  const maturity = getBusinessMaturity(acquiredState, acqBiz.id);
  assert.equal(maturity?.eligible, true, 'Acquired business must be immediately eligible for a director');

  // 2. Compare recurring revenue & month-end PMI progression WITHOUT director vs WITH director
  const revWithoutDir = estimateBusinessRecurringRevenue(acqBiz, acquiredState);
  const initialRep = acqBiz.reputation;

  const afterMonthNoDir = processMonthlySettlement(
    { ...acquiredState, activeModal: null, eventQueue: [] },
    () => 0.99,
  );
  const bizNoDirAfter = afterMonthNoDir.businesses.find((b) => b.id === acqBiz.id)!;
  assert.equal(
    bizNoDirAfter.integrationMonthsLeft,
    initialIntegration - 1,
    'Without director, PMI integration decreases by 1 month per month',
  );
  assert.ok(
    bizNoDirAfter.reputation < initialRep,
    `Without director, PMI friction should cause minor reputation dip (${initialRep} -> ${bizNoDirAfter.reputation})`,
  );

  // Appoint one of the acquired business's own employees as Director immediately
  const dirCandidate = acqBiz.members[0];
  const withDirState = appointDirector(acquiredState, acqBiz.id, dirCandidate.id, 'conservative', 150);
  const acqBizWithDir = withDirState.businesses.find((b) => b.id === acqBiz.id)!;
  assert.equal(acqBizWithDir.director?.memberId, dirCandidate.id);

  const pmiWithDir = getIntegrationStatus(acqBizWithDir);
  assert.equal(pmiWithDir.hasDirector, true);
  assert.equal(pmiWithDir.monthlyStep, 2);

  const revWithDir = estimateBusinessRecurringRevenue(acqBizWithDir, withDirState);
  assert.ok(
    revWithDir > revWithoutDir,
    `Director must soften PMI revenue instability (withDir=${revWithDir} > withoutDir=${revWithoutDir})`,
  );

  const afterMonthWithDir = processMonthlySettlement(
    { ...withDirState, activeModal: null, eventQueue: [] },
    () => 0.99,
  );
  const bizWithDirAfter = afterMonthWithDir.businesses.find((b) => b.id === acqBiz.id)!;
  assert.equal(
    bizWithDirAfter.integrationMonthsLeft,
    Math.max(0, initialIntegration - 2),
    'With director appointed, PMI integration must stabilize 2x faster (-2 months/month)',
  );
  assert.equal(
    bizWithDirAfter.reputation,
    initialRep,
    'With director appointed, PMI reputation erosion must be prevented',
  );
});

test('M&A 5: Legacy pre-M&A saves migrate without demotion, populate Year 3+ market, and preserve acquired units across export/import', () => {
  const base = createInitialGameState('saas', '旧セーブ互換社', 'ユイ', null, true);
  // Strip M&A fields to simulate a pre-M&A v8 save in Year 3
  const legacyRaw = { ...base, month: 30, cash: 12000 } as Partial<typeof base>;
  delete legacyRaw.acquisitionMarket;
  delete legacyRaw.lastAcquisitionMarketRefreshMonth;

  const migrated = migrateGameState(legacyRaw);
  assert.equal(migrated.month, 30);
  assert.equal(migrated.companyType, 'saas');
  assert.equal(migrated.cash, 12000);
  assert.ok(
    (migrated.acquisitionMarket ?? []).length >= 1,
    'Migrated Year 3+ save must automatically initialize M&A market candidates',
  );

  // Acquire one business and verify export -> import preserves acquiredViaMa & PMI countdown
  const cand = migrated.acquisitionMarket![0];
  const queued = requestAcquisitionApproval(migrated, cand.id);
  const item = queued.approvalQueue.find((i) => i.kind === 'acquisition')!;
  const afterBuy = resolveApprovalItem(queued, item.id, item.options[0].id);

  const exported = exportSaveString(afterBuy);
  const imported = importSaveString(exported);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.state.businesses.length, 2);
    assert.equal(imported.state.businesses[1].acquiredViaMa, true);
    assert.equal(
      imported.state.businesses[1].integrationMonthsLeft,
      afterBuy.businesses[1].integrationMonthsLeft,
    );
  }
});

test('Headhunt 1: Legendary candidates stay hidden initially, unlock deterministically by milestones, and never appear in normal candidate pool', () => {
  const fresh = createInitialGameState('media', 'ヘッドハント検証社', 'ミナト', null, true);
  assert.equal(LEGENDARY_CANDIDATES.length, 4, 'Should define 4 legendary candidates');

  // 1. None unlocked on fresh startup; none present in normal candidate pool
  const initialStatuses = evaluateHeadhuntCandidates(fresh, fresh.members.length, 4);
  assert.ok(
    initialStatuses.every((s) => !s.unlocked),
    'All legendary candidates must start locked before milestones are reached',
  );
  const normalIds = new Set(getAvailableCandidates({ ...fresh, month: 60 }).map((c) => c.id));
  for (const leg of LEGENDARY_CANDIDATES) {
    assert.equal(normalIds.has(leg.id), false, `Legendary ${leg.id} must NEVER appear in normal pool`);
  }

  // 2. Kurokawa (CTO) unlocks deterministically at totalRevenueAccum >= 3000
  const kurokawa = LEGENDARY_CANDIDATES.find((c) => c.id === 'lh_kurokawa')!;
  assert.equal(isLegendaryCandidateUnlocked(kurokawa, { ...fresh, totalRevenueAccum: 2999 }), false);
  assert.equal(isLegendaryCandidateUnlocked(kurokawa, { ...fresh, totalRevenueAccum: 3000 }), true);

  // 3. Shiratori (Marketer) unlocks deterministically at fame >= 220 (or brand A/S)
  const shiratori = LEGENDARY_CANDIDATES.find((c) => c.id === 'lh_shiratori')!;
  assert.equal(isLegendaryCandidateUnlocked(shiratori, { ...fresh, fame: 100 }), false);
  assert.equal(isLegendaryCandidateUnlocked(shiratori, { ...fresh, fame: 220 }), true);

  // 4. Mido (CFO) unlocks deterministically at 2+ businesses
  const mido = LEGENDARY_CANDIDATES.find((c) => c.id === 'lh_mido')!;
  assert.equal(isLegendaryCandidateUnlocked(mido, fresh), false);
  const twoBiz = launchNewBusiness({ ...fresh, month: 49, cash: 5000 }, 'saas');
  assert.equal(isLegendaryCandidateUnlocked(mido, twoBiz), true);

  // 5. Amano (PM) unlocks deterministically at (totalRevenueAccum >= 8000 & brand A+) or 3+ businesses
  const amano = LEGENDARY_CANDIDATES.find((c) => c.id === 'lh_amano')!;
  assert.equal(isLegendaryCandidateUnlocked(amano, twoBiz), false);
  const threeBiz = launchNewBusiness({ ...twoBiz, month: 73, cash: 6000 }, 'food');
  assert.equal(isLegendaryCandidateUnlocked(amano, threeBiz), true);
});

test('Headhunt 2: Paying fee hires legendary talent with above-cap stats, zero onboarding, unique speech bubbles, joining modal, and allows Business Director appointment', () => {
  const base = createInitialGameState('media', '伝説採用社', 'レン', null, true);
  const ready = syncActiveBusinessMirrors({
    ...base,
    month: 30,
    cash: 2500,
    totalRevenueAccum: 3500,
    businesses: [
      {
        ...base.businesses[0],
        officeLevel: 2,
        reputation: 4.1,
        customers: 4000,
        lastMonthRevenue: 1200,
        products: [
          {
            id: 'prod_hh_1',
            name: '主力メディア',
            axisAId: 'tech',
            axisBId: 'biz',
            axisALabel: 'テック',
            axisBLabel: 'ビジネス層',
            synergy: 'good',
            quality: 75,
            appeal: 75,
            rating: 4.2,
            newCustomers: 300,
            initialRevenue: 150,
            totalRevenue: 150,
            releaseMonth: 12,
            wasTrend: false,
            wasBuzz: false,
            wasControversy: false,
            reviews: [],
          },
        ],
      },
    ],
  });

  const kurokawa = LEGENDARY_CANDIDATES.find((c) => c.id === 'lh_kurokawa')!;
  const afterHire = attemptHeadhuntCandidate(ready, kurokawa.id);

  assert.equal(afterHire.cash, 2500 - kurokawa.headhuntFee, 'Must deduct exact headhuntFee');
  assert.equal(afterHire.activeModal, 'headhunt_join', 'Must open headhunt joining event modal');
  assert.equal(afterHire.pendingHeadhuntJoin?.candidateId, kurokawa.id);
  assert.equal(afterHire.fame, ready.fame + 25, 'Joining legendary talent must grant fame boost');
  assert.ok(afterHire.recruitedIds.includes(kurokawa.id));

  const hiredMember = afterHire.businesses[0].members.find((m) => m.id === kurokawa.id);
  assert.ok(hiredMember, 'Legendary candidate must be added to active business members');
  assert.equal(hiredMember!.isLegendary, true);
  assert.equal(hiredMember!.legendaryTitle, kurokawa.title);
  assert.ok(hiredMember!.skill > 85, 'Legendary skill must exceed normal recruitment cap (85)');
  assert.ok(hiredMember!.speed > 76, 'Legendary speed must exceed normal recruitment cap (76)');
  assert.equal(hiredMember!.onboardingMonthsLeft, 0, 'Legendary talent must be 100% ready immediately');
  assert.ok(
    Array.isArray(hiredMember!.customSpeechBubbles) && hiredMember!.customSpeechBubbles.length >= 3,
    'Legendary talent must have custom speech bubbles',
  );

  // Closing headhunt_join modal clears pendingHeadhuntJoin cleanly
  const afterClose = closeCurrentModal(afterHire);
  assert.equal(afterClose.activeModal, null);
  assert.equal(afterClose.pendingHeadhuntJoin, null);

  // Appointing legendary talent as Business Director succeeds cleanly
  const appointed = appointDirector(afterClose, afterClose.businesses[0].id, kurokawa.id, 'balanced', 200);
  assert.equal(
    appointed.businesses[0].director?.memberId,
    kurokawa.id,
    'Legendary member must be appointable as Business Director',
  );
});

test('Headhunt 3: Low reputation causes legendary candidate to decline with zero cash spent, and retrying after raising reputation succeeds', () => {
  const base = createInitialGameState('media', '評判不足社', 'カエデ', null, true);
  const lowRepState = syncActiveBusinessMirrors({
    ...base,
    month: 26,
    cash: 2500,
    totalRevenueAccum: 4000,
    businesses: [
      {
        ...base.businesses[0],
        reputation: 3.1, // below Kurokawa's 3.6 minimum
      },
    ],
  });

  const kurokawa = LEGENDARY_CANDIDATES.find((c) => c.id === 'lh_kurokawa')!;
  const declined = attemptHeadhuntCandidate(lowRepState, kurokawa.id);

  assert.equal(declined.cash, 2500, 'Declined headhunt offer must NOT deduct any cash');
  assert.equal(declined.members.length, lowRepState.members.length, 'Declined offer must NOT add member');
  assert.equal(declined.recruitedIds.includes(kurokawa.id), false);
  assert.notEqual(declined.activeModal, 'headhunt_join');
  assert.ok(declined.lastHeadhuntRejection, 'Must store rejection notice with character message');
  assert.equal(declined.lastHeadhuntRejection!.candidateId, kurokawa.id);
  assert.equal(declined.lastHeadhuntRejection!.requiredReputation, kurokawa.minReputation);
  assert.ok(declined.lastHeadhuntRejection!.message.length > 10);

  // Dismissing rejection notice works cleanly
  const cleared = dismissHeadhuntRejection(declined);
  assert.equal(cleared.lastHeadhuntRejection, null);

  // Raising company reputation to >= 3.6 allows retry and succeeds
  const improved = syncActiveBusinessMirrors({
    ...cleared,
    businesses: [{ ...cleared.businesses[0], reputation: 3.8 }],
  });
  const retried = attemptHeadhuntCandidate(improved, kurokawa.id);
  assert.equal(retried.activeModal, 'headhunt_join', 'Retry after raising reputation must succeed');
  assert.equal(retried.cash, 2500 - kurokawa.headhuntFee);
  assert.ok(retried.members.some((m) => m.id === kurokawa.id && m.isLegendary));
});

test('Headhunt 4: Legacy pre-headhunt saves resume without demotion and export/import preserves legendary member traits across reloads', () => {
  const base = createInitialGameState('saas', '旧セーブ伝説互換社', 'アオイ', null, true);
  const legacyRaw = {
    ...base,
    month: 40,
    cash: 5000,
    totalRevenueAccum: 5000,
    businesses: [{ ...base.businesses[0], reputation: 4.2, officeLevel: 2 as const }],
  } as Partial<typeof base>;
  delete legacyRaw.pendingHeadhuntJoin;
  delete legacyRaw.lastHeadhuntRejection;

  const migrated = migrateGameState(legacyRaw);
  assert.equal(migrated.month, 40);
  assert.equal(migrated.companyType, 'saas');
  assert.equal(migrated.pendingHeadhuntJoin, null);
  assert.equal(migrated.lastHeadhuntRejection, null);

  // Headhunt Kurokawa and round-trip via exportSaveString -> importSaveString
  const hired = closeCurrentModal(attemptHeadhuntCandidate(migrated, 'lh_kurokawa'));
  const exported = exportSaveString(hired);
  const imported = importSaveString(exported);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    const member = imported.state.businesses[0].members.find((m) => m.id === 'lh_kurokawa');
    assert.ok(member, 'Legendary member must survive save export/import');
    assert.equal(member!.isLegendary, true);
    assert.equal(member!.legendaryTitle, '元メガテック伝説CTO');
    assert.ok(
      Array.isArray(member!.customSpeechBubbles) && member!.customSpeechBubbles.length >= 3,
      'Custom speech bubbles must survive save export/import',
    );
  }
});




