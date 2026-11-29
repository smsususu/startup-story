import { useEffect, useMemo } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { createInitialGameState } from '../game/engine';
import { CANDIDATE_POOL } from '../game/data/candidates';
import { OfficeCanvas } from './OfficeCanvas';
import { NewGamePlusCarryOver } from '../game/types';

interface TitleScreenProps {
  hasSave: boolean;
  savedSummary?: {
    companyName: string;
    month: number;
    stage: string;
    cash: number;
    businessCount?: number;
  } | null;
  carryOver: NewGamePlusCarryOver | null;
  muted: boolean;
  onToggleMute: () => void;
  onContinue: () => void;
  onNewGame: () => void;
}

export function TitleScreen({
  hasSave,
  savedSummary,
  carryOver,
  muted,
  onToggleMute,
  onContinue,
  onNewGame,
}: TitleScreenProps) {
  // Demo animated office diorama for live pixel-art Title Screen stage
  const demoState = useMemo(() => {
    const base = createInitialGameState('saas', 'スタートアップ社', '創業者', null, true);
    base.officeLevel = 2;
    base.members = [
      base.members[0],
      { ...CANDIDATE_POOL[0], level: 2, exp: 0, fatigue: 10, loyalty: 85, monthsWithoutRest: 0, monthsWithoutRaise: 0, restingMonths: 0 },
      { ...CANDIDATE_POOL[12], level: 2, exp: 0, fatigue: 15, loyalty: 82, monthsWithoutRest: 0, monthsWithoutRaise: 0, restingMonths: 0 },
      { ...CANDIDATE_POOL[24], level: 2, exp: 0, fatigue: 5, loyalty: 88, monthsWithoutRest: 0, monthsWithoutRaise: 0, restingMonths: 0 },
    ];
    return base;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (hasSave) onContinue();
        else onNewGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasSave, onContinue, onNewGame]);

  return (
    <div className="relative h-full w-full flex flex-col bg-[#2b2118] text-[#fdfbf7] overflow-hidden">
      {/* Top Utility Mute Button */}
      <div className="absolute top-3 right-3 z-20">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? '効果音をオンにする' : '効果音をミュートにする'}
          className="pixel-btn min-h-[40px] min-w-[40px] bg-[#fdfbf7] text-[#1e1b18] flex items-center justify-center rounded-md"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Upper Section: Custom SVG Pixel Game Emblem & Title Lockup */}
      <div className="relative z-10 pt-8 pb-4 px-5 flex flex-col items-center text-center bg-gradient-to-b from-[#3a2819] via-[#2b1f15] to-[#1e1b18] border-b-2 border-[#1e1b18]">
        <svg
          viewBox="0 0 320 92"
          className="w-full max-w-[310px] h-auto drop-shadow-[0_4px_0_#0f131a]"
          role="img"
          aria-label="スタートアップ一代記"
        >
          {/* Outer pixel crest frame */}
          <rect x="4" y="6" width="312" height="80" fill="#fdfbf7" stroke="#1e1b18" strokeWidth="4" />
          <rect x="10" y="12" width="300" height="68" fill="#fef3c7" stroke="#d97706" strokeWidth="2" />
          {/* Pixel corner rivets */}
          <rect x="14" y="16" width="5" height="5" fill="#b45309" />
          <rect x="301" y="16" width="5" height="5" fill="#b45309" />
          <rect x="14" y="71" width="5" height="5" fill="#b45309" />
          <rect x="301" y="71" width="5" height="5" fill="#b45309" />
          {/* Mini pixel rocket icon */}
          <rect x="28" y="34" width="10" height="22" fill="#2563eb" />
          <rect x="30" y="28" width="6" height="6" fill="#ef4444" />
          <rect x="24" y="48" width="4" height="8" fill="#ef4444" />
          <rect x="38" y="48" width="4" height="8" fill="#ef4444" />
          <rect x="31" y="38" width="4" height="4" fill="#e0f2fe" />
          <rect x="30" y="56" width="6" height="5" fill="#f59e0b" />
          {/* Main Japanese Title */}
          <text
            x="176"
            y="52"
            textAnchor="middle"
            fill="#1e1b18"
            fontSize="26"
            fontWeight="800"
            style={{ fontFamily: 'var(--font-pixel)' }}
          >
            スタートアップ一代記
          </text>
          <text
            x="176"
            y="72"
            textAnchor="middle"
            fill="#92400e"
            fontSize="12"
            fontWeight="700"
            style={{ fontFamily: 'var(--font-sans)' }}
          >
            ドット絵・会社経営シミュレーション
          </text>
        </svg>

        {carryOver && carryOver.playthroughCount >= 1 && (
          <div className="mt-2.5 text-[12px] text-amber-300 font-bold">
            {carryOver.bonusCash > 0 || carryOver.bonusFame > 0
              ? `引き継ぎ特典あり（初期資金+${carryOver.bonusCash}万 / 知名度+${carryOver.bonusFame}）`
              : '引き継ぎあり（図鑑・実績・創業者の経験）'}
          </div>
        )}
      </div>

      {/* Middle Showcase: Live Animated 32x32 Pixel-Art Office Diorama */}
      <div className="flex-1 min-h-0 flex flex-col border-b-2 border-[#1e1b18]">
        <OfficeCanvas state={demoState} demoMode />
      </div>

      {/* Bottom Action Panel */}
      <div className="p-5 bg-[#fdfbf7] text-[#1e1b18] flex flex-col gap-3 shrink-0">
        {hasSave && savedSummary && (
          <button
            type="button"
            data-start="true"
            onClick={onContinue}
            className="pixel-btn w-full min-h-[54px] px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-[#1e1b18] rounded-lg flex flex-col items-center justify-center"
          >
            <span className="text-[16px] font-extrabold">続きから再開</span>
            <span className="text-[12px] font-bold text-amber-950 font-num">
              {savedSummary.companyName} · {savedSummary.month}ヶ月目
              {savedSummary.businessCount && savedSummary.businessCount > 1
                ? ` · ${savedSummary.businessCount}事業`
                : ''}{' '}
              · 現金{savedSummary.cash.toLocaleString()}万円
            </span>
          </button>
        )}

        <button
          type="button"
          data-start={!hasSave ? 'true' : undefined}
          onClick={onNewGame}
          className={`pixel-btn w-full min-h-[50px] px-4 py-2.5 rounded-lg text-[16px] font-extrabold ${
            hasSave
              ? 'bg-white hover:bg-stone-100 text-[#1e1b18]'
              : 'bg-blue-600 hover:bg-blue-500 text-white'
          }`}
        >
          新しく起業する
        </button>

        <div className="text-center text-[12px] text-stone-600 pt-0.5">
          最初の事業から最大4事業へ拡大！10年目12月末のIPO審査を目指そう · Enterで開始
        </div>
      </div>
    </div>
  );
}
