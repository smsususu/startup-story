import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { COMPANY_TYPES, getSynergyLabel } from '../../game/data/companyTypes';
import { TUTORIAL_STEPS } from '../../game/data/texts';
import { DIRECTOR_POLICY_META } from '../../game/directors';
import {
  PitchOption,
  calculateRunway,
  calculateValuation,
  getPitchOptions,
} from '../../game/engine';
import { ECONOMY_CYCLE_META, getEquityControlStatus } from '../../game/realism';
import { EventChoice, GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';
import { PixelAvatar } from '../PixelAvatar';
import { trackEvent } from '../../analytics';
import { buildClearShareText, buildGameOverShareText, openXShare } from '../../share';
import { MarketShareBar, QuarterlyChartSvg } from './MenuModal';

interface EventModalProps {
  state: GameState;
  onChoose: (choice: EventChoice) => void;
  onClose: () => void;
}

export function ChoiceEventModal({ state, onChoose, onClose }: EventModalProps) {
  const ev = state.pendingEvent;
  const outcome = state.pendingEventOutcome;
  if (!ev && !outcome) return null;

  if (outcome) {
    return (
      <ModalFrame
        title={outcome.wasAccident ? '事故発生！イベント結果' : 'イベント結果'}
        subtitle={outcome.eventTitle}
        headerBg={outcome.wasAccident ? '#991b1b' : '#1e293b'}
        canClose={false}
        footer={
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn w-full min-h-[46px] bg-amber-400 text-[#1e1b18] rounded-lg text-[15px] font-extrabold"
          >
            オフィスへ戻る
          </button>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="text-[13px] font-bold text-stone-600">選択：{outcome.choiceLabel}</div>
          <p className="text-[14px] leading-relaxed font-bold text-[#1e1b18]">{outcome.outcomeText}</p>
          {outcome.deltas.length > 0 && (
            <div
              className={`p-3 border-2 border-[#1e1b18] rounded-lg flex flex-col gap-1 ${
                outcome.wasAccident ? 'bg-red-50' : 'bg-amber-50'
              }`}
            >
              <div className="text-[12px] font-bold text-stone-600">変動パラメータ</div>
              <div className="text-[14px] font-num font-extrabold text-[#1e1b18]">
                {outcome.deltas.join(' ／ ')}
              </div>
            </div>
          )}
        </div>
      </ModalFrame>
    );
  }

  const isDilemma = !!ev!.isDilemma;
  const isPoach = ev!.category === 'poach';

  return (
    <ModalFrame
      title={ev!.title}
      subtitle={isPoach ? '緊急：競合からの引き抜き警告' : isDilemma ? '経営2択ジレンマ' : '経営判断イベント'}
      headerBg={isPoach ? '#991b1b' : isDilemma ? '#9a3412' : '#7c2d12'}
      canClose={false}
    >
      <div className="flex flex-col gap-3">
        <p className="text-[14px] leading-relaxed text-[#1e1b18]">{ev!.description}</p>
        <div className="flex flex-col gap-2">
          {ev!.choices.map((c) => {
            const hasRisk = typeof c.riskChance === 'number' && c.riskChance > 0;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onChoose(c)}
                className={`pixel-btn w-full text-left p-3 rounded-lg ${
                  hasRisk ? 'bg-amber-50 hover:bg-amber-100' : 'bg-white hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-extrabold text-[#1e1b18]">{c.label}</span>
                  {hasRisk && (
                    <span className="text-[11px] font-num font-extrabold px-1.5 py-0.5 bg-red-600 text-white rounded shrink-0">
                      事故率{Math.round(c.riskChance! * 100)}%
                    </span>
                  )}
                </div>
                <div className="text-[12px] font-bold text-stone-600 mt-0.5">{c.hint}</div>
              </button>
            );
          })}
        </div>
      </div>
    </ModalFrame>
  );
}

export function ReleaseResultModal({
  state,
  onClose,
}: {
  state: GameState;
  onClose: () => void;
}) {
  const rel = state.pendingRelease;
  if (!rel) return null;
  const cfg = COMPANY_TYPES[state.companyType];

  return (
    <ModalFrame
      title="リリース完了！"
      subtitle={`${rel.name}（${rel.axisALabel} × ${rel.axisBLabel}）`}
      headerBg={cfg.accentDark}
      canClose={false}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="pixel-btn w-full min-h-[48px] text-white rounded-lg text-[16px] font-extrabold"
          style={{ backgroundColor: cfg.accentColor }}
        >
          よし、次へ進もう！
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        {/* Highlight banners */}
        <div className="flex flex-col gap-1.5">
          <div className="p-2.5 bg-amber-50 border-2 border-[#1e1b18] rounded-lg flex items-center justify-between">
            <span className="text-[13px] font-bold">組み合わせ相性（図鑑に記録！）</span>
            <span className="text-[15px] font-extrabold text-amber-800">
              {getSynergyLabel(rel.synergy)}
            </span>
          </div>
          {rel.isRenewal && (
            <div
              data-testid="release-renewal-banner"
              className="text-[13px] font-extrabold text-emerald-950 bg-emerald-100 border-2 border-emerald-600 rounded px-2.5 py-1.5"
            >
              リニューアル完了！この組み合わせの鮮度が100%へ回復し、継続売上の落ち込みがリセットされました！
            </div>
          )}
          {rel.wasTrend && (
            <div className="text-[13px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-400 rounded px-2.5 py-1.5">
              流行キャッチ！今期のトレンド追い風ボーナス獲得！
            </div>
          )}
          {rel.wasBuzz && (
            <div className="text-[13px] font-bold text-rose-800 bg-rose-50 border border-rose-400 rounded px-2.5 py-1.5">
              大バズり発生！SNSで拡散され注目度が急上昇しました！
            </div>
          )}
          {rel.hadBugAccident && (
            <div className="text-[13px] font-bold text-red-800 bg-red-50 border-2 border-red-500 rounded px-2.5 py-1.5">
              バグ事故発生！リリース直後に不具合が見つかり品質・評判・忠誠度に痛手…（開発中の「バグ即修正」で軽減可能）
            </div>
          )}
          {rel.stolenByCompetitorName && (rel.stolenCustomers ?? 0) > 0 && (
            <div className="text-[13px] font-bold text-rose-900 bg-rose-50 border-2 border-rose-500 rounded px-2.5 py-1.5">
              競合の攻勢：{rel.stolenByCompetitorName}の大型攻勢により新規{cfg.customerLabel}を{rel.stolenCustomers?.toLocaleString()}{cfg.customerUnit}奪われました！
            </div>
          )}
          {rel.wasControversy && (
            <div className="text-[13px] font-bold text-red-800 bg-red-50 border border-red-400 rounded px-2.5 py-1.5">
              プチ炎上発生…一部の層から厳しい声が集まってしまいました。
            </div>
          )}
          {rel.inventoryLoss && rel.inventoryLoss > 0 && (
            <div className="text-[13px] font-bold text-amber-900 bg-amber-50 border border-amber-400 rounded px-2.5 py-1.5">
              余剰在庫コストが発生（-{rel.inventoryLoss}万円）。次回は発注量も調整しましょう。
            </div>
          )}
        </div>

        {/* Key Result Numbers */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">初動売上</div>
            <div className="font-num text-[15px] font-bold text-emerald-700">
              +{rel.initialRevenue.toLocaleString()}万
            </div>
          </div>
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">新規{cfg.customerLabel}</div>
            <div className="font-num text-[15px] font-bold text-blue-700">
              +{rel.newCustomers.toLocaleString()}
            </div>
          </div>
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">評価スコア</div>
            <div className="font-num text-[15px] font-bold text-amber-600">
              ★{rel.rating.toFixed(1)}
            </div>
          </div>
        </div>

        {/* 3 User Reviews */}
        <section className="flex flex-col gap-2">
          <h3 className="text-[13px] font-extrabold text-stone-700">利用者レビュー</h3>
          {rel.reviews.map((rev, idx) => (
            <div key={idx} className="p-2.5 bg-white border border-stone-300 rounded-lg">
              <div className="flex items-center justify-between text-[12px] font-bold mb-1">
                <span>{rev.author}</span>
                <span className="text-amber-500">
                  {'★'.repeat(rev.stars)}
                  {'☆'.repeat(5 - rev.stars)}
                </span>
              </div>
              <p className="text-[13px] text-[#1e1b18] leading-snug">{rev.text}</p>
            </div>
          ))}
        </section>
      </div>
    </ModalFrame>
  );
}

export function MonthlySettlementModal({
  state,
  onClose,
  initialTab = 'summary',
}: {
  state: GameState;
  onClose: () => void;
  initialTab?: 'summary' | 'details';
}) {
  const rec = state.pendingSettlement;
  const [tab, setTab] = useState<'summary' | 'details'>(initialTab);
  const [expandedBizMap, setExpandedBizMap] = useState<Record<string, boolean>>({});
  if (!rec) return null;

  const runway = calculateRunway(state);
  const primary = state.businesses.find((b) => b.isPrimary) ?? state.businesses[0];
  const cfg = COMPANY_TYPES[primary.type];

  const shareCompetitors =
    rec.competitorShares && rec.competitorShares.length === 2
      ? rec.competitorShares.map((c) => ({ id: c.id, name: c.name, marketShare: c.share }))
      : primary.competitors.map((c) => ({ id: c.id, name: c.name, marketShare: c.marketShare }));
  const displayPlayerShare = rec.playerShare ?? primary.marketShare;

  const cashChange = rec.cashChange ?? rec.netProfit;
  const receivableCollected = rec.receivableCollected ?? 0;
  const newReceivable = rec.newReceivable ?? 0;
  const loanInterest = rec.loanInterest ?? 0;
  const loanPrincipalRepayment = rec.loanPrincipalRepayment ?? 0;
  const endingDebt = rec.endingDebt ?? 0;
  const econPhase = rec.economyPhase ?? state.economyCycle?.phase ?? 'normal';
  const baseSalaries = rec.baseSalaries ?? rec.salaries;
  const socialInsurance = rec.socialInsurance ?? 0;
  const pls = rec.businessPLs ?? [];
  const directorReports = rec.directorReports ?? [];
  const reportByBizId = new Map(directorReports.map((r) => [r.businessId, r]));

  const isBizExpanded = (bizId: string, hasReport: boolean): boolean => {
    if (bizId in expandedBizMap) return expandedBizMap[bizId];
    return pls.length <= 2 || hasReport;
  };

  const toggleBizExpanded = (bizId: string, current: boolean) => {
    setExpandedBizMap((prev) => ({ ...prev, [bizId]: !current }));
  };

  return (
    <ModalFrame
      title={`${rec.month}ヶ月目 月次決算・報告`}
      subtitle={`月末現金 ${rec.endingCash.toLocaleString()}万円`}
      headerBg="#1e1b18"
      canClose={false}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="pixel-btn w-full min-h-[46px] bg-amber-400 text-[#1e1b18] rounded-lg text-[15px] font-extrabold"
        >
          次の月の判断フェーズへ
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        {/* Compact 2-Tab Switcher so 4 businesses + director reports stay clean */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="settlement-tab-summary"
            onClick={() => setTab('summary')}
            className={`min-h-[36px] border-2 border-[#1e1b18] rounded-lg text-[12px] font-extrabold ${
              tab === 'summary' ? 'bg-[#1e1b18] text-amber-300' : 'bg-white text-stone-700'
            }`}
          >
            全社サマリー
          </button>
          <button
            type="button"
            data-testid="settlement-tab-details"
            onClick={() => setTab('details')}
            className={`min-h-[36px] border-2 border-[#1e1b18] rounded-lg text-[12px] font-extrabold ${
              tab === 'details' ? 'bg-[#1e1b18] text-amber-300' : 'bg-white text-stone-700'
            }`}
          >
            事業別PL・部長報告({Math.max(1, pls.length)})
          </button>
        </div>

        {tab === 'summary' && (
          <div className="flex flex-col gap-3">
            {/* Director Report Quick Callout */}
            {directorReports.length > 0 && (
              <button
                type="button"
                data-testid="settlement-jump-director-reports"
                onClick={() => setTab('details')}
                className="w-full p-2.5 bg-emerald-50 hover:bg-emerald-100 border-2 border-emerald-700 rounded-lg text-left flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[12px] font-extrabold text-emerald-950">
                    事業部長からの月次報告が {directorReports.length}件 届いています
                  </div>
                  <div className="text-[11px] font-bold text-emerald-800 truncate">
                    {directorReports
                      .map((r) => `${r.businessName}(予算${r.budgetSpent}/${r.budgetCap}万)`)
                      .join(' ／ ')}
                  </div>
                </div>
                <span className="text-[11px] font-extrabold text-emerald-900 shrink-0">
                  詳細を見る →
                </span>
              </button>
            )}

            {/* Simple P&L (簡易PL) */}
            <div
              data-testid="simple-pl-card"
              className="pixel-panel p-3 rounded-lg flex flex-col gap-2 text-[13px]"
            >
              <div className="flex items-center justify-between border-b border-stone-300 pb-1">
                <span className="font-extrabold text-[14px]">簡易PL（損益計算書）</span>
                <span className="text-[11px] text-stone-600">
                  全{Math.max(1, pls.length)}事業合計 · 景気:{ECONOMY_CYCLE_META[econPhase].shortLabel}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <span>全社売上（定常{rec.recurringRevenue}＋初動{rec.productRevenue}）</span>
                  <span className="font-num font-bold text-emerald-700">
                    +{rec.revenue.toLocaleString()}万
                  </span>
                </div>
                <div className="flex justify-between text-stone-700">
                  <span>原価（仕入・インフラ費）</span>
                  <span className="font-num font-bold text-red-700">
                    -{rec.cogsAndInventory.toLocaleString()}万
                  </span>
                </div>
                <div className="flex justify-between text-stone-700">
                  <span>
                    人件費
                    <span className="text-[11px] text-stone-500 ml-1">
                      (給与{baseSalaries}＋社保15% {socialInsurance})
                    </span>
                  </span>
                  <span className="font-num font-bold text-red-700">-{rec.salaries.toLocaleString()}万</span>
                </div>
                <div className="flex justify-between text-stone-700">
                  <span>広告費 ／ 拠点家賃</span>
                  <span className="font-num font-bold text-red-700">
                    -{rec.adCost}万 ／ -{rec.rent}万
                  </span>
                </div>
                {loanInterest > 0 && (
                  <div
                    data-testid="pl-loan-interest-row"
                    className="flex justify-between text-indigo-900 font-bold"
                  >
                    <span>支払利息（銀行融資の費用）</span>
                    <span className="font-num">-{loanInterest.toLocaleString()}万</span>
                  </div>
                )}
                <div className="border-t-2 border-[#1e1b18] mt-1 pt-1.5 flex justify-between text-[15px] font-extrabold">
                  <span>{loanInterest > 0 ? '今月の全社純利益（利息控除後）' : '今月の全社営業利益'}</span>
                  <span className={`font-num ${rec.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {rec.netProfit >= 0 ? '+' : ''}
                    {rec.netProfit.toLocaleString()}万円
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-stone-500 leading-snug pt-0.5">
                ※人件費は給与に会社負担の社会保険料等（+15%）を加えた金額です。{loanInterest > 0 ? '支払利息はPL上の費用です。' : ''}
              </div>
            </div>

            {/* Profit vs Cash Separation Card (利益と現金の違い) */}
            <div
              data-testid="profit-vs-cash-card"
              className="p-3 bg-sky-50 border-2 border-[#1e1b18] rounded-lg flex flex-col gap-1.5 text-[12px]"
            >
              <div className="font-extrabold text-[13px] text-sky-950">
                利益と現金のズレ（キャッシュフロー）
              </div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-2 bg-white border border-stone-300 rounded">
                  <div className="text-[11px] text-stone-600">{loanInterest > 0 ? '今月の純利益' : '今月の営業利益'}</div>
                  <div
                    className={`font-num text-[15px] font-extrabold ${
                      rec.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {rec.netProfit >= 0 ? '+' : ''}
                    {rec.netProfit.toLocaleString()}万
                  </div>
                </div>
                <div className="p-2 bg-white border border-sky-500 rounded">
                  <div className="text-[11px] text-sky-900 font-bold">今月の現金増減</div>
                  <div
                    className={`font-num text-[15px] font-extrabold ${
                      cashChange >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {cashChange >= 0 ? '+' : ''}
                    {cashChange.toLocaleString()}万
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between text-stone-700 font-num pt-0.5">
                <span>先月の売掛回収：+{receivableCollected.toLocaleString()}万</span>
                <span>翌月入金の売掛：-{newReceivable.toLocaleString()}万</span>
              </div>
              {(loanPrincipalRepayment > 0 || endingDebt > 0) && (
                <div
                  data-testid="cashflow-principal-row"
                  className="p-2 bg-indigo-50 border border-indigo-300 rounded text-[11px] text-indigo-950 flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between font-num font-extrabold">
                    <span>借入元本返済（現金のみ減）：-{loanPrincipalRepayment.toLocaleString()}万</span>
                    <span>月末借入残高：{endingDebt.toLocaleString()}万</span>
                  </div>
                  <div className="leading-snug">
                    ※利息はPL上の費用ですが、元本返済は費用ではなく手元現金だけが減ります。
                  </div>
                </div>
              )}
              <div className="text-[11px] font-bold text-red-800 bg-red-50 border border-red-300 rounded px-2 py-1 leading-snug">
                ※売掛金は翌月に入金されます。利益が黒字でも手元の現金が0以下になると倒産（黒字倒産）になります。
              </div>
            </div>

            {/* Synergy & Company-Wide Brand Effect Strip */}
            {((rec.totalMediaReferralCustomers ?? 0) > 0 ||
              rec.companyBrandMultiplier !== undefined ||
              rec.scandalSpilloverNote) && (
              <div
                data-testid="settlement-synergy-card"
                className="p-2.5 bg-emerald-50/70 border-2 border-emerald-700 rounded-lg flex flex-col gap-1 text-[11px] text-emerald-950"
              >
                <div className="font-extrabold text-[12px]">シナジー効果＆全社ブランド</div>
                {(rec.totalMediaReferralCustomers ?? 0) > 0 && (
                  <div className="font-bold">
                    ・送客シナジー効果（メディア）：他事業へ合計{' '}
                    <span className="font-num text-emerald-800">
                      +{(rec.totalMediaReferralCustomers ?? 0).toLocaleString()}人
                    </span>{' '}
                    の新規顧客を上乗せ
                  </div>
                )}
                {rec.companyBrandMultiplier !== undefined && (
                  <div className="font-num font-bold">
                    ・全社ブランド：全事業集客 ×{rec.companyBrandMultiplier.toFixed(2)} ／ 採用紹介費 -
                    {rec.brandRecruitDiscountPct ?? 0}%
                  </div>
                )}
                {rec.scandalSpilloverNote && (
                  <div
                    data-testid="settlement-scandal-spillover"
                    className="mt-0.5 p-1.5 bg-amber-50 border border-amber-500 rounded text-amber-950 font-extrabold"
                  >
                    波及注意：{rec.scandalSpilloverNote}
                  </div>
                )}
              </div>
            )}

            {/* Cash Burn Rate, Runway & Company Customers */}
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="p-2 bg-stone-100 border border-stone-300 rounded-lg">
                <div className="text-[11px] text-stone-600">現金消費</div>
                <div
                  className={`font-num text-[14px] font-bold ${
                    rec.burnRate > 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {rec.burnRate > 0 ? `-${rec.burnRate.toLocaleString()}万` : '増加(0万)'}
                </div>
              </div>
              <div className="p-2 bg-stone-100 border border-stone-300 rounded-lg">
                <div className="text-[11px] text-stone-600">ランウェイ</div>
                <div className="font-num text-[14px] font-bold">
                  {runway.isProfitable ? '黒字推移' : `${runway.months?.toFixed(1)}ヶ月`}
                </div>
              </div>
              <div className="p-2 bg-stone-100 border border-stone-300 rounded-lg">
                <div className="text-[11px] text-stone-600 truncate">全社顧客</div>
                <div className="font-num text-[14px] font-bold">{rec.customers.toLocaleString()}</div>
              </div>
            </div>

            {/* 100% Market Share Horizontal Bar Chart */}
            <MarketShareBar
              companyName={state.companyName}
              playerShare={displayPlayerShare}
              competitors={shareCompetitors}
              accentColor={cfg.accentColor}
            />

            {/* Competitor Breaking News & Impact */}
            {rec.competitorHeadline && (
              <div className="p-2.5 bg-amber-50 border-2 border-[#1e1b18] rounded-lg text-[12px] leading-snug">
                <div className="font-extrabold text-[#1e1b18]">{rec.competitorHeadline}</div>
                {rec.competitorCustomerImpact && rec.competitorCustomerImpact < 0 && (
                  <div className="font-bold text-red-700 mt-1">
                    競合の攻勢により、第1事業の既存{cfg.customerLabel}が
                    {Math.abs(rec.competitorCustomerImpact).toLocaleString()}
                    {cfg.customerUnit}流出しました。
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'details' && (
          <div className="flex flex-col gap-2" data-testid="settlement-business-details">
            {pls.map((b) => {
              const bCfg = COMPANY_TYPES[b.businessType];
              const report = reportByBizId.get(b.businessId);
              const expanded = isBizExpanded(b.businessId, Boolean(report));
              return (
                <div
                  key={b.businessId}
                  className="pixel-panel rounded-lg overflow-hidden border-2 border-[#1e1b18]"
                >
                  <button
                    type="button"
                    onClick={() => toggleBizExpanded(b.businessId, expanded)}
                    className="w-full px-3 py-2 bg-stone-50 hover:bg-stone-100 flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[13px] font-extrabold" style={{ color: bCfg.accentDark }}>
                          {b.businessName}
                        </span>
                        {report && (
                          <span className="px-1.5 py-0.5 bg-emerald-100 border border-emerald-500 rounded text-[10px] font-extrabold text-emerald-900">
                            {report.directorName}部長
                          </span>
                        )}
                      </div>
                      <div className="font-num text-[11px] font-bold text-stone-600 mt-0.5">
                        売上 +{b.revenue}万 ／ 事業利益{' '}
                        <span className={b.businessProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                          {b.businessProfit >= 0 ? '+' : ''}
                          {b.businessProfit}万
                        </span>
                      </div>
                    </div>
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 text-stone-600 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-stone-600 shrink-0" />
                    )}
                  </button>

                  {expanded && (
                    <div className="p-3 bg-white border-t border-stone-200 flex flex-col gap-2 text-[12px]">
                      {/* Mini Business P&L */}
                      <div className="font-num text-[11px] text-stone-700 flex flex-wrap gap-x-2.5 gap-y-1 p-2 bg-stone-50 border border-stone-200 rounded">
                        <span>売上 +{b.revenue}万</span>
                        <span>原価 -{b.cogs}万</span>
                        <span>人件費 -{b.laborCost}万</span>
                        <span>広告 -{b.adCost}万</span>
                        <span>家賃 -{b.rent}万</span>
                        {(b.mediaReferralCustomers ?? 0) > 0 && (
                          <span className="text-emerald-800 font-extrabold">
                            送客シナジー +{b.mediaReferralCustomers}人
                          </span>
                        )}
                      </div>

                      {/* Director Monthly Report */}
                      {report ? (
                        <div
                          data-testid="director-monthly-report"
                          className="p-2.5 bg-emerald-50/70 border border-emerald-400 rounded-lg flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-emerald-950">
                              部長報告：{report.directorName}（
                              {report.directorStyleLabel}・
                              {DIRECTOR_POLICY_META[report.policy].label}）
                            </span>
                            <span
                              data-testid="director-budget-usage"
                              className="font-num font-extrabold text-[11px] px-1.5 py-0.5 bg-white border border-emerald-500 rounded text-emerald-900 shrink-0"
                            >
                              予算 {report.budgetSpent}/{report.budgetCap}万
                            </span>
                          </div>

                          {report.plannedProjectName && (
                            <div className="text-[11px] text-[#1e1b18] leading-snug">
                              <span className="font-extrabold">企画実行：</span>
                              {report.plannedProjectName}
                              {report.planReason && (
                                <span className="text-stone-600 block mt-0.5">
                                  理由：{report.planReason}
                                </span>
                              )}
                            </div>
                          )}

                          {report.hiredMemberName && (
                            <div className="text-[11px] text-[#1e1b18]">
                              <span className="font-extrabold">採用：</span>
                              {report.hiredMemberName}を予算内で採用
                            </div>
                          )}

                          {report.adPlanChangedTo && (
                            <div className="text-[11px] text-[#1e1b18]">
                              <span className="font-extrabold">広告：</span>
                              {report.adPlanChangedTo}へ調整
                            </div>
                          )}

                          {report.minorEventHandled && (
                            <div className="text-[11px] text-sky-900 bg-sky-50 border border-sky-300 rounded px-2 py-1 font-bold">
                              現場対処：{report.minorEventHandled}
                            </div>
                          )}

                          {report.budgetShortageNote && (
                            <div
                              data-testid="director-budget-shortage"
                              className="text-[11px] text-amber-900 bg-amber-50 border border-amber-400 rounded px-2 py-1 font-bold"
                            >
                              予算メモ：{report.budgetShortageNote}
                            </div>
                          )}

                          {report.freshnessAlert && (
                            <div
                              data-testid="director-freshness-alert"
                              className="text-[11px] text-orange-950 bg-orange-50 border border-orange-400 rounded px-2 py-1 font-bold"
                            >
                              鮮度レポート：{report.freshnessAlert}
                            </div>
                          )}

                          {report.loyaltyWarning && (
                            <div className="text-[11px] text-red-900 bg-red-50 border border-red-400 rounded px-2 py-1 font-extrabold">
                              忠誠警告：{report.loyaltyWarning}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-[11px] text-stone-500">
                          今月は社長の直轄（手動）で運営しました。
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

export function PendingApprovalConfirmModal({
  pendingCount,
  proceedLabel = 'このまま週を進める',
  onOpenApproval,
  onProceedAnyway,
  onCancel,
}: {
  pendingCount: number;
  proceedLabel?: string;
  onOpenApproval: () => void;
  onProceedAnyway: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      data-testid="pending-approval-confirm"
      className="absolute inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="未処理の決裁確認"
    >
      <div className="w-full max-w-[360px] pixel-panel rounded-xl overflow-hidden">
        <div className="bg-rose-700 text-white px-4 py-2.5 flex items-center justify-between">
          <span className="font-pixel text-[15px] font-bold">未処理の決裁があります</span>
          <span className="font-num text-[12px] font-extrabold bg-black/25 px-2 py-0.5 rounded">
            残り{pendingCount}件
          </span>
        </div>
        <div className="p-4 flex flex-col gap-3">
          <p className="text-[13px] font-bold text-[#1e1b18] leading-relaxed">
            決裁キューに重要な案件が <span className="font-num text-rose-700">{pendingCount}件</span> 残っています。このまま週を進めますか？
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="confirm-open-approval-btn"
              onClick={onOpenApproval}
              className="pixel-btn w-full min-h-[44px] bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[14px] font-extrabold"
            >
              決裁キューを確認する
            </button>
            <button
              type="button"
              data-testid="confirm-proceed-dev-btn"
              onClick={onProceedAnyway}
              className="pixel-btn w-full min-h-[42px] bg-amber-300 hover:bg-amber-400 text-[#1e1b18] rounded-lg text-[13px] font-extrabold"
            >
              {proceedLabel}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[34px] text-[12px] font-bold text-stone-600 hover:text-[#1e1b18]"
            >
              キャンセル
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function QuarterlyReportModal({
  state,
  onClose,
}: {
  state: GameState;
  onClose: () => void;
}) {
  const qData = state.pendingQuarterly ?? state.history.slice(-3);
  const qRev = qData.reduce((s, r) => s + r.revenue, 0);
  const qProfit = qData.reduce((s, r) => s + r.netProfit, 0);

  return (
    <ModalFrame
      title="四半期決算レポート"
      subtitle={`第${Math.max(1, Math.floor((state.month - 1) / 3))}四半期 業績推移`}
      headerBg="#1d4ed8"
      canClose={false}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="pixel-btn w-full min-h-[46px] bg-blue-600 text-white rounded-lg text-[15px] font-extrabold"
        >
          確認して次へ
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="pixel-panel p-2.5 rounded-lg">
            <div className="text-[12px] text-stone-600">四半期 合計売上</div>
            <div className="font-num text-[16px] font-bold text-blue-700">{qRev.toLocaleString()}万円</div>
          </div>
          <div className="pixel-panel p-2.5 rounded-lg">
            <div className="text-[12px] text-stone-600">四半期 純損益</div>
            <div className={`font-num text-[16px] font-bold ${qProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
              {qProfit >= 0 ? '+' : ''}
              {qProfit.toLocaleString()}万円
            </div>
          </div>
        </div>

        <QuarterlyChartSvg records={state.history} />
      </div>
    </ModalFrame>
  );
}

export function PitchModal({
  state,
  onSelectOption,
}: {
  state: GameState;
  onSelectOption: (id: PitchOption['id']) => void;
}) {
  const valuation = calculateValuation(state);
  const options = getPitchOptions(state);
  const equityPct = state.founderEquityPct ?? 100;

  return (
    <ModalFrame
      title="投資家ピッチ（資金調達の機会）"
      subtitle={`算定評価額 ${valuation.toLocaleString()}万円 · 創業者持株 ${equityPct.toFixed(1)}%`}
      headerBg="#b45309"
      canClose={false}
    >
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-stone-700 leading-relaxed">
          ベンチャーキャピタルの前でピッチを行いました！株式発行で返済不要の資金を得られますが、創業者持株比率が下がります（希薄化）。株式を薄めたくない場合は財務画面の「銀行融資」も選べます。
        </p>

        <div className="flex flex-col gap-2">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectOption(opt.id)}
              className={`pixel-btn w-full text-left p-3 rounded-lg ${
                opt.id === 'skip'
                  ? 'bg-stone-100 hover:bg-stone-200'
                  : 'bg-white hover:bg-amber-50'
              }`}
            >
              <div className="text-[15px] font-extrabold text-[#1e1b18]">{opt.label}</div>
              <div className="text-[12px] text-stone-700 mt-0.5">{opt.desc}</div>
              {opt.dilutionPct > 0 && (
                <div className="font-num text-[11px] font-extrabold text-rose-800 mt-1">
                  持株比率：{equityPct.toFixed(1)}% → {opt.equityAfterPct.toFixed(1)}%（-{opt.dilutionPct.toFixed(1)}%）
                </div>
              )}
              {opt.milestone && (
                <div className="text-[12px] font-bold text-blue-800 mt-0.5">
                  目標：{opt.milestone.description}（報酬：知名度+{opt.milestone.rewardFame}）
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
    </ModalFrame>
  );
}

export function AnnualAwardModal({
  state,
  onClose,
}: {
  state: GameState;
  onClose: () => void;
}) {
  const award = state.pendingAward;
  if (!award) return null;

  return (
    <ModalFrame
      title={`第${award.year}回 業界年間アワード`}
      subtitle={award.categoryName}
      headerBg="#92400e"
      canClose={false}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="pixel-btn w-full min-h-[46px] bg-amber-400 text-[#1e1b18] rounded-lg text-[15px] font-extrabold"
        >
          素晴らしい！次の一年へ
        </button>
      }
    >
      <div className="flex flex-col items-center text-center gap-3 py-2">
        <div className="text-[44px]" aria-hidden="true">
          {award.won ? '🏆' : award.nominated ? '🎖️' : '📜'}
        </div>
        <div className="font-pixel text-[18px] font-bold text-amber-900">
          {award.won ? '最優秀プロダクト大賞 受賞！' : award.nominated ? '優秀賞ノミネート！' : '今年の審査結果'}
        </div>
        <div className="text-[14px] font-bold">対象：{award.productName}</div>
        <p className="text-[13px] text-stone-700 leading-relaxed">{award.comment}</p>
        {(award.prizeCash > 0 || award.fameGain > 0) && (
          <div className="w-full p-3 bg-amber-50 border-2 border-[#1e1b18] rounded-lg font-num text-[14px] font-extrabold">
            賞金 +{award.prizeCash}万円 ／ 知名度 +{award.fameGain}
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

export function AnnualUnlockModal({
  state,
  onClose,
}: {
  state: GameState;
  onClose: () => void;
}) {
  const notice = state.pendingAnnualUnlock;
  if (!notice) return null;

  return (
    <ModalFrame
      title={`${notice.year}年目突入！新要素解禁`}
      subtitle={`創業${notice.year}年目のステップアップ`}
      headerBg="#1d4ed8"
      canClose={false}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="pixel-btn w-full min-h-[46px] bg-amber-400 text-[#1e1b18] rounded-lg text-[15px] font-extrabold"
        >
          新要素を活かして経営を進める！
        </button>
      }
    >
      <div className="flex flex-col items-center text-center gap-3 py-1" data-testid="annual-unlock-modal">
        <div className="text-[40px]" aria-hidden="true">
          ✨
        </div>
        <div className="font-pixel text-[18px] font-bold text-blue-900">
          {notice.title}
        </div>
        <p className="text-[13px] text-stone-700 leading-relaxed">{notice.desc}</p>
        <div className="w-full p-3 bg-blue-50 border-2 border-[#1e1b18] rounded-lg text-[13px] font-extrabold text-blue-950">
          効果：{notice.effectSummary}
        </div>
        <div className="text-[12px] text-stone-600">
          目標の「10年目12月 IPO審査」まであと{Math.max(1, 11 - notice.year)}年！
        </div>
      </div>
    </ModalFrame>
  );
}

export function IpoReviewModal({
  state,
  onChooseExit,
  onContinueEndless,
}: {
  state: GameState;
  onChooseExit: (type: 'ipo' | 'ma') => void;
  onContinueEndless: () => void;
}) {
  const review = state.pendingIpoReview;
  if (!review) return null;
  const val = review.valuation;

  return (
    <ModalFrame
      title="10年目12月・IPO（上場）審査結果"
      subtitle={`総合スコア ${review.totalScore}点 / 評価ランク ${review.grade}`}
      headerBg={review.ipoApproved ? '#047857' : '#92400e'}
      canClose={false}
    >
      <div className="flex flex-col gap-3" data-testid="ipo-review-modal">
        <div className="pixel-panel p-3 rounded-lg text-center">
          <div className="text-[12px] font-bold text-stone-600">証券取引所 総合評価</div>
          <div className="flex items-baseline justify-center gap-3 mt-1">
            <span className="font-pixel text-[30px] font-extrabold text-amber-700">
              ランク {review.grade}
            </span>
            <span className="font-num text-[20px] font-extrabold text-[#1e1b18]">
              {review.totalScore} / 100点
            </span>
          </div>
          <p className="text-[13px] text-stone-700 mt-1.5 leading-snug">{review.summaryComment}</p>
        </div>

        {/* Score Breakdown */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="p-2 bg-white border border-stone-300 rounded-lg">
            <div className="text-[11px] text-stone-600">全事業評価額</div>
            <div className="font-num text-[14px] font-extrabold text-blue-800">
              {review.valuationScore} / 40
            </div>
            <div className="font-num text-[11px] text-stone-500">
              {val.toLocaleString()}万
            </div>
          </div>
          <div className="p-2 bg-white border border-stone-300 rounded-lg">
            <div className="text-[11px] text-stone-600">全社シェア力</div>
            <div className="font-num text-[14px] font-extrabold text-emerald-800">
              {review.shareScore} / 35
            </div>
            <div className="font-num text-[11px] text-stone-500">{review.marketShare}%</div>
          </div>
          <div className="p-2 bg-white border border-stone-300 rounded-lg">
            <div className="text-[11px] text-stone-600">全社ブランド</div>
            <div className="font-num text-[14px] font-extrabold text-amber-700">
              {review.reputationScore} / 25
            </div>
            <div className="font-num text-[11px] text-stone-500">★{review.reputation.toFixed(1)}</div>
          </div>
        </div>

        {/* Founder Equity & Governance Impact */}
        {(() => {
          const eq = review.founderEquityPct ?? state.founderEquityPct ?? 100;
          const delta = review.equityScoreDelta ?? 0;
          const ctrl = getEquityControlStatus(eq);
          return (
            <div
              data-testid="ipo-equity-impact"
              className={`p-2.5 border-2 rounded-lg text-[12px] flex items-center justify-between gap-2 ${
                ctrl.status === 'minority'
                  ? 'bg-red-50 border-red-500 text-red-950'
                  : ctrl.status === 'majority'
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                    : 'bg-amber-50 border-amber-500 text-amber-950'
              }`}
            >
              <div>
                <div className="font-extrabold">
                  資本政策・創業者持株比率：<span className="font-num">{eq.toFixed(1)}%</span>（{ctrl.label}）
                </div>
                <div className="text-[11px] mt-0.5">
                  {ctrl.status === 'minority'
                    ? '持株比率34%未満のため、上場時は「経営権委譲型IPO（取締役会主導）」へ分岐します。'
                    : ctrl.status === 'majority'
                      ? '過半数維持によりオーナー主導の安定した上場ガバナンスが高く評価されました。'
                      : '重要決議の拒否権（34%以上）を維持し、オーナーIPOとして上場可能です。'}
                </div>
              </div>
              <span className="font-num text-[14px] font-extrabold shrink-0">
                {delta > 0 ? `+${delta}点` : `${delta}点`}
              </span>
            </div>
          );
        })()}

        {/* 3 Clear Branching Actions */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={!review.ipoApproved}
            onClick={() => onChooseExit('ipo')}
            className="pixel-btn w-full text-left p-3.5 bg-blue-600 text-white rounded-lg"
          >
            <div className="text-[15px] font-extrabold">
              {review.ipoApproved
                ? review.controlStatus === 'minority'
                  ? '経営権委譲型IPOで上場する（取締役会主導・仮クリア）'
                  : 'オーナーIPO達成（新規株式上場・仮クリア）！'
                : 'IPO基準未達（総合65点以上で上場承認）'}
            </div>
            <div className="text-[12px] text-blue-100 mt-0.5">
              公募資金 +{Math.round(val * 0.25).toLocaleString()}万円 ／ クリア後もエンドレス経営・2周目が解禁！
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChooseExit('ma')}
            className="pixel-btn w-full text-left p-3.5 bg-amber-400 text-[#1e1b18] rounded-lg"
          >
            <div className="text-[15px] font-extrabold">買収提示を受け入れる（M&A仮クリア）</div>
            <div className="text-[12px] text-amber-950 mt-0.5">
              大手からの買収提案を受諾（売却資金 +{Math.round(val * 0.4).toLocaleString()}万円）＆2周目特典解禁
            </div>
          </button>

          <button
            type="button"
            onClick={onContinueEndless}
            className="pixel-btn w-full min-h-[44px] bg-white text-[#1e1b18] rounded-lg text-[13px] font-extrabold"
          >
            継続経営する（11年目以降へ）
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}

export function ExitOfferModal({
  state,
  onChooseExit,
  onContinueEndless,
  onStartNewGamePlus,
}: {
  state: GameState;
  onChooseExit: (type: 'ipo' | 'ma') => void;
  onContinueEndless: () => void;
  onStartNewGamePlus: () => void;
}) {
  const val = calculateValuation(state);
  const equityPct = state.founderEquityPct ?? 100;
  const isBoardLedIpo = state.exitType === 'ipo' && state.ipoControlOutcome === 'board_led_ipo';

  if (state.hasCleared) {
    return (
      <ModalFrame
        title={
          state.exitType === 'ipo'
            ? isBoardLedIpo
              ? '経営権委譲型IPO 成立！'
              : 'オーナーIPO上場 達成おめでとう！'
            : '大型M&A 成立おめでとう！'
        }
        subtitle={`${state.companyName}・仮クリア記念`}
        headerBg={isBoardLedIpo ? '#1d4ed8' : '#047857'}
        canClose={false}
      >
        <div className="flex flex-col items-center text-center gap-3 py-1" data-testid="clear-celebration-modal">
          <div className="text-[44px]" aria-hidden="true">
            {isBoardLedIpo ? '🏛️' : '🎉'}
          </div>
          <p className="text-[14px] font-bold leading-relaxed">
            {isBoardLedIpo
              ? `大型資金調達を重ねて上場を達成！創業者持株比率は${equityPct.toFixed(1)}%となり、取締役会主導の経営体制へとバトンを繋ぐビター＆リアルなIPOストーリーとなりました。`
              : `${state.founderName}さんの挑戦が実を結び、歴史に名を残すスタートアップ一代記となりました！`}
          </p>
          <div className="w-full p-2.5 bg-amber-50 border-2 border-[#1e1b18] rounded-lg text-[12px] font-extrabold text-amber-950">
            クリア特典：引き継ぎ2周目モードとエンドレス経営が解禁されました！
          </div>
          <div className="w-full grid grid-cols-3 gap-1.5 text-center">
            <div className="pixel-panel p-2 rounded-lg">
              <div className="text-[11px] text-stone-600">達成月数</div>
              <div className="font-num text-[14px] font-bold">{state.month}ヶ月</div>
            </div>
            <div className="pixel-panel p-2 rounded-lg">
              <div className="text-[11px] text-stone-600">最終評価額</div>
              <div className="font-num text-[14px] font-bold">{val.toLocaleString()}万</div>
            </div>
            <div className="pixel-panel p-2 rounded-lg">
              <div className="text-[11px] text-stone-600">創業者持株</div>
              <div className="font-num text-[14px] font-bold">{equityPct.toFixed(1)}%</div>
            </div>
          </div>
          <div className="w-full flex flex-col gap-2 pt-2">
            <ShareToXButton text={buildClearShareText(state, val)} kind="clear" />
            <button
              type="button"
              onClick={onContinueEndless}
              className="pixel-btn w-full min-h-[46px] bg-blue-600 text-white rounded-lg text-[15px] font-extrabold"
            >
              このまま会社経営を続ける（エンドレス）
            </button>
            <button
              type="button"
              onClick={onStartNewGamePlus}
              className="pixel-btn w-full min-h-[46px] bg-amber-400 text-[#1e1b18] rounded-lg text-[15px] font-extrabold"
            >
              引き継ぎ特典つきで2周目へ（別業種も可）
            </button>
          </div>
        </div>
      </ModalFrame>
    );
  }

  return (
    <ModalFrame
      title="大手企業から大型買収（M&A）の提示！"
      subtitle={`企業評価額 ${val.toLocaleString()}万円`}
      headerBg="#0f766e"
      canClose={false}
    >
      <div className="flex flex-col gap-3">
        <p className="text-[14px] leading-relaxed">
          {state.companyName}の躍進に注目した大手グループから、大型買収（M&A）オファーが届きました！今ここで買収を受け入れて仮クリアするか、見送って10年目12月末のIPO審査を目指すか決断してください。
        </p>

        <button
          type="button"
          onClick={() => onChooseExit('ma')}
          className="pixel-btn w-full text-left p-3.5 bg-amber-400 text-[#1e1b18] rounded-lg"
        >
          <div className="text-[16px] font-extrabold">大手による買収（M&A）を受け入れる</div>
          <div className="text-[12px] text-amber-950 mt-0.5">
            巨額のイグジットを実現して仮クリア（売却資金 +{Math.round(val * 0.4).toLocaleString()}万円）
          </div>
        </button>

        <button
          type="button"
          onClick={onContinueEndless}
          className="pixel-btn w-full min-h-[44px] bg-white text-[#1e1b18] rounded-lg text-[13px] font-extrabold"
        >
          買収を見送り、10年目12月のIPO審査を目指す
        </button>
      </div>
    </ModalFrame>
  );
}

export function GameOverModal({
  state,
  onRestart,
}: {
  state: GameState;
  onRestart: () => void;
}) {
  const lastRec = state.pendingSettlement;
  const isKurojiTosan = Boolean(lastRec && lastRec.netProfit > 0 && lastRec.endingCash <= 0);
  const totalProducts = state.businesses.reduce((s, b) => s + b.products.length, 0);

  return (
    <ModalFrame
      title={isKurojiTosan ? '黒字倒産（現金ショート）' : '現金ショート（倒産）'}
      subtitle={`${state.companyName}・${state.month}ヶ月間の挑戦`}
      headerBg="#991b1b"
      canClose={false}
      footer={
        <button
          type="button"
          data-start="true"
          onClick={onRestart}
          className="pixel-btn w-full min-h-[48px] bg-red-600 text-white rounded-lg text-[16px] font-extrabold"
        >
          もう一度起業に挑戦する
        </button>
      }
    >
      <div className="flex flex-col gap-3 text-center">
        {isKurojiTosan ? (
          <div
            data-testid="kuroji-tosan-notice"
            className="p-3 bg-red-50 border-2 border-red-600 rounded-lg text-[13px] font-bold text-red-900 leading-relaxed text-left"
          >
            今月の営業利益は黒字（+{lastRec!.netProfit.toLocaleString()}万円）でしたが、売掛金の入金前に手元の現金が尽きてしまいました（黒字倒産）。次回は入金サイトと手元現金の余裕を意識して経営しましょう！
          </div>
        ) : (
          <p className="text-[14px] leading-relaxed">
            手元の現金が尽きてしまい、事業継続が困難になりました。しかしこの経験はきっと次の起業に活きるはずです！
          </p>
        )}
        <div className="grid grid-cols-3 gap-2">
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">生存期間</div>
            <div className="font-num text-[15px] font-bold">{state.month}ヶ月</div>
          </div>
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">総リリース数</div>
            <div className="font-num text-[15px] font-bold">{totalProducts}作</div>
          </div>
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">累計売上</div>
            <div className="font-num text-[15px] font-bold">
              {Math.round(state.totalRevenueAccum).toLocaleString()}万
            </div>
          </div>
        </div>
        <div className="p-2.5 bg-amber-50 border border-amber-400 rounded-lg text-[12px] font-bold text-amber-950">
          📖 発見した組み合わせ図鑑・実績・創業者の経験は、次の起業に引き継がれます。
        </div>
        <ShareToXButton text={buildGameOverShareText(state, isKurojiTosan)} kind="gameover" />
      </div>
    </ModalFrame>
  );
}

export function TutorialOverlay({
  step,
  onNext,
  onSkip,
}: {
  step: number;
  onNext: () => void;
  onSkip: () => void;
}) {
  const item = TUTORIAL_STEPS[step];
  if (!item) return null;

  return (
    <div
      className="absolute inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="初回ガイド"
    >
      <div className="w-full max-w-[360px] pixel-panel rounded-xl overflow-hidden">
        <div className="bg-[#1e1b18] text-amber-300 px-4 py-2.5 flex items-center justify-between">
          <span className="font-pixel text-[15px] font-bold">はじめての起業ガイド</span>
          <span className="font-num text-[12px] font-bold">
            {step + 1} / {TUTORIAL_STEPS.length}
          </span>
        </div>
        <div className="p-4 flex flex-col gap-3">
          <h3 className="text-[16px] font-extrabold text-[#1e1b18]">{item.title}</h3>
          <p className="text-[13px] text-stone-700 leading-relaxed">{item.body}</p>
          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[42px] px-3 text-[13px] font-bold text-stone-600 hover:text-[#1e1b18]"
            >
              スキップ
            </button>
            <button
              type="button"
              onClick={onNext}
              className="pixel-btn min-h-[44px] px-5 bg-amber-400 text-[#1e1b18] rounded-lg text-[14px] font-extrabold"
            >
              {step < TUTORIAL_STEPS.length - 1 ? '次へ' : '経営スタート！'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ShareToXButton({ text, kind }: { text: string; kind: 'clear' | 'gameover' }) {
  return (
    <button
      type="button"
      data-testid={`share-x-${kind}`}
      onClick={() => {
        trackEvent('share', { method: 'x', content_type: kind });
        openXShare(text);
      }}
      className="pixel-btn w-full min-h-[46px] bg-[#0f131a] text-white rounded-lg text-[15px] font-extrabold"
    >
      𝕏 で結果をシェアする
    </button>
  );
}

export function HeadhuntJoinModal({
  state,
  onClose,
}: {
  state: GameState;
  onClose: () => void;
}) {
  const notice = state.pendingHeadhuntJoin;
  if (!notice) return null;
  const cfg = COMPANY_TYPES[state.companyType];

  return (
    <ModalFrame
      title="伝説級人材・入社決定！"
      subtitle={`${notice.businessName} へ電撃参画`}
      headerBg="#b45309"
      canClose={false}
      footer={
        <button
          type="button"
          data-testid="headhunt-join-close"
          onClick={onClose}
          className="pixel-btn w-full min-h-[46px] bg-amber-400 text-[#1e1b18] rounded-lg text-[15px] font-extrabold"
        >
          オフィスで迎える！
        </button>
      }
    >
      <div className="flex flex-col gap-3" data-testid="headhunt-join-modal">
        <div className="p-3 bg-gradient-to-br from-amber-50 to-amber-100/80 border-2 border-amber-700 rounded-lg flex items-center gap-3">
          <div className="bg-white border-2 border-amber-700 rounded-md p-1 shrink-0">
            <PixelAvatar appearance={notice.appearance} size={58} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-1.5 py-0.5 bg-amber-500 text-[#1e1b18] border border-[#1e1b18] rounded text-[10px] font-extrabold">
                LEGEND
              </span>
              <span className="text-[11px] font-extrabold text-amber-900">
                {cfg.roleNames[notice.role]}
              </span>
            </div>
            <div className="text-[17px] font-extrabold text-[#1e1b18] mt-0.5">{notice.name}</div>
            <div className="text-[12px] font-extrabold text-amber-900">{notice.title}</div>
          </div>
        </div>

        <div className="text-[14px] font-extrabold text-[#1e1b18] text-center">
          {notice.headline}
        </div>

        <div className="p-3 bg-[#fffef9] border-2 border-[#1e1b18] rounded-lg text-[13px] font-bold text-[#1e1b18] leading-relaxed">
          「{notice.speech}」
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[11px] text-stone-600">専門力 / 機動力</div>
            <div className="font-num text-[14px] font-extrabold text-[#1e1b18]">
              {notice.skill} / {notice.speed}
            </div>
          </div>
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[11px] text-stone-600">月給 / 契約費</div>
            <div className="font-num text-[13px] font-extrabold text-[#1e1b18]">
              {notice.salary}万 / {notice.headhuntFee}万
            </div>
          </div>
          <div className="pixel-panel p-2 rounded-lg bg-amber-50">
            <div className="text-[11px] text-amber-900">話題効果</div>
            <div className="font-num text-[14px] font-extrabold text-amber-900">
              知名度 +{notice.fameGain}
            </div>
          </div>
        </div>

        <div className="p-2 bg-emerald-50 border border-emerald-400 rounded-lg text-[11px] font-bold text-emerald-950 leading-snug">
          入社初日から<strong>即戦力100%（育成期間なし）</strong>で稼働し、オフィスで固有のセリフを発言します。事業の成熟条件を満たせば<strong>事業部長への任命</strong>も可能です。
        </div>
      </div>
    </ModalFrame>
  );
}
