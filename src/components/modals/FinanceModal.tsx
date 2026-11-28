import { AD_PLANS, COMPANY_TYPES, OFFICE_LEVELS } from '../../game/data/companyTypes';
import { STAGE_META } from '../../game/data/texts';
import {
  PitchOption,
  calculateMoMGrowthRate,
  calculateRunway,
  calculateValuation,
  getActiveBusiness,
  getMilestoneProgressPct,
  getMonthlyFixedCost,
  getPitchOptions,
  getTotalAccountsReceivable,
  isAdPlanUnlocked,
} from '../../game/engine';
import { GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';

interface FinanceModalProps {
  state: GameState;
  onClose: () => void;
  onSelectAdPlan: (adPlanId: string) => void;
  onExecutePitch: (optionId: PitchOption['id']) => void;
}

export function FinanceModal({
  state,
  onClose,
  onSelectAdPlan,
  onExecutePitch,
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
            <div className="flex items-center gap-3">
              <span>全社家賃 {fixed.rent}万</span>
              <span>全社広告費 {fixed.adCost}万</span>
              <span>固定費計 {fixed.total}万/月</span>
            </div>
          </div>
          <div className="text-[12px] text-stone-600">
            操作中：{activeBiz.name}（{officeInfo.name} · {cfg.retentionLabel} {state.retentionRate}%）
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

        {/* Fundraising / Pitch Section */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-extrabold">全社ピッチ（投資家からの資金調達）</h3>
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
                全事業合計の算定評価額：<strong className="font-num text-[14px]">{valuation.toLocaleString()}万円</strong>
              </div>
              {pitchOptions
                .filter((o) => o.id !== 'skip')
                .map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onExecutePitch(opt.id)}
                    className="pixel-btn w-full text-left p-3 bg-white hover:bg-amber-50 rounded-lg"
                  >
                    <div className="text-[14px] font-extrabold text-amber-900">{opt.label}</div>
                    <div className="text-[12px] text-stone-700 mt-0.5">{opt.desc}</div>
                    {opt.milestone && (
                      <div className="text-[12px] font-bold text-blue-800 mt-1">
                        条件：{opt.milestone.description}
                      </div>
                    )}
                  </button>
                ))}
            </div>
          ) : (
            <div className="p-3 bg-stone-100 border border-stone-300 rounded-lg text-[13px] text-stone-700">
              次のピッチ機会は <strong className="font-num">{state.pitchAvailableMonth}ヶ月目</strong> に発生します（約6ヶ月ごと・7年目以降は大型ラウンド解禁）。
            </div>
          )}
        </section>
      </div>
    </ModalFrame>
  );
}
