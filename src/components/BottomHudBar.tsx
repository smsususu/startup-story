import { Building2, ChevronDown, FastForward, LayoutGrid, Play } from 'lucide-react';
import { COMPANY_TYPES } from '../game/data/companyTypes';
import { isBusinessDelegatedActive } from '../game/directors';
import {
  canLaunchNewBusiness,
  estimateProjectWeeksRemaining,
  getActiveBusiness,
  getMaxBusinessCount,
  getNextGuideAction,
} from '../game/engine';
import { getBusinessFreshness, getFreshnessStatusMeta } from '../game/realism';
import { GameState } from '../game/types';

interface BottomHudBarProps {
  state: GameState;
  onOpenMenu: () => void;
  onOpenPortfolio: () => void;
  onNextWeek?: () => void;
  onAdvanceFourWeeks?: () => void;
}

export function BottomHudBar({
  state,
  onOpenMenu,
  onOpenPortfolio,
  onNextWeek,
  onAdvanceFourWeeks,
}: BottomHudBarProps) {
  const activeBiz = getActiveBusiness(state);
  const cfg = COMPANY_TYPES[activeBiz.type];
  const maxBiz = getMaxBusinessCount(state);
  const canLaunchNew = canLaunchNewBusiness(state);
  const isDelegated = isBusinessDelegatedActive(activeBiz);
  const proj = activeBiz.activeProjects[0] ?? null;
  const weeksLeft = proj ? estimateProjectWeeksRemaining(activeBiz, proj) : null;
  const bizFreshness = getBusinessFreshness(activeBiz);
  const freshMeta = getFreshnessStatusMeta(bizFreshness);
  const trendLabel = cfg.axisA.find((a) => a.id === activeBiz.currentTrendAxisA)?.label ?? '';
  const pendingApprovalCount = state.approvalQueue.length;
  const guide = getNextGuideAction(state);
  const highlightMenu = Boolean(guide.targetDock);
  const currentWeek = state.week ?? 1;
  const nextWeekSubLabel = currentWeek < 4 ? `W${currentWeek}→W${currentWeek + 1}` : 'W4→月末';

  return (
    <nav
      aria-label="事業要約と週次進行操作"
      data-testid="bottom-hud-bar"
      className="bg-[#fdfbf7] border-t-2 border-[#1e1b18] px-1.5 py-1.5 flex items-stretch gap-1.5 shrink-0 select-none"
    >
      {/* Left: Compact Active Business & Development Summary Card */}
      <div
        data-testid="bottom-summary-bar"
        className="flex-1 min-w-0 bg-stone-50 border-2 border-[#1e1b18] rounded-lg px-2 py-1 flex flex-col justify-between gap-1"
      >
        {/* Top Line: Tappable Active Business Name (jumps straight to 事業一覧) */}
        <div className="flex items-center justify-between gap-1 min-w-0">
          <button
            type="button"
            data-testid="bottom-biz-switcher"
            onClick={onOpenPortfolio}
            title="タップして事業一覧（ポートフォリオ）を開く"
            className="flex items-center gap-1 min-w-0 text-left group hover:opacity-85 transition-opacity"
          >
            <span
              className="w-2.5 h-2.5 border border-[#1e1b18] shrink-0"
              style={{ backgroundColor: cfg.accentColor }}
            />
            <span className="text-[11px] font-extrabold text-[#1e1b18] truncate group-hover:underline">
              {activeBiz.name}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-num font-bold text-stone-600 shrink-0">
              <Building2 className="w-2.5 h-2.5" />
              {state.businesses.length}/{maxBiz}
              <ChevronDown className="w-2.5 h-2.5" />
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {canLaunchNew && (
              <span className="px-1 py-0.2 text-[9px] font-extrabold bg-amber-300 text-[#1e1b18] border border-[#1e1b18] rounded whitespace-nowrap">
                新規可
              </span>
            )}
            {isDelegated && (
              <span className="px-1 py-0.2 text-[9px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-700 rounded whitespace-nowrap">
                委任
              </span>
            )}
          </div>
        </div>

        {/* Bottom Line: Current Product Progress (with weeks left) OR Business Key Metrics */}
        {proj ? (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-1 text-[10px] leading-tight">
              <span className="font-bold text-stone-800 truncate">
                {proj.name}
                {proj.deathMarch ? '【加速】' : ''}
              </span>
              <span
                className="font-num font-extrabold shrink-0 whitespace-nowrap"
                style={{ color: cfg.accentDark }}
              >
                {Math.round(proj.progress)}% · 残{weeksLeft}週
              </span>
            </div>
            <div className="h-1.5 bg-stone-200 border border-[#1e1b18] overflow-hidden rounded-xs">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${Math.min(100, Math.round(proj.progress))}%`,
                  backgroundColor: cfg.accentColor,
                }}
              />
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-stone-700 leading-tight">
            <div className="flex items-center gap-1 min-w-0 truncate">
              <span
                data-testid="business-freshness-badge"
                className={`font-num font-extrabold shrink-0 ${
                  freshMeta.tone === 'fresh'
                    ? 'text-emerald-800'
                    : freshMeta.tone === 'aging'
                      ? 'text-amber-800'
                      : 'text-rose-800'
                }`}
              >
                鮮度{bizFreshness}%
              </span>
              <span aria-hidden="true" className="text-stone-400">
                ·
              </span>
              <span className="truncate">流行:{trendLabel}</span>
            </div>
            <span className="font-num shrink-0 whitespace-nowrap text-stone-600">
              シェア{activeBiz.marketShare}%
            </span>
          </div>
        )}
      </div>

      {/* Right Action Cluster: Menu (with Approval Badge) + Primary「次の週へ」+ Compact「4週」 */}
      <div className="flex items-stretch gap-1 shrink-0">
        {/* Menu Button */}
        <button
          type="button"
          data-testid="open-menu-btn"
          onClick={onOpenMenu}
          className={`pixel-btn relative min-w-[58px] min-h-[54px] px-2 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 shrink-0 ${
            pendingApprovalCount > 0
              ? 'bg-rose-700 hover:bg-rose-600 text-white'
              : highlightMenu
                ? 'bg-amber-400 hover:bg-amber-300 text-[#1e1b18] pixel-btn-guided'
                : 'bg-[#1e1b18] hover:bg-stone-800 text-amber-300'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span className="font-pixel text-[11px] font-extrabold leading-none whitespace-nowrap">
            メニュー
          </span>
          {pendingApprovalCount > 0 && (
            <span
              data-testid="menu-approval-badge"
              aria-label={`未処理の決裁 ${pendingApprovalCount}件`}
              className="absolute -top-2 -right-1.5 min-w-[20px] h-[20px] px-1 rounded-full bg-red-600 text-white border-2 border-[#1e1b18] shadow-[0_2px_0_#1e1b18] font-num text-[10px] font-extrabold flex items-center justify-center"
            >
              {pendingApprovalCount}
            </span>
          )}
        </button>

        {/* Primary Prominent「次の週へ」Button */}
        <button
          type="button"
          data-testid="next-week-btn"
          onClick={onNextWeek}
          className="pixel-btn min-w-[84px] min-h-[54px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex flex-col items-center justify-center gap-0.5 shrink-0"
        >
          <span className="flex items-center gap-0.5 font-pixel text-[13px] font-extrabold leading-none whitespace-nowrap">
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            次の週へ
          </span>
          <span className="font-num text-[9px] font-bold text-emerald-100 leading-none whitespace-nowrap">
            {nextWeekSubLabel}
          </span>
        </button>

        {/* Compact Secondary「4週」Batch Button */}
        <button
          type="button"
          data-testid="advance-4weeks-btn"
          onClick={onAdvanceFourWeeks}
          title="最大4週（当月末まで）まとめて進行。リリース・決裁・危機・イベント発生時は途中停止します"
          className="pixel-btn min-w-[44px] min-h-[54px] px-1.5 py-1 rounded-lg bg-amber-200 hover:bg-amber-300 text-[#1e1b18] flex flex-col items-center justify-center gap-0.5 shrink-0"
        >
          <FastForward className="w-3.5 h-3.5 shrink-0" />
          <span className="font-num text-[11px] font-extrabold leading-none whitespace-nowrap">
            4週
          </span>
          <span className="text-[8px] font-bold text-stone-700 leading-none whitespace-nowrap">
            月末へ
          </span>
        </button>
      </div>
    </nav>
  );
}
