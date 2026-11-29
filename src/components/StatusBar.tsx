import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { calculateRunway, getDevPhaseDurationSec } from '../game/engine';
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
  const runway = calculateRunway(state);
  const year = Math.floor((state.month - 1) / 12) + 1;
  const monthInYear = ((state.month - 1) % 12) + 1;
  const isDeveloping = state.phase === 'developing';
  const devDuration = getDevPhaseDurationSec(state);
  const week = isDeveloping
    ? Math.min(4, Math.floor((state.monthElapsedSec / Math.max(1, devDuration)) * 4) + 1)
    : 1;

  const isRunwayDanger = !runway.isProfitable && runway.months !== null && runway.months < 3;
  const isRunwayWarn = !runway.isProfitable && runway.months !== null && runway.months >= 3 && runway.months < 5;

  const econPhase = state.economyCycle?.phase ?? 'normal';
  const econMeta = ECONOMY_CYCLE_META[econPhase];
  const econNext = state.economyCycle?.nextPhase ?? 'boom';
  const showEconForecast = (state.economyCycle?.monthsRemaining ?? 12) <= 4;

  // Brief delta indicators when cash or customers change
  const roundedCash = Math.round(state.cash);
  const prevCashRef = useRef<number>(roundedCash);
  const prevCustRef = useRef<number>(state.customers);
  const [cashDelta, setCashDelta] = useState<number>(0);
  const [custDelta, setCustDelta] = useState<number>(0);

  useEffect(() => {
    const diff = roundedCash - prevCashRef.current;
    prevCashRef.current = roundedCash;
    if (diff !== 0) {
      setCashDelta(diff);
      const t = window.setTimeout(() => setCashDelta(0), 2600);
      return () => window.clearTimeout(t);
    }
  }, [roundedCash]);

  useEffect(() => {
    const diff = state.customers - prevCustRef.current;
    prevCustRef.current = state.customers;
    if (diff !== 0) {
      setCustDelta(diff);
      const t = window.setTimeout(() => setCustDelta(0), 2600);
      return () => window.clearTimeout(t);
    }
  }, [state.customers]);

  return (
    <header
      data-testid="slim-status-bar"
      className="bg-[#fdfbf7] border-b-2 border-[#1e1b18] px-2 pt-1.5 pb-1 shrink-0 select-none"
    >
      {/* Slim Row 1: Date (Year/Month/Week) + Economy + Phase + Compact Speed & Audio */}
      <div className="flex items-center justify-between gap-1 pb-1 border-b border-stone-200">
        <div className="flex items-center gap-1 min-w-0">
          <span
            data-testid="date-week-readout"
            className="font-num text-[12px] font-extrabold text-[#1e1b18] whitespace-nowrap"
          >
            {year}年{monthInYear}月
            <span className="text-[10px] text-stone-600 ml-0.5">W{week}</span>
          </span>

          <span
            data-testid="phase-badge"
            className={`px-1 py-0.2 border border-[#1e1b18] text-[10px] font-extrabold leading-tight shrink-0 ${
              isDeveloping ? 'bg-emerald-600 text-white' : 'bg-amber-200 text-[#1e1b18]'
            }`}
          >
            {isDeveloping ? '開発' : '判断'}
          </span>

          <span
            data-testid="economy-badge"
            title={`${econMeta.label}（${econMeta.desc}）`}
            className={`px-1 py-0.2 border text-[10px] font-extrabold leading-tight shrink-0 whitespace-nowrap ${
              econPhase === 'boom'
                ? 'bg-emerald-100 border-emerald-700 text-emerald-950'
                : econPhase === 'recession'
                  ? 'bg-rose-100 border-rose-700 text-rose-950'
                  : 'bg-stone-100 border-stone-500 text-stone-800'
            }`}
          >
            {econMeta.shortLabel}
            {showEconForecast ? `→${ECONOMY_CYCLE_META[econNext].shortLabel}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {state.fastModeUnlocked && onToggleFastMode && (
            <button
              type="button"
              data-testid="fast-mode-toggle"
              onClick={onToggleFastMode}
              aria-pressed={state.fastModeEnabled}
              title="クリア後特典：開発フェーズを約22秒に短縮"
              className={`min-h-[24px] px-1.5 border border-[#1e1b18] rounded text-[10px] font-extrabold transition-colors whitespace-nowrap ${
                state.fastModeEnabled
                  ? 'bg-amber-400 text-[#1e1b18]'
                  : 'bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              高速{state.fastModeEnabled ? 'ON' : ''}
            </button>
          )}

          <div
            className="flex border border-[#1e1b18] rounded overflow-hidden"
            role="group"
            aria-label="進行速度"
          >
            {([1, 2, 4] as GameSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                aria-label={`${spd}倍速`}
                aria-pressed={state.speed === spd}
                className={`min-w-[23px] min-h-[24px] text-[11px] font-num font-bold transition-colors ${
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
            className="min-w-[24px] min-h-[24px] border border-[#1e1b18] rounded bg-white text-[#1e1b18] flex items-center justify-center hover:bg-stone-100"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Slim Row 2: 4 Core Company-Wide KPIs (現金 / ランウェイ / 全社顧客 / 全社評判) */}
      <div className="grid grid-cols-4 gap-1 pt-1 text-center" data-testid="kpi-row">
        {/* Cash */}
        <div className="bg-stone-50 border border-stone-300 rounded px-1 py-0.5 min-w-0">
          <div className="flex items-center justify-center gap-0.5 text-[10px] text-stone-600 leading-none">
            <span>現金</span>
            {cashDelta !== 0 && (
              <span
                className={`font-num font-extrabold text-[9px] ${
                  cashDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {cashDelta > 0 ? `+${cashDelta}` : cashDelta}
              </span>
            )}
          </div>
          <div className="font-num text-[13px] font-extrabold text-[#1e1b18] leading-tight truncate mt-0.5">
            {roundedCash.toLocaleString()}
            <span className="text-[10px] font-sans font-bold">万</span>
          </div>
        </div>

        {/* Runway */}
        <div
          data-testid="runway-kpi"
          className={`border rounded px-1 py-0.5 min-w-0 ${
            isRunwayDanger
              ? 'bg-red-50 border-red-600 text-red-800'
              : isRunwayWarn
                ? 'bg-amber-50 border-amber-500 text-amber-900'
                : runway.isProfitable
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                  : 'bg-stone-50 border-stone-300 text-[#1e1b18]'
          }`}
        >
          <div className="text-[10px] leading-none font-bold">ランウェイ</div>
          <div className="font-num text-[13px] font-extrabold leading-tight truncate mt-0.5">
            {runway.isProfitable ? (
              <span className="font-sans text-[11px] font-extrabold">黒字推移</span>
            ) : (
              <>
                {runway.months?.toFixed(1) ?? '0.0'}
                <span className="font-sans text-[10px] font-bold">ヶ月</span>
              </>
            )}
          </div>
        </div>

        {/* Total Customers */}
        <div className="bg-stone-50 border border-stone-300 rounded px-1 py-0.5 min-w-0">
          <div className="flex items-center justify-center gap-0.5 text-[10px] text-stone-600 leading-none">
            <span>全社顧客</span>
            {custDelta !== 0 && (
              <span
                className={`font-num font-extrabold text-[9px] ${
                  custDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {custDelta > 0 ? `+${custDelta}` : custDelta}
              </span>
            )}
          </div>
          <div className="font-num text-[13px] font-extrabold text-[#1e1b18] leading-tight truncate mt-0.5">
            {state.customers.toLocaleString()}
          </div>
        </div>

        {/* Company Reputation */}
        <div className="bg-stone-50 border border-stone-300 rounded px-1 py-0.5 min-w-0">
          <div className="text-[10px] text-stone-600 leading-none">全社評判</div>
          <div className="font-num text-[13px] font-extrabold text-[#1e1b18] leading-tight truncate mt-0.5">
            <span className="text-amber-600">★</span>
            {state.reputation.toFixed(1)}
          </div>
        </div>
      </div>
    </header>
  );
}
