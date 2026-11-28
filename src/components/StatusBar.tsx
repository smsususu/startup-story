import { Volume2, VolumeX } from 'lucide-react';
import { COMPANY_TYPES } from '../game/data/companyTypes';
import { STAGE_META } from '../game/data/texts';
import {
  calculateMoMGrowthRate,
  calculateRunway,
  calculateValuation,
  getDevPhaseDurationSec,
  getMilestoneProgressPct,
} from '../game/engine';
import { ECONOMY_CYCLE_META } from '../game/realism';
import { GameSpeed, GameState } from '../game/types';

interface StatusBarProps {
  state: GameState;
  muted: boolean;
  onChangeSpeed: (speed: GameSpeed) => void;
  onToggleFastMode?: () => void;
  onToggleMute: () => void;
}

export function StatusBar({
  state,
  muted,
  onChangeSpeed,
  onToggleFastMode,
  onToggleMute,
}: StatusBarProps) {
  const cfg = COMPANY_TYPES[state.companyType];
  const runway = calculateRunway(state);
  const stageInfo = STAGE_META[state.stage] ?? STAGE_META.seed;
  const year = Math.floor((state.month - 1) / 12) + 1;
  const monthInYear = ((state.month - 1) % 12) + 1;

  const isSeed = state.stage === 'seed';
  const momGrowth = calculateMoMGrowthRate(state);
  const valuation = calculateValuation(state);
  const milestonePct = getMilestoneProgressPct(state);

  const isRunwayDanger = !runway.isProfitable && runway.months !== null && runway.months < 3;
  const isRunwayWarn = !runway.isProfitable && runway.months !== null && runway.months >= 3 && runway.months < 5;

  const devDuration = getDevPhaseDurationSec(state);
  const remainingDevSec = Math.max(0, Math.ceil(devDuration - state.monthElapsedSec));
  const isDeveloping = state.phase === 'developing';
  const econPhase = state.economyCycle?.phase ?? 'normal';
  const econMeta = ECONOMY_CYCLE_META[econPhase];
  const econNext = state.economyCycle?.nextPhase ?? 'boom';
  const showEconForecast = (state.economyCycle?.monthsRemaining ?? 12) <= 4;

  return (
    <header className="bg-[#fdfbf7] border-b-2 border-[#1e1b18] px-2.5 pt-2 pb-1.5 shrink-0 select-none">
      {/* Row 1: Company Name, Stage, Date, Speed, Fast Mode & Mute */}
      <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-stone-200">
        <div className="min-w-0 flex items-center gap-1.5">
          <span
            className="text-[12px] font-extrabold px-1.5 py-0.5 border border-[#1e1b18] text-white shrink-0"
            style={{ backgroundColor: cfg.accentColor }}
          >
            {stageInfo.name}
          </span>
          <span className="text-[13px] font-extrabold text-[#1e1b18] truncate">
            {state.companyName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="font-num text-[12px] font-bold text-stone-700 mr-0.5 whitespace-nowrap">
            {year}年{monthInYear}月
            {year <= 10 && <span className="text-[10px] text-stone-500">/10年</span>}
          </span>

          {/* Post-clear Fast Mode toggle (22s dev phase) */}
          {state.fastModeUnlocked && onToggleFastMode && (
            <button
              type="button"
              data-testid="fast-mode-toggle"
              onClick={onToggleFastMode}
              aria-pressed={state.fastModeEnabled}
              title="クリア後特典：開発フェーズを約22秒に短縮"
              className={`min-h-[28px] px-1.5 border-2 border-[#1e1b18] rounded text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                state.fastModeEnabled
                  ? 'bg-amber-400 text-[#1e1b18]'
                  : 'bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              高速{state.fastModeEnabled ? 'ON' : ''}
            </button>
          )}

          {/* Speed selector (1x / 2x / 4x) */}
          <div className="flex border-2 border-[#1e1b18] rounded overflow-hidden" role="group" aria-label="進行速度">
            {([1, 2, 4] as GameSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                aria-label={`${spd}倍速`}
                aria-pressed={state.speed === spd}
                className={`min-w-[26px] min-h-[28px] text-[12px] font-num font-bold transition-colors ${
                  state.speed === spd
                    ? 'bg-[#1e1b18] text-amber-300'
                    : 'bg-white text-stone-700 hover:bg-stone-100'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '効果音をオンにする' : '効果音をミュートにする'}
            className="min-w-[28px] min-h-[28px] border-2 border-[#1e1b18] rounded bg-white text-[#1e1b18] flex items-center justify-center hover:bg-stone-100"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Phase Status Strip + Economy Cycle Badge + Cash Runway readout */}
      <div className="flex items-center justify-between gap-1.5 py-1 border-b border-stone-200 text-[11px]">
        <div className="flex items-center gap-1 min-w-0">
          <span
            data-testid="phase-badge"
            className={`px-1.5 py-0.5 border border-[#1e1b18] font-extrabold shrink-0 ${
              isDeveloping
                ? 'bg-emerald-600 text-white'
                : 'bg-amber-200 text-[#1e1b18]'
            }`}
          >
            {isDeveloping ? '開発中' : '判断中'}
          </span>
          <span
            data-testid="economy-badge"
            title={`${econMeta.label}（${econMeta.desc}）`}
            className={`px-1.5 py-0.5 border font-extrabold shrink-0 whitespace-nowrap ${
              econPhase === 'boom'
                ? 'bg-emerald-100 border-emerald-700 text-emerald-950'
                : econPhase === 'recession'
                  ? 'bg-rose-100 border-rose-700 text-rose-950'
                  : 'bg-stone-100 border-stone-500 text-stone-800'
            }`}
          >
            景気:{econMeta.shortLabel}
            {showEconForecast ? `→${ECONOMY_CYCLE_META[econNext].shortLabel}` : ''}
          </span>
          <span className="font-num font-bold text-stone-700 truncate">
            {isDeveloping
              ? `残${remainingDevSec}秒${state.fastModeUnlocked && state.fastModeEnabled ? '(高)' : ''}`
              : '停止中'}
          </span>
        </div>

        {!isSeed ? (
          <div
            data-testid="secondary-runway"
            className={`font-num font-bold shrink-0 whitespace-nowrap ${
              isRunwayDanger
                ? 'text-red-700'
                : isRunwayWarn
                  ? 'text-amber-800'
                  : runway.isProfitable
                    ? 'text-emerald-700'
                    : 'text-stone-700'
            }`}
          >
            {runway.isProfitable
              ? '現金黒字'
              : `残${runway.months?.toFixed(1) ?? '0.0'}ヶ月 / -${runway.netBurn}万`}
          </div>
        ) : (
          <div className="font-num font-bold text-stone-600 shrink-0 whitespace-nowrap">
            {state.businesses.length > 1
              ? `${state.businesses.length}事業`
              : `シェア ${state.playerMarketShare}%`}
          </div>
        )}
      </div>

      {/* Row 2: Company-Wide KPIs (全社の現金・ランウェイ・全社顧客・全社評判) */}
      {isSeed ? (
        <div className="grid grid-cols-4 gap-1 pt-1.5 text-center" data-testid="kpi-row-seed">
          {/* Company Cash */}
          <div className="bg-stone-50 border border-stone-300 rounded px-1 py-1">
            <div className="text-[11px] text-stone-600 leading-none">全社現金</div>
            <div className="font-num text-[14px] font-bold text-[#1e1b18] mt-0.5 leading-tight truncate">
              {Math.round(state.cash).toLocaleString()}
              <span className="text-[11px] font-sans font-normal">万</span>
            </div>
          </div>

          {/* Cash Runway */}
          <div
            className={`border rounded px-1 py-1 ${
              isRunwayDanger
                ? 'bg-red-50 border-red-600 text-red-800'
                : isRunwayWarn
                  ? 'bg-amber-50 border-amber-500 text-amber-900'
                  : runway.isProfitable
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                    : 'bg-stone-50 border-stone-300 text-[#1e1b18]'
            }`}
          >
            <div className="text-[11px] leading-none font-bold">ランウェイ</div>
            <div className="font-num text-[14px] font-bold mt-0.5 leading-tight truncate">
              {runway.isProfitable ? (
                <span className="font-sans text-[12px] font-extrabold">黒字推移</span>
              ) : (
                <>
                  {runway.months?.toFixed(1) ?? '0.0'}
                  <span className="font-sans text-[11px] font-bold ml-0.5">ヶ月</span>
                </>
              )}
            </div>
          </div>

          {/* Company Total Customers */}
          <div className="bg-stone-50 border border-stone-300 rounded px-1 py-1">
            <div className="text-[11px] text-stone-600 leading-none truncate">全社顧客</div>
            <div className="font-num text-[14px] font-bold text-[#1e1b18] mt-0.5 leading-tight truncate">
              {state.customers.toLocaleString()}
            </div>
          </div>

          {/* Company Brand Reputation & Fame */}
          <div className="bg-stone-50 border border-stone-300 rounded px-1 py-1">
            <div className="text-[11px] text-stone-600 leading-none">全社評判</div>
            <div className="font-num text-[14px] font-bold text-[#1e1b18] mt-0.5 leading-tight truncate">
              ★{state.reputation.toFixed(1)}
              <span className="text-[11px] text-stone-500 ml-0.5">/{state.fame}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-1 pt-1.5 text-center" data-testid="kpi-row-growth">
          {/* Company Cash */}
          <div className="bg-stone-50 border border-stone-300 rounded px-1 py-1">
            <div className="text-[11px] text-stone-600 leading-none">全社現金</div>
            <div className="font-num text-[14px] font-bold text-[#1e1b18] mt-0.5 leading-tight truncate">
              {Math.round(state.cash).toLocaleString()}
              <span className="text-[11px] font-sans font-normal">万</span>
            </div>
          </div>

          {/* MoM Growth Rate */}
          <div
            className={`border rounded px-1 py-1 ${
              momGrowth !== null && momGrowth >= 15
                ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                : momGrowth !== null && momGrowth < 0
                  ? 'bg-red-50 border-red-500 text-red-800'
                  : 'bg-blue-50 border-blue-500 text-blue-950'
            }`}
          >
            <div className="text-[11px] leading-none font-bold">全社前月比</div>
            <div className="font-num text-[14px] font-bold mt-0.5 leading-tight truncate">
              {momGrowth === null
                ? '計測中'
                : `${momGrowth >= 0 ? '+' : ''}${momGrowth}%`}
            </div>
          </div>

          {/* Total Valuation */}
          <div className="bg-amber-50 border border-amber-500 rounded px-1 py-1 text-amber-950">
            <div className="text-[11px] leading-none font-bold truncate">
              {milestonePct !== null ? `ノルマ ${milestonePct}%` : '全社評価額'}
            </div>
            <div className="font-num text-[14px] font-bold mt-0.5 leading-tight truncate">
              {valuation.toLocaleString()}
              <span className="text-[11px] font-sans font-normal">万</span>
            </div>
          </div>

          {/* Total Customers / Brand Reputation */}
          <div className="bg-stone-50 border border-stone-300 rounded px-1 py-1">
            <div className="text-[11px] text-stone-600 leading-none">顧客 / 評判</div>
            <div className="font-num text-[13px] font-bold text-[#1e1b18] mt-0.5 leading-tight truncate">
              {state.customers.toLocaleString()}
              <span className="text-[11px] text-amber-700 ml-0.5">★{state.reputation.toFixed(1)}</span>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
