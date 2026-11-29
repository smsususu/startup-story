import { ArrowRight } from 'lucide-react';
import { getNextGuideAction } from '../game/engine';
import { ActiveModal, GameState } from '../game/types';

interface GuideBarProps {
  state: GameState;
  onOpenModal: (modal: ActiveModal) => void;
  onOpenPortfolio: () => void;
}

export function GuideBar({ state, onOpenModal, onOpenPortfolio }: GuideBarProps) {
  const guide = getNextGuideAction(state);

  const handleClick = () => {
    if (guide.targetDock === 'portfolio') {
      onOpenPortfolio();
    } else if (guide.targetDock) {
      onOpenModal(guide.targetDock);
    }
  };

  const clickable = Boolean(guide.targetDock);

  return (
    <button
      type="button"
      data-testid="guide-bar"
      disabled={!clickable}
      onClick={handleClick}
      className={`w-full px-2.5 py-1 border-b-2 border-[#1e1b18] flex items-center justify-between gap-1.5 shrink-0 text-left transition-colors disabled:cursor-default ${
        guide.urgent
          ? 'bg-red-100 hover:bg-red-200/80 text-red-950'
          : 'bg-amber-100/95 hover:bg-amber-200/80 text-[#1e1b18]'
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className={`text-[10px] font-extrabold px-1.5 py-0.5 border border-[#1e1b18] shrink-0 leading-none ${
            guide.urgent ? 'bg-red-600 text-white' : 'bg-amber-400 text-[#1e1b18]'
          }`}
        >
          つぎのやること
        </span>
        <span className="text-[12px] font-bold truncate">{guide.text}</span>
      </div>

      {clickable && (
        <span className="shrink-0 px-1.5 py-0.5 bg-[#1e1b18] text-amber-300 rounded text-[10px] font-extrabold flex items-center gap-0.5">
          開く
          <ArrowRight className="w-3 h-3" />
        </span>
      )}
    </button>
  );
}
