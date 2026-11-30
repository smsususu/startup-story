import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { calculateRunway } from '../game/engine';
import { ECONOMY_CYCLE_META } from '../game/realism';
import { GameState } from '../game/types';

interface StatusBarProps {
  state: GameState;
  muted: boolean;
  onToggleMute: () => void;
}

export function StatusBar({
  state,
  muted,
  onToggleMute,
}: StatusBarProps) {
  const runway = calculateRunway(state);
  const year = Math.floor((state.month - 1) / 12) + 1;
  const monthInYear = ((state.month - 1) % 12) + 1;
  const week = state.week ?? 1;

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
      {/* Slim Row 1: Date (Year/Month/Week) + Turn Phase + Economy + Audio */}
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-stone-200">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            data-testid="date-week-readout"
            className="font-num text-[13px] font-extrabold text-[#1e1b18] whitespace-nowrap"
          >
            {year}年{monthInYear}月
            <span className="text-[11px] text-amber-800 ml-1">第{week}週</span>
          </span>

          <span aria-hidden="true" className="text-stone-300">
            ·
          </span>

          <span
            data-testid="phase-badge"
            className="text-[11px] font-extrabold text-stone-700 whitespace-nowrap"
          >
            判断フェーズ
          </span>

          <span aria-hidden="true" className="text-stone-300">
            ·
          </span>

          <span
            data-testid="economy-badge"
            title={`${econMeta.label}（${econMeta.desc}）`}
            className={`text-[11px] font-extrabold leading-tight shrink-0 whitespace-nowrap ${
              econPhase === 'boom'
                ? 'text-emerald-800'
                : econPhase === 'recession'
                  ? 'text-rose-800'
                  : 'text-stone-700'
            }`}
          >
            景気:{econMeta.shortLabel}
            {showEconForecast ? `→${ECONOMY_CYCLE_META[econNext].shortLabel}` : ''}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? '効果音をオンにする' : '効果音をミュートにする'}
          className="min-w-[28px] min-h-[26px] border border-[#1e1b18] rounded bg-white text-[#1e1b18] flex items-center justify-center hover:bg-stone-100 shrink-0"
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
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
