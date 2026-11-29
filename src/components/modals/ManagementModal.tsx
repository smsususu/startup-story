import { useState } from 'react';
import { ANNUAL_UNLOCKS, COMPANY_TYPES, FAME_UNLOCKS } from '../../game/data/companyTypes';
import {
  calculateMoMGrowthRate,
  calculateRunway,
  calculateValuation,
  getActiveBusiness,
  getGameYear,
  getTotalAccountsReceivable,
} from '../../game/engine';
import { ECONOMY_CYCLE_META, getTotalDebt } from '../../game/realism';
import { getCompanyBrandMetrics, getMediaReferralPreview } from '../../game/synergyAndCrisis';
import { GameState } from '../../game/types';
import { PixelAvatar } from '../PixelAvatar';
import { MarketShareBar, QuarterlyChartSvg } from './MenuModal';
import { ModalFrame } from './ModalFrame';

interface ManagementModalProps {
  state: GameState;
  onClose: () => void;
}

type ManagementTab = 'summary' | 'chart' | 'rivals';

export function ManagementModal({ state, onClose }: ManagementModalProps) {
  const [tab, setTab] = useState<ManagementTab>('summary');

  const primaryBiz = state.businesses.find((b) => b.isPrimary) ?? state.businesses[0];
  const activeBiz = getActiveBusiness(state);
  const cfg = COMPANY_TYPES[activeBiz.type];
  const latestPL = state.history.length > 0 ? state.history[state.history.length - 1] : null;
  const totalValuation = calculateValuation(state);
  const totalAR = getTotalAccountsReceivable(state);
  const totalDebt = getTotalDebt(state);
  const runway = calculateRunway(state);
  const momGrowth = calculateMoMGrowthRate(state);
  const econMeta = ECONOMY_CYCLE_META[state.economyCycle?.phase ?? 'normal'];
  const econNext = ECONOMY_CYCLE_META[state.economyCycle?.nextPhase ?? 'boom'];
  const mediaRef = getMediaReferralPreview(state);
  const brand = getCompanyBrandMetrics(state);

  return (
    <ModalFrame
      title="月次・経営情報"
      subtitle={`${state.companyName} · ${getGameYear(state.month)}年目 (${state.month}ヶ月目)`}
      headerBg="#1e3a8a"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3" data-testid="management-modal">
        {/* 3 Focused Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-stone-200 border-2 border-[#1e1b18] rounded-lg">
          {(
            [
              { id: 'summary', label: '最新PL・全社' },
              { id: 'chart', label: '推移・解放' },
              { id: 'rivals', label: `競合(${state.playerMarketShare}%)` },
            ] as { id: ManagementTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[34px] px-1 rounded text-[12px] font-extrabold truncate ${
                tab === t.id ? 'bg-[#1e1b18] text-amber-300' : 'text-[#1e1b18] hover:bg-white/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Latest Monthly PL & Company-Wide Summary */}
        {tab === 'summary' && (
          <div className="flex flex-col gap-3">
            {/* Company-Wide Executive KPI Card */}
            <div className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px] font-extrabold">
                <span>全社財務・ガバナンス</span>
                <span className="font-num text-stone-600">
                  景気：{econMeta.label}（残{state.economyCycle?.monthsRemaining ?? 12}ヶ月→{econNext.shortLabel}）
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="p-1.5 bg-stone-50 border border-stone-300 rounded">
                  <div className="text-[10px] text-stone-600">全社評価額</div>
                  <div className="font-num text-[13px] font-extrabold text-amber-950">
                    {totalValuation.toLocaleString()}万
                  </div>
                </div>
                <div className="p-1.5 bg-stone-50 border border-stone-300 rounded">
                  <div className="text-[10px] text-stone-600">売掛金(翌月)</div>
                  <div className="font-num text-[13px] font-extrabold text-sky-900">
                    {totalAR.toLocaleString()}万
                  </div>
                </div>
                <div className="p-1.5 bg-stone-50 border border-stone-300 rounded">
                  <div className="text-[10px] text-stone-600">前月比売上</div>
                  <div className="font-num text-[13px] font-extrabold text-[#1e1b18]">
                    {momGrowth === null ? '計測中' : `${momGrowth >= 0 ? '+' : ''}${momGrowth}%`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="p-1.5 bg-stone-50 border border-stone-300 rounded">
                  <div className="text-[10px] text-stone-600">創業者持株</div>
                  <div
                    className={`font-num text-[13px] font-extrabold ${
                      (state.founderEquityPct ?? 100) < 34 ? 'text-red-700' : 'text-[#1e1b18]'
                    }`}
                  >
                    {(state.founderEquityPct ?? 100).toFixed(1)}%
                  </div>
                </div>
                <div className="p-1.5 bg-stone-50 border border-stone-300 rounded">
                  <div className="text-[10px] text-stone-600">借入残高</div>
                  <div className="font-num text-[13px] font-extrabold text-[#1e1b18]">
                    {totalDebt.toLocaleString()}万
                  </div>
                </div>
                <div className="p-1.5 bg-stone-50 border border-stone-300 rounded">
                  <div className="text-[10px] text-stone-600">ランウェイ</div>
                  <div className="font-num text-[13px] font-extrabold text-emerald-800">
                    {runway.isProfitable ? '黒字推移' : `${runway.months?.toFixed(1) ?? '0.0'}ヶ月`}
                  </div>
                </div>
              </div>
            </div>

            {/* Latest Monthly Simplified P&L */}
            <div className="pixel-panel p-3 rounded-lg bg-[#fdfbf7] flex flex-col gap-2">
              <div className="flex items-center justify-between text-[13px] font-extrabold">
                <span>直近の月次 簡易PL（損益＆現金）</span>
                {latestPL && (
                  <span className="font-num text-[11px] text-stone-600">{latestPL.month}ヶ月目</span>
                )}
              </div>

              {!latestPL ? (
                <div className="p-3 bg-stone-100 border border-stone-300 rounded text-[12px] text-stone-600 text-center">
                  まだ月次決算がありません。最初の1ヶ月を進めると簡易PLが記録されます。
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-stone-700">全社売上</span>
                    <span className="font-num font-extrabold">
                      {latestPL.revenue.toLocaleString()}万円
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-700">人件費（給与＋社保15%）</span>
                    <span className="font-num font-bold text-red-700">
                      -{latestPL.salaries.toLocaleString()}万円
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-700">原価・家賃・広告費</span>
                    <span className="font-num font-bold text-red-700">
                      -{(latestPL.cogsAndInventory + latestPL.rent + latestPL.adCost).toLocaleString()}万円
                    </span>
                  </div>
                  {(latestPL.loanInterest ?? 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-stone-700">支払利息（費用）</span>
                      <span className="font-num font-bold text-red-700">
                        -{(latestPL.loanInterest ?? 0).toLocaleString()}万円
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-stone-300 font-extrabold">
                    <span>PL上の営業利益</span>
                    <span
                      className={`font-num ${
                        latestPL.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {latestPL.netProfit >= 0 ? '+' : ''}
                      {latestPL.netProfit.toLocaleString()}万円
                    </span>
                  </div>

                  {(latestPL.loanPrincipalRepayment ?? 0) > 0 && (
                    <div className="flex justify-between text-[11px] text-stone-700">
                      <span>借入元本返済（費用ではなく現金減）</span>
                      <span className="font-num font-bold text-rose-700">
                        -{(latestPL.loanPrincipalRepayment ?? 0).toLocaleString()}万円
                      </span>
                    </div>
                  )}

                  {latestPL.cashChange !== undefined && (
                    <div className="flex justify-between text-[12px] font-extrabold bg-amber-50 border border-amber-300 rounded px-2 py-1 mt-0.5">
                      <span>実際の現金増減（売掛・返済反映）</span>
                      <span
                        className={`font-num ${
                          latestPL.cashChange >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {latestPL.cashChange >= 0 ? '+' : ''}
                        {latestPL.cashChange.toLocaleString()}万円
                      </span>
                    </div>
                  )}

                  {(latestPL.totalMediaReferralCustomers ?? 0) > 0 && (
                    <div
                      data-testid="management-pl-synergy-row"
                      className="flex justify-between text-[11px] font-extrabold bg-emerald-50 border border-emerald-400 rounded px-2 py-1 text-emerald-950"
                    >
                      <span>送客シナジー効果（メディア→他事業）</span>
                      <span className="font-num text-emerald-800">
                        +{(latestPL.totalMediaReferralCustomers ?? 0).toLocaleString()}人
                      </span>
                    </div>
                  )}

                  <div className="text-[10px] text-stone-600 leading-snug pt-0.5">
                    ※支払利息はPL上の費用ですが、借入元本返済は費用ではなく現金の減少です。売掛金（翌月入金）があるため利益と現金増減は一致しません。
                  </div>
                </div>
              )}
            </div>

            {/* Synergies & Brand Summary */}
            <div className="pixel-panel p-2.5 rounded-lg bg-[#fdfbf7] flex flex-col gap-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[12px]">シナジー＆全社ブランド</span>
                <span className="font-num font-bold text-amber-900">
                  {brand.grade}（{brand.label}）
                </span>
              </div>
              <div className="text-stone-700">
                <strong>送客シナジー：</strong>
                {mediaRef.summaryText}
              </div>
              <div className="text-stone-700">
                <strong>全社ブランド：</strong>
                {brand.summary}
              </div>
            </div>

            {/* Recent Management Log */}
            <div>
              <h3 className="text-[12px] font-extrabold mb-1.5">最近の経営ログ</h3>
              <div className="bg-white border border-stone-300 rounded-lg p-2.5 flex flex-col gap-1 text-[11px]">
                {state.recentLog.slice(0, 8).map((line, idx) => (
                  <div key={idx} className="pb-1 border-b border-stone-100 last:border-0 last:pb-0">
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Performance Chart & 10-Year Unlocks */}
        {tab === 'chart' && (
          <div className="flex flex-col gap-3">
            <QuarterlyChartSvg records={state.history} />

            <div data-testid="annual-unlocks-section">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3 className="text-[13px] font-extrabold whitespace-nowrap">年次アンロック（10年計画）</h3>
                <span className="font-num text-[12px] font-bold text-blue-800 whitespace-nowrap shrink-0">
                  現在 {getGameYear(state.month)}/10年目
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                {ANNUAL_UNLOCKS[primaryBiz.type].map((u) => {
                  const unlocked =
                    getGameYear(state.month) >= u.year || state.unlockedYears.includes(u.year);
                  return (
                    <div
                      key={u.id}
                      className={`p-2.5 border-2 rounded-lg ${
                        unlocked ? 'bg-blue-50 border-blue-700' : 'bg-white border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-extrabold">
                          {u.year}年目：{u.title}
                        </span>
                        <span className="font-num text-[12px] font-bold shrink-0">
                          {unlocked ? '解禁済み' : `${u.year}年目で解禁`}
                        </span>
                      </div>
                      <div className="text-[12px] text-stone-700 mt-0.5">{u.effectSummary}</div>
                    </div>
                  );
                })}
                <div className="p-2.5 border-2 rounded-lg bg-amber-50 border-amber-500">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-extrabold text-amber-950">
                      10年目12月：IPO（上場）審査
                    </span>
                    <span className="font-num text-[12px] font-bold text-amber-900 shrink-0">
                      最終目標
                    </span>
                  </div>
                  <div className="text-[12px] text-stone-700 mt-0.5">
                    評価額・シェア・評判・創業者持株比率の総合評価でIPO可否を判定。達成後は高速モード解禁！
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-[13px] font-extrabold">知名度による追加解放</h3>
                <span className="font-num text-[12px] font-bold text-stone-700">知名度 {state.fame}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {FAME_UNLOCKS.map((u) => {
                  const unlocked = state.fame >= u.fame;
                  return (
                    <div
                      key={u.id}
                      className={`p-2.5 border-2 rounded-lg ${
                        unlocked ? 'bg-emerald-50 border-emerald-700' : 'bg-white border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-extrabold">{u.title}</span>
                        <span className="font-num text-[12px] font-bold shrink-0">
                          {unlocked ? '解放済み' : `知名度 ${u.fame}`}
                        </span>
                      </div>
                      <div className="text-[12px] text-stone-700 mt-0.5">{u.desc}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Rivals & Market Share */}
        {tab === 'rivals' && (
          <div className="flex flex-col gap-3">
            <MarketShareBar
              companyName={state.companyName}
              playerShare={state.playerMarketShare}
              competitors={state.competitors}
              accentColor={cfg.accentColor}
            />

            <div className="p-2.5 bg-stone-100 border border-stone-300 rounded-lg text-[12px] text-stone-700 leading-snug">
              <strong className="text-[#1e1b18]">業界速報：</strong>
              {state.industryNews}
            </div>

            {state.competitors.length === 0 ? (
              <div className="p-3 bg-white border border-stone-300 rounded-lg text-[12px] text-stone-700 leading-relaxed">
                <strong>{activeBiz.name}</strong>は「市場全体」に対する簡易シェアで成長を競っています（顔のあるライバル2社との直接対決は第1事業で進行中）。
              </div>
            ) : (
              state.competitors.map((comp, idx) => (
                <div key={comp.id} className="pixel-panel p-3 rounded-lg flex flex-col gap-2">
                  <div className="flex items-start gap-2.5">
                    <div className="bg-stone-100 border-2 border-[#1e1b18] rounded p-0.5 shrink-0">
                      <PixelAvatar appearance={comp.appearance} size={48} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[15px] font-extrabold truncate">{comp.name}</span>
                        <span
                          className={`text-[11px] font-extrabold px-1.5 py-0.5 text-white rounded shrink-0 ${
                            idx === 0 ? 'bg-slate-600' : 'bg-rose-600'
                          }`}
                        >
                          {comp.personalityLabel}
                        </span>
                      </div>
                      <div className="text-[12px] font-bold text-stone-700 mt-0.5">
                        代表：{comp.ceoName}
                      </div>
                      <div className="text-[12px] italic text-stone-600 mt-0.5">
                        「{comp.catchphrase}」
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center pt-1.5 border-t border-stone-200">
                    <div className="bg-stone-50 border border-stone-200 rounded p-1.5">
                      <div className="text-[11px] text-stone-600">市場シェア</div>
                      <div className="font-num text-[14px] font-bold">{comp.marketShare}%</div>
                    </div>
                    <div className="bg-stone-50 border border-stone-200 rounded p-1.5">
                      <div className="text-[11px] text-stone-600">企業評価額</div>
                      <div className="font-num text-[14px] font-bold">{comp.valuation.toLocaleString()}万</div>
                    </div>
                    <div className="bg-stone-50 border border-stone-200 rounded p-1.5">
                      <div className="text-[11px] text-stone-600">開発スピード</div>
                      <div className="font-num text-[14px] font-bold">{comp.devSpeed}</div>
                    </div>
                  </div>

                  {comp.recruitedExMembers && comp.recruitedExMembers.length > 0 && (
                    <div className="text-[12px] font-bold text-red-700 bg-red-50 border border-red-300 rounded px-2 py-1">
                      移籍した元自社メンバー：{comp.recruitedExMembers.join('、')}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </ModalFrame>
  );
}
