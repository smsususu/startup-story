import { Building2, ChevronDown, LayoutGrid } from 'lucide-react';
import { COMPANY_TYPES } from '../game/data/companyTypes';
import { isBusinessDelegatedActive } from '../game/directors';
import {
  canLaunchNewBusiness,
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
}

export function BottomHudBar({ state, onOpenMenu, onOpenPortfolio }: BottomHudBarProps) {
  const activeBiz = getActiveBusiness(state);
  const cfg = COMPANY_TYPES[activeBiz.type];
  const maxBiz = getMaxBusinessCount(state);
  const canLaunchNew = canLaunchNewBusiness(state);
  const isDelegated = isBusinessDelegatedActive(activeBiz);
  const proj = activeBiz.activeProjects[0] ?? null;
  const bizFreshness = getBusinessFreshness(activeBiz);
  const freshMeta = getFreshnessStatusMeta(bizFreshness);
  const trendLabel = cfg.axisA.find((a) => a.id === activeBiz.currentTrendAxisA)?.label ?? '';
  const pendingApprovalCount = state.approvalQueue.length;
  const guide = getNextGuideAction(state);
  const highlightMenu = Boolean(guide.targetDock) && state.phase === 'decision';

  return (
    <nav
      aria-label="事業要約とメインメニュー"
      data-testid="bottom-hud-bar"
      className="bg-[#fdfbf7] border-t-2 border-[#1e1b18] px-2 py-1.5 flex items-stretch gap-2 shrink-0 select-none"
    >
      {/* Left/Center: Slim Active Business & In-Progress Product Summary Bar */}
      <div
        data-testid="bottom-summary-bar"
        className="flex-1 min-w-0 bg-stone-50 border-2 border-[#1e1b18] rounded-lg px-2 py-1.5 flex flex-col justify-between gap-1"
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
            <span className="text-[12px] font-extrabold text-[#1e1b18] truncate group-hover:underline">
              {activeBiz.name}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-num font-bold text-stone-600 bg-stone-200/80 border border-stone-400 rounded px-1 py-0.2 shrink-0">
              <Building2 className="w-2.5 h-2.5" />
              {state.businesses.length}/{maxBiz}
              <ChevronDown className="w-2.5 h-2.5" />
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {canLaunchNew && (
              <span className="px-1 py-0.2 text-[9px] font-extrabold bg-amber-300 text-[#1e1b18] border border-[#1e1b18] rounded">
                新規可
              </span>
            )}
            {isDelegated && (
              <span className="px-1 py-0.2 text-[9px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-700 rounded">
                部長委任
              </span>
            )}
          </div>
        </div>

        {/* Bottom Line: Current Product Progress OR Business Key Metrics */}
        {proj ? (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] leading-tight">
              <span className="font-bold text-stone-800 truncate">
                {state.phase === 'developing' ? '開発中' : '待機'}: {proj.name}
                {proj.deathMarch ? '【加速】' : ''}
              </span>
              <span
                className="font-num font-extrabold shrink-0"
                style={{ color: cfg.accentDark }}
              >
                {Math.round(proj.progress)}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-stone-200 border border-[#1e1b18] overflow-hidden rounded-xs">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.min(100, Math.round(proj.progress))}%`,
                    backgroundColor: cfg.accentColor,
                  }}
                />
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-num font-bold text-stone-700 shrink-0 whitespace-nowrap">
                <span>品質{Math.round(proj.qualityScore)}</span>
                <span>訴求{Math.round(proj.appealScore)}</span>
                <span>知名{state.fame}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-stone-700 leading-tight">
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span
                data-testid="business-freshness-badge"
                className={`font-num font-extrabold px-1 py-0.2 rounded border shrink-0 ${
                  freshMeta.tone === 'fresh'
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                    : freshMeta.tone === 'aging'
                      ? 'bg-amber-50 border-amber-500 text-amber-900'
                      : 'bg-rose-50 border-rose-600 text-rose-900'
                }`}
              >
                鮮度{bizFreshness}%
              </span>
              <span className="truncate">流行:{trendLabel}</span>
            </div>
            <div className="flex items-center gap-1.5 font-num shrink-0 whitespace-nowrap">
              <span>知名{state.fame}</span>
              <span>シェア{activeBiz.marketShare}%</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Right Large Prominent「メニュー」Button with Approval Queue Badge */}
      <button
        type="button"
        data-testid="open-menu-btn"
        onClick={onOpenMenu}
        className={`pixel-btn relative min-w-[96px] min-h-[56px] px-3 py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 shrink-0 ${
          pendingApprovalCount > 0
            ? 'bg-rose-700 hover:bg-rose-600 text-white'
            : highlightMenu
              ? 'bg-amber-400 hover:bg-amber-300 text-[#1e1b18] pixel-btn-guided'
              : 'bg-[#1e1b18] hover:bg-stone-800 text-amber-300'
        }`}
      >
        <LayoutGrid className="w-5 h-5" />
        <span className="font-pixel text-[14px] font-extrabold leading-none whitespace-nowrap">
          メニュー
        </span>
        <span
          className={`text-[9px] font-bold leading-none whitespace-nowrap ${
            pendingApprovalCount > 0
              ? 'text-rose-100'
              : highlightMenu
                ? 'text-amber-950'
                : 'text-stone-300'
          }`}
        >
          {pendingApprovalCount > 0 ? `決裁 ${pendingApprovalCount}件` : '操作一覧'}
        </span>

        {pendingApprovalCount > 0 && (
          <span
            data-testid="menu-approval-badge"
            aria-label={`未処理の決裁 ${pendingApprovalCount}件`}
            className="absolute -top-2 -right-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-red-600 text-white border-2 border-[#1e1b18] shadow-[0_2px_0_#1e1b18] font-num text-[11px] font-extrabold flex items-center justify-center"
          >
            {pendingApprovalCount}
          </span>
        )}
      </button>
    </nav>
  );
}
