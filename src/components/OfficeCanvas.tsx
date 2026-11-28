import { useEffect, useRef, useState } from 'react';
import { Building2, ClipboardCheck, X } from 'lucide-react';
import { COMPANY_TYPES } from '../game/data/companyTypes';
import { DIRECTOR_SPEECH_BUBBLES, SPEECH_BUBBLES } from '../game/data/texts';
import {
  DIRECTOR_POLICY_META,
  getBusinessDirectorMember,
  isBusinessDelegatedActive,
} from '../game/directors';
import {
  canLaunchNewBusiness,
  canStartDevelopmentPhase,
  getActiveBusiness,
  getDevPhaseDurationSec,
  getMaxBusinessCount,
  hasAnyActiveDelegatedBusiness,
} from '../game/engine';
import { CharPose, drawDeskStation, drawOfficeBackdrop, getCharacterSprite } from '../game/pixelArt';
import { getBusinessFreshness, getFreshnessStatusMeta } from '../game/realism';
import { ActiveProject, GameState, Member } from '../game/types';

interface OfficeCanvasProps {
  state: GameState;
  onCheer?: () => void;
  onIntervention?: (kind: 'snack' | 'bugfix') => void;
  onSkipDev?: () => void;
  onBeginDev?: () => void;
  onOpenPortfolio?: () => void;
  onOpenApproval?: () => void;
  onTogglePauseDelegation?: (businessId: string, paused: boolean) => void;
  onSelectBusiness?: (businessId: string) => void;
  onDismissMigrationNotice?: () => void;
  demoMode?: boolean;
}

interface ActorRuntime {
  id: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  deskIndex: number;
  facingLeft: boolean;
  pose: CharPose;
  waitTimer: number;
  bubbleText: string | null;
  bubbleTimer: number;
  bubbleDanger: boolean;
}

interface HtmlSpeechBubble {
  id: string;
  text: string;
  danger: boolean;
  leftPct: number;
  topPct: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

// Logical width fixed at 240px for crisp 16-bit integer-like pixel density; height adapts to fill viewport cleanly
const LOGICAL_W = 240;

function computeBubbleCoords(actor: ActorRuntime, logicalH: number): { leftPct: number; topPct: number } {
  const rawLeftPct = ((actor.x + 16) / LOGICAL_W) * 100;
  const rawTopPct = ((actor.y - 2) / Math.max(1, logicalH)) * 100;
  return {
    leftPct: Math.max(24, Math.min(76, rawLeftPct)),
    topPct: Math.max(14, Math.min(80, rawTopPct)),
  };
}

function getDeskCoords(officeLevel: 1 | 2 | 3, logicalH: number): { x: number; y: number }[] {
  const row1Y = 96;
  const row2Y = logicalH >= 245 ? 162 : 148;
  if (officeLevel === 1) {
    return [
      { x: 24, y: row1Y },
      { x: 98, y: row1Y },
      { x: 172, y: row1Y },
      { x: 98, y: row2Y },
    ];
  }
  if (officeLevel === 2) {
    return [
      { x: 22, y: row1Y },
      { x: 98, y: row1Y },
      { x: 174, y: row1Y },
      { x: 22, y: row2Y },
      { x: 98, y: row2Y },
      { x: 174, y: row2Y },
    ];
  }
  return [
    { x: 12, y: row1Y },
    { x: 68, y: row1Y },
    { x: 124, y: row1Y },
    { x: 180, y: row1Y },
    { x: 12, y: row2Y },
    { x: 68, y: row2Y },
    { x: 124, y: row2Y },
    { x: 180, y: row2Y },
  ];
}

export function OfficeCanvas({
  state,
  onCheer,
  onIntervention,
  onSkipDev,
  onBeginDev,
  onOpenPortfolio,
  onOpenApproval,
  onTogglePauseDelegation,
  onSelectBusiness,
  onDismissMigrationNotice,
  demoMode = false,
}: OfficeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logicalHRef = useRef<number>(260);
  const stateRef = useRef<GameState>(state);
  const actorsRef = useRef<Map<string, ActorRuntime>>(new Map());
  const particlesRef = useRef<SparkParticle[]>([]);
  const bubbleDomMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const bubbleSigRef = useRef<string>('');
  const [activeBubbles, setActiveBubbles] = useState<HtmlSpeechBubble[]>([]);
  const tickRef = useRef(0);
  const nextBubbleCooldownRef = useRef<number>(95); // fires quickly (~1.5s) after dev starts, then every 3-5s

  stateRef.current = state;

  // Reset bubble timer when entering developing phase so the player sees bubbles quickly
  useEffect(() => {
    if (state.phase === 'developing') {
      nextBubbleCooldownRef.current = 70;
    }
  }, [state.phase]);

  const spawnBurst = (lx: number, ly: number, color: string) => {
    const pool = particlesRef.current;
    for (let i = 0; i < 8; i++) {
      if (pool.length > 48) pool.shift();
      const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
      pool.push({
        x: lx,
        y: ly,
        vx: Math.cos(angle) * (0.5 + Math.random() * 0.9),
        vy: Math.sin(angle) * (0.5 + Math.random() * 0.9) - 0.6,
        life: 32,
        color,
        size: 2,
      });
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const computedH = Math.max(196, Math.min(340, Math.round(LOGICAL_W * (rect.height / rect.width))));
      if (canvas.height !== computedH) {
        canvas.width = LOGICAL_W;
        canvas.height = computedH;
        logicalHRef.current = computedH;
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const syncActors = (
      members: Member[],
      desks: { x: number; y: number }[],
      projects: ActiveProject[],
      isDeveloping: boolean,
      logicalH: number,
    ) => {
      const map = actorsRef.current;
      const memberIds = new Set(members.map((m) => m.id));
      for (const id of Array.from(map.keys())) {
        if (!memberIds.has(id)) map.delete(id);
      }

      const assignedSet = new Set<string>();
      for (const p of projects) {
        Object.values(p.assignedIds).forEach((id) => {
          if (id) assignedSet.add(id);
        });
      }
      if (projects.length > 0 && assignedSet.size === 0) {
        assignedSet.add('founder');
      }

      const walkMaxY = Math.max(145, logicalH - 64);

      members.forEach((m, idx) => {
        const deskIdx = idx % desks.length;
        const desk = desks[deskIdx];
        const seatX = desk.x + 2;
        const seatY = desk.y - 10;

        let actor = map.get(m.id);
        if (!actor) {
          actor = {
            id: m.id,
            x: seatX,
            y: seatY + 20,
            targetX: seatX,
            targetY: seatY,
            deskIndex: deskIdx,
            facingLeft: false,
            pose: 'idle',
            waitTimer: 40 + idx * 25,
            bubbleText: null,
            bubbleTimer: 0,
            bubbleDanger: false,
          };
          map.set(m.id, actor);
        }
        actor.deskIndex = deskIdx;

        const isWorking = ((isDeveloping && assignedSet.has(m.id)) || demoMode) && m.restingMonths === 0;
        if (m.restingMonths > 0) {
          actor.targetX = seatX;
          actor.targetY = seatY + 24;
          actor.pose = 'rest';
        } else if (isWorking) {
          if (actor.waitTimer <= 0) {
            if (actor.pose === 'work') {
              actor.targetX = 24 + Math.random() * (LOGICAL_W - 60);
              actor.targetY = 112 + Math.random() * Math.max(40, walkMaxY - 112);
              actor.pose = 'walk';
              actor.waitTimer = 110 + Math.random() * 90;
            } else {
              actor.targetX = seatX;
              actor.targetY = seatY;
              actor.pose = 'walk';
              actor.waitTimer = 280 + Math.random() * 200;
            }
          }
        } else {
          if (actor.waitTimer <= 0) {
            actor.targetX = 24 + Math.random() * (LOGICAL_W - 60);
            actor.targetY = 96 + Math.random() * Math.max(50, walkMaxY - 96);
            actor.pose = 'walk';
            actor.waitTimer = 150 + Math.random() * 140;
          }
        }
      });
    };

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      tickRef.current += dt * 60;
      const tick = tickRef.current;

      const cur = stateRef.current;
      const isDeveloping = cur.phase === 'developing';
      const logicalH = logicalHRef.current;
      const desks = getDeskCoords(cur.officeLevel, logicalH);
      syncActors(cur.members, desks, cur.activeProjects, isDeveloping, logicalH);

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, LOGICAL_W, logicalH);

      const devDurationSec = getDevPhaseDurationSec(cur);
      const monthRatio = isDeveloping
        ? Math.min(1, cur.monthElapsedSec / devDurationSec)
        : 0.15;
      drawOfficeBackdrop(ctx, LOGICAL_W, logicalH, cur.companyType, cur.officeLevel, monthRatio, tick);

      const isAnyWorking = (isDeveloping && cur.activeProjects.length > 0) || demoMode;

      // Update actors
      const actors = Array.from(actorsRef.current.values());
      const bubblePool = SPEECH_BUBBLES[cur.companyType];

      for (const actor of actors) {
        const member = cur.members.find((m) => m.id === actor.id);
        if (!member) continue;
        const speedScale = isDeveloping ? (cur.speed === 4 ? 1.6 : cur.speed === 2 ? 1.25 : 1) : 0.7;
        actor.waitTimer -= dt * 60 * speedScale;

        const dx = actor.targetX - actor.x;
        const dy = actor.targetY - actor.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 1.5) {
          const moveSpd = (0.48 + (isDeveloping ? (cur.speed - 1) * 0.14 : 0)) * dt * 60;
          actor.x += (dx / dist) * Math.min(moveSpd, dist);
          actor.y += (dy / dist) * Math.min(moveSpd, dist);
          actor.facingLeft = dx < -0.5;
          actor.pose = 'walk';
        } else {
          actor.x = actor.targetX;
          actor.y = actor.targetY;
          const desk = desks[actor.deskIndex];
          const atDesk = desk && Math.hypot(actor.x - (desk.x + 2), actor.y - (desk.y - 10)) < 5;
          if (member.restingMonths > 0) {
            actor.pose = 'rest';
          } else if (atDesk && isAnyWorking) {
            actor.pose = 'work';
            actor.facingLeft = false;
            if (Math.random() < 0.022) {
              particlesRef.current.push({
                x: actor.x + 16,
                y: actor.y + 4,
                vx: (Math.random() - 0.5) * 0.3,
                vy: -0.45,
                life: 26,
                color: COMPANY_TYPES[cur.companyType].accentColor,
                size: 2,
              });
            }
          } else {
            actor.pose = 'idle';
          }
        }

        if (actor.bubbleTimer > 0) {
          actor.bubbleTimer -= dt * 60;
          if (actor.bubbleTimer <= 0) {
            actor.bubbleText = null;
            actor.bubbleDanger = false;
          }
        }
      }

      // Honest Dev Speech Bubbles every 3-5 seconds during development (and occasional idle chatter)
      if (!demoMode && actors.length > 0) {
        nextBubbleCooldownRef.current -= dt * 60;
        if (nextBubbleCooldownRef.current <= 0) {
          const activeBubbles = actors.filter((a) => a.bubbleText !== null).length;
          if (activeBubbles === 0) {
            // Prioritize low-loyalty members so warning bubbles are easy to spot
            const lowLoyaltyActors = actors.filter((a) => {
              const m = cur.members.find((mem) => mem.id === a.id);
              return m && !m.isFounder && m.loyalty <= 40;
            });
            const pickPool =
              lowLoyaltyActors.length > 0 && Math.random() < 0.6 ? lowLoyaltyActors : actors;
            const speaker = pickPool[Math.floor(Math.random() * pickPool.length)];
            const member = cur.members.find((m) => m.id === speaker.id);

            if (member) {
              const curBiz = getActiveBusiness(cur);
              const isDelegated = isBusinessDelegatedActive(curBiz);
              const isDirectorSpeaker =
                Boolean(curBiz.director && curBiz.director.memberId === member.id);
              const isDanger = !member.isFounder && member.loyalty <= 40;
              let lines: string[];
              let dangerFlag = isDanger;
              if (isDelegated && isDirectorSpeaker && (isDeveloping || Math.random() < 0.65)) {
                if (member.loyalty <= 45) {
                  lines = DIRECTOR_SPEECH_BUBBLES.lowLoyalty;
                  dangerFlag = true;
                } else if (curBiz.lastDirectorReport?.budgetShortageNote && Math.random() < 0.45) {
                  lines = DIRECTOR_SPEECH_BUBBLES.budgetTight;
                } else {
                  lines = DIRECTOR_SPEECH_BUBBLES[curBiz.directorPolicy];
                }
              } else if (isDanger) {
                lines = bubblePool.dissatisfied;
                dangerFlag = true;
              } else if (isDeveloping) {
                if (isDelegated && Math.random() < 0.35) {
                  lines = DIRECTOR_SPEECH_BUBBLES[curBiz.directorPolicy];
                } else if (member.fatigue >= 60) {
                  lines = bubblePool.tired;
                } else if (cur.bugRisk >= 0.24 && Math.random() < 0.42) {
                  lines = bubblePool.bugOmen;
                } else if (!member.isFounder && member.loyalty <= 55 && Math.random() < 0.35) {
                  lines = bubblePool.dissatisfied;
                  dangerFlag = true;
                } else {
                  lines = bubblePool.smooth;
                }
              } else {
                lines = bubblePool.idle;
              }
              speaker.bubbleText = lines[Math.floor(Math.random() * lines.length)];
              speaker.bubbleTimer = 170; // ~2.8s display
              speaker.bubbleDanger = dangerFlag;
            }
          }
          // 3 to 5 seconds (180..300 frames at 60fps) during dev; slower during decision
          nextBubbleCooldownRef.current = isDeveloping
            ? 180 + Math.random() * 120
            : 320 + Math.random() * 180;
        }
      }

      // Depth-sorted render
      type Drawable = { y: number; draw: () => void };
      const drawables: Drawable[] = [];

      desks.forEach((d, idx) => {
        const occupied = actors.some((a) => a.deskIndex === idx && a.pose === 'work');
        drawables.push({
          y: d.y + 20,
          draw: () => drawDeskStation(ctx, d.x, d.y, cur.companyType, occupied || demoMode, tick),
        });
      });

      const animFrame: 0 | 1 = Math.floor(tick / 14) % 2 === 0 ? 0 : 1;
      for (const actor of actors) {
        const member = cur.members.find((m) => m.id === actor.id);
        if (!member) continue;
        drawables.push({
          y: actor.y + 28,
          draw: () => {
            const sprite = getCharacterSprite(
              member.appearance,
              actor.pose,
              animFrame,
              !!member.isFounder,
              actor.facingLeft,
              member.fatigue >= 70,
            );
            ctx.drawImage(sprite, Math.round(actor.x), Math.round(actor.y));
            if (actor.pose === 'rest') {
              ctx.fillStyle = '#38bdf8';
              ctx.font = 'bold 7px monospace';
              ctx.fillText(animFrame === 0 ? 'Z' : 'Zz', Math.round(actor.x + 22), Math.round(actor.y + 5));
            }
          },
        });
      }

      drawables.sort((a, b) => a.y - b.y);
      drawables.forEach((item) => item.draw());

      // Particles
      const parts = particlesRef.current;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 1;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }

      // Sync crisp HTML overlay speech bubbles (no low-res Canvas2D text)
      const nextHtmlBubbles: HtmlSpeechBubble[] = [];
      let sig = '';
      for (const actor of actors) {
        if (!actor.bubbleText) continue;
        const coords = computeBubbleCoords(actor, logicalH);
        nextHtmlBubbles.push({
          id: actor.id,
          text: actor.bubbleText,
          danger: actor.bubbleDanger,
          leftPct: coords.leftPct,
          topPct: coords.topPct,
        });
        sig += `${actor.id}|${actor.bubbleText}|${actor.bubbleDanger ? 1 : 0};`;
        const el = bubbleDomMapRef.current.get(actor.id);
        if (el) {
          el.style.left = `${coords.leftPct.toFixed(2)}%`;
          el.style.top = `${coords.topPct.toFixed(2)}%`;
        }
      }
      if (sig !== bubbleSigRef.current) {
        bubbleSigRef.current = sig;
        setActiveBubbles(nextHtmlBubbles);
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [demoMode]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (demoMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const ly = ((e.clientY - rect.top) / rect.height) * logicalHRef.current;
    spawnBurst(lx, ly, COMPANY_TYPES[state.companyType].accentColor);
    onCheer?.();
  };

  const activeBiz = getActiveBusiness(state);
  const cfg = COMPANY_TYPES[state.companyType];
  const trendLabel = cfg.axisA.find((a) => a.id === state.currentTrendAxisA)?.label ?? '';
  const nextTrendLabel = cfg.axisA.find((a) => a.id === state.nextTrendAxisA)?.label ?? '';
  const isDeveloping = state.phase === 'developing';
  const devDuration = getDevPhaseDurationSec(state);
  const canSnack = state.devInterventionsLeft > 0 && state.cash >= 15;
  const canBugfix = state.devInterventionsLeft > 0;
  const maxBiz = getMaxBusinessCount(state);
  const canLaunchNew = canLaunchNewBusiness(state);
  const canStartDev = canStartDevelopmentPhase(state);
  const hasDelegated = hasAnyActiveDelegatedBusiness(state);
  const pendingApprovalCount = state.approvalQueue.length;
  const activeDirectorMember = getBusinessDirectorMember(activeBiz);

  return (
    <div
      className="relative flex-1 min-h-0 w-full flex flex-col bg-[#1e1b18] overflow-hidden select-none"
      data-testid="office-viewport"
    >
      {/* Business Switcher, Approval Queue Badge & Portfolio Strip */}
      {!demoMode && (
        <div
          data-testid="business-switcher-bar"
          className="flex items-center justify-between gap-1 px-2 py-1 bg-[#fdfbf7] text-[#1e1b18] border-b-2 border-[#1e1b18] shrink-0"
        >
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="open-portfolio-btn"
              onClick={() => onOpenPortfolio?.()}
              className={`min-h-[28px] px-1.5 border-2 border-[#1e1b18] rounded text-[11px] font-extrabold flex items-center gap-1 shrink-0 transition-colors ${
                canLaunchNew
                  ? 'bg-amber-300 hover:bg-amber-400 text-[#1e1b18]'
                  : 'bg-white hover:bg-stone-100 text-[#1e1b18]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              事業({state.businesses.length}/{maxBiz})
              {canLaunchNew && <span className="text-red-700">NEW</span>}
            </button>

            <button
              type="button"
              data-testid="open-approval-btn"
              onClick={() => onOpenApproval?.()}
              className={`min-h-[28px] px-1.5 border-2 border-[#1e1b18] rounded text-[11px] font-extrabold flex items-center gap-1 shrink-0 transition-colors ${
                pendingApprovalCount > 0
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-white hover:bg-stone-100 text-[#1e1b18]'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              決裁{pendingApprovalCount > 0 ? `(${pendingApprovalCount})` : ''}
            </button>
          </div>

          {state.businesses.length > 1 ? (
            <div className="flex items-center gap-1 overflow-x-auto min-w-0">
              {state.businesses.map((biz, idx) => {
                const bCfg = COMPANY_TYPES[biz.type];
                const selected = biz.id === state.activeBusinessId;
                const bizDelegated = isBusinessDelegatedActive(biz);
                return (
                  <button
                    key={biz.id}
                    type="button"
                    data-testid={`switch-biz-${biz.type}`}
                    onClick={() => onSelectBusiness?.(biz.id)}
                    className={`min-h-[26px] px-1.5 border border-[#1e1b18] rounded text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                      selected ? 'text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                    }`}
                    style={selected ? { backgroundColor: bCfg.accentColor } : undefined}
                  >
                    {idx + 1}.{bCfg.shortName}
                    {bizDelegated ? '★' : ''}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-1 min-w-0 text-[11px] font-extrabold truncate">
              <span
                className="w-2.5 h-2.5 border border-[#1e1b18] shrink-0"
                style={{ backgroundColor: cfg.accentColor }}
              />
              <span className="truncate">{activeBiz.name}</span>
            </div>
          )}
        </div>
      )}

      {/* Delegated Director Compact Status & Pause Strip */}
      {!demoMode && activeDirectorMember && (
        <div
          data-testid="director-status-strip"
          className={`flex items-center justify-between gap-2 px-2.5 py-1 text-[11px] font-extrabold border-b border-[#1e1b18] shrink-0 ${
            activeBiz.delegationPaused
              ? 'bg-stone-200 text-stone-800'
              : activeDirectorMember.loyalty <= 40
              ? 'bg-red-100 text-red-900'
              : 'bg-emerald-100 text-emerald-950'
          }`}
        >
          <span className="truncate">
            {activeDirectorMember.name}部長：
            {activeBiz.delegationPaused
              ? '手動一時停止中（今月は社長が直接操作）'
              : `自動経営（${DIRECTOR_POLICY_META[activeBiz.directorPolicy].label}・上限${activeBiz.monthlyBudgetCap}万）`}
          </span>
          <button
            type="button"
            data-testid="toggle-pause-delegation-btn"
            onClick={() =>
              onTogglePauseDelegation?.(activeBiz.id, !activeBiz.delegationPaused)
            }
            className="px-2 py-0.5 bg-white border border-[#1e1b18] rounded text-[10px] font-extrabold text-[#1e1b18] hover:bg-stone-100 shrink-0"
          >
            {activeBiz.delegationPaused ? '委任再開' : '手動に戻す'}
          </button>
        </div>
      )}

      {/* Legacy Save Migration Notice Banner (dismissible 1-line) */}
      {!demoMode && state.migrationNotice && (
        <div
          data-testid="migration-notice-banner"
          className="flex items-center justify-between gap-2 px-2.5 py-1 bg-sky-100 text-sky-950 border-b border-sky-400 text-[11px] font-bold shrink-0"
        >
          <span className="leading-snug">{state.migrationNotice}</span>
          <button
            type="button"
            data-testid="dismiss-migration-notice"
            onClick={() => onDismissMigrationNotice?.()}
            aria-label="お知らせを閉じる"
            className="p-0.5 text-sky-900 hover:bg-sky-200 rounded shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top micro ticker inside office frame: Trend + Product Freshness + Market Environment */}
      {!demoMode && (() => {
        const bizFreshness = getBusinessFreshness(activeBiz);
        const freshMeta = getFreshnessStatusMeta(bizFreshness);
        return (
          <div className="flex items-center justify-between gap-1.5 px-2.5 py-1 bg-[#2a2520] text-[#faf6ee] text-[11px] border-b border-stone-700 shrink-0">
            <div className="truncate min-w-0">
              <span className="text-amber-300 font-bold">流行:</span>{' '}
              <span className="font-bold">{trendLabel}</span>
              <span className="text-stone-400 mx-0.5">→</span>
              <span className="text-stone-300">{nextTrendLabel}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="business-freshness-badge"
                title={`プロダクト鮮度：${freshMeta.label}（既存作と同構成でリニューアルすると100%回復）`}
                className={`px-1.5 py-0.5 rounded font-num font-extrabold text-[10px] whitespace-nowrap ${
                  freshMeta.tone === 'fresh'
                    ? 'bg-emerald-900/90 text-emerald-200 border border-emerald-500/60'
                    : freshMeta.tone === 'aging'
                      ? 'bg-amber-900/90 text-amber-200 border border-amber-500/70'
                      : 'bg-rose-900/95 text-rose-100 border border-rose-400'
                }`}
              >
                鮮度 {bizFreshness}%
              </span>
              <span className="text-sky-300 font-bold truncate max-w-[92px]">
                {state.environment.title}
              </span>
            </div>
          </div>
        );
      })()}

      {/* 1-Line Industry News Ticker (Rival company activity & transfers) */}
      {!demoMode && (
        <div
          data-testid="industry-news-ticker"
          className="flex items-center gap-1.5 px-2.5 py-1 bg-[#181411] text-amber-200 text-[12px] border-b-2 border-[#1e1b18] shrink-0 overflow-hidden"
        >
          <span className="px-1 py-0.2 bg-rose-700 text-white font-extrabold text-[11px] shrink-0">
            業界速報
          </span>
          <div className="flex-1 min-w-0 overflow-hidden">
            <div className="news-ticker-track font-bold">
              <span className="pr-10">{state.industryNews}</span>
              <span className="pr-10" aria-hidden="true">
                {state.industryNews}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Pixel Art Canvas (edge-to-edge fill with zero letterbox bars) */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#26211c]">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={260}
          onClick={handleCanvasClick}
          data-testid="office-canvas"
          className="w-full h-full block pixelated cursor-pointer"
        />

        {/* Crisp HTML Overlay Speech Bubbles tracking each member's head */}
        {!demoMode && activeBubbles.length > 0 && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-10" aria-live="polite">
            {activeBubbles.map((b) => (
              <div
                key={b.id}
                ref={(el) => {
                  if (el) bubbleDomMapRef.current.set(b.id, el);
                  else bubbleDomMapRef.current.delete(b.id);
                }}
                data-testid="speech-bubble"
                data-danger={b.danger ? 'true' : 'false'}
                style={{
                  left: `${b.leftPct.toFixed(2)}%`,
                  top: `${b.topPct.toFixed(2)}%`,
                  transform: 'translate(-50%, -100%) translateY(-4px)',
                }}
                className={`absolute max-w-[210px] px-2.5 py-1 rounded-md border-2 text-[12px] font-extrabold leading-tight whitespace-nowrap select-none ${
                  b.danger
                    ? 'bg-red-50 text-red-900 border-red-700 shadow-[0_2px_0_#991b1b]'
                    : 'bg-[#fffef9] text-[#1e1b18] border-[#1e1b18] shadow-[0_2px_0_#1e1b18]'
                }`}
              >
                <span className="block truncate">{b.text}</span>
                <span
                  aria-hidden="true"
                  className={`absolute left-1/2 -bottom-[6px] -translate-x-1/2 w-2.5 h-2.5 rotate-45 border-r-2 border-b-2 ${
                    b.danger
                      ? 'bg-red-50 border-red-700'
                      : 'bg-[#fffef9] border-[#1e1b18]'
                  }`}
                />
              </div>
            ))}
          </div>
        )}

        {/* Active Milestone Strip (top subtle banner if active) */}
        {!demoMode && state.activeMilestone && (
          <div className="absolute top-2 left-2 right-2 pointer-events-none">
            <div className="bg-amber-50/95 border-2 border-[#1e1b18] px-2.5 py-1 text-[12px] text-[#1e1b18] flex items-center justify-between shadow-[0_2px_0_#1e1b18]">
              <span className="font-bold truncate">
                目標: {state.activeMilestone.description}
              </span>
              <span className="font-num font-bold text-amber-800 shrink-0 ml-2">
                あと{Math.max(1, state.activeMilestone.deadlineMonth - state.month)}ヶ月
              </span>
            </div>
          </div>
        )}

        {/* Active Development Progress & Intervention Bar */}
        {!demoMode && canStartDev && (
          <div className="absolute bottom-2 left-2 right-2 flex flex-col gap-1.5">
            {isDeveloping ? (
              <div
                data-testid="dev-intervention-bar"
                className="bg-[#fdfbf7]/95 border-2 border-[#1e1b18] px-2 py-1.5 shadow-[0_2px_0_#1e1b18] flex flex-col gap-1"
              >
                <div className="flex items-center justify-between text-[12px] font-extrabold text-[#1e1b18]">
                  <span>
                    現場介入 <span className="font-num text-blue-700">残り{state.devInterventionsLeft}/2回</span>
                  </span>
                  <span
                    className={`font-num ${
                      state.bugRisk >= 0.3 ? 'text-red-700' : state.bugRisk >= 0.18 ? 'text-amber-800' : 'text-emerald-700'
                    }`}
                  >
                    バグ事故率 {Math.round(state.bugRisk * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={!canSnack}
                    onClick={() => onIntervention?.('snack')}
                    className="pixel-btn min-h-[34px] px-1 bg-amber-200 hover:bg-amber-300 text-[#1e1b18] rounded text-[12px] font-extrabold truncate"
                  >
                    差し入れ(-15万)
                  </button>
                  <button
                    type="button"
                    disabled={!canBugfix}
                    onClick={() => onIntervention?.('bugfix')}
                    className="pixel-btn min-h-[34px] px-1 bg-sky-200 hover:bg-sky-300 text-[#1e1b18] rounded text-[12px] font-extrabold truncate"
                  >
                    バグ即修正
                  </button>
                  <button
                    type="button"
                    onClick={() => onSkipDev?.()}
                    className="pixel-btn min-h-[34px] px-1 bg-[#1e1b18] hover:bg-stone-800 text-amber-300 rounded text-[12px] font-extrabold truncate"
                  >
                    スキップ
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                data-testid="begin-dev-btn"
                onClick={() => onBeginDev?.()}
                className="pixel-btn w-full min-h-[42px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[14px] font-extrabold"
              >
                {hasDelegated
                  ? `委任事業を含めて開発スタート！（約${devDuration}秒）`
                  : `開発スタート！（約${devDuration}秒）`}
              </button>
            )}

            {state.activeProjects.map((proj) => (
              <div
                key={proj.id}
                className="bg-[#fdfbf7]/95 border-2 border-[#1e1b18] px-2.5 py-1.5 shadow-[0_2px_0_#1e1b18] pointer-events-none"
              >
                <div className="flex items-center justify-between text-[12px] font-bold text-[#1e1b18] mb-1">
                  <span className="truncate pr-2">
                    {isDeveloping ? '開発中' : '待機中'}: {proj.name}
                    {proj.deathMarch ? '【加速】' : ''}
                  </span>
                  <span className="font-num text-[13px] shrink-0" style={{ color: cfg.accentDark }}>
                    {Math.round(proj.progress)}%
                  </span>
                </div>
                <div className="w-full h-2 bg-stone-200 border border-[#1e1b18] overflow-hidden">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${Math.min(100, Math.round(proj.progress))}%`,
                      backgroundColor: cfg.accentColor,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[12px] text-stone-600 mt-0.5">
                  <span>品質予測 {Math.round(proj.qualityScore)}</span>
                  <span>訴求 {Math.round(proj.appealScore)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Development Phase Progress Bar (thin crisp bar along bottom edge of office) */}
      {!demoMode && (
        <div className="h-1.5 w-full bg-[#1e1b18] shrink-0">
          <div
            className={`h-full transition-all duration-200 ${isDeveloping ? 'bg-emerald-400' : 'bg-amber-400/50'}`}
            style={{
              width: `${isDeveloping ? Math.min(100, (state.monthElapsedSec / devDuration) * 100) : 0}%`,
            }}
          />
        </div>
      )}
    </div>
  );
}
