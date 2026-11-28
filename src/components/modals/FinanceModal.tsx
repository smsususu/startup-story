import { AD_PLANS, COMPANY_TYPES, OFFICE_LEVELS } from '../../game/data/companyTypes';
import { STAGE_META } from '../../game/data/texts';
import {
  PitchOption,
  calculateMoMGrowthRate,
  calculateRunway,
  calculateValuation,
  getActiveBusiness,
  getCompanyBankUnderwriting,
  getMilestoneProgressPct,
  getMonthlyFixedCost,
  getPitchOptions,
  getTotalAccountsReceivable,
  isAdPlanUnlocked,
} from '../../game/engine';
import {
  ECONOMY_CYCLE_META,
  getEconomyForecastText,
  getEquityControlStatus,
  getMonthlyLoanObligationPreview,
  getTotalDebt,
} from '../../game/realism';
import { GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';

interface FinanceModalProps {
  state: GameState;
  onClose: () => void;
  onSelectAdPlan: (adPlanId: string) => void;
  onExecutePitch: (optionId: PitchOption['id']) => void;
  onRequestBankLoan: (offerId: string) => void;
  onOpenApproval: () => void;
}

export function FinanceModal({
  state,
  onClose,
  onSelectAdPlan,
  onExecutePitch,
  onRequestBankLoan,
  onOpenApproval,
}: FinanceModalProps) {
  const activeBiz = getActiveBusiness(state);
  const cfg = COMPANY_TYPES[state.companyType];
  const fixed = getMonthlyFixedCost(state);
  const runway = calculateRunway(state);
  const valuation = calculateValuation(state);
  const momGrowth = calculateMoMGrowthRate(state);
  const milestonePct = getMilestoneProgressPct(state);
  const totalAR = getTotalAccountsReceivable(state);
  const canPitch = state.month >= state.pitchAvailableMonth;
  const pitchOptions = getPitchOptions(state);
  const officeInfo = OFFICE_LEVELS.find((o) => o.level === state.officeLevel) ?? OFFICE_LEVELS[0];
  const stageInfo = STAGE_META[state.stage] ?? STAGE_META.seed;

  const equityPct = state.founderEquityPct ?? 100;
  const controlInfo = getEquityControlStatus(equityPct);
  const econPhase = state.economyCycle?.phase ?? 'normal';
  const econMeta = ECONOMY_CYCLE_META[econPhase];
  const econForecast = state.economyCycle ? getEconomyForecastText(state.economyCycle) : null;

  const totalDebt = getTotalDebt(state);
  const loanPreview = getMonthlyLoanObligationPreview(state.bankLoans);
  const underwriting = getCompanyBankUnderwriting(state);
  const hasPendingLoanApproval = state.approvalQueue.some((item) => item.kind === 'bank_loan');

  return (
    <ModalFrame
      title="全社財務・広告・資金調達"
      subtitle={`全社ステージ：${stageInfo.name} · 全社評価額 ${valuation.toLocaleString()}万円`}
      headerBg="#b45309"
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        {/* Financial Snapshot */}
        <section className="pixel-panel p-3 rounded-lg flex flex-col gap-2">
          <h3 className="text-[14px] font-extrabold">全社キャッシュフロー＆固定費</h3>
          <div className="grid grid-cols-2 gap-2 text-[13px]">
            <div className="bg-stone-50 border border-stone-200 rounded p-2">
              <div className="text-[12px] text-stone-600">全社現金（手元）</div>
              <div className="font-num text-[16px] font-bold">{Math.round(state.cash).toLocaleString()}万円</div>
            </div>
            <div className="bg-sky-50 border border-sky-300 rounded p-2">
              <div className="text-[12px] text-sky-900">売掛金（翌月入金）</div>
              <div className="font-num text-[15px] font-bold text-sky-950">
                +{totalAR.toLocaleString()}万円
              </div>
            </div>
            <div className="bg-stone-50 border border-stone-200 rounded p-2">
              <div className="text-[12px] text-stone-600">現金ランウェイ</div>
              <div
                className={`font-num text-[15px] font-bold ${
                  runway.isProfitable ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {runway.isProfitable
                  ? '黒字推移'
                  : `あと${runway.months?.toFixed(1)}ヶ月 (-${runway.netBurn}万/月)`}
              </div>
            </div>
            <div className="bg-stone-50 border border-stone-200 rounded p-2">
              <div className="text-[12px] text-stone-600">全社前月比成長率</div>
              <div
                className={`font-num text-[15px] font-bold ${
                  momGrowth !== null && momGrowth >= 0 ? 'text-emerald-700' : 'text-stone-700'
                }`}
              >
                {momGrowth === null ? '計測中' : `${momGrowth >= 0 ? '+' : ''}${momGrowth}%`}
              </div>
            </div>
          </div>
          <div className="text-[12px] text-stone-700 flex flex-col gap-0.5 pt-1 border-t border-stone-200 font-num">
            <div>
              全社人件費 <strong>{fixed.salaries}万</strong>（給与{fixed.baseSalaries}万＋社保15% {fixed.socialInsurance}万）
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>全社家賃 {fixed.rent}万</span>
              <span>全社広告費 {fixed.adCost}万</span>
              <span>固定費計 {fixed.total}万/月</span>
            </div>
            {totalDebt > 0 && (
              <div className="text-indigo-900 font-bold">
                融資返済目安：利息{loanPreview.monthlyInterest}万(費用)＋元本{loanPreview.monthlyPrincipal}万(現金減)／残高{totalDebt.toLocaleString()}万
              </div>
            )}
          </div>
          <div className="text-[12px] text-stone-600">
            操作中：{activeBiz.name}（{officeInfo.name} · {cfg.retentionLabel} {state.retentionRate}%）
          </div>
        </section>

        {/* Founder Equity Ratio & Economy Cycle Card */}
        <section
          data-testid="founder-equity-card"
          className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-extrabold">創業者持株比率＆景気サイクル</h3>
            <span
              className={`px-1.5 py-0.5 border border-[#1e1b18] text-[11px] font-extrabold ${
                econPhase === 'boom'
                  ? 'bg-emerald-100 text-emerald-950'
                  : econPhase === 'recession'
                    ? 'bg-rose-100 text-rose-950'
                    : 'bg-stone-100 text-stone-800'
              }`}
            >
              景気：{econMeta.label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div
              className={`p-2 rounded border ${
                controlInfo.status === 'minority'
                  ? 'bg-red-50 border-red-500 text-red-900'
                  : controlInfo.status === 'majority'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                    : 'bg-amber-50 border-amber-500 text-amber-950'
              }`}
            >
              <div className="text-[11px] font-bold">創業者持株比率</div>
              <div data-testid="founder-equity-value" className="font-num text-[17px] font-extrabold">
                {equityPct.toFixed(1)}%
              </div>
              <div className="text-[11px] font-bold">{controlInfo.label}</div>
            </div>
            <div className="p-2 rounded border border-stone-300 bg-stone-50">
              <div className="text-[11px] font-bold text-stone-600">景気の影響</div>
              <div className="text-[12px] font-extrabold text-[#1e1b18] mt-0.5 leading-snug">
                {econMeta.desc}
              </div>
              {econForecast && (
                <div className="text-[11px] font-bold text-amber-800 mt-0.5">{econForecast}</div>
              )}
            </div>
          </div>

          <div className="text-[11px] text-stone-700 leading-snug">
            ※VC調達（株式発行）を行うと持株比率が下がり（希薄化）、34%未満でIPO審査減点＆取締役会主導IPOに分岐します。銀行融資では持株比率は減りません。
          </div>
        </section>

        {/* Bank Loan Section (Parallel to VC Pitch, Zero Dilution, Routed to Approval Queue) */}
        <section
          data-testid="bank-loan-section"
          className="pixel-panel p-3 rounded-lg bg-indigo-50/40 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-extrabold text-indigo-950">
              銀行融資（株式希薄化なし・毎月返済）
            </h3>
            <span className="font-num text-[11px] font-extrabold px-1.5 py-0.5 bg-indigo-900 text-white rounded shrink-0">
              審査格付 {underwriting.creditGrade}
            </span>
          </div>

          <div className="text-[12px] text-stone-700 leading-snug">
            <strong>{underwriting.creditLabel}</strong> · {underwriting.economyNote}
          </div>

          <div className="grid grid-cols-2 gap-2 text-[12px]">
            <div className="p-2 bg-white border border-indigo-200 rounded">
              <div className="text-[11px] text-stone-600">現在の借入残高</div>
              <div data-testid="total-debt-value" className="font-num text-[14px] font-extrabold text-indigo-950">
                {totalDebt.toLocaleString()}万円（{state.bankLoans.length}本）
              </div>
            </div>
            <div className="p-2 bg-white border border-indigo-200 rounded">
              <div className="text-[11px] text-stone-600">追加借入できる上限</div>
              <div className="font-num text-[14px] font-extrabold text-emerald-800">
                最大 {underwriting.availableCredit.toLocaleString()}万円
              </div>
            </div>
          </div>

          {/* Active Loans Breakdown */}
          {state.bankLoans.length > 0 && (
            <div className="flex flex-col gap-1 p-2 bg-white border border-indigo-200 rounded text-[11px]">
              <div className="font-extrabold text-indigo-950">返済中の融資一覧</div>
              {state.bankLoans.map((loan) => (
                <div key={loan.id} className="flex items-center justify-between gap-2 font-num text-stone-700">
                  <span className="truncate font-sans font-bold text-[#1e1b18]">{loan.lenderName}</span>
                  <span className="shrink-0">
                    残{loan.remainingPrincipal.toLocaleString()}万 · 年{(loan.annualRate * 100).toFixed(1)}% · 残{loan.remainingMonths}ヶ月
                  </span>
                </div>
              ))}
              <div className="text-indigo-900 pt-1 border-t border-indigo-100 leading-snug">
                ※会計ルール：毎月の<strong>利息はPL上の費用</strong>になりますが、<strong>元本返済は費用ではなく手元現金の減少</strong>として処理されます。
              </div>
            </div>
          )}

          {hasPendingLoanApproval && (
            <div className="p-2.5 bg-amber-50 border-2 border-amber-500 rounded-lg flex items-center justify-between gap-2">
              <span className="text-[12px] font-extrabold text-amber-950">
                銀行融資の申込が「社長決裁キュー」に起案されています！
              </span>
              <button
                type="button"
                data-testid="goto-approval-from-finance"
                onClick={onOpenApproval}
                className="pixel-btn min-h-[34px] px-2.5 bg-amber-400 text-[#1e1b18] rounded text-[12px] font-extrabold whitespace-nowrap shrink-0"
              >
                決裁へ
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {underwriting.offers.map((offer) => {
              const disabled = !offer.eligible || hasPendingLoanApproval;
              return (
                <div
                  key={offer.id}
                  className={`p-2.5 border-2 rounded-lg flex flex-col gap-1.5 ${
                    offer.eligible ? 'bg-white border-[#1e1b18]' : 'bg-stone-100 border-stone-300 opacity-85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-extrabold text-indigo-950">
                      {offer.label}（{offer.lenderName}）
                    </span>
                    <span className="font-num text-[14px] font-extrabold text-emerald-700 shrink-0">
                      +{offer.amount.toLocaleString()}万円
                    </span>
                  </div>
                  <div className="font-num text-[11px] font-bold text-stone-700 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>金利 年{(offer.annualRate * 100).toFixed(1)}%</span>
                    <span>返済期間 {offer.termMonths}ヶ月</span>
                    <span>
                      毎月返済目安 約{(offer.monthlyPrincipal + offer.firstMonthInterest).toLocaleString()}万（元本{offer.monthlyPrincipal}＋初回利息{offer.firstMonthInterest}）
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-600">
                    利息はPL費用・元本返済は現金のみの減少（株式希薄化なし）
                  </div>
                  <button
                    type="button"
                    data-testid={`apply-loan-${offer.tier}`}
                    disabled={disabled}
                    onClick={() => onRequestBankLoan(offer.id)}
                    className={`pixel-btn min-h-[38px] px-3 rounded text-[12px] font-extrabold ${
                      disabled
                        ? 'bg-stone-300 text-stone-600'
                        : 'bg-indigo-700 hover:bg-indigo-600 text-white'
                    }`}
                  >
                    {hasPendingLoanApproval
                      ? '決裁キューで承認待ち'
                      : offer.eligible
                        ? 'この条件で融資を決裁キューへ申し込む（持株減なし）'
                        : offer.rejectReason ?? '審査条件未達'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Ad Plan Selector (Per active business) */}
        <section className="flex flex-col gap-2">
          <h3 className="text-[14px] font-extrabold">「{activeBiz.name}」の広告プラン設定</h3>
          {AD_PLANS.map((plan) => {
            const locked = !isAdPlanUnlocked(state, plan.id);
            const active = state.adPlanId === plan.id;
            const unlockLabel = plan.requiredYear
              ? `${plan.requiredYear}年目 or 知名度${plan.requiredFame}`
              : `知名度${plan.requiredFame}で解放`;
            return (
              <button
                key={plan.id}
                type="button"
                disabled={locked}
                onClick={() => onSelectAdPlan(plan.id)}
                className={`w-full text-left p-3 border-2 rounded-lg transition-colors ${
                  active
                    ? 'bg-amber-100 border-[#1e1b18] shadow-[0_2px_0_#1e1b18]'
                    : locked
                      ? 'bg-stone-100 border-stone-300 text-stone-500 opacity-70'
                      : 'bg-white border-stone-300 hover:border-[#1e1b18]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-extrabold">
                    {active ? '● ' : ''}
                    {plan.name}
                  </span>
                  <span className="font-num text-[12px] font-bold shrink-0">
                    {locked ? unlockLabel : `${plan.monthlyCost}万円/月`}
                  </span>
                </div>
                <div className="text-[12px] text-stone-700 mt-0.5">{plan.description}</div>
                <div className="text-[12px] font-bold text-amber-900 mt-1">
                  獲得倍率 ×{plan.customerBoost.toFixed(2)} · 知名度 +{plan.famePerMonth}/月
                </div>
              </button>
            );
          })}
        </section>

        {/* Fundraising / Pitch Section (Equity Financing) */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-extrabold">VC投資家ピッチ（株式発行・返済不要）</h3>
            <span className="font-num text-[12px] font-bold text-stone-600">
              調達回数：{state.fundingRound}回
            </span>
          </div>

          {state.activeMilestone && (
            <div className="p-3 bg-blue-50 border-2 border-blue-600 rounded-lg text-[13px]">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-blue-950">進行中のマイルストーン</span>
                {milestonePct !== null && (
                  <span className="font-num font-extrabold text-blue-800">達成率 {milestonePct}%</span>
                )}
              </div>
              <div className="font-bold mt-0.5">{state.activeMilestone.description}</div>
              {milestonePct !== null && (
                <div className="h-2 bg-white border border-blue-800 mt-1.5 overflow-hidden">
                  <div className="h-full bg-blue-600" style={{ width: `${milestonePct}%` }} />
                </div>
              )}
              <div className="text-[12px] text-blue-800 mt-1">
                期限：{state.activeMilestone.deadlineMonth}ヶ月目まで · 達成報酬：知名度+{state.activeMilestone.rewardFame}
              </div>
            </div>
          )}

          {canPitch ? (
            <div className="flex flex-col gap-2">
              <div className="text-[12px] text-stone-700">
                全事業合計の算定評価額：<strong className="font-num text-[14px]">{valuation.toLocaleString()}万円</strong>（景気：{econMeta.shortLabel}反映）
              </div>
              {pitchOptions
                .filter((o) => o.id !== 'skip')
                .map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`pitch-opt-${opt.id}`}
                    onClick={() => onExecutePitch(opt.id)}
                    className="pixel-btn w-full text-left p-3 bg-white hover:bg-amber-50 rounded-lg"
                  >
                    <div className="text-[14px] font-extrabold text-amber-900">{opt.label}</div>
                    <div className="text-[12px] text-stone-700 mt-0.5">{opt.desc}</div>
                    <div className="font-num text-[11px] font-extrabold text-rose-800 mt-1">
                      持株比率：{equityPct.toFixed(1)}% → {opt.equityAfterPct.toFixed(1)}%（希薄化 -{opt.dilutionPct.toFixed(1)}%）
                    </div>
                    {opt.milestone && (
                      <div className="text-[12px] font-bold text-blue-800 mt-0.5">
                        条件：{opt.milestone.description}
                      </div>
                    )}
                  </button>
                ))}
            </div>
          ) : (
            <div className="p-3 bg-stone-100 border border-stone-300 rounded-lg text-[13px] text-stone-700">
              次のVCピッチ機会は <strong className="font-num">{state.pitchAvailableMonth}ヶ月目</strong> に発生します（約6ヶ月ごと・7年目以降は大型ラウンド解禁）。
            </div>
          )}
        </section>
      </div>
    </ModalFrame>
  );
}
