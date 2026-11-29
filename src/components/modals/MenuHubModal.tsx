import {
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  ClipboardCheck,
  HelpCircle,
  Lightbulb,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { ACHIEVEMENTS } from '../../game/data/texts';
import {
  canLaunchNewBusiness,
  getActiveBusiness,
  getAvailableCandidates,
  getMaxBusinessCount,
  getMaxMembers,
  getMaxProjectSlots,
  getNextGuideAction,
} from '../../game/engine';
import { getBusinessFreshness, getTotalDebt } from '../../game/realism';
import { ActiveModal, GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';

interface MenuHubModalProps {
  state: GameState;
  onClose: () => void;
  onSelectDestination: (modal: ActiveModal) => void;
}

export function MenuHubModal({ state, onClose, onSelectDestination }: MenuHubModalProps) {
  const activeBiz = getActiveBusiness(state);
  const guide = getNextGuideAction(state);
  const maxSlots = getMaxProjectSlots(state);
  const maxMembers = getMaxMembers(state);
  const maxBiz = getMaxBusinessCount(state);
  const canLaunchNew = canLaunchNewBusiness(state);
  const pendingApprovals = state.approvalQueue.length;
  const bizFreshness = getBusinessFreshness(activeBiz);
  const totalDebt = getTotalDebt(state);
  const totalMembers = state.businesses.reduce((s, b) => s + b.members.length, 0);
  const discoveredCount = Object.keys(state.discoveredCombos).length;
  const canPitch = state.month >= state.pitchAvailableMonth;

  const items: {
    id: Exclude<ActiveModal, null>;
    testId: string;
    label: string;
    sub: string;
    icon: React.ReactNode;
    badge?: number;
    highlight?: boolean;
    tone?: 'primary' | 'danger' | 'accent' | 'default';
  }[] = [
    {
      id: 'plan',
      testId: 'menu-item-plan',
      label: '企画・開発',
      sub: `${activeBiz.activeProjects.length}/${maxSlots}枠 · 鮮度${bizFreshness}%`,
      icon: <Lightbulb className="w-5 h-5" />,
      highlight: guide.targetDock === 'plan',
      tone: 'primary',
    },
    {
      id: 'recruit',
      testId: 'menu-item-recruit',
      label: '採用',
      sub: `候補${getAvailableCandidates(state).length}名 · ${activeBiz.members.length}/${maxMembers}名`,
      icon: <UserPlus className="w-5 h-5" />,
      highlight: guide.targetDock === 'recruit',
    },
    {
      id: 'portfolio',
      testId: 'menu-item-portfolio',
      label: '事業一覧',
      sub: canLaunchNew
        ? `${state.businesses.length}/${maxBiz}事業 · 新規可!`
        : `${state.businesses.length}/${maxBiz}事業を管理`,
      icon: <Building2 className="w-5 h-5" />,
      highlight: guide.targetDock === 'portfolio' || canLaunchNew,
      tone: canLaunchNew ? 'accent' : 'default',
    },
    {
      id: 'approval',
      testId: 'menu-item-approval',
      label: '決裁キュー',
      sub: pendingApprovals > 0 ? `要対応 ${pendingApprovals}件あり` : '未処理なし・部長管理',
      icon: <ClipboardCheck className="w-5 h-5" />,
      badge: pendingApprovals > 0 ? pendingApprovals : undefined,
      highlight: pendingApprovals > 0 || guide.targetDock === 'approval',
      tone: pendingApprovals > 0 ? 'danger' : 'default',
    },
    {
      id: 'finance',
      testId: 'menu-item-finance',
      label: '資金調達',
      sub: canPitch
        ? `VCピッチ可 · 持株${(state.founderEquityPct ?? 100).toFixed(0)}%`
        : `融資・広告 · 借入${totalDebt}万`,
      icon: <Briefcase className="w-5 h-5" />,
      highlight: guide.targetDock === 'finance',
    },
    {
      id: 'management',
      testId: 'menu-item-management',
      label: '月次・経営情報',
      sub: '簡易PL・全社サマリー・競合',
      icon: <BarChart3 className="w-5 h-5" />,
    },
    {
      id: 'team',
      testId: 'menu-item-team',
      label: 'メンバー管理',
      sub: `全社${totalMembers}名 · 昇給・休養`,
      icon: <Users className="w-5 h-5" />,
      highlight: guide.targetDock === 'team',
    },
    {
      id: 'encyclopedia',
      testId: 'menu-item-encyclopedia',
      label: '図鑑・実績',
      sub: `図鑑${discoveredCount} · 実績${state.achievements.length}/${ACHIEVEMENTS.length}`,
      icon: <BookOpen className="w-5 h-5" />,
    },
    {
      id: 'help',
      testId: 'menu-item-help',
      label: '遊び方・ヘルプ',
      sub: '基本ルール・決算の見方',
      icon: <HelpCircle className="w-5 h-5" />,
    },
    {
      id: 'settings',
      testId: 'menu-item-settings',
      label: '設定',
      sub: '速度・音量・セーブ・タイトル',
      icon: <Settings className="w-5 h-5" />,
    },
  ];

  return (
    <ModalFrame
      title="経営メニュー"
      subtitle={`${state.companyName} · 表示中：${activeBiz.name}`}
      headerBg="#1e1b18"
      onClose={onClose}
    >
      <div className="flex flex-col gap-2.5" data-testid="menu-hub-grid">
        {pendingApprovals > 0 && (
          <button
            type="button"
            onClick={() => onSelectDestination('approval')}
            className="w-full px-3 py-2 bg-rose-50 hover:bg-rose-100 border-2 border-rose-700 rounded-lg text-left flex items-center justify-between gap-2 transition-colors"
          >
            <span className="text-[12px] font-extrabold text-rose-900">
              未処理の決裁案件が {pendingApprovals}件 届いています
            </span>
            <span className="px-2 py-0.5 bg-rose-600 text-white rounded text-[11px] font-extrabold shrink-0">
              すぐ確認 →
            </span>
          </button>
        )}

        {/* Crisp 2-Column Retro Pixel Menu Grid */}
        <div className="grid grid-cols-2 gap-2">
          {items.map((item) => {
            let colorClass = 'bg-white hover:bg-stone-50 text-[#1e1b18]';
            let subClass = 'text-stone-600';
            if (item.tone === 'danger') {
              colorClass = 'bg-rose-600 hover:bg-rose-700 text-white';
              subClass = 'text-rose-100';
            } else if (item.highlight) {
              colorClass = 'bg-amber-300 hover:bg-amber-400 text-[#1e1b18]';
              subClass = 'text-amber-950';
            } else if (item.tone === 'primary') {
              colorClass = 'bg-blue-600 hover:bg-blue-700 text-white';
              subClass = 'text-blue-100';
            }

            return (
              <button
                key={item.id}
                type="button"
                data-testid={item.testId}
                onClick={() => onSelectDestination(item.id)}
                className={`pixel-btn relative min-h-[66px] px-2.5 py-2 rounded-lg text-left flex items-center gap-2 ${colorClass}`}
              >
                <div className="shrink-0 opacity-95">{item.icon}</div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-extrabold leading-tight truncate">
                    {item.label}
                  </div>
                  <div className={`text-[10px] font-bold leading-snug mt-0.5 truncate ${subClass}`}>
                    {item.sub}
                  </div>
                </div>

                {item.badge !== undefined && (
                  <span
                    data-testid="menu-item-approval-badge"
                    className="absolute -top-2 -right-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-red-600 text-white border-2 border-[#1e1b18] shadow-[0_2px_0_#1e1b18] font-num text-[11px] font-extrabold flex items-center justify-center"
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </ModalFrame>
  );
}
