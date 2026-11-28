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

  return (
    <div
      className={`px-3 py-1.5 border-b-2 border-[#1e1b18] flex items-center justify-between gap-2 shrink-0 ${
        guide.urgent ? 'bg-red-100 text-red-950' : 'bg-amber-100 text-[#1e1b18]'
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className={`text-[12px] font-extrabold px-1.5 py-0.5 border border-[#1e1b18] shrink-0 ${
            guide.urgent ? 'bg-red-600 text-white' : 'bg-amber-400 text-[#1e1b18]'
          }`}
        >
          つぎのやること
        </span>
        <span className="text-[13px] font-bold truncate">{guide.text}</span>
      </div>

      {guide.targetDock && (
        <button
          type="button"
          onClick={handleClick}
          className="shrink-0 min-h-[28px] px-2 bg-[#1e1b18] text-amber-300 rounded text-[12px] font-bold flex items-center gap-0.5 hover:bg-stone-800"
        >
          開く
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
