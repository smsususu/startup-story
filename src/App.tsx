/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomHudBar } from './components/BottomHudBar';
import { GuideBar } from './components/GuideBar';
import { OfficeCanvas } from './components/OfficeCanvas';
import { PortfolioView } from './components/PortfolioView';
import { SetupScreen } from './components/SetupScreen';
import { StatusBar } from './components/StatusBar';
import { TitleScreen } from './components/TitleScreen';
import {
  AnnualAwardModal,
  AnnualUnlockModal,
  ChoiceEventModal,
  ExitOfferModal,
  GameOverModal,
  IpoReviewModal,
  MonthlySettlementModal,
  PendingApprovalConfirmModal,
  PitchModal,
  QuarterlyReportModal,
  ReleaseResultModal,
  TutorialOverlay,
} from './components/modals/EventAndResultModals';
import { ApprovalQueueModal } from './components/modals/ApprovalQueueModal';
import { FinanceModal } from './components/modals/FinanceModal';
import { HelpModal, SettingsModal } from './components/modals/HelpAndSettingsModals';
import { ManagementModal } from './components/modals/ManagementModal';
import { MenuHubModal } from './components/modals/MenuHubModal';
import { EncyclopediaModal } from './components/modals/MenuModal';
import { PlanningModal } from './components/modals/PlanningModal';
import { RecruitModal } from './components/modals/RecruitModal';
import { TeamModal } from './components/modals/TeamModal';
import {
  NGPLUS_STORAGE_KEY,
  PitchOption,
  SAVE_STORAGE_KEY,
  advanceSimulation,
  applyOfflineTimeCompensation,
  appointDirector,
  beginDevelopmentPhase,
  buildCarryOverAfterGameOver,
  buildCarryOverFromState,
  closeCurrentModal,
  createInitialGameState,
  dismissApprovalOutcome,
  dismissDirector,
  dismissMember,
  dismissMigrationNotice,
  executeExit,
  executePitch,
  giveMemberRaise,
  giveMemberRest,
  hireCandidate,
  launchNewBusiness,
  migrateGameState,
  requestBankLoanApproval,
  resolveApprovalItem,
  resolveEventChoice,
  selectBusiness,
  sellBusinessUnit,
  setActiveBusinessAdPlan,
  setGameSpeed,
  skipDevelopmentPhase,
  startProject,
  toggleFastMode,
  updateDirectorSettings,
  useDevIntervention,
} from './game/engine';
import { sound } from './game/sound';
import { trackEvent } from './analytics';
import {
  ActiveModal,
  CompanyTypeId,
  DirectorPolicy,
  EventChoice,
  GameSpeed,
  GameState,
  MemberRole,
  NewGamePlusCarryOver,
  ScreenMode,
  StockLotLevel,
} from './game/types';

const SESSION_ACTIVE_KEY = 'startup_ichidaiki_session_active';
const TUTORIAL_DONE_KEY = 'startup_ichidaiki_tutorial_done';

function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const hasBusinesses = Array.isArray(parsed?.businesses) && parsed.businesses.length > 0;
    const hasLegacy = Boolean(parsed?.companyType && Array.isArray(parsed?.members));
    if (!parsed || (!hasBusinesses && !hasLegacy)) return null;
    return migrateGameState(parsed);
  } catch {
    return null;
  }
}

function saveGameToStorage(state: GameState) {
  try {
    localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({ ...state, lastSavedAt: Date.now() }),
    );
  } catch {
    // ignore quota errors
  }
}

function loadCarryOver(): NewGamePlusCarryOver | null {
  try {
    const raw = localStorage.getItem(NGPLUS_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as NewGamePlusCarryOver;
  } catch {
    return null;
  }
}

function saveCarryOver(data: NewGamePlusCarryOver) {
  try {
    localStorage.setItem(NGPLUS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function isTutorialDoneBefore(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

function markTutorialDone() {
  try {
    localStorage.setItem(TUTORIAL_DONE_KEY, '1');
  } catch {
    // ignore
  }
}

export default function App() {
  const [carryOver, setCarryOver] = useState<NewGamePlusCarryOver | null>(() => loadCarryOver());
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());

  // Determine initial screen & state cleanly (supports ?autostart=1 and seamless tab-reload resume)
  const initialBoot = useRef<{ screen: ScreenMode; game: GameState | null } | null>(null);
  if (!initialBoot.current) {
    const params = new URLSearchParams(window.location.search);
    // Dev-only shortcut: never active in production builds.
    const autostart = import.meta.env.DEV && params.get('autostart') === '1';
    const saved = loadSavedGame();
    let inSession = false;
    try {
      inSession = sessionStorage.getItem(SESSION_ACTIVE_KEY) === '1';
    } catch {
      inSession = false;
    }

    if (autostart) {
      const fresh = createInitialGameState('saas', '株式会社ネクストワークス', 'ミナト', null, true);
      saveGameToStorage(fresh);
      initialBoot.current = { screen: 'playing', game: fresh };
    } else if (inSession && saved && saved.activeModal !== 'gameover') {
      const compensated = applyOfflineTimeCompensation(saved, Date.now());
      saveGameToStorage(compensated);
      initialBoot.current = { screen: 'playing', game: compensated };
    } else {
      initialBoot.current = { screen: 'title', game: saved };
    }
  }

  const [screen, setScreen] = useState<ScreenMode>(initialBoot.current.screen);
  const [game, setGame] = useState<GameState | null>(initialBoot.current.game);
  const [pendingProceedConfirm, setPendingProceedConfirm] = useState(false);

  const gameRef = useRef<GameState | null>(game);
  gameRef.current = game;
  const screenRef = useRef<ScreenMode>(screen);
  screenRef.current = screen;

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    const bodyState =
      screen === 'playing' && game?.activeModal === 'gameover' ? 'gameover' : screen;
    document.body.dataset.state = bodyState;
    try {
      if (screen === 'playing') {
        sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
      } else if (screen === 'title') {
        sessionStorage.removeItem(SESSION_ACTIVE_KEY);
      }
    } catch {
      // ignore
    }
  }, [screen, game?.activeModal]);

  // Helper to update state & auto-save immediately on major actions
  const commitState = useCallback((updater: (prev: GameState) => GameState) => {
    setGame((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      saveGameToStorage(next);
      return next;
    });
  }, []);

  // Main real-time simulation loop (4Hz tick, active ONLY during 'developing' phase!)
  useEffect(() => {
    if (screen !== 'playing') return;
    let lastTickMs = Date.now();

    const timer = window.setInterval(() => {
      const now = Date.now();
      const dtSec = Math.min((now - lastTickMs) / 1000, 1.0);
      lastTickMs = now;

      setGame((prev) => {
        if (!prev) return prev;
        if (prev.phase !== 'developing') return prev;
        if (prev.tutorialStep < 3) return prev;
        if (prev.activeModal !== null) return prev;

        const next = advanceSimulation(prev, dtSec);
        if (next.activeModal !== prev.activeModal) {
          if (next.activeModal === 'release') sound.release();
          else if (next.activeModal === 'event') sound.alert();
          else if (next.activeModal === 'settlement') sound.coin();
          else if (next.activeModal === 'gameover') {
            sound.gameover();
            trackEvent('game_over', { month: next.month, company_type: next.companyType });
          }
          saveGameToStorage(next);
        }
        return next;
      });
    }, 250);

    // Periodic background save every 4s while playing
    const autoSaveTimer = window.setInterval(() => {
      if (gameRef.current && screenRef.current === 'playing') {
        saveGameToStorage(gameRef.current);
      }
    }, 4000);

    return () => {
      window.clearInterval(timer);
      window.clearInterval(autoSaveTimer);
    };
  }, [screen]);

  // Tab visibility & pagehide handler: save timestamp on leave, compensate elapsed time on return (never reset to title!)
  useEffect(() => {
    const handleVisibility = () => {
      if (screenRef.current !== 'playing' || !gameRef.current) return;
      if (document.visibilityState === 'hidden') {
        saveGameToStorage(gameRef.current);
      } else if (document.visibilityState === 'visible') {
        setGame((prev) => {
          if (!prev) return prev;
          if (prev.tutorialStep < 3) return { ...prev, lastSavedAt: Date.now() };
          const compensated = applyOfflineTimeCompensation(prev, Date.now());
          saveGameToStorage(compensated);
          return compensated;
        });
      }
    };

    const handlePageHide = () => {
      if (screenRef.current === 'playing' && gameRef.current) {
        saveGameToStorage(gameRef.current);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  const handleToggleMute = () => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
    if (!nextMuted) sound.click();
  };

  const handleContinue = () => {
    sound.confirm();
    const saved = game ?? loadSavedGame();
    if (!saved) {
      setScreen('setup');
      return;
    }
    const resumed = applyOfflineTimeCompensation(saved, Date.now());
    setGame(resumed);
    saveGameToStorage(resumed);
    setScreen('playing');
  };

  const handleNewGame = () => {
    sound.click();
    setScreen('setup');
  };

  const handleConfirmStart = (
    companyType: CompanyTypeId,
    companyName: string,
    founderName: string,
  ) => {
    sound.fanfare();
    const skipTut = isTutorialDoneBefore();
    const fresh = createInitialGameState(companyType, companyName, founderName, carryOver, skipTut);
    trackEvent('game_start', {
      company_type: companyType,
      playthrough: fresh.playthroughCount,
    });
    setGame(fresh);
    saveGameToStorage(fresh);
    setScreen('playing');
  };

  const handleOpenModal = (modal: ActiveModal) => {
    sound.click();
    commitState((prev) => ({ ...prev, activeView: 'office', activeModal: modal }));
  };

  const handleCloseModal = () => {
    sound.click();
    commitState((prev) => ({ ...closeCurrentModal(prev), activeView: 'office' }));
  };

  const handleChangeSpeed = (speed: GameSpeed) => {
    sound.click();
    commitState((prev) => setGameSpeed(prev, speed));
  };

  const handleToggleFastMode = () => {
    sound.click();
    commitState((prev) => toggleFastMode(prev));
  };

  const handleStartProject = (params: {
    slotIndex: number;
    name: string;
    axisAId: string;
    axisBId: string;
    assignedIds: Partial<Record<MemberRole, string>>;
    stockLot?: StockLotLevel;
    deathMarch?: boolean;
    launchDevImmediately?: boolean;
  }) => {
    sound.confirm();
    const hasPendingApproval = Boolean(
      params.launchDevImmediately && gameRef.current && gameRef.current.approvalQueue.length > 0,
    );
    if (hasPendingApproval) {
      commitState((prev) => startProject(prev, { ...params, launchDevImmediately: false }));
      setPendingProceedConfirm(true);
      return;
    }
    commitState((prev) => startProject(prev, params));
  };

  const handleBeginDev = () => {
    if (gameRef.current && gameRef.current.approvalQueue.length > 0) {
      sound.click();
      setPendingProceedConfirm(true);
      return;
    }
    sound.confirm();
    commitState((prev) => beginDevelopmentPhase(prev));
  };

  const handleProceedDevIgnoringApprovals = () => {
    setPendingProceedConfirm(false);
    sound.confirm();
    commitState((prev) => beginDevelopmentPhase(prev));
  };

  const handleAppointDirector = (
    businessId: string,
    memberId: string,
    policy?: DirectorPolicy,
    budgetCap?: number,
  ) => {
    sound.confirm();
    commitState((prev) => appointDirector(prev, businessId, memberId, policy, budgetCap));
  };

  const handleDismissDirector = (businessId: string) => {
    sound.click();
    commitState((prev) => dismissDirector(prev, businessId));
  };

  const handleUpdateDirectorSettings = (
    businessId: string,
    patch: { policy?: DirectorPolicy; budgetCap?: number; paused?: boolean },
  ) => {
    sound.click();
    commitState((prev) => updateDirectorSettings(prev, businessId, patch));
  };

  const handleTogglePauseDelegation = (businessId: string, paused: boolean) => {
    sound.click();
    commitState((prev) => updateDirectorSettings(prev, businessId, { paused }));
  };

  const handleSellBusiness = (businessId: string) => {
    sound.coin();
    commitState((prev) => sellBusinessUnit(prev, businessId));
  };

  const handleResolveApproval = (itemId: string, optionId: string) => {
    sound.confirm();
    commitState((prev) => resolveApprovalItem(prev, itemId, optionId));
  };

  const handleDismissApprovalOutcome = () => {
    sound.click();
    commitState((prev) => dismissApprovalOutcome(prev));
  };

  const handleUseIntervention = (kind: 'snack' | 'bugfix') => {
    if (kind === 'snack') sound.coin();
    else sound.confirm();
    commitState((prev) => useDevIntervention(prev, kind));
  };

  const handleSkipDev = () => {
    sound.release();
    commitState((prev) => skipDevelopmentPhase(prev));
  };

  const handleHire = (candidateId: string) => {
    sound.coin();
    commitState((prev) => hireCandidate(prev, candidateId));
  };

  const handleRaiseMember = (memberId: string) => {
    sound.coin();
    commitState((prev) => giveMemberRaise(prev, memberId));
  };

  const handleRestMember = (memberId: string) => {
    sound.click();
    commitState((prev) => giveMemberRest(prev, memberId));
  };

  const handleDismissMember = (memberId: string) => {
    sound.click();
    commitState((prev) => dismissMember(prev, memberId));
  };

  const handleSelectAdPlan = (adPlanId: string) => {
    sound.confirm();
    commitState((prev) => {
      const updated = setActiveBusinessAdPlan(prev, adPlanId);
      return {
        ...updated,
        recentLog: ['広告プランを変更しました。', ...updated.recentLog.slice(0, 14)],
      };
    });
  };

  const handleOpenPortfolio = () => {
    sound.click();
    commitState((prev) => ({ ...prev, activeView: 'office', activeModal: 'portfolio' }));
  };

  const handleSelectBusiness = (businessId: string) => {
    sound.click();
    commitState((prev) => ({
      ...selectBusiness(prev, businessId),
      activeModal: null,
    }));
  };

  const handleLaunchBusiness = (type: CompanyTypeId) => {
    sound.fanfare();
    commitState((prev) => ({
      ...launchNewBusiness(prev, type),
      activeModal: null,
    }));
  };

  const handleDismissMigrationNotice = () => {
    sound.click();
    commitState((prev) => dismissMigrationNotice(prev));
  };

  const handleExecutePitch = (optionId: PitchOption['id']) => {
    if (optionId === 'skip') sound.click();
    else sound.coin();
    commitState((prev) => executePitch(prev, optionId));
  };

  const handleRequestBankLoan = (offerId: string) => {
    sound.confirm();
    commitState((prev) => requestBankLoanApproval(prev, offerId));
  };

  const handleResolveEvent = (choice: EventChoice) => {
    sound.confirm();
    commitState((prev) => resolveEventChoice(prev, choice));
  };

  const handleChooseExit = (exitType: 'ipo' | 'ma') => {
    sound.fanfare();
    const current = gameRef.current;
    if (!current) return;
    // Compute once outside the state updater so side effects (storage writes)
    // never run twice.
    const next = executeExit(current, exitType);
    const nextCarry = buildCarryOverFromState(next, carryOver);
    setCarryOver(nextCarry);
    saveCarryOver(nextCarry);
    setGame(next);
    saveGameToStorage(next);
    trackEvent('game_clear', {
      exit_type: exitType,
      month: next.month,
      company_type: next.companyType,
    });
  };

  const handleStartNewGamePlus = () => {
    sound.confirm();
    if (game) {
      const nextCarry = buildCarryOverFromState(game, carryOver);
      setCarryOver(nextCarry);
      saveCarryOver(nextCarry);
    }
    setScreen('setup');
  };

  const handleReturnToTitle = () => {
    sound.click();
    if (game) {
      saveGameToStorage({ ...game, activeModal: null });
      setGame((prev) => (prev ? { ...prev, activeModal: null } : prev));
    }
    setScreen('title');
  };

  const handleImportState = (imported: GameState) => {
    sound.fanfare();
    const migrated = migrateGameState(imported);
    const clean: GameState = { ...migrated, activeModal: null, lastSavedAt: Date.now() };
    setGame(clean);
    saveGameToStorage(clean);
  };

  const handleTutorialNext = () => {
    sound.click();
    commitState((prev) => {
      const nextStep = prev.tutorialStep + 1;
      if (nextStep >= 3) markTutorialDone();
      return { ...prev, tutorialStep: nextStep };
    });
  };

  const handleTutorialSkip = () => {
    sound.click();
    markTutorialDone();
    commitState((prev) => ({ ...prev, tutorialStep: 3 }));
  };

  const handleRestartAfterGameOver = () => {
    sound.click();
    // Keep the encyclopedia & achievements from the failed run.
    if (game) {
      const nextCarry = buildCarryOverAfterGameOver(game, carryOver);
      setCarryOver(nextCarry);
      saveCarryOver(nextCarry);
    }
    try {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setGame(null);
    setScreen('setup');
  };

  const savedSummary =
    game && game.activeModal !== 'gameover'
      ? {
          companyName: game.companyName,
          month: game.month,
          stage: game.stage,
          cash: Math.round(game.cash),
          businessCount: game.businesses.length,
        }
      : null;

  return (
    <div className="desktop-backdrop h-[100dvh] w-full flex items-center justify-center overflow-hidden">
      {/* Centered Smartphone Column (max-w-480px on PC, full-bleed on phones, 100dvh locked) */}
      <main className="relative h-[100dvh] w-full max-w-[480px] bg-[#fdfbf7] flex flex-col overflow-hidden sm:border-x-2 sm:border-[#0f131a] sm:shadow-[0_0_40px_rgba(0,0,0,0.45)]">
        {screen === 'title' && (
          <TitleScreen
            hasSave={!!savedSummary}
            savedSummary={savedSummary}
            carryOver={carryOver}
            muted={muted}
            onToggleMute={handleToggleMute}
            onContinue={handleContinue}
            onNewGame={handleNewGame}
          />
        )}

        {screen === 'setup' && (
          <SetupScreen
            carryOver={carryOver}
            onBack={() => {
              sound.click();
              setScreen('title');
            }}
            onConfirmStart={handleConfirmStart}
          />
        )}

        {screen === 'playing' && game && (
          <>
            <StatusBar
              state={game}
              muted={muted}
              onChangeSpeed={handleChangeSpeed}
              onToggleFastMode={handleToggleFastMode}
              onToggleMute={handleToggleMute}
            />

            <GuideBar
              state={game}
              onOpenModal={handleOpenModal}
              onOpenPortfolio={handleOpenPortfolio}
            />

            <OfficeCanvas
              state={game}
              onCheer={() => sound.click()}
              onIntervention={handleUseIntervention}
              onSkipDev={handleSkipDev}
              onBeginDev={handleBeginDev}
              onTogglePauseDelegation={handleTogglePauseDelegation}
              onDismissMigrationNotice={handleDismissMigrationNotice}
            />

            <BottomHudBar
              state={game}
              onOpenMenu={() => handleOpenModal('menu')}
              onOpenPortfolio={handleOpenPortfolio}
            />

            {/* First-time 3-step tutorial overlay */}
            {game.tutorialStep < 3 && (
              <TutorialOverlay
                step={game.tutorialStep}
                onNext={handleTutorialNext}
                onSkip={handleTutorialSkip}
              />
            )}

            {/* Non-blocking Confirmation when starting Dev with Pending Approvals */}
            {pendingProceedConfirm && game.approvalQueue.length > 0 && (
              <PendingApprovalConfirmModal
                pendingCount={game.approvalQueue.length}
                onOpenApproval={() => {
                  setPendingProceedConfirm(false);
                  handleOpenModal('approval');
                }}
                onProceedAnyway={handleProceedDevIgnoringApprovals}
                onCancel={() => setPendingProceedConfirm(false)}
              />
            )}

            {/* Modals */}
            {game.activeModal === 'approval' && (
              <ApprovalQueueModal
                state={game}
                onClose={handleCloseModal}
                onResolveApproval={handleResolveApproval}
                onDismissOutcome={handleDismissApprovalOutcome}
                onAppointDirector={handleAppointDirector}
                onDismissDirector={handleDismissDirector}
                onUpdateDirectorSettings={handleUpdateDirectorSettings}
                onLaunchBusiness={handleLaunchBusiness}
                onSellBusiness={handleSellBusiness}
                onOpenFinance={() => handleOpenModal('finance')}
              />
            )}

            {game.activeModal === 'plan' && (
              <PlanningModal
                state={game}
                onClose={handleCloseModal}
                onStartProject={handleStartProject}
              />
            )}

            {game.activeModal === 'team' && (
              <TeamModal
                state={game}
                onClose={handleCloseModal}
                onRaiseMember={handleRaiseMember}
                onRestMember={handleRestMember}
                onDismissMember={handleDismissMember}
              />
            )}

            {game.activeModal === 'recruit' && (
              <RecruitModal
                state={game}
                onClose={handleCloseModal}
                onHire={handleHire}
              />
            )}

            {game.activeModal === 'finance' && (
              <FinanceModal
                state={game}
                onClose={handleCloseModal}
                onSelectAdPlan={handleSelectAdPlan}
                onExecutePitch={handleExecutePitch}
                onRequestBankLoan={handleRequestBankLoan}
                onOpenApproval={() => handleOpenModal('approval')}
              />
            )}

            {game.activeModal === 'menu' && (
              <MenuHubModal
                state={game}
                onClose={handleCloseModal}
                onSelectDestination={(dest) => handleOpenModal(dest)}
              />
            )}

            {(game.activeModal === 'portfolio' || game.activeView === 'portfolio') && (
              <PortfolioView
                state={game}
                onClose={handleCloseModal}
                onSelectBusiness={handleSelectBusiness}
                onLaunchBusiness={handleLaunchBusiness}
                onOpenApproval={() => handleOpenModal('approval')}
              />
            )}

            {game.activeModal === 'management' && (
              <ManagementModal state={game} onClose={handleCloseModal} />
            )}

            {game.activeModal === 'encyclopedia' && (
              <EncyclopediaModal state={game} onClose={handleCloseModal} />
            )}

            {game.activeModal === 'help' && (
              <HelpModal onClose={handleCloseModal} />
            )}

            {game.activeModal === 'settings' && (
              <SettingsModal
                state={game}
                muted={muted}
                onClose={handleCloseModal}
                onChangeSpeed={handleChangeSpeed}
                onToggleFastMode={handleToggleFastMode}
                onToggleMute={handleToggleMute}
                onImportState={handleImportState}
                onReturnToTitle={handleReturnToTitle}
                onStartNewGamePlus={handleStartNewGamePlus}
              />
            )}

            {game.activeModal === 'event' && (
              <ChoiceEventModal
                state={game}
                onChoose={handleResolveEvent}
                onClose={handleCloseModal}
              />
            )}

            {game.activeModal === 'release' && (
              <ReleaseResultModal state={game} onClose={handleCloseModal} />
            )}

            {game.activeModal === 'settlement' && (
              <MonthlySettlementModal state={game} onClose={handleCloseModal} />
            )}

            {game.activeModal === 'quarterly' && (
              <QuarterlyReportModal state={game} onClose={handleCloseModal} />
            )}

            {game.activeModal === 'pitch' && (
              <PitchModal state={game} onSelectOption={handleExecutePitch} />
            )}

            {game.activeModal === 'award' && (
              <AnnualAwardModal state={game} onClose={handleCloseModal} />
            )}

            {game.activeModal === 'annual_unlock' && (
              <AnnualUnlockModal state={game} onClose={handleCloseModal} />
            )}

            {game.activeModal === 'ipo_review' && (
              <IpoReviewModal
                state={game}
                onChooseExit={handleChooseExit}
                onContinueEndless={handleCloseModal}
              />
            )}

            {game.activeModal === 'exit_offer' && (
              <ExitOfferModal
                state={game}
                onChooseExit={handleChooseExit}
                onContinueEndless={handleCloseModal}
                onStartNewGamePlus={handleStartNewGamePlus}
              />
            )}

            {game.activeModal === 'gameover' && (
              <GameOverModal state={game} onRestart={handleRestartAfterGameOver} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
