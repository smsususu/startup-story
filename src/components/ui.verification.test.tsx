import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BottomHudBar } from './BottomHudBar';
import { MenuHubModal } from './modals/MenuHubModal';
import { MonthlySettlementModal } from './modals/EventAndResultModals';
import { ManagementModal } from './modals/ManagementModal';
import { ApprovalQueueModal } from './modals/ApprovalQueueModal';
import {
  createInitialGameState,
  launchNewBusiness,
  processMonthlySettlement,
  resolveApprovalItem,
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
