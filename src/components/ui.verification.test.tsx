import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BottomHudBar } from './BottomHudBar';
import { GuideBar } from './GuideBar';
import { StatusBar } from './StatusBar';
import { MenuHubModal } from './modals/MenuHubModal';
import {
  AnnualUnlockModal,
  GameOverModal,
  HeadhuntJoinModal,
  IpoReviewModal,
  MonthlySettlementModal,
} from './modals/EventAndResultModals';
import { WeeklyReportModal } from './modals/WeeklyReportModal';
import { ManagementModal } from './modals/ManagementModal';
import { ApprovalQueueModal } from './modals/ApprovalQueueModal';
import { FinanceModal } from './modals/FinanceModal';
import { HelpModal } from './modals/HelpAndSettingsModals';
import { RecruitModal } from './modals/RecruitModal';
import { TeamModal } from './modals/TeamModal';
import { PortfolioView } from './PortfolioView';
import { SetupScreen } from './SetupScreen';
import {
  advanceWeek,
  appointDirector,
  attemptHeadhuntCandidate,
  beginDevelopmentPhase,
  closeCurrentModal,
  createInitialGameState,
  evaluateIpoReview,
  executePitch,
  getAvailableCandidates,
  getCompanyBankUnderwriting,
  getPitchOptions,
  hireCandidate,
  launchNewBusiness,
  processMonthlySettlement,
  refreshAcquisitionMarket,
  requestAcquisitionApproval,
  requestBankLoanApproval,
  resolveApprovalItem,
  startProject,
  syncActiveBusinessMirrors,
} from '../game/engine';
import { ApprovalQueueItem, GameState } from '../game/types';

const noop = () => {};

function makeApprovalItem(id: string, kind: ApprovalQueueItem['kind'] = 'large_investment'): ApprovalQueueItem {
  return {
    id,
    kind,
    title: kind === 'company_crisis' ? '【全社危機】全社的なSNS炎上' : `大型投資起案 ${id}`,
    description: '検証用の決裁案件です。',
    urgency: kind === 'company_crisis' ? 'high' : 'normal',
    createdMonth: 24,
    reasonBadge: kind === 'company_crisis' ? '全社危機' : '大型投資',
    options: [
      {
        id: 'opt_a',
        label: '即時対応（費用発生）',
        hint: '現金-200万・評判維持',
        cashDelta: -200,
        outcomeText: '即時対応を実行しました。',
      },
      {
        id: 'opt_b',
        label: '慎重に調査してから対応',
        hint: '費用なし・評判やや低下',
        reputationDelta: -0.2,
        outcomeText: '調査の上で対応しました。',
      },
    ],
  };
}

function renderBadgeMarkup(state: GameState) {
  const hudHtml = renderToStaticMarkup(
    React.createElement(BottomHudBar, {
      state,
      onOpenMenu: noop,
      onOpenPortfolio: noop,
    }),
  );
  const menuHtml = renderToStaticMarkup(
    React.createElement(MenuHubModal, {
      state,
      onClose: noop,
      onSelectDestination: noop,
    }),
  );
  return { hudHtml, menuHtml };
}

test('UI Verification 1: Unresolved approval badges appear with exact count on bottom-right Menu button and inside Menu item, and disappear at 0', () => {
  const base = createInitialGameState('saas', 'バッジ検証社', 'アキラ', null, true);

  // 0件: neither badge should render
  const zeroState: GameState = { ...base, approvalQueue: [] };
  const zeroRender = renderBadgeMarkup(zeroState);
  assert.equal(
    zeroRender.hudHtml.includes('data-testid="menu-approval-badge"'),
    false,
    'Menu button badge must NOT render when approvalQueue is empty',
  );
  assert.equal(
    zeroRender.menuHtml.includes('data-testid="menu-item-approval-badge"'),
    false,
    'Menu item approval badge must NOT render when approvalQueue is empty',
  );

  // 1件: both badges must render with exact count "1"
  const item1 = makeApprovalItem('ap_1');
  const oneState: GameState = { ...base, approvalQueue: [item1] };
  const oneRender = renderBadgeMarkup(oneState);
  assert.match(
    oneRender.hudHtml,
    /data-testid="menu-approval-badge"[^>]*>1<\/span>/,
    'Bottom-right Menu button badge must display "1" when 1 approval is pending',
  );
  assert.match(
    oneRender.menuHtml,
    /data-testid="menu-item-approval-badge"[^>]*>1<\/span>/,
    'Menu approval item badge must display "1" when 1 approval is pending',
  );

  // 3件: both badges must render with exact count "3"
  const threeState: GameState = {
    ...base,
    approvalQueue: [makeApprovalItem('ap_1'), makeApprovalItem('ap_2'), makeApprovalItem('ap_3')],
  };
  const threeRender = renderBadgeMarkup(threeState);
  assert.match(
    threeRender.hudHtml,
    /data-testid="menu-approval-badge"[^>]*>3<\/span>/,
    'Bottom-right Menu button badge must display "3" when 3 approvals are pending',
  );
  assert.match(
    threeRender.menuHtml,
    /data-testid="menu-item-approval-badge"[^>]*>3<\/span>/,
    'Menu approval item badge must display "3" when 3 approvals are pending',
  );

  // Resolve back to 0 -> both badges must disappear again
  const resolvedToZero = resolveApprovalItem(oneState, item1.id, item1.options[1].id);
  assert.equal(resolvedToZero.approvalQueue.length, 0);
  const afterResolveRender = renderBadgeMarkup(resolvedToZero);
  assert.equal(
    afterResolveRender.hudHtml.includes('data-testid="menu-approval-badge"'),
    false,
    'Menu button badge must disappear after resolving the last approval',
  );
  assert.equal(
    afterResolveRender.menuHtml.includes('data-testid="menu-item-approval-badge"'),
    false,
    'Menu item approval badge must disappear after resolving the last approval',
  );
});

test('UI Verification 2: Media cross-referral synergy displays "シナジー効果" and boosted customer count in both MonthlySettlementModal and ManagementModal PL', () => {
  const base = createInitialGameState('saas', 'シナジー表示社', 'ミナ', null, true);
  let multi = launchNewBusiness({ ...base, month: 50, cash: 5000, fame: 40 }, 'media');
  multi = syncActiveBusinessMirrors({
    ...multi,
    businesses: multi.businesses.map((b) =>
      b.type === 'media'
        ? { ...b, customers: 600, reputation: 4.2 }
        : { ...b, customers: 150, reputation: 4.0 },
    ),
  });

  const settled = processMonthlySettlement(multi, () => 0.9);
  const rec = settled.pendingSettlement;
  assert.ok(rec, 'Monthly settlement record must exist');
  const referralCount = rec!.totalMediaReferralCustomers ?? 0;
  assert.ok(referralCount > 0, `Expected positive referral count, got ${referralCount}`);
  const expectedCountText = `+${referralCount.toLocaleString()}人`;

  // 1. MonthlySettlementModal (月次決算・報告モーダル)
  const settlementHtml = renderToStaticMarkup(
    React.createElement(MonthlySettlementModal, {
      state: settled,
      onClose: noop,
    }),
  );
  assert.ok(
    settlementHtml.includes('data-testid="settlement-synergy-card"'),
    'MonthlySettlementModal must render the synergy card',
  );
  assert.ok(
    settlementHtml.includes('シナジー効果'),
    'MonthlySettlementModal must clearly display "シナジー効果"',
  );
  assert.ok(
    settlementHtml.includes(expectedCountText),
    `MonthlySettlementModal must display boosted customer count (${expectedCountText})`,
  );

  // 2. ManagementModal (月次・経営情報の最新簡易PLカード)
  const managementHtml = renderToStaticMarkup(
    React.createElement(ManagementModal, {
      state: settled,
      onClose: noop,
    }),
  );
  assert.ok(
    managementHtml.includes('data-testid="management-pl-synergy-row"'),
    'ManagementModal latest PL card must include a dedicated synergy effect row',
  );
  assert.ok(
    managementHtml.includes('シナジー効果'),
    'ManagementModal latest PL card must clearly display "シナジー効果"',
  );
  assert.ok(
    managementHtml.includes(expectedCountText),
    `ManagementModal latest PL card must display boosted customer count (${expectedCountText})`,
  );
});

test('UI Verification 3: Triggered Company-Wide Crisis flows into badges and renders selectable response options in ApprovalQueueModal', () => {
  const base = createInitialGameState('saas', '危機UI検証社', 'レン', null, true);
  let scaled = launchNewBusiness({ ...base, month: 50, cash: 4000, fame: 45 }, 'ec');
  scaled = syncActiveBusinessMirrors({
    ...scaled,
    lastCompanyCrisisMonth: -99,
    approvalQueue: [],
    businesses: scaled.businesses.map((b) => ({ ...b, customers: 500, reputation: 4.0 })),
  });

  const settled = processMonthlySettlement(scaled, () => 0.01);
  const crisis = settled.approvalQueue.find((item) => item.kind === 'company_crisis');
  assert.ok(crisis, 'Company-Wide Crisis must be queued during settlement');

  // Badges reflect the queued crisis
  const { hudHtml, menuHtml } = renderBadgeMarkup(settled);
  const expectedCount = String(settled.approvalQueue.length);
  assert.match(
    hudHtml,
    new RegExp(`data-testid="menu-approval-badge"[^>]*>${expectedCount}</span>`),
    'Bottom-right Menu button badge must reflect queued crisis count',
  );
  assert.match(
    menuHtml,
    new RegExp(`data-testid="menu-item-approval-badge"[^>]*>${expectedCount}</span>`),
    'Menu item approval badge must reflect queued crisis count',
  );

  // ApprovalQueueModal renders the crisis card and every option button
  const approvalHtml = renderToStaticMarkup(
    React.createElement(ApprovalQueueModal, {
      state: settled,
      onClose: noop,
      onResolveApproval: noop,
      onDismissOutcome: noop,
      onAppointDirector: noop,
      onDismissDirector: noop,
      onUpdateDirectorSettings: noop,
      onLaunchBusiness: noop,
      onSellBusiness: noop,
      onOpenFinance: noop,
    }),
  );
  assert.ok(
    approvalHtml.includes('data-testid="approval-item-company_crisis"'),
    'ApprovalQueueModal must render the company_crisis item',
  );
  assert.ok(
    approvalHtml.includes(crisis!.title),
    'ApprovalQueueModal must display the crisis title',
  );
  for (const opt of crisis!.options) {
    assert.ok(
      approvalHtml.includes(`data-testid="approval-opt-${opt.id}"`),
      `ApprovalQueueModal must render option button for ${opt.id}`,
    );
    assert.ok(
      approvalHtml.includes(opt.label),
      `ApprovalQueueModal must display option label "${opt.label}"`,
    );
  }
});

test('UI Verification 4: MonthlySettlementModal displays Director actions and budget usage in both summary callout and details tab', () => {
  const base = createInitialGameState('saas', '部長報告UI検証社', 'コウ', null, true);
  const cand = getAvailableCandidates(base)[0];
  let state = hireCandidate({ ...base, cash: 4000 }, cand.id);
  const emp = state.members.find((m) => !m.isFounder)!;

  state = syncActiveBusinessMirrors({
    ...state,
    month: 18,
    businesses: [
      {
        ...state.businesses[0],
        customers: 600,
        lastMonthRevenue: 900,
        reputation: 4.1,
      },
    ],
  });
  state = appointDirector(state, state.businesses[0].id, emp.id, 'balanced', 100);

  // Move to next month -> auto-dev -> complete 4 weeks & settle
  const nextMonth = closeCurrentModal(processMonthlySettlement(state, () => 0.9));
  let cur = beginDevelopmentPhase(nextMonth, () => 0.25);
  for (let w = 0; w < 4 && cur.month === nextMonth.month; w++) {
    cur = advanceWeek(cur, () => 0.9);
  }
  const settled = cur.pendingSettlement ? cur : processMonthlySettlement(cur, () => 0.9);
  const report = settled.pendingSettlement?.directorReports?.[0];
  assert.ok(report, 'Settled state must contain a Director Monthly Report');

  // 1. Summary tab shows Director Report callout & budget ratio
  const summaryHtml = renderToStaticMarkup(
    React.createElement(MonthlySettlementModal, {
      state: settled,
      onClose: noop,
    }),
  );
  assert.ok(
    summaryHtml.includes('data-testid="settlement-jump-director-reports"'),
    'Summary tab must render the Director Monthly Report callout banner',
  );
  assert.ok(
    summaryHtml.includes(`予算${report!.budgetSpent}/${report!.budgetCap}万`),
    'Summary callout must display exact director budget usage',
  );

  // 2. Details tab shows full Director Monthly Report with director name, planned project, and budget usage
  const detailsHtml = renderToStaticMarkup(
    React.createElement(MonthlySettlementModal, {
      state: settled,
      onClose: noop,
      initialTab: 'details',
    }),
  );
  assert.ok(
    detailsHtml.includes('data-testid="director-monthly-report"'),
    'Details tab must render the director-monthly-report card',
  );
  assert.ok(
    detailsHtml.includes(report!.directorName),
    'Director report UI must display the appointed director name',
  );
  assert.ok(
    detailsHtml.includes(report!.plannedProjectName!),
    'Director report UI must display the auto-planned project name',
  );
  assert.ok(
    detailsHtml.includes(`予算 ${report!.budgetSpent}/${report!.budgetCap}万`),
    'Director report UI must display budgetSpent/budgetCap',
  );
});

test('UI Verification 5: VC pitch equity dilution and Bank Loan non-dilution reflect accurately in FinanceModal and Company Summary (ManagementModal & PortfolioView)', () => {
  let state = createInitialGameState('saas', '持株UI検証社', 'サキ', null, true);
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

  const renderEquityScreens = (s: GameState) => ({
    financeHtml: renderToStaticMarkup(
      React.createElement(FinanceModal, {
        state: s,
        onClose: noop,
        onSelectAdPlan: noop,
        onExecutePitch: noop,
        onRequestBankLoan: noop,
        onOpenApproval: noop,
      }),
    ),
    managementHtml: renderToStaticMarkup(
      React.createElement(ManagementModal, {
        state: s,
        onClose: noop,
      }),
    ),
    portfolioHtml: renderToStaticMarkup(
      React.createElement(PortfolioView, {
        state: s,
        onClose: noop,
        onSelectBusiness: noop,
        onLaunchBusiness: noop,
        onOpenApproval: noop,
      }),
    ),
  });

  // 1. Before financing: 100.0% across all 3 views
  const initialScreens = renderEquityScreens(state);
  assert.ok(initialScreens.financeHtml.includes('100.0%'), 'FinanceModal must show 100.0% initially');
  assert.ok(initialScreens.managementHtml.includes('100.0%'), 'ManagementModal summary must show 100.0% initially');
  assert.ok(initialScreens.portfolioHtml.includes('100.0%'), 'PortfolioView summary must show 100.0% initially');

  // 2. After VC pitch: all 3 views reflect exact diluted founderEquityPct
  const largeOpt = getPitchOptions(state).find((o) => o.id === 'large')!;
  const afterVc = executePitch(state, 'large');
  const expectedVcText = `${afterVc.founderEquityPct.toFixed(1)}%`;
  assert.equal(afterVc.founderEquityPct, largeOpt.equityAfterPct);
  assert.notEqual(expectedVcText, '100.0%');

  const vcScreens = renderEquityScreens(afterVc);
  assert.match(
    vcScreens.financeHtml,
    new RegExp(`data-testid="founder-equity-value"[^>]*>${expectedVcText.replace('.', '\\.')}</div>`),
    `FinanceModal must display diluted equity ${expectedVcText}`,
  );
  assert.ok(
    vcScreens.managementHtml.includes(expectedVcText),
    `ManagementModal company summary must display diluted equity ${expectedVcText}`,
  );
  assert.ok(
    vcScreens.portfolioHtml.includes(expectedVcText),
    `PortfolioView company summary must display diluted equity ${expectedVcText}`,
  );

  // 3. After Bank Loan approval: all 3 views still display the exact same equity (zero dilution)
  const offer = getCompanyBankUnderwriting(afterVc).offers.find((o) => o.eligible)!;
  const reqLoan = requestBankLoanApproval(afterVc, offer.id);
  const loanItem = reqLoan.approvalQueue.find((i) => i.kind === 'bank_loan')!;
  const afterLoan = resolveApprovalItem(reqLoan, loanItem.id, `approve_loan_${offer.tier}`);
  assert.equal(afterLoan.founderEquityPct, afterVc.founderEquityPct);

  const loanScreens = renderEquityScreens(afterLoan);
  assert.match(
    loanScreens.financeHtml,
    new RegExp(`data-testid="founder-equity-value"[^>]*>${expectedVcText.replace('.', '\\.')}</div>`),
    `FinanceModal must keep equity at ${expectedVcText} after Bank Loan`,
  );
  assert.ok(
    loanScreens.managementHtml.includes(expectedVcText),
    `ManagementModal summary must keep equity at ${expectedVcText} after Bank Loan`,
  );
  assert.ok(
    loanScreens.portfolioHtml.includes(expectedVcText),
    `PortfolioView summary must keep equity at ${expectedVcText} after Bank Loan`,
  );
});

test('UI Verification 6: Business unlock notification renders in AnnualUnlockModal, GuideBar, BottomHudBar, and MenuHubModal', () => {
  const base = createInitialGameState('saas', '開放通知UI社', 'ミサキ', null, true);
  // Settle Month 48 -> Year 5 unlock (2nd business)
  const settledY5 = processMonthlySettlement(
    { ...base, month: 48, cash: 5000, activeModal: null, eventQueue: [] },
    () => 0.9,
  );
  assert.equal(settledY5.pendingAnnualUnlock?.year, 5);

  // 1. AnnualUnlockModal communicates 5th-year 2nd business unlock
  const unlockModalHtml = renderToStaticMarkup(
    React.createElement(AnnualUnlockModal, {
      state: settledY5,
      onClose: noop,
    }),
  );
  assert.ok(unlockModalHtml.includes('data-testid="annual-unlock-modal"'));
  assert.ok(unlockModalHtml.includes('5年目突入'));
  assert.ok(unlockModalHtml.includes('第2事業'));

  // 2. Once in Year 5 decision phase with enough cash -> GuideBar, BottomHudBar, and MenuHubModal notify player
  let readyY5 = settledY5;
  while (readyY5.activeModal !== null) readyY5 = closeCurrentModal(readyY5);
  readyY5 = { ...readyY5, cash: 2000, approvalQueue: [] };

  const guideHtml = renderToStaticMarkup(
    React.createElement(GuideBar, {
      state: readyY5,
      onOpenModal: noop,
      onOpenPortfolio: noop,
    }),
  );
  const hudHtml = renderToStaticMarkup(
    React.createElement(BottomHudBar, {
      state: readyY5,
      onOpenMenu: noop,
      onOpenPortfolio: noop,
    }),
  );
  const menuHtml = renderToStaticMarkup(
    React.createElement(MenuHubModal, {
      state: readyY5,
      onClose: noop,
      onSelectDestination: noop,
    }),
  );

  assert.ok(guideHtml.includes('新規事業'), 'GuideBar must display new business unlock prompt');
  assert.ok(hudHtml.includes('新規可'), 'BottomHudBar must show 新規可 indicator when new business can launch');
  assert.ok(menuHtml.includes('新規可!'), 'MenuHubModal must highlight portfolio item with 新規可!');
});

test('UI Verification 7: IpoReviewModal renders both Approved (Owner & Board-led) and Failed screens accurately including <34% penalty and Continue button', () => {
  const base = createInitialGameState('saas', '上場画面UI社', 'リョウ', null, true);

  // 1. Passing Owner IPO (equity 65%)
  const strongState = syncActiveBusinessMirrors({
    ...base,
    month: 120,
    cash: 12000,
    fame: 600,
    stage: 'expansion',
    founderEquityPct: 65,
    businesses: [
      {
        ...base.businesses[0],
        customers: 8000,
        reputation: 4.8,
        marketShare: 70,
        lastMonthRevenue: 5500,
      },
    ],
  });
  const passReview = evaluateIpoReview(strongState);
  assert.equal(passReview.ipoApproved, true);

  const passHtml = renderToStaticMarkup(
    React.createElement(IpoReviewModal, {
      state: { ...strongState, pendingIpoReview: passReview },
      onChooseExit: noop,
      onContinueEndless: noop,
    }),
  );
  assert.ok(passHtml.includes('data-testid="ipo-review-modal"'));
  assert.ok(passHtml.includes('全事業評価額'));
  assert.ok(passHtml.includes('全社ブランド'));
  assert.ok(passHtml.includes('65.0%'));
  assert.ok(passHtml.includes('+5点'));
  assert.ok(passHtml.includes('オーナーIPO達成'));

  // 2. Failing IPO with <34% equity penalty (-12点) and active Continue Endless button
  const weakState = syncActiveBusinessMirrors({
    ...base,
    month: 120,
    cash: 1200,
    fame: 50,
    founderEquityPct: 26,
    businesses: [
      {
        ...base.businesses[0],
        customers: 180,
        reputation: 3.0,
        marketShare: 10,
        lastMonthRevenue: 180,
      },
    ],
  });
  const failReview = evaluateIpoReview(weakState);
  assert.equal(failReview.ipoApproved, false);
  assert.equal(failReview.equityScoreDelta, -12);

  const failHtml = renderToStaticMarkup(
    React.createElement(IpoReviewModal, {
      state: { ...weakState, pendingIpoReview: failReview },
      onChooseExit: noop,
      onContinueEndless: noop,
    }),
  );
  assert.ok(failHtml.includes('26.0%'));
  assert.ok(failHtml.includes('-12点'), 'Failed IPO modal must display -12点 penalty for equity < 34%');
  assert.ok(failHtml.includes('IPO基準未達'), 'Failed IPO modal must show IPO基準未達 state');
  assert.ok(
    failHtml.includes('継続経営する（11年目以降へ）'),
    'Failed IPO modal must render endless continuation button',
  );
});

test('UI Verification 8: GameOverModal renders 黒字倒産 notice with positive netProfit when cash runs out while profitable', () => {
  const base = createInitialGameState('saas', '黒字倒産UI社', 'マコト', null, true);
  const setup = syncActiveBusinessMirrors({
    ...base,
    month: 10,
    cash: 10,
    businesses: [
      {
        ...base.businesses[0],
        customers: 1200,
        reputation: 4.2,
        retentionRate: 85,
        accountsReceivable: 0,
        adPlanId: 'none',
        products: [
          {
            id: 'prod_kuroji_ui',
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
          ...base.businesses[0].members,
          {
            id: 'emp_kuroji_ui',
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
            appearance: base.businesses[0].members[0].appearance,
            restingMonths: 0,
          },
        ],
      },
    ],
  });

  const bankrupt = processMonthlySettlement(setup, () => 0.9);
  assert.equal(bankrupt.activeModal, 'gameover');
  const netProfit = bankrupt.pendingSettlement!.netProfit;
  assert.ok(netProfit > 0 && bankrupt.pendingSettlement!.endingCash <= 0);

  const html = renderToStaticMarkup(
    React.createElement(GameOverModal, {
      state: bankrupt,
      onRestart: noop,
    }),
  );
  assert.ok(html.includes('黒字倒産（現金ショート）'), 'GameOverModal must show 黒字倒産 title');
  assert.ok(html.includes('data-testid="kuroji-tosan-notice"'), 'GameOverModal must render kuroji-tosan-notice');
  assert.ok(
    html.includes(`+${netProfit.toLocaleString()}万円`),
    'GameOverModal must display the positive monthly operating profit',
  );
});

test('UI Verification 9: Turn-based StatusBar (week display, no speed toggles), BottomHudBar (Menu + Next Week + 4 Weeks), and WeeklyReportModal render accurately', () => {
  let state = createInitialGameState('saas', 'ターンUI検証社', 'ミナト', null, true);
  state = startProject(state, {
    slotIndex: 0,
    name: '週次クラウド',
    axisAId: 'task',
    axisBId: 'smb',
    assignedIds: { maker: 'founder' },
  });

  // 1. StatusBar shows Year/Month/Week & Decision Phase with ZERO realtime speed buttons (1x/2x/4x/高速)
  const statusHtml = renderToStaticMarkup(
    React.createElement(StatusBar, {
      state,
      muted: false,
      onToggleMute: noop,
    }),
  );
  const statusPlain = statusHtml.replace(/<!-- -->/g, '');
  assert.ok(statusPlain.includes('data-testid="date-week-readout"'), 'StatusBar must render date-week readout');
  assert.ok(statusPlain.includes('1年1月') && statusPlain.includes('第1週'), 'StatusBar must render Year/Month/Week');
  assert.ok(statusPlain.includes('判断フェーズ'), 'StatusBar must indicate Decision Phase');
  assert.equal(statusPlain.includes('2x'), false, 'StatusBar must NOT render speed buttons');
  assert.equal(statusPlain.includes('4x'), false, 'StatusBar must NOT render speed buttons');

  // 2. BottomHudBar renders Menu + Next Week + 4 Weeks buttons alongside active business summary
  const hudHtml = renderToStaticMarkup(
    React.createElement(BottomHudBar, {
      state,
      onOpenMenu: noop,
      onOpenPortfolio: noop,
      onNextWeek: noop,
      onAdvanceFourWeeks: noop,
    }),
  );
  assert.ok(hudHtml.includes('data-testid="open-menu-btn"'));
  assert.ok(hudHtml.includes('data-testid="next-week-btn"'));
  assert.ok(hudHtml.includes('次の週へ'));
  assert.ok(hudHtml.includes('data-testid="advance-4weeks-btn"'));
  assert.ok(hudHtml.includes('4週'));

  // 3. WeeklyReportModal renders revenue, customer delta, project progress, and close CTA
  const afterW1 = advanceWeek(state, () => 0.99);
  assert.equal(afterW1.activeModal, 'weekly_report');
  const reportHtml = renderToStaticMarkup(
    React.createElement(WeeklyReportModal, {
      state: afterW1,
      onClose: noop,
    }),
  );
  assert.ok(reportHtml.includes('data-testid="weekly-report-modal"'));
  assert.ok(reportHtml.includes('1年1月 第1週の結果'));
  assert.ok(reportHtml.includes('週次レポート'));
  assert.ok(reportHtml.includes('週次クラウド'));
  assert.ok(reportHtml.includes('data-testid="weekly-progress-section"'));
  assert.ok(reportHtml.includes('data-testid="weekly-report-close-btn"'));
});

test('UI Verification 10: SetupScreen enforces 1-step Media-first startup without business selector, and SetupScreen / GuideBar / HelpModal display Media synergy guidance', () => {
  // 1. SetupScreen: no 4-type selector buttons, shows Media starting info + start CTA
  const setupHtml = renderToStaticMarkup(
    React.createElement(SetupScreen, {
      carryOver: null,
      onBack: noop,
      onConfirmStart: noop,
    }),
  );
  assert.equal(setupHtml.includes('select-first-biz-saas'), false, 'SetupScreen must NOT show SaaS business selector');
  assert.equal(setupHtml.includes('select-first-biz-food'), false, 'SetupScreen must NOT show Food business selector');
  assert.equal(setupHtml.includes('select-first-biz-ec'), false, 'SetupScreen must NOT show EC business selector');
  assert.ok(setupHtml.includes('data-testid="media-start-info"'), 'SetupScreen must show Media start info card');
  assert.ok(setupHtml.includes('data-testid="setup-start-media-btn"'), 'SetupScreen must show Media start button');
  assert.ok(setupHtml.includes('最初の事業はメディア事業です'));
  assert.ok(setupHtml.includes('送客シナジー'));

  // 2. GuideBar on initial Media startup
  const mediaState = createInitialGameState('media', 'メディアガイド社', 'ミナト', null, true);
  const guideHtml = renderToStaticMarkup(
    React.createElement(GuideBar, {
      state: mediaState,
      onOpenModal: noop,
      onOpenPortfolio: noop,
    }),
  );
  assert.ok(guideHtml.includes('メディア事業'), 'Initial GuideBar must explain Media start');

  // 3. HelpModal includes Media-first synergy card
  const helpHtml = renderToStaticMarkup(React.createElement(HelpModal, { onClose: noop }));
  assert.ok(helpHtml.includes('data-testid="help-media-start-card"'), 'HelpModal must show Media start card');
  assert.ok(helpHtml.includes('メディア事業') && helpHtml.includes('送客シナジー'));

  // 4. Launch-ready check: GameOverModal still renders X share button intact
  const gameOverHtml = renderToStaticMarkup(
    React.createElement(GameOverModal, {
      state: { ...mediaState, activeModal: 'gameover' },
      onRestart: noop,
    }),
  );
  assert.ok(gameOverHtml.includes('data-testid="share-x-gameover"'), 'GameOverModal must keep X share button intact');
});

test('UI Verification 11: PortfolioView M&A Market, ApprovalQueueModal M&A financial preview, PMI badges, and HelpModal M&A guide render accurately', () => {
  let state = createInitialGameState('media', '買収UI検証社', 'ミナト', null, true);
  state = {
    ...state,
    month: 30,
    cash: 12000,
    economyCycle: { phase: 'recession', monthsRemaining: 12, nextPhase: 'normal' },
  };
  state = refreshAcquisitionMarket(state, () => 0.35);
  const cand = state.acquisitionMarket![0];
  assert.ok(cand);

  // 1. PortfolioView displays Acquisition Market with recession bargain badge & candidate card
  const portfolioHtml = renderToStaticMarkup(
    React.createElement(PortfolioView, {
      state,
      onClose: noop,
      onSelectBusiness: noop,
      onLaunchBusiness: noop,
      onRequestAcquisition: noop,
      onOpenApproval: noop,
    }),
  );
  assert.ok(portfolioHtml.includes('data-testid="acquisition-market-section"'));
  assert.ok(portfolioHtml.includes('買収市場（M&amp;A）'));
  assert.ok(portfolioHtml.includes('不況の買い時'));
  assert.ok(portfolioHtml.includes(cand.targetName));

  // 2. ApprovalQueueModal displays M&A financial preview (price, cash, remaining cash, projected customers & revenue)
  const queued = requestAcquisitionApproval(state, cand.id);
  const approvalHtml = renderToStaticMarkup(
    React.createElement(ApprovalQueueModal, {
      state: queued,
      initialTab: 'pending',
      onClose: noop,
      onResolveApproval: noop,
      onDismissOutcome: noop,
      onAppointDirector: noop,
      onDismissDirector: noop,
      onUpdateDirectorSettings: noop,
      onLaunchBusiness: noop,
      onSellBusiness: noop,
      onOpenFinance: noop,
    }),
  );
  assert.ok(approvalHtml.includes('data-testid="acquisition-approval-preview"'));
  assert.ok(approvalHtml.includes('買収価格'));
  assert.ok(approvalHtml.includes('手元現金'));
  assert.ok(approvalHtml.includes('買収後残現金'));
  assert.ok(approvalHtml.includes('見込み月商'));

  // 3. After approving M&A, PortfolioView displays PMI badge & ApprovalQueueModal directors tab allows immediate appointment
  const maItem = queued.approvalQueue.find((i) => i.kind === 'acquisition')!;
  const afterBuy = resolveApprovalItem(queued, maItem.id, maItem.options[0].id);

  const postPortfolioHtml = renderToStaticMarkup(
    React.createElement(PortfolioView, {
      state: afterBuy,
      onClose: noop,
      onSelectBusiness: noop,
      onLaunchBusiness: noop,
      onRequestAcquisition: noop,
      onOpenApproval: noop,
    }),
  );
  assert.ok(postPortfolioHtml.includes(`data-testid="pmi-badge-${cand.type}"`));
  assert.ok(postPortfolioHtml.includes('統合調整中'));

  const directorsHtml = renderToStaticMarkup(
    React.createElement(ApprovalQueueModal, {
      state: afterBuy,
      initialTab: 'directors',
      onClose: noop,
      onResolveApproval: noop,
      onDismissOutcome: noop,
      onAppointDirector: noop,
      onDismissDirector: noop,
      onUpdateDirectorSettings: noop,
      onLaunchBusiness: noop,
      onSellBusiness: noop,
      onOpenFinance: noop,
    }),
  );
  assert.ok(directorsHtml.includes('買収事業！今すぐ事業部長を任命する'));

  // 4. HelpModal includes M&A guidance card
  const helpHtml = renderToStaticMarkup(React.createElement(HelpModal, { onClose: noop }));
  assert.ok(helpHtml.includes('data-testid="help-ma-card"'));
  assert.ok(helpHtml.includes('買収市場（M&amp;A）と統合摩擦（PMI）'));
});

test('UI Verification 12: Headhunting renders silhouette rumors, unlocked legendary cards, low-rep rejection banner, HeadhuntJoinModal, TeamModal LEGEND badge, and HelpModal card', () => {
  // 1. Fresh state: all 4 legendary candidates appear as silhouette rumors in RecruitModal
  const fresh = createInitialGameState('media', 'ヘッドハントUI社', 'ミナト', null, true);
  const lockedRecruitHtml = renderToStaticMarkup(
    React.createElement(RecruitModal, {
      state: fresh,
      onClose: noop,
      onHire: noop,
      onHeadhunt: noop,
      onDismissHeadhuntRejection: noop,
    }),
  );
  assert.ok(lockedRecruitHtml.includes('data-testid="headhunt-section"'));
  assert.ok(lockedRecruitHtml.includes('data-testid="headhunt-locked-lh_kurokawa"'));
  assert.ok(lockedRecruitHtml.includes('未解禁 · 業界の噂'));
  assert.ok(lockedRecruitHtml.includes('？？？'));

  // 2. Unlocked state with low reputation -> shows unlocked card AND rejection banner after failed offer
  const unlockedLowRep = syncActiveBusinessMirrors({
    ...fresh,
    month: 26,
    cash: 2500,
    totalRevenueAccum: 3500,
    businesses: [{ ...fresh.businesses[0], reputation: 3.1 }],
  });
  const afterReject = attemptHeadhuntCandidate(unlockedLowRep, 'lh_kurokawa');
  const rejectHtml = renderToStaticMarkup(
    React.createElement(RecruitModal, {
      state: afterReject,
      onClose: noop,
      onHire: noop,
      onHeadhunt: noop,
      onDismissHeadhuntRejection: noop,
    }),
  );
  assert.ok(rejectHtml.includes('data-testid="headhunt-card-lh_kurokawa"'));
  assert.ok(rejectHtml.includes('黒川 ジン'));
  assert.ok(rejectHtml.includes('元メガテック伝説CTO'));
  assert.ok(rejectHtml.includes('data-testid="headhunt-rejection-banner"'));
  assert.ok(rejectHtml.includes('オファー辞退'));

  // 3. Raising reputation and hiring opens HeadhuntJoinModal and displays LEGEND badge in TeamModal
  const highRep = syncActiveBusinessMirrors({
    ...afterReject,
    businesses: [{ ...afterReject.businesses[0], reputation: 4.0 }],
  });
  const hired = attemptHeadhuntCandidate(highRep, 'lh_kurokawa');
  const joinHtml = renderToStaticMarkup(
    React.createElement(HeadhuntJoinModal, {
      state: hired,
      onClose: noop,
    }),
  );
  assert.ok(joinHtml.includes('data-testid="headhunt-join-modal"'));
  assert.ok(joinHtml.includes('伝説級人材・入社決定！'));
  assert.ok(joinHtml.includes('黒川 ジン'));
  assert.ok(joinHtml.includes('知名度 +25'));

  const teamHtml = renderToStaticMarkup(
    React.createElement(TeamModal, {
      state: closeCurrentModal(hired),
      onClose: noop,
      onRaiseMember: noop,
      onRestMember: noop,
      onDismissMember: noop,
    }),
  );
  assert.ok(teamHtml.includes('data-testid="team-legend-badge-lh_kurokawa"'));
  assert.ok(teamHtml.includes('元メガテック伝説CTO'));

  // 4. HelpModal includes Headhunting guidance card
  const helpHtml = renderToStaticMarkup(React.createElement(HelpModal, { onClose: noop }));
  assert.ok(helpHtml.includes('data-testid="help-headhunt-card"'));
  assert.ok(helpHtml.includes('ヘッドハンティング（伝説級人材）'));
});





