import { Briefcase, ClipboardCheck, Lock, PlusCircle, TrendingUp } from 'lucide-react';
import {
  ACQUISITION_UNLOCK_YEAR,
  canAcquireAnyBusiness,
  getAcquisitionEconomyMeta,
  getAcquisitionPrice,
  getIntegrationStatus,
} from '../game/acquisition';
import {
  BUSINESS_UNIT_NAMES,
  BUSINESS_UNLOCK_YEARS,
  COMPANY_TYPES,
  MAX_BUSINESSES,
  RECEIVABLE_DESC,
} from '../game/data/companyTypes';
import { DIRECTOR_POLICY_META, getBusinessDirectorMember } from '../game/directors';
import {
  calculateBusinessValuation,
  calculateValuation,
  getBusinessMaturity,
  getGameYear,
  getMaxBusinessCount,
  getNextBusinessLaunchCost,
  getNextBusinessUnlockYear,
  getTotalAccountsReceivable,
  getUnopenedBusinessTypes,
} from '../game/engine';
import {
  ECONOMY_CYCLE_META,
  getBusinessFreshness,
  getTotalDebt,
} from '../game/realism';
import { getCompanyBrandMetrics, getMediaReferralPreview } from '../game/synergyAndCrisis';
import { CompanyTypeId, GameState } from '../game/types';
import { ModalFrame } from './modals/ModalFrame';

interface PortfolioViewProps {
  state: GameState;
  onClose: () => void;
  onSelectBusiness: (businessId: string) => void;
  onLaunchBusiness: (type: CompanyTypeId) => void;
  onRequestAcquisition?: (candidateId: string) => void;
  onOpenApproval: () => void;
}

export function PortfolioView({
  state,
  onClose,
  onSelectBusiness,
  onLaunchBusiness,
  onRequestAcquisition,
  onOpenApproval,
}: PortfolioViewProps) {
  const maxBiz = getMaxBusinessCount(state);
  const nextUnlockYear = getNextBusinessUnlockYear(state);
  const launchCost = getNextBusinessLaunchCost(state);
  const unopened = getUnopenedBusinessTypes(state);
  const totalValuation = calculateValuation(state);
  const totalAR = getTotalAccountsReceivable(state);
  const totalDebt = getTotalDebt(state);
  const ecoPhase = state.economyCycle?.phase ?? 'normal';
  const econMeta = ECONOMY_CYCLE_META[ecoPhase];
  const maEcoMeta = getAcquisitionEconomyMeta(ecoPhase);
  const mediaRef = getMediaReferralPreview(state);
  const brand = getCompanyBrandMetrics(state);
  const canOpenSlot = state.businesses.length < maxBiz && unopened.length > 0;
  const isDecision = state.phase === 'decision';
  const currentYear = getGameYear(state.month);
  const maEligibility = canAcquireAnyBusiness(state);
  const maCandidates = state.acquisitionMarket ?? [];

  return (
    <ModalFrame
      title="事業一覧（ポートフォリオ）"
      subtitle={`${state.companyName} · 運営中 ${state.businesses.length}/${maxBiz}事業（最大${MAX_BUSINESSES}）`}
      headerBg="#78350f"
      onClose={onClose}
      footer={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenApproval}
            className={`pixel-btn flex-1 min-h-[40px] px-2 rounded-md text-[12px] font-extrabold flex items-center justify-center gap-1 ${
              state.approvalQueue.length > 0
                ? 'bg-rose-600 text-white'
                : 'bg-amber-200 text-[#1e1b18]'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            決裁・部長管理{state.approvalQueue.length > 0 ? `(${state.approvalQueue.length})` : ''}
          </button>
          <button
            type="button"
            data-testid="back-to-office-btn"
            onClick={onClose}
            className="pixel-btn min-h-[40px] px-3.5 bg-white text-[#1e1b18] rounded-md text-[12px] font-extrabold whitespace-nowrap"
          >
            オフィスへ戻る
          </button>
        </div>
      }
    >
      <div data-testid="portfolio-view" className="flex flex-col gap-3">
        {/* Company-Wide Summary Card */}
        <div className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="p-1.5 bg-stone-50 border border-stone-300 rounded">
              <div className="text-[11px] text-stone-600">全社現金</div>
              <div className="font-num text-[14px] font-extrabold text-[#1e1b18]">
                {Math.round(state.cash).toLocaleString()}万
              </div>
            </div>
            <div className="p-1.5 bg-sky-50 border border-sky-300 rounded">
              <div className="text-[11px] text-sky-900">売掛金(翌月)</div>
              <div className="font-num text-[14px] font-extrabold text-sky-950">
                {totalAR.toLocaleString()}万
              </div>
            </div>
            <div className="p-1.5 bg-amber-50 border border-amber-400 rounded">
              <div className="text-[11px] text-amber-900">全社評価額</div>
              <div className="font-num text-[14px] font-extrabold text-amber-950">
                {totalValuation.toLocaleString()}万
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-stone-700 pt-1 border-t border-stone-200">
            <span>
              創業者持株{' '}
              <strong
                className={`font-num ${
                  (state.founderEquityPct ?? 100) < 34 ? 'text-red-700' : 'text-[#1e1b18]'
                }`}
              >
                {(state.founderEquityPct ?? 100).toFixed(1)}%
              </strong>
            </span>
            <span>
              借入残高 <strong className="font-num text-[#1e1b18]">{totalDebt.toLocaleString()}万</strong>
            </span>
            <span>
              景気 <strong className="text-[#1e1b18]">{econMeta.label}</strong>
            </span>
          </div>
        </div>

        {/* Synergy & Company-Wide Brand Card (2 simple synergies only) */}
        <div
          data-testid="synergy-brand-card"
          className="pixel-panel p-2.5 rounded-lg bg-[#fdfbf7] flex flex-col gap-1.5 text-[11px]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-[12px] text-[#1e1b18]">事業間シナジー＆全社ブランド</span>
            <span className="font-num font-extrabold px-1.5 py-0.5 rounded bg-amber-100 border border-amber-500 text-amber-950">
              ブランド {brand.grade}（{brand.label}）
            </span>
          </div>
          <div
            className={`p-2 rounded border ${
              mediaRef.active
                ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                : 'bg-stone-50 border-stone-300 text-stone-700'
            }`}
          >
            <div className="font-extrabold">
              ① 送客シナジー{mediaRef.active ? `（発動中：月+${mediaRef.totalMonthlyReferrals.toLocaleString()}人）` : '（未発動）'}
            </div>
            <div className="leading-snug mt-0.5">{mediaRef.summaryText}</div>
          </div>
          <div className="p-2 rounded border bg-sky-50 border-sky-300 text-sky-950">
            <div className="font-extrabold">② 全社ブランド効果（評判★{state.reputation.toFixed(1)} · 知名度{state.fame}）</div>
            <div className="font-num font-bold mt-0.5">{brand.summary}</div>
            <div className="text-[10px] text-sky-900 mt-0.5">
              ※1事業の炎上・不具合は他事業の評判にも緩やかに波及します。
            </div>
          </div>
        </div>

        {/* Active Business Unit Cards */}
        <div className="flex flex-col gap-2">
          <div className="text-[12px] font-extrabold text-stone-700">
            運営中の事業（タップして操作オフィスを切替）
          </div>

          {state.businesses.map((biz, idx) => {
            const cfg = COMPANY_TYPES[biz.type];
            const isActive = biz.id === state.activeBusinessId;
            const bizVal = calculateBusinessValuation(biz, state);
            const hasQueued = biz.activeProjects.length > 0;
            const dirMember = getBusinessDirectorMember(biz);
            const mat = getBusinessMaturity(state, biz.id);
            const bizFresh = getBusinessFreshness(biz);
            const pmi = getIntegrationStatus(biz);

            return (
              <button
                key={biz.id}
                type="button"
                data-testid={`business-card-${biz.type}`}
                onClick={() => onSelectBusiness(biz.id)}
                className={`pixel-panel w-full text-left p-3 rounded-lg transition-colors flex flex-col gap-2 ${
                  isActive ? 'bg-amber-50/90 ring-2 ring-amber-500' : 'bg-[#fdfbf7] hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="px-1.5 py-0.5 text-[11px] font-extrabold text-white border border-[#1e1b18] shrink-0"
                      style={{ backgroundColor: cfg.accentColor }}
                    >
                      第{idx + 1}事業
                    </span>
                    <span className="text-[15px] font-extrabold truncate" style={{ color: cfg.accentDark }}>
                      {biz.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {biz.acquiredViaMa && (
                      <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-indigo-100 text-indigo-900 border border-indigo-600">
                        M&A
                      </span>
                    )}
                    {hasQueued && (
                      <span className="px-1.5 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-600">
                        企画済
                      </span>
                    )}
                    {isActive && (
                      <span className="px-1.5 py-0.5 text-[11px] font-extrabold bg-[#1e1b18] text-amber-300">
                        表示中
                      </span>
                    )}
                  </div>
                </div>

                {pmi.active && (
                  <div
                    data-testid={`pmi-badge-${biz.type}`}
                    className={`px-2 py-1 rounded border text-[11px] font-bold ${
                      pmi.hasDirector
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                        : 'bg-amber-50 border-amber-500 text-amber-950'
                    }`}
                  >
                    <div>{pmi.label}</div>
                    <div className="text-[10px] font-normal mt-0.5">{pmi.detail}</div>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="p-1 bg-white border border-stone-200 rounded">
                    <div className="text-[10px] text-stone-500 truncate">{cfg.customerLabel}</div>
                    <div className="font-num text-[13px] font-bold text-[#1e1b18]">
                      {biz.customers.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-1 bg-white border border-stone-200 rounded">
                    <div className="text-[10px] text-stone-500">先月売上</div>
                    <div className="font-num text-[13px] font-bold text-[#1e1b18]">
                      {biz.lastMonthRevenue.toLocaleString()}万
                    </div>
                  </div>
                  <div className="p-1 bg-white border border-stone-200 rounded">
                    <div className="text-[10px] text-stone-500">事業利益</div>
                    <div
                      className={`font-num text-[13px] font-bold ${
                        biz.lastMonthProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {biz.lastMonthProfit >= 0 ? '+' : ''}
                      {biz.lastMonthProfit.toLocaleString()}万
                    </div>
                  </div>
                  <div className="p-1 bg-white border border-stone-200 rounded">
                    <div className="text-[10px] text-stone-500">評判 / シェア</div>
                    <div className="font-num text-[12px] font-bold text-[#1e1b18]">
                      ★{biz.reputation.toFixed(1)}/{biz.marketShare}%
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-stone-600 pt-1 border-t border-stone-200 gap-2">
                  <span className="truncate">
                    {dirMember
                      ? `${dirMember.name}部長（${
                          biz.delegationPaused ? '手動一時停止' : DIRECTOR_POLICY_META[biz.directorPolicy].label
                        } · 上限${biz.monthlyBudgetCap}万）`
                      : mat?.eligible
                        ? '手動運営 · 部長任命可！'
                        : `手動運営 · メンバー${biz.members.length}名`}
                  </span>
                  <span className="font-bold text-stone-700 shrink-0 whitespace-nowrap">
                    <span
                      className={`font-num mr-1.5 ${
                        bizFresh < 55
                          ? 'text-red-700'
                          : bizFresh < 75
                            ? 'text-amber-800'
                            : 'text-emerald-700'
                      }`}
                    >
                      鮮度{bizFresh}%
                    </span>
                    評価 <strong className="font-num">{bizVal.toLocaleString()}万</strong> →
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Acquisition Market (M&A) Section */}
        <div
          data-testid="acquisition-market-section"
          className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[14px] font-extrabold text-[#1e1b18]">
              <Briefcase className="w-4 h-4 text-indigo-700" />
              買収市場（M&A）
            </div>
            <span
              data-testid="ma-economy-badge"
              className={`px-1.5 py-0.5 text-[10px] font-extrabold border border-[#1e1b18] rounded ${
                maEcoMeta.tone === 'bargain'
                  ? 'bg-emerald-200 text-emerald-950'
                  : maEcoMeta.tone === 'premium'
                    ? 'bg-rose-100 text-rose-950'
                    : 'bg-stone-100 text-stone-800'
              }`}
            >
              {maEcoMeta.shortLabel}
            </span>
          </div>

          <div className="text-[11px] text-stone-700 leading-snug">
            他社の小規模事業や売却部門を、顧客・社員ごと自社事業として買収できます（任意要素・買収なしでもIPO審査突破可）。大支出のため<strong>必ず社長決裁キュー経由</strong>で実行します。
          </div>

          {currentYear < ACQUISITION_UNLOCK_YEAR ? (
            <div
              data-testid="ma-locked-year"
              className="p-2.5 bg-stone-100 border border-stone-300 rounded text-[12px] text-stone-700 flex items-start gap-2"
            >
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-stone-500" />
              <div>
                <div className="font-bold text-[#1e1b18]">
                  買収市場は {ACQUISITION_UNLOCK_YEAR}年目 から開放されます（現在 {currentYear}年目）
                </div>
                <div className="text-[11px] mt-0.5">
                  3年目以降、事業枠（最大{MAX_BUSINESSES}枠）に空きがある間は未保有業種の買収候補が定期的に提示されます。
                </div>
              </div>
            </div>
          ) : !maEligibility.ok ? (
            <div
              data-testid="ma-slots-full"
              className="p-2.5 bg-stone-100 border border-stone-300 rounded text-[12px] text-stone-700 font-bold"
            >
              {maEligibility.reason}
            </div>
          ) : maCandidates.length === 0 ? (
            <div className="p-2.5 bg-stone-50 border border-stone-300 rounded text-[12px] text-stone-700">
              現在提示されている買収案件はありません。次の月次決算タイミングで新たな候補（1〜3件）が届きます。
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div
                className={`px-2 py-1.5 rounded border text-[11px] font-bold ${
                  maEcoMeta.tone === 'bargain'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                    : maEcoMeta.tone === 'premium'
                      ? 'bg-amber-50 border-amber-400 text-amber-950'
                      : 'bg-stone-50 border-stone-300 text-stone-700'
                }`}
              >
                相場メモ：{maEcoMeta.note}（枠 {state.businesses.length}/{MAX_BUSINESSES}）
              </div>

              {maCandidates.map((cand) => {
                const cfg = COMPANY_TYPES[cand.type];
                const price = getAcquisitionPrice(cand, ecoPhase);
                const alreadyQueued = state.approvalQueue.some(
                  (item) =>
                    item.kind === 'acquisition' &&
                    item.options.some((opt) => opt.acquisitionOffer?.candidate.id === cand.id),
                );
                const hasEnoughCash = state.cash >= price;

                return (
                  <div
                    key={cand.id}
                    data-testid={`ma-candidate-${cand.type}`}
                    className="p-2.5 bg-white border-2 border-[#1e1b18] rounded-md flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="px-1.5 py-0.5 text-[10px] font-extrabold text-white border border-[#1e1b18]"
                            style={{ backgroundColor: cfg.accentColor }}
                          >
                            {BUSINESS_UNIT_NAMES[cand.type]}
                          </span>
                          <span className="text-[10px] font-bold text-stone-600">
                            {cand.originLabel}
                          </span>
                        </div>
                        <div className="text-[14px] font-extrabold text-[#1e1b18] mt-1">
                          {cand.targetName}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-stone-500">買収価格</div>
                        <div
                          data-testid={`ma-price-${cand.type}`}
                          className="font-num text-[15px] font-extrabold text-indigo-900"
                        >
                          {price.toLocaleString()}万円
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1 text-center">
                      <div className="p-1 bg-stone-50 border border-stone-200 rounded">
                        <div className="text-[10px] text-stone-500 truncate">{cfg.customerLabel}</div>
                        <div className="font-num text-[12px] font-bold text-[#1e1b18]">
                          {cand.customers.toLocaleString()}
                        </div>
                      </div>
                      <div className="p-1 bg-stone-50 border border-stone-200 rounded">
                        <div className="text-[10px] text-stone-500">評判</div>
                        <div className="font-num text-[12px] font-bold text-[#1e1b18]">
                          ★{cand.reputation.toFixed(1)}
                        </div>
                      </div>
                      <div className="p-1 bg-stone-50 border border-stone-200 rounded">
                        <div className="text-[10px] text-stone-500">月商目安</div>
                        <div className="font-num text-[12px] font-bold text-emerald-800">
                          約{cand.estimatedMonthlyRevenue.toLocaleString()}万
                        </div>
                      </div>
                      <div className="p-1 bg-stone-50 border border-stone-200 rounded">
                        <div className="text-[10px] text-stone-500">引継社員</div>
                        <div className="font-num text-[12px] font-bold text-[#1e1b18]">
                          {cand.members.length}名
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-stone-600 leading-snug flex flex-col gap-0.5">
                      <div>
                        価格補足：<strong className="text-[#1e1b18]">{maEcoMeta.shortLabel}</strong>
                        （手元現金 {Math.round(state.cash).toLocaleString()}万）
                      </div>
                      <div>
                        ※買収直後は{cand.integrationMonths}ヶ月の統合摩擦あり（買収直後から部長任命で安定化2倍速）
                      </div>
                    </div>

                    {alreadyQueued ? (
                      <button
                        type="button"
                        data-testid={`ma-open-approval-${cand.type}`}
                        onClick={onOpenApproval}
                        className="pixel-btn min-h-[38px] px-3 rounded bg-amber-300 text-[#1e1b18] text-[12px] font-extrabold"
                      >
                        決裁キュー起案済み（決裁画面で確認・承認）
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid={`request-ma-${cand.type}`}
                        disabled={!isDecision}
                        onClick={() => onRequestAcquisition?.(cand.id)}
                        className={`pixel-btn min-h-[38px] px-3 rounded text-[12px] font-extrabold ${
                          !isDecision
                            ? 'bg-stone-300 text-stone-600'
                            : hasEnoughCash
                              ? 'bg-indigo-700 hover:bg-indigo-800 text-white'
                              : 'bg-stone-200 hover:bg-stone-300 text-[#1e1b18]'
                        }`}
                      >
                        {!isDecision
                          ? '判断フェーズで決裁起案可'
                          : hasEnoughCash
                            ? `買収を決裁に上げる（${price.toLocaleString()}万円）`
                            : `決裁に上げて試算する（現在現金不足：あと${(price - Math.round(state.cash)).toLocaleString()}万）`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Launch New Business Section */}
        <div className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[14px] font-extrabold text-[#1e1b18]">
              <PlusCircle className="w-4 h-4 text-emerald-700" />
              新規事業を始める
            </div>
            <span className="text-[11px] font-bold text-stone-600">
              開放年次：{BUSINESS_UNLOCK_YEARS.slice(1).join('・')}年目
            </span>
          </div>

          {unopened.length === 0 ? (
            <div className="p-2.5 bg-emerald-50 border border-emerald-500 rounded text-[12px] font-bold text-emerald-950 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 shrink-0" />
              全4事業を運営中！メディア送客シナジーと全社ブランドを活かし、IPO審査へ挑みましょう。
            </div>
          ) : !canOpenSlot ? (
            <div className="p-2.5 bg-stone-100 border border-stone-300 rounded text-[12px] text-stone-700 flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-stone-500" />
              <div>
                <div className="font-bold text-[#1e1b18]">
                  次の新規事業（第{state.businesses.length + 1}事業）は {nextUnlockYear}年目 に開放！
                </div>
                <div className="mt-0.5">
                  必要初期投資：<strong className="font-num">{launchCost.toLocaleString()}万円</strong>。今のうちに現金を蓄えましょう。
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="p-2 bg-amber-50 border border-amber-400 rounded text-[12px] text-amber-950">
                <strong>第{state.businesses.length + 1}事業</strong>を開放できます！初期投資{' '}
                <strong className="font-num">{launchCost.toLocaleString()}万円</strong>（顧客0・初期メンバー1名から開始）。
                {!isDecision && (
                  <div className="text-red-700 font-bold mt-0.5">
                    ※新規事業の開始は「判断フェーズ」の間に行えます。
                  </div>
                )}
              </div>

              {unopened.map((typeId) => {
                const cfg = COMPANY_TYPES[typeId];
                const affordable = isDecision && state.cash >= launchCost;
                return (
                  <div
                    key={typeId}
                    className="p-2.5 bg-white border-2 border-[#1e1b18] rounded-md flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-extrabold" style={{ color: cfg.accentDark }}>
                        {BUSINESS_UNIT_NAMES[typeId]}
                      </span>
                      <span className="text-[11px] font-bold text-stone-600">
                        企画：{cfg.axisALabel}×{cfg.axisBLabel}
                      </span>
                    </div>
                    <div className="text-[12px] text-stone-700">{cfg.revenueModelDesc}</div>
                    <div className="text-[11px] text-sky-900 bg-sky-50 border border-sky-200 px-2 py-1 rounded">
                      入金サイト：{RECEIVABLE_DESC[typeId]}
                    </div>
                    <button
                      type="button"
                      data-testid={`launch-biz-${typeId}`}
                      disabled={!affordable}
                      onClick={() => onLaunchBusiness(typeId)}
                      className="pixel-btn min-h-[38px] px-3 rounded text-white text-[13px] font-extrabold mt-0.5"
                      style={{ backgroundColor: affordable ? cfg.accentColor : '#a8a29e' }}
                    >
                      {!isDecision
                        ? '判断フェーズで開始可能'
                        : state.cash < launchCost
                          ? `現金不足（あと${(launchCost - Math.round(state.cash)).toLocaleString()}万）`
                          : `初期投資 ${launchCost.toLocaleString()}万円で開始する`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ModalFrame>
  );
}
