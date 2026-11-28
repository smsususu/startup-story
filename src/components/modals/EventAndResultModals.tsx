import { COMPANY_TYPES, getSynergyLabel } from '../../game/data/companyTypes';
import { TUTORIAL_STEPS } from '../../game/data/texts';
import {
  PitchOption,
  calculateRunway,
  calculateValuation,
  getPitchOptions,
} from '../../game/engine';
import { EventChoice, GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';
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
}: {
  state: GameState;
  onClose: () => void;
}) {
  const rec = state.pendingSettlement;
  if (!rec) return null;
  const runway = calculateRunway(state);
  const cfg = COMPANY_TYPES[state.companyType];

  const shareCompetitors =
    rec.competitorShares && rec.competitorShares.length === 2
      ? rec.competitorShares.map((c) => ({ id: c.id, name: c.name, marketShare: c.share }))
      : state.competitors.map((c) => ({ id: c.id, name: c.name, marketShare: c.marketShare }));
  const displayPlayerShare = rec.playerShare ?? state.playerMarketShare;

  return (
    <ModalFrame
      title={`${rec.month}ヶ月目 月次決算`}
      subtitle={`手元資金 ${rec.endingCash.toLocaleString()}万円`}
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
        <div className="pixel-panel p-3 rounded-lg flex flex-col gap-1.5 text-[14px]">
          <div className="flex justify-between">
            <span>定常・継続売上</span>
            <span className="font-num font-bold text-emerald-700">
              +{rec.recurringRevenue.toLocaleString()}万円
            </span>
          </div>
          <div className="flex justify-between text-stone-600 text-[13px]">
            <span>（今月リリース初動売上）</span>
            <span className="font-num font-bold">+{rec.productRevenue.toLocaleString()}万円</span>
          </div>
          <div className="border-t border-stone-200 my-1" />
          <div className="flex justify-between">
            <span>人件費</span>
            <span className="font-num font-bold text-red-700">-{rec.salaries.toLocaleString()}万円</span>
          </div>
          <div className="flex justify-between">
            <span>オフィス家賃</span>
            <span className="font-num font-bold text-red-700">-{rec.rent.toLocaleString()}万円</span>
          </div>
          <div className="flex justify-between">
            <span>広告費</span>
            <span className="font-num font-bold text-red-700">-{rec.adCost.toLocaleString()}万円</span>
          </div>
          <div className="flex justify-between">
            <span>原価・インフラ費</span>
            <span className="font-num font-bold text-red-700">
              -{rec.cogsAndInventory.toLocaleString()}万円
            </span>
          </div>
          <div className="border-t-2 border-[#1e1b18] my-1 pt-1.5 flex justify-between text-[16px] font-extrabold">
            <span>今月の純損益</span>
            <span className={`font-num ${rec.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
              {rec.netProfit >= 0 ? '+' : ''}
              {rec.netProfit.toLocaleString()}万円
            </span>
          </div>
        </div>

        {/* Burn Rate, Runway & Customers */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="p-2 bg-stone-100 border border-stone-300 rounded-lg">
            <div className="text-[11px] text-stone-600">バーンレート</div>
            <div
              className={`font-num text-[14px] font-bold ${
                rec.burnRate > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {rec.burnRate > 0 ? `-${rec.burnRate.toLocaleString()}万` : '黒字(0万)'}
            </div>
          </div>
          <div className="p-2 bg-stone-100 border border-stone-300 rounded-lg">
            <div className="text-[11px] text-stone-600">ランウェイ</div>
            <div className="font-num text-[14px] font-bold">
              {runway.isProfitable ? '黒字経営' : `${runway.months?.toFixed(1)}ヶ月`}
            </div>
          </div>
          <div className="p-2 bg-stone-100 border border-stone-300 rounded-lg">
            <div className="text-[11px] text-stone-600 truncate">{cfg.customerLabel}</div>
            <div className="font-num text-[14px] font-bold">
              {rec.customers.toLocaleString()}
            </div>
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
                競合の攻勢により、既存{cfg.customerLabel}が{Math.abs(rec.competitorCustomerImpact).toLocaleString()}{cfg.customerUnit}流出しました。
              </div>
            )}
          </div>
        )}
      </div>
    </ModalFrame>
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

  return (
    <ModalFrame
      title="投資家ピッチ（資金調達の機会）"
      subtitle={`算定評価額 ${valuation.toLocaleString()}万円`}
      headerBg="#b45309"
      canClose={false}
    >
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-stone-700 leading-relaxed">
          ベンチャーキャピタルの前でピッチを行いました！調達額を選ぶと、次の成長マイルストーンが付与されます。達成すると知名度ボーナス！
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
              {opt.milestone && (
                <div className="text-[12px] font-bold text-blue-800 mt-1">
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
            <div className="text-[11px] text-stone-600">企業評価額</div>
            <div className="font-num text-[14px] font-extrabold text-blue-800">
              {review.valuationScore} / 40
            </div>
            <div className="font-num text-[11px] text-stone-500">
              {val.toLocaleString()}万
            </div>
          </div>
          <div className="p-2 bg-white border border-stone-300 rounded-lg">
            <div className="text-[11px] text-stone-600">市場シェア</div>
            <div className="font-num text-[14px] font-extrabold text-emerald-800">
              {review.shareScore} / 35
            </div>
            <div className="font-num text-[11px] text-stone-500">{review.marketShare}%</div>
          </div>
          <div className="p-2 bg-white border border-stone-300 rounded-lg">
            <div className="text-[11px] text-stone-600">顧客評判</div>
            <div className="font-num text-[14px] font-extrabold text-amber-700">
              {review.reputationScore} / 25
            </div>
            <div className="font-num text-[11px] text-stone-500">★{review.reputation.toFixed(1)}</div>
          </div>
        </div>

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
                ? 'IPO達成（新規株式上場・仮クリア）！'
                : 'IPO基準未達（総合65点以上で上場承認）'}
            </div>
            <div className="text-[12px] text-blue-100 mt-0.5">
              公募資金 +{Math.round(val * 0.25).toLocaleString()}万円 ／ クリア後は高速モード（約22秒）解禁！
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChooseExit('ma')}
            className="pixel-btn w-full text-left p-3.5 bg-amber-400 text-[#1e1b18] rounded-lg"
          >
            <div className="text-[15px] font-extrabold">買収提示を受け入れる（M&A仮クリア）</div>
            <div className="text-[12px] text-amber-950 mt-0.5">
              大手からの買収提案を受諾（売却資金 +{Math.round(val * 0.4).toLocaleString()}万円）＆高速モード解禁
            </div>
          </button>

          <button
            type="button"
            onClick={onContinueEndless}
            className="pixel-btn w-full min-h-[44px] bg-white text-[#1e1b18] rounded-lg text-[13px] font-extrabold"
          >
            継続経営する（11年目以降へ・高速モード解禁）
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

  if (state.hasCleared) {
    return (
      <ModalFrame
        title={state.exitType === 'ipo' ? 'IPO上場 達成おめでとう！' : '大型M&A 成立おめでとう！'}
        subtitle={`${state.companyName}・仮クリア記念`}
        headerBg="#047857"
        canClose={false}
      >
        <div className="flex flex-col items-center text-center gap-3 py-1" data-testid="clear-celebration-modal">
          <div className="text-[44px]" aria-hidden="true">
            🎉
          </div>
          <p className="text-[14px] font-bold leading-relaxed">
            {state.founderName}さんの挑戦が実を結び、歴史に名を残すスタートアップ一代記となりました！
          </p>
          <div className="w-full p-2.5 bg-amber-50 border-2 border-[#1e1b18] rounded-lg text-[12px] font-extrabold text-amber-950">
            クリア特典：開発フェーズを約22秒に短縮する「高速モード」が解禁されました！（画面上部で切替可）
          </div>
          <div className="w-full grid grid-cols-2 gap-2 text-center">
            <div className="pixel-panel p-2.5 rounded-lg">
              <div className="text-[12px] text-stone-600">達成月数</div>
              <div className="font-num text-[16px] font-bold">{state.month}ヶ月</div>
            </div>
            <div className="pixel-panel p-2.5 rounded-lg">
              <div className="text-[12px] text-stone-600">最終評価額</div>
              <div className="font-num text-[16px] font-bold">{val.toLocaleString()}万円</div>
            </div>
          </div>
          <div className="w-full flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={onContinueEndless}
              className="pixel-btn w-full min-h-[46px] bg-blue-600 text-white rounded-lg text-[15px] font-extrabold"
            >
              このまま高速モードで会社経営を続ける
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
            巨額のイグジットを実現して仮クリア（売却資金 +{Math.round(val * 0.4).toLocaleString()}万円＆高速モード解禁）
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
  return (
    <ModalFrame
      title="資金ショート（倒産）"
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
        <p className="text-[14px] leading-relaxed">
          手元資金が尽きてしまい、事業継続が困難になりました。しかしこの経験はきっと次の起業に活きるはずです！
        </p>
        <div className="grid grid-cols-3 gap-2">
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">生存期間</div>
            <div className="font-num text-[15px] font-bold">{state.month}ヶ月</div>
          </div>
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">リリース数</div>
            <div className="font-num text-[15px] font-bold">{state.products.length}作</div>
          </div>
          <div className="pixel-panel p-2 rounded-lg">
            <div className="text-[12px] text-stone-600">累計売上</div>
            <div className="font-num text-[15px] font-bold">
              {Math.round(state.totalRevenueAccum).toLocaleString()}万
            </div>
          </div>
        </div>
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
