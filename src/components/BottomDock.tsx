import { BookOpen, Briefcase, Lightbulb, UserPlus, Users } from 'lucide-react';
import { getMaxMembers, getMaxProjectSlots, getNextGuideAction } from '../game/engine';
import { ActiveModal, GameState } from '../game/types';

interface BottomDockProps {
  state: GameState;
  onOpenModal: (modal: ActiveModal) => void;
}

export function BottomDock({ state, onOpenModal }: BottomDockProps) {
  const guide = getNextGuideAction(state);
  const maxSlots = getMaxProjectSlots(state);
  const maxMembers = getMaxMembers(state);
  const canPitch = state.month >= state.pitchAvailableMonth;

  const buttons: {
    id: 'plan' | 'team' | 'recruit' | 'finance' | 'menu';
    label: string;
    sub: string;
    icon: React.ReactNode;
    accent?: boolean;
  }[] = [
    {
      id: 'plan',
      label: '企画する',
      sub: `${state.activeProjects.length}/${maxSlots}枠`,
      icon: <Lightbulb className="w-5 h-5" />,
      accent: true,
    },
    {
      id: 'team',
      label: 'メンバー',
      sub: `${state.members.length}/${maxMembers}名`,
      icon: <Users className="w-5 h-5" />,
    },
    {
      id: 'recruit',
      label: '採用',
      sub: '候補一覧',
      icon: <UserPlus className="w-5 h-5" />,
    },
    {
      id: 'finance',
      label: '広告・調達',
      sub: canPitch ? 'ピッチ可' : '資金管理',
      icon: <Briefcase className="w-5 h-5" />,
    },
    {
      id: 'menu',
      label: 'メニュー',
      sub: '図鑑・実績',
      icon: <BookOpen className="w-5 h-5" />,
    },
  ];

  return (
    <nav
      aria-label="メイン操作メニュー"
      className="bg-[#fdfbf7] border-t-2 border-[#1e1b18] px-2 py-2 grid grid-cols-5 gap-1.5 shrink-0"
    >
      {buttons.map((btn) => {
        const isGuided = guide.targetDock === btn.id;
        return (
          <button
            key={btn.id}
            type="button"
            onClick={() => onOpenModal(btn.id)}
            className={`pixel-btn min-h-[56px] px-1 py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 ${
              isGuided
                ? 'bg-amber-400 text-[#1e1b18] pixel-btn-guided'
                : btn.accent
                  ? 'bg-blue-600 text-white hover:bg-blue-500'
                  : 'bg-white text-[#1e1b18] hover:bg-stone-100'
            }`}
          >
            {btn.icon}
            <span className="text-[12px] font-extrabold leading-tight whitespace-nowrap">
              {btn.label}
            </span>
            <span
              className={`text-[10px] font-bold leading-none whitespace-nowrap ${
                isGuided
                  ? 'text-amber-950'
                  : btn.accent
                    ? 'text-blue-100'
                    : 'text-stone-500'
              }`}
            >
              {btn.sub}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
