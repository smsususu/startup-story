import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Lock,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import { canAcquireCandidate, getIntegrationStatus } from '../../game/acquisition';
import {
  BUSINESS_UNIT_NAMES,
  BUSINESS_UNLOCK_YEARS,
  COMPANY_TYPES,
  MAX_BUSINESSES,
  RECEIVABLE_DESC,
} from '../../game/data/companyTypes';
import {
  BUDGET_CAP_PRESETS,
  DIRECTOR_POLICY_META,
  getBusinessDirectorMember,
  getDirectorCandidates,
  getDirectorStats,
} from '../../game/directors';
import {
  calculateBusinessSalePrice,
  getBusinessMaturity,
  getMaxBusinessCount,
  getNextBusinessLaunchCost,
  getNextBusinessUnlockYear,
  getUnopenedBusinessTypes,
} from '../../game/engine';
import { CompanyTypeId, DirectorPolicy, GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';

interface ApprovalQueueModalProps {
  state: GameState;
  initialTab?: 'pending' | 'directors' | 'portfolio_ops';
  onClose: () => void;
  onResolveApproval: (itemId: string, optionId: string) => void;
  onDismissOutcome: () => void;
  onAppointDirector: (
    businessId: string,
    memberId: string,
    policy?: DirectorPolicy,
    budgetCap?: number,
  ) => void;
  onDismissDirector: (businessId: string) => void;
  onUpdateDirectorSettings: (
    businessId: string,
    settings: { policy?: DirectorPolicy; budgetCap?: number; paused?: boolean },
  ) => void;
  onLaunchBusiness: (type: CompanyTypeId) => void;
  onSellBusiness: (businessId: string) => void;
  onOpenFinance: () => void;
}

type ApprovalTab = 'pending' | 'directors' | 'portfolio_ops';

const POLICIES: DirectorPolicy[] = ['conservative', 'balanced', 'aggressive'];

export function ApprovalQueueModal({
  state,
  initialTab,
  onClose,
  onResolveApproval,
  onDismissOutcome,
  onAppointDirector,
  onDismissDirector,
  onUpdateDirectorSettings,
  onLaunchBusiness,
  onSellBusiness,
  onOpenFinance,
}: ApprovalQueueModalProps) {
  const defaultTab: ApprovalTab =
    initialTab ?? (state.approvalQueue.length > 0 ? 'pending' : 'directors');
  const [tab, setTab] = useState<ApprovalTab>(defaultTab);
  const [pickingBizId, setPickingBizId] = useState<string | null>(null);
  const [confirmSellBizId, setConfirmSellBizId] = useState<string | null>(null);

  const isDecision = state.phase === 'decision';
  const pendingCount = state.approvalQueue.length;
  const canPitch = state.month >= state.pitchAvailableMonth;
  const maxBiz = getMaxBusinessCount(state);
  const unopened = getUnopenedBusinessTypes(state);
  const launchCost = getNextBusinessLaunchCost(state);
  const nextUnlockYear = getNextBusinessUnlockYear(state);
  const canOpenSlot = state.businesses.length < maxBiz && unopened.length > 0;

  return (
    <ModalFrame
      title="社長決裁キュー"
      subtitle={`全社現金 ${Math.round(state.cash).toLocaleString()}万円 · 未処理 ${pendingCount}件`}
      headerBg="#7c2d12"
      onClose={onClose}
    >
      <div data-testid="approval-queue-modal" className="flex flex-col gap-3">
        {/* 3-Tab Navigation */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-stone-200 border-2 border-[#1e1b18] rounded-lg">
          <button
            type="button"
            data-testid="approval-tab-pending"
            onClick={() => setTab('pending')}
            className={`min-h-[38px] px-1 rounded text-[12px] font-extrabold whitespace-nowrap transition-colors ${
              tab === 'pending'
                ? 'bg-[#1e1b18] text-amber-300'
                : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            未処理決裁{pendingCount > 0 ? `(${pendingCount})` : ''}
          </button>
          <button
            type="button"
            data-testid="approval-tab-directors"
            onClick={() => setTab('directors')}
            className={`min-h-[38px] px-1 rounded text-[12px] font-extrabold whitespace-nowrap transition-colors ${
              tab === 'directors'
                ? 'bg-[#1e1b18] text-amber-300'
                : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            部長・予算・方針
          </button>
          <button
            type="button"
            data-testid="approval-tab-portfolio"
            onClick={() => setTab('portfolio_ops')}
            className={`min-h-[38px] px-1 rounded text-[12px] font-extrabold whitespace-nowrap transition-colors ${
              tab === 'portfolio_ops'
                ? 'bg-[#1e1b18] text-amber-300'
                : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            新規・売却
          </button>
        </div>

        {/* Last Approval Outcome Feedback */}
        {state.lastApprovalOutcome && (
          <div
            data-testid="approval-outcome-banner"
            className="p-2.5 bg-emerald-50 border-2 border-emerald-700 rounded-lg text-[12px] flex flex-col gap-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-emerald-950 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {state.lastApprovalOutcome.title}
              </span>
              <button
                type="button"
                onClick={onDismissOutcome}
                className="text-[11px] font-bold text-emerald-800 underline shrink-0"
              >
                閉じる
              </button>
            </div>
            <p className="text-stone-800 leading-snug">{state.lastApprovalOutcome.outcomeText}</p>
            {state.lastApprovalOutcome.deltas.length > 0 && (
              <div className="font-num font-bold text-emerald-900">
                {state.lastApprovalOutcome.deltas.join(' / ')}
              </div>
            )}
          </div>
        )}

        {/* TAB 1: PENDING APPROVALS (Large Investments, Company Crises, Director Crises, Pitch/IPO links) */}
        {tab === 'pending' && (
          <div className="flex flex-col gap-2.5">
            {state.approvalQueue.length === 0 ? (
              <div
                data-testid="approval-empty-state"
                className="p-3 bg-stone-50 border-2 border-stone-300 rounded-lg text-[12px] text-stone-700 flex flex-col gap-1.5"
              >
                <div className="font-extrabold text-[13px] text-[#1e1b18] flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  現在、未処理の重要決裁はありません
                </div>
                <p className="leading-relaxed">
                  部長に委任した事業の軽微な出来事は部長が自動処理して月次報告へ記載します。
                  手元現金の20%超または500万円超の大型投資、銀行融資の最終承認、全社級危機、部長の引き抜き危機のみがここに起案されます。
                </p>
              </div>
            ) : (
              state.approvalQueue.map((item) => (
                <div
                  key={item.id}
                  data-testid={`approval-item-${item.kind}`}
                  className={`pixel-panel p-3 rounded-lg flex flex-col gap-2 ${
                    item.urgency === 'high'
                      ? 'bg-red-50/90'
                      : item.kind === 'bank_loan'
                        ? 'bg-indigo-50/80'
                        : 'bg-[#fdfbf7]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-extrabold text-[14px] text-[#1e1b18] leading-snug">
                      {item.title}
                    </div>
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 border border-[#1e1b18] whitespace-nowrap shrink-0 ${
                        item.urgency === 'high'
                          ? 'bg-red-600 text-white'
                          : item.kind === 'bank_loan'
                            ? 'bg-indigo-700 text-white'
                            : 'bg-amber-300 text-[#1e1b18]'
                      }`}
                    >
                      {item.reasonBadge}
                    </span>
                  </div>
                  <p className="text-[12px] text-stone-700 leading-relaxed">{item.description}</p>
                  {item.kind === 'acquisition' && item.acquisitionPreview && (() => {
                    const prev = item.acquisitionPreview;
                    const cfg = COMPANY_TYPES[prev.type];
                    const cashAfter = Math.round(state.cash) - prev.price;
                    return (
                      <div
                        data-testid="acquisition-approval-preview"
                        className="p-2.5 bg-indigo-50/80 border border-indigo-400 rounded-md flex flex-col gap-1.5 text-[11px]"
                      >
                        <div className="font-extrabold text-indigo-950">
                          買収試算（{BUSINESS_UNIT_NAMES[prev.type]} · {prev.originLabel}）
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 text-center">
                          <div className="p-1 bg-white border border-indigo-200 rounded">
                            <div className="text-[10px] text-stone-500">買収価格</div>
                            <div className="font-num font-extrabold text-[13px] text-indigo-950">
                              {prev.price.toLocaleString()}万
                            </div>
                          </div>
                          <div className="p-1 bg-white border border-indigo-200 rounded">
                            <div className="text-[10px] text-stone-500">手元現金</div>
                            <div className="font-num font-extrabold text-[13px] text-[#1e1b18]">
                              {Math.round(state.cash).toLocaleString()}万
                            </div>
                          </div>
                          <div className="p-1 bg-white border border-indigo-200 rounded">
                            <div className="text-[10px] text-stone-500">買収後残現金</div>
                            <div
                              className={`font-num font-extrabold text-[13px] ${
                                cashAfter < 0 ? 'text-red-700' : 'text-emerald-700'
                              }`}
                            >
                              {cashAfter.toLocaleString()}万
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 text-center">
                          <div className="p-1 bg-white border border-stone-200 rounded">
                            <div className="text-[10px] text-stone-500">見込み{cfg.customerLabel}</div>
                            <div className="font-num font-bold text-[12px] text-[#1e1b18]">
                              +{prev.customers.toLocaleString()}{cfg.customerUnit}
                            </div>
                          </div>
                          <div className="p-1 bg-white border border-stone-200 rounded">
                            <div className="text-[10px] text-stone-500">見込み月商</div>
                            <div className="font-num font-bold text-[12px] text-emerald-800">
                              約{prev.estimatedMonthlyRevenue.toLocaleString()}万
                            </div>
                          </div>
                          <div className="p-1 bg-white border border-stone-200 rounded">
                            <div className="text-[10px] text-stone-500">引継社員 / 評判</div>
                            <div className="font-num font-bold text-[12px] text-[#1e1b18]">
                              {prev.memberCount}名 · ★{prev.reputation.toFixed(1)}
                            </div>
                          </div>
                        </div>
                        <div className="text-indigo-950 font-bold">
                          相場連動：{prev.economyPriceNote}
                        </div>
                        <div className="text-stone-700">
                          ※統合直後は{prev.integrationMonths}ヶ月の摩擦期間あり（買収直後から部長任命で2倍速安定化）
                        </div>
                      </div>
                    );
                  })()}
                  <div className="flex flex-col gap-1.5 pt-1">
                    {item.options.map((opt) => {
                      const needCash = opt.cashDelta && opt.cashDelta < 0 ? Math.abs(opt.cashDelta) : 0;
                      const unaffordable = needCash > state.cash;
                      const maCheck = opt.acquisitionOffer
                        ? canAcquireCandidate(state, opt.acquisitionOffer.candidate)
                        : { ok: true };
                      const maBlocked = Boolean(opt.acquisitionOffer && !maCheck.ok);
                      const disabled = unaffordable || maBlocked;
                      const disabledReason = maBlocked
                        ? state.businesses.length >= MAX_BUSINESSES
                          ? '（事業枠満杯）'
                          : '（買収不可）'
                        : unaffordable
                          ? '（現金不足）'
                          : '';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={disabled}
                          data-testid={`approval-opt-${opt.id}`}
                          onClick={() => onResolveApproval(item.id, opt.id)}
                          className={`pixel-btn w-full text-left p-2.5 rounded-lg transition-colors ${
                            disabled
                              ? 'bg-stone-200 text-stone-500'
                              : opt.acquisitionOffer
                                ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-950'
                                : opt.bankLoanOffer
                                  ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-950'
                                  : opt.cashDelta && opt.cashDelta < 0
                                    ? 'bg-amber-100 hover:bg-amber-200 text-[#1e1b18]'
                                    : 'bg-white hover:bg-stone-100 text-[#1e1b18]'
                          }`}
                        >
                          <div className="text-[13px] font-extrabold">
                            {opt.label}
                            {disabledReason}
                          </div>
                          <div className="text-[11px] text-stone-700 mt-0.5">
                            {maBlocked && maCheck.reason ? maCheck.reason : opt.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}

            {/* Quick Executive Shortcuts for Pitch (Item 5) & IPO/M&A (Item 8) */}
            <div className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2">
              <div className="text-[12px] font-extrabold text-stone-700">
                その他の社長専決事項（ピッチ・IPO）
              </div>
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <div>
                  <div className="font-extrabold text-[#1e1b18]">資金調達ピッチ</div>
                  <div className="text-[11px] text-stone-600">
                    {canPitch
                      ? '現在ピッチ可能です（投資家へ資金調達を提案）'
                      : `次回ピッチ可能：${state.pitchAvailableMonth}ヶ月目`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenFinance}
                  className={`pixel-btn min-h-[36px] px-3 rounded text-[12px] font-extrabold whitespace-nowrap shrink-0 ${
                    canPitch ? 'bg-amber-400 text-[#1e1b18]' : 'bg-stone-100 text-stone-700'
                  }`}
                >
                  調達画面へ
                </button>
              </div>
              <div className="border-t border-stone-200 pt-1.5 text-[11px] text-stone-600 flex items-center justify-between">
                <span>IPO審査（10年目12月末） / 買収提示（8年目〜）</span>
                <span className="font-num font-bold text-[#1e1b18]">
                  現在 {Math.floor((state.month - 1) / 12) + 1}年目{((state.month - 1) % 12) + 1}月
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DIRECTORS, POLICIES & BUDGET CAPS (Items 2, 3, 7) */}
        {tab === 'directors' && (
          <div className="flex flex-col gap-3">
            <div className="text-[11px] text-stone-700 bg-amber-50 border border-amber-400 rounded px-2.5 py-1.5 leading-snug">
              成熟条件（運営12ヶ月以上・PMF規模の顧客＆月商）を満たした事業、または<strong>買収（M&A）で組み込んだ事業（即座に任命可）</strong>に部長を任命できます。買収事業の統合摩擦も部長任命で2倍速に安定化します。
            </div>

            {state.businesses.map((biz, idx) => {
              const cfg = COMPANY_TYPES[biz.type];
              const maturity = getBusinessMaturity(state, biz.id);
              const dirMember = getBusinessDirectorMember(biz);
              const dirStats = dirMember ? getDirectorStats(dirMember) : null;
              const pmi = getIntegrationStatus(biz);
              const isPicking = pickingBizId === biz.id;
              const candidates = isPicking ? getDirectorCandidates(state, biz.id) : [];

              return (
                <div
                  key={biz.id}
                  data-testid={`director-card-${biz.type}`}
                  className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2.5"
                >
                  {/* Business Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="px-1.5 py-0.5 text-[11px] font-extrabold text-white border border-[#1e1b18] shrink-0"
                        style={{ backgroundColor: cfg.accentColor }}
                      >
                        第{idx + 1}事業
                      </span>
                      <span className="text-[14px] font-extrabold truncate" style={{ color: cfg.accentDark }}>
                        {biz.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-extrabold text-stone-700 whitespace-nowrap shrink-0">
                      {dirMember
                        ? biz.delegationPaused
                          ? '手動一時停止'
                          : '部長委任中'
                        : '手動運営'}
                    </span>
                  </div>

                  {pmi.active && (
                    <div
                      className={`px-2 py-1 rounded border text-[11px] font-bold ${
                        pmi.hasDirector
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                          : 'bg-amber-50 border-amber-500 text-amber-950'
                      }`}
                    >
                      {pmi.label} — {pmi.hasDirector ? '評判悪化を防止・安定化2倍速中' : '部長を任命すると安定化が2倍速に！'}
                    </div>
                  )}

                  {/* Appointed Director View */}
                  {dirMember && dirStats ? (
                    <div className="flex flex-col gap-2">
                      <div className="p-2 bg-white border border-stone-300 rounded flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-extrabold text-[#1e1b18]">
                            {dirMember.name} 部長 · {dirStats.styleLabel}
                          </span>
                          <span
                            className={`font-num text-[11px] font-extrabold ${
                              dirStats.loyaltyRisk === 'high'
                                ? 'text-red-700'
                                : dirStats.loyaltyRisk === 'medium'
                                  ? 'text-amber-800'
                                  : 'text-emerald-700'
                            }`}
                          >
                            忠誠度 {dirMember.loyalty}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-600 font-num">
                          判断力 {dirStats.judgment} · 専門性 {dirStats.specialty} · 月給 {dirMember.salary}万
                        </div>
                        <div className="text-[11px] text-stone-700">{dirStats.styleTendency}</div>
                        {dirStats.loyaltyRisk !== 'low' && (
                          <div
                            className={`text-[11px] font-bold flex items-center gap-1 mt-0.5 ${
                              dirStats.loyaltyRisk === 'high' ? 'text-red-700' : 'text-amber-800'
                            }`}
                          >
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            {dirStats.loyaltyRiskLabel}
                          </div>
                        )}
                      </div>

                      {/* Delegation Pause/Resume Toggle */}
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          data-testid={`toggle-pause-${biz.type}`}
                          onClick={() =>
                            onUpdateDirectorSettings(biz.id, { paused: !biz.delegationPaused })
                          }
                          className={`pixel-btn flex-1 min-h-[36px] px-2 rounded text-[12px] font-extrabold flex items-center justify-center gap-1 ${
                            biz.delegationPaused
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-100 text-[#1e1b18]'
                          }`}
                        >
                          {biz.delegationPaused ? (
                            <>
                              <PlayCircle className="w-4 h-4" />
                              委任を再開する
                            </>
                          ) : (
                            <>
                              <PauseCircle className="w-4 h-4" />
                              一時的に手動へ戻す
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          data-testid={`replace-director-${biz.type}`}
                          onClick={() => setPickingBizId(isPicking ? null : biz.id)}
                          className="pixel-btn min-h-[36px] px-2.5 bg-white text-[#1e1b18] rounded text-[12px] font-extrabold whitespace-nowrap"
                        >
                          交代
                        </button>
                        <button
                          type="button"
                          data-testid={`dismiss-director-${biz.type}`}
                          onClick={() => {
                            setPickingBizId(null);
                            onDismissDirector(biz.id);
                          }}
                          className="pixel-btn min-h-[36px] px-2 bg-red-50 text-red-800 rounded text-[12px] font-extrabold flex items-center gap-0.5 whitespace-nowrap"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                          解任
                        </button>
                      </div>

                      {/* Policy Selector (Item 7) */}
                      <div className="flex flex-col gap-1">
                        <div className="text-[11px] font-extrabold text-stone-700">
                          事業方針：{DIRECTOR_POLICY_META[biz.directorPolicy].label}（{DIRECTOR_POLICY_META[biz.directorPolicy].shortDesc}）
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {POLICIES.map((pol) => {
                            const active = biz.directorPolicy === pol;
                            return (
                              <button
                                key={pol}
                                type="button"
                                data-testid={`policy-${biz.type}-${pol}`}
                                onClick={() => onUpdateDirectorSettings(biz.id, { policy: pol })}
                                className={`min-h-[36px] px-2 border-2 border-[#1e1b18] rounded text-[12px] font-extrabold transition-colors ${
                                  active
                                    ? 'bg-amber-400 text-[#1e1b18]'
                                    : 'bg-white text-stone-700 hover:bg-stone-100'
                                }`}
                              >
                                {DIRECTOR_POLICY_META[pol].label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Monthly Budget Cap (Item 3) */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-extrabold text-stone-700 flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5 text-amber-700" />
                            月次予算上限（厳守）
                          </span>
                          <span
                            data-testid={`budget-cap-val-${biz.type}`}
                            className="font-num font-extrabold text-[13px] text-[#1e1b18]"
                          >
                            {biz.monthlyBudgetCap.toLocaleString()}万円/月
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {BUDGET_CAP_PRESETS.map((cap) => {
                            const selected = biz.monthlyBudgetCap === cap;
                            return (
                              <button
                                key={cap}
                                type="button"
                                data-testid={`budget-${biz.type}-${cap}`}
                                onClick={() => onUpdateDirectorSettings(biz.id, { budgetCap: cap })}
                                className={`min-h-[32px] px-2 border border-[#1e1b18] rounded font-num text-[11px] font-extrabold ${
                                  selected
                                    ? 'bg-[#1e1b18] text-amber-300'
                                    : 'bg-white text-stone-700 hover:bg-stone-100'
                                }`}
                              >
                                {cap}万
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Unappointed Business: Maturity Gate or Appoint Trigger */
                    <div className="flex flex-col gap-2">
                      {maturity && !maturity.eligible ? (
                        <div
                          data-testid={`maturity-locked-${biz.type}`}
                          className="p-2.5 bg-stone-100 border border-stone-300 rounded text-[12px] text-stone-700 flex flex-col gap-1.5"
                        >
                          <div className="font-extrabold text-[#1e1b18] flex items-center gap-1">
                            <Lock className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                            成熟条件未達のため部長を任命できません
                          </div>
                          <div className="text-[11px] font-num flex flex-col gap-0.5 text-stone-700">
                            {maturity.unmetReasons.map((reason) => (
                              <div key={reason}>・未達：{reason}</div>
                            ))}
                          </div>
                          <button
                            type="button"
                            disabled
                            data-testid={`appoint-btn-${biz.type}`}
                            className="pixel-btn min-h-[36px] px-3 bg-stone-300 text-stone-600 rounded text-[12px] font-extrabold"
                          >
                            事業部長を任命する（条件未達）
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid={`appoint-btn-${biz.type}`}
                          onClick={() => setPickingBizId(isPicking ? null : biz.id)}
                          className="pixel-btn min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[13px] font-extrabold flex items-center justify-center gap-1.5"
                        >
                          <UserCheck className="w-4 h-4" />
                          {isPicking
                            ? '候補一覧を閉じる'
                            : biz.acquiredViaMa
                              ? '買収事業！今すぐ事業部長を任命する'
                              : '成熟達成！事業部長を任命する'}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Candidate Picker (Non-founder members, same business first, transfer allowed) */}
                  {isPicking && maturity?.eligible && (
                    <div
                      data-testid={`director-candidates-${biz.type}`}
                      className="p-2.5 bg-amber-50/70 border-2 border-[#1e1b18] rounded-lg flex flex-col gap-2"
                    >
                      <div className="text-[12px] font-extrabold text-[#1e1b18]">
                        部長候補を選択（創業者以外 · 自事業優先／他事業から異動可）
                      </div>
                      {candidates.length === 0 ? (
                        <div className="text-[12px] text-stone-700">
                          任命できる一般メンバーがいません。「採用」から仲間を増やしましょう。
                        </div>
                      ) : (
                        candidates.map((entry) => (
                          <div
                            key={entry.member.id}
                            className="p-2 bg-white border border-stone-300 rounded flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-[13px] font-extrabold text-[#1e1b18]">
                                {entry.member.name} · {entry.stats.styleLabel}
                              </div>
                              <span className="text-[11px] font-bold text-stone-600 shrink-0">
                                {entry.isSameBusiness
                                  ? '当事業所属'
                                  : `${entry.sourceBusinessName}より異動`}
                              </span>
                            </div>
                            <div className="font-num text-[11px] text-stone-700 flex flex-wrap gap-x-2">
                              <span>判断力 {entry.stats.judgment}</span>
                              <span>専門性 {entry.stats.specialty}</span>
                              <span
                                className={
                                  entry.stats.loyaltyRisk === 'high'
                                    ? 'text-red-700 font-bold'
                                    : entry.stats.loyaltyRisk === 'medium'
                                      ? 'text-amber-800 font-bold'
                                      : 'text-emerald-700 font-bold'
                                }
                              >
                                忠誠度 {entry.member.loyalty}（{entry.stats.loyaltyRiskLabel}）
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-600">
                              {entry.stats.styleTendency}
                            </div>
                            <button
                              type="button"
                              disabled={entry.isCurrentDirectorHere}
                              data-testid={`pick-director-${entry.member.id}`}
                              onClick={() => {
                                onAppointDirector(biz.id, entry.member.id);
                                setPickingBizId(null);
                              }}
                              className={`pixel-btn min-h-[36px] px-3 rounded text-[12px] font-extrabold ${
                                entry.isCurrentDirectorHere
                                  ? 'bg-stone-200 text-stone-500'
                                  : 'bg-[#1e1b18] text-amber-300 hover:bg-stone-800'
                              }`}
                            >
                              {entry.isCurrentDirectorHere
                                ? '現在の事業部長'
                                : entry.isSameBusiness
                                  ? `${entry.member.name}を部長に任命`
                                  : `${entry.member.name}を異動して部長に任命`}
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: NEW BUSINESS LAUNCH & 2ND+ BUSINESS SALE/WITHDRAWAL (Item 1) */}
        {tab === 'portfolio_ops' && (
          <div className="flex flex-col gap-3">
            {/* Launch New Business */}
            <div className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-extrabold flex items-center gap-1">
                  <PlusCircle className="w-4 h-4 text-emerald-700" />
                  新規事業の開始
                </span>
                <span className="text-[11px] text-stone-600 font-bold">
                  開放：{BUSINESS_UNLOCK_YEARS.slice(1).join('・')}年目
                </span>
              </div>

              {unopened.length === 0 ? (
                <div className="text-[12px] text-emerald-900 bg-emerald-50 border border-emerald-400 rounded p-2 font-bold flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  全4事業を開放・運営中です。
                </div>
              ) : !canOpenSlot ? (
                <div className="text-[12px] text-stone-700 bg-stone-100 border border-stone-300 rounded p-2">
                  第{state.businesses.length + 1}事業は <strong>{nextUnlockYear}年目</strong> に開放されます（初期投資{' '}
                  <strong className="font-num">{launchCost.toLocaleString()}万円</strong>）。
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {unopened.map((typeId) => {
                    const cfg = COMPANY_TYPES[typeId];
                    const affordable = isDecision && state.cash >= launchCost;
                    return (
                      <div
                        key={typeId}
                        className="p-2.5 bg-white border border-stone-300 rounded flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-[13px]" style={{ color: cfg.accentDark }}>
                            {BUSINESS_UNIT_NAMES[typeId]}
                          </span>
                          <span className="text-[11px] text-stone-600">
                            {cfg.axisALabel}×{cfg.axisBLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-600">{RECEIVABLE_DESC[typeId]}</div>
                        <button
                          type="button"
                          disabled={!affordable}
                          onClick={() => onLaunchBusiness(typeId)}
                          className="pixel-btn min-h-[36px] px-3 rounded text-white text-[12px] font-extrabold mt-0.5"
                          style={{ backgroundColor: affordable ? cfg.accentColor : '#a8a29e' }}
                        >
                          {!isDecision
                            ? '判断フェーズで開始可'
                            : state.cash < launchCost
                              ? `現金不足（必要${launchCost.toLocaleString()}万）`
                              : `初期投資 ${launchCost.toLocaleString()}万円で開始`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sell / Withdraw 2nd+ Business (Confirmed Q4) */}
            <div className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2">
              <div className="text-[13px] font-extrabold flex items-center gap-1">
                <Building2 className="w-4 h-4 text-rose-700" />
                事業の撤退・売却（第2事業以降）
              </div>
              <div className="text-[11px] text-stone-600 leading-snug">
                第2事業以降は撤退・売却して売却益を全社現金へ組み入れられます（第1事業は会社の主力として保護されます）。
              </div>

              {state.businesses.map((biz, idx) => {
                const cfg = COMPANY_TYPES[biz.type];
                const salePrice = calculateBusinessSalePrice(biz, state);
                const confirming = confirmSellBizId === biz.id;
                return (
                  <div
                    key={biz.id}
                    data-testid={`sell-row-${biz.type}`}
                    className="p-2.5 bg-white border border-stone-300 rounded flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-extrabold" style={{ color: cfg.accentDark }}>
                        第{idx + 1}事業：{biz.name}
                      </span>
                      {biz.isPrimary ? (
                        <span className="text-[11px] font-bold text-stone-500">主力事業（売却不可）</span>
                      ) : (
                        <span className="font-num text-[12px] font-extrabold text-emerald-700">
                          査定額 +{salePrice.toLocaleString()}万
                        </span>
                      )}
                    </div>
                    {!biz.isPrimary && (
                      confirming ? (
                        <div className="p-2 bg-red-50 border border-red-400 rounded flex flex-col gap-1.5">
                          <div className="text-[11px] font-bold text-red-900 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            本当に「{biz.name}」を売却しますか？（所属メンバー・顧客は終了し、現金+{salePrice.toLocaleString()}万を獲得）
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmSellBizId(null)}
                              className="pixel-btn min-h-[34px] bg-white text-[#1e1b18] rounded text-[12px] font-extrabold"
                            >
                              キャンセル
                            </button>
                            <button
                              type="button"
                              data-testid={`confirm-sell-${biz.type}`}
                              disabled={!isDecision}
                              onClick={() => {
                                onSellBusiness(biz.id);
                                setConfirmSellBizId(null);
                              }}
                              className="pixel-btn min-h-[34px] bg-red-600 text-white rounded text-[12px] font-extrabold"
                            >
                              売却を確定する
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid={`sell-biz-${biz.type}`}
                          disabled={!isDecision}
                          onClick={() => setConfirmSellBizId(biz.id)}
                          className="pixel-btn min-h-[36px] px-3 bg-rose-50 hover:bg-rose-100 text-rose-900 rounded text-[12px] font-extrabold"
                        >
                          {isDecision
                            ? `売却・撤退を検討（+${salePrice.toLocaleString()}万円）`
                            : '判断フェーズで売却可能'}
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ModalFrame>
  );
}
