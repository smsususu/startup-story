import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceSimulation,
  applyOfflineTimeCompensation,
  calculateMoMGrowthRate,
  calculateRunway,
  calculateValuation,
  completeProjectRelease,
  createInitialGameState,
  executePitch,
  exportSaveString,
  getMaxProjectSlots,
  getRepetitionDecay,
  giveMemberRaise,
  giveMemberRest,
  hireCandidate,
  importSaveString,
  migrateGameState,
  processMonthlySettlement,
  resolveEventChoice,
  skipDevelopmentPhase,
  startProject,
  useDevIntervention,
} from './engine';
import { COMPANY_TYPES, DEV_PHASE_DURATION_SEC, evaluateSynergy } from './data/companyTypes';
import { CANDIDATE_POOL } from './data/candidates';
import { CHOICE_EVENTS, buildPoachOrQuitEvent } from './data/events';
import { ACHIEVEMENTS, SPEECH_BUBBLES } from './data/texts';

test('content volume meets all v1 and v2 specifications', () => {
  for (const typeId of ['saas', 'food', 'media', 'ec'] as const) {
    const cfg = COMPANY_TYPES[typeId];
    assert.equal(cfg.axisA.filter((a) => a.unlockTier === 0).length, 8);
    assert.equal(cfg.axisB.filter((b) => b.unlockTier === 0).length, 8);
  }
  assert.ok(CANDIDATE_POOL.length >= 30);
  const dilemmaCount = CHOICE_EVENTS.filter((e) => e.isDilemma).length;
  assert.ok(dilemmaCount >= 15, `Expected >= 15 two-choice dilemmas, got ${dilemmaCount}`);
  assert.ok(CHOICE_EVENTS.length >= 35);
  assert.ok(ACHIEVEMENTS.length >= 15);

  // Verify 40+ dev speech bubbles across types & states
  let totalDevLines = 0;
  for (const typeId of ['saas', 'food', 'media', 'ec'] as const) {
    const pool = SPEECH_BUBBLES[typeId];
    totalDevLines += pool.smooth.length + pool.tired.length + pool.bugOmen.length + pool.dissatisfied.length;
  }
  assert.ok(totalDevLines >= 40, `Expected >= 40 dev speech bubbles, got ${totalDevLines}`);
});

test('Improvement 1: Decision phase pauses time; starting project enters 45s dev phase and skip works', () => {
  let state = createInitialGameState('saas', 'ハイブリッド社', 'ミナト', null, true);
  assert.equal(state.phase, 'decision');

  // Time MUST NOT advance during decision phase
  const afterWait = advanceSimulation(state, 30, () => 0.5);
  assert.equal(afterWait.monthElapsedSec, 0);
  assert.equal(afterWait.month, 1);

  // Starting a project switches to developing phase
  state = startProject(state, {
    slotIndex: 0,
    name: 'タスクCloud',
    axisAId: 'task',
    axisBId: 'smb',
    assignedIds: { maker: 'founder' },
  });
  assert.equal(state.phase, 'developing');
  assert.equal(DEV_PHASE_DURATION_SEC, 45);

  // Advancing 10 seconds progresses development
  const mid = advanceSimulation(state, 10, () => 0.99);
  assert.ok(mid.monthElapsedSec >= 10);
  assert.ok(mid.activeProjects[0].progress > 15);

  // Skip immediately completes release & settlement and returns to decision phase for Month 2
  const skipped = skipDevelopmentPhase(mid, () => 0.5);
  assert.equal(skipped.month, 2);
  assert.equal(skipped.phase, 'decision');
  assert.equal(skipped.products.length, 1);
  assert.equal(skipped.history.length, 1);
});

test('Improvement 2: Dev interventions cap at 2 and apply snack & bugfix trade-offs', () => {
  let state = createInitialGameState('food', 'キッチン社', '佐藤', null, true);
  state = hireCandidate(state, 'm01');
  state = {
    ...state,
    members: state.members.map((m) => (m.isFounder ? m : { ...m, fatigue: 50, loyalty: 70 })),
  };
  state = startProject(state, {
    slotIndex: 0,
    name: '極みラーメン',
    axisAId: 'ramen',
    axisBId: 'lineup',
    assignedIds: { maker: 'm01' },
  });
  state = advanceSimulation(state, 15, () => 0.99);
  assert.equal(state.devInterventionsLeft, 2);

  // 1st intervention: snack (-15 cash, fatigue -16, loyalty +3)
  const cashBefore = state.cash;
  state = useDevIntervention(state, 'snack');
  assert.equal(state.devInterventionsLeft, 1);
  assert.equal(state.cash, cashBefore - 15);
  const m01AfterSnack = state.members.find((m) => m.id === 'm01')!;
  assert.equal(m01AfterSnack.fatigue, 34);
  assert.equal(m01AfterSnack.loyalty, 73);

  // 2nd intervention: bugfix (progress -10, bugRisk reduced)
  const progBefore = state.activeProjects[0].progress;
  const riskBefore = state.bugRisk;
  state = useDevIntervention(state, 'bugfix');
  assert.equal(state.devInterventionsLeft, 0);
  assert.ok(state.activeProjects[0].progress < progBefore);
  assert.ok(state.bugRisk < riskBefore);

  // 3rd intervention is blocked
  const cashAfter2 = state.cash;
  state = useDevIntervention(state, 'snack');
  assert.equal(state.cash, cashAfter2);
  assert.equal(state.devInterventionsLeft, 0);
});

test('Improvement 3: 2 named competitors share 100% market share with player and update on settlement', () => {
  let state = createInitialGameState('media', 'メディア社', '高橋', null, true);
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

  // Lower loyalty & test Raise (+loyalty, -cash, +salary) and Special Leave (+loyalty, restingMonths=1)
  state = {
    ...state,
    members: state.members.map((m) => (m.id === 'm01' ? { ...m, loyalty: 40, fatigue: 60 } : m)),
  };
  const salaryBefore = state.members.find((m) => m.id === 'm01')!.salary;
  state = giveMemberRaise(state, 'm01');
  assert.equal(state.members.find((m) => m.id === 'm01')!.salary, salaryBefore + 6);
  assert.equal(state.members.find((m) => m.id === 'm01')!.loyalty, 62);

  state = giveMemberRest(state, 'm01');
  assert.equal(state.members.find((m) => m.id === 'm01')!.restingMonths, 1);
  assert.equal(state.members.find((m) => m.id === 'm01')!.loyalty, 80);

  // Test risky dilemma accident branch deterministically
  const dilemma = CHOICE_EVENTS.find((e) => e.id === 'd01_tech_debt')!;
  const riskyChoice = dilemma.choices[1];
  const withEvent = { ...state, pendingEvent: dilemma, activeModal: 'event' as const };
  const accidentResult = resolveEventChoice(withEvent, riskyChoice, () => 0.05); // < 0.35 -> accident
  assert.equal(accidentResult.pendingEventOutcome?.wasAccident, true);
  assert.ok(accidentResult.members.find((m) => m.id === 'm01')!.loyalty < 80);

  // Test rival poaching & transfer boosts rival devSpeed and updates news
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

test('v1 save compatibility: migrates legacy v1 save cleanly without losing progress', () => {
  // Simulate a v1 save object that lacks phase, loyalty, competitors, marketShare, burnRate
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
    stage: 'seed' as const,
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
  assert.equal(migrated.companyName, 'テストカンパニー');
  assert.equal(migrated.month, 4);
  assert.equal(migrated.phase, 'decision');
  assert.equal(migrated.competitors.length, 2);
  assert.equal(
    migrated.playerMarketShare + migrated.competitors[0].marketShare + migrated.competitors[1].marketShare,
    100,
  );
  assert.equal(migrated.members[0].loyalty, 100);
  assert.equal(migrated.members[1].loyalty, 84); // steady default
  assert.equal(calculateMoMGrowthRate(migrated), 40);

  // Also test export/import round-trip
  const exported = exportSaveString(migrated);
  const imported = importSaveString(exported);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.state.companyName, 'テストカンパニー');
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
  assert.equal(getMaxProjectSlots({ ...state, stage: 'expansion' }), 2);

  state = startProject(state, {
    slotIndex: 0,
    name: 'コスメ便',
    axisAId: 'cosme',
    axisBId: 'subbox',
    assignedIds: { maker: 'founder' },
  });
  const pastMs = Date.now() - 10_000;
  const compensated = applyOfflineTimeCompensation({ ...state, lastSavedAt: pastMs }, Date.now(), () => 0.99);
  assert.ok(compensated.monthElapsedSec >= 9);

  const relRes = completeProjectRelease(state, state.activeProjects[0], () => 0.9);
  assert.equal(relRes.released.reviews.length, 3);

  const broke = processMonthlySettlement({ ...state, cash: 2 }, () => 0.5);
  assert.equal(broke.activeModal, 'gameover');
});
