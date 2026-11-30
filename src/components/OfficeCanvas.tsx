import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { COMPANY_TYPES } from '../game/data/companyTypes';
import { DIRECTOR_SPEECH_BUBBLES, SPEECH_BUBBLES } from '../game/data/texts';
import {
  DIRECTOR_POLICY_META,
  getBusinessDirectorMember,
  isBusinessDelegatedActive,
} from '../game/directors';
import { getIntegrationStatus } from '../game/acquisition';
import {
  getActiveBusiness,
} from '../game/engine';
import {
  CharPose,
  drawDeskStation,
  drawOfficeBackdrop,
  drawOfficeChair,
  getCharacterSprite,
} from '../game/pixelArt';
import { ActiveProject, GameState, Member } from '../game/types';

interface OfficeCanvasProps {
  state: GameState;
  onCheer?: () => void;
  onIntervention?: (kind: 'snack' | 'bugfix') => void;
  onTogglePauseDelegation?: (businessId: string, paused: boolean) => void;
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
  bubbleLegendary?: boolean;
}

interface HtmlSpeechBubble {
  id: string;
  text: string;
  danger: boolean;
  legendary?: boolean;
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

// Logical width fixed at 240px for crisp 16-bit pixel density; height adapts 1:1 to fill tall phone screens cleanly
const LOGICAL_W = 240;

function computeBubbleCoords(actor: ActorRuntime, logicalH: number): { leftPct: number; topPct: number } {
  const rawLeftPct = ((actor.x + 16) / LOGICAL_W) * 100;
  const rawTopPct = ((actor.y - 2) / Math.max(1, logicalH)) * 100;
  return {
    leftPct: Math.max(30, Math.min(70, rawLeftPct)),
    topPct: Math.max(14, Math.min(72, rawTopPct)),
  };
}

function getAllDeskSlots(officeLevel: 1 | 2 | 3, logicalH: number): { x: number; y: number }[] {
  const isTall = logicalH >= 310;
  const row1Y = isTall ? 132 : 98;
  const row2Y = isTall ? 196 : logicalH >= 245 ? 162 : 146;
  const row3Y = isTall ? 258 : 210;

  if (officeLevel === 1) {
    // 4 starter slots spaced generously in center -> expands naturally as hires join
    return [
      { x: 102, y: row1Y },
      { x: 30, y: row1Y },
      { x: 174, y: row1Y },
      { x: 102, y: row2Y },
    ];
  }
  if (officeLevel === 2) {
    return [
      { x: 26, y: row1Y },
      { x: 102, y: row1Y },
      { x: 178, y: row1Y },
      { x: 26, y: row2Y },
      { x: 102, y: row2Y },
      { x: 178, y: row2Y },
    ];
  }
  if (isTall) {
    // 8 spacious desks across 3 clean rows on tall full-screen phones
    return [
      { x: 26, y: row1Y },
      { x: 102, y: row1Y },
      { x: 178, y: row1Y },
      { x: 26, y: row2Y },
      { x: 102, y: row2Y },
      { x: 178, y: row2Y },
      { x: 64, y: row3Y },
      { x: 140, y: row3Y },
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
  onTogglePauseDelegation,
  onDismissMigrationNotice,
  demoMode = false,
}: OfficeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logicalHRef = useRef<number>(360);
  const stateRef = useRef<GameState>(state);
  const actorsRef = useRef<Map<string, ActorRuntime>>(new Map());
  const particlesRef = useRef<SparkParticle[]>([]);
  const bubbleDomMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const bubbleSigRef = useRef<string>('');
  const [activeBubbles, setActiveBubbles] = useState<HtmlSpeechBubble[]>([]);
  const tickRef = useRef(0);
  const nextBubbleCooldownRef = useRef<number>(85);

  stateRef.current = state;

  // Trigger speech bubbles promptly when switching business, queuing a project, or advancing week
  useEffect(() => {
    if (state.activeProjects.length > 0) {
      nextBubbleCooldownRef.current = 60;
    }
  }, [state.activeProjects.length, state.activeBusinessId, state.week]);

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
      const computedH = Math.max(196, Math.min(440, Math.round(LOGICAL_W * (rect.height / rect.width))));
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
        assignedSet.add(members[0]?.id ?? 'founder');
      }

      const walkMaxY = Math.max(150, logicalH - 86);

      members.forEach((m, idx) => {
        const deskIdx = idx % Math.max(1, desks.length);
        const desk = desks[deskIdx];
        const seatX = desk.x + 2;
        const seatY = desk.y - 10;

        let actor = map.get(m.id);
        if (!actor) {
          actor = {
            id: m.id,
            x: seatX,
            y: seatY,
            targetX: seatX,
            targetY: seatY,
            deskIndex: deskIdx,
            facingLeft: false,
            pose: isDeveloping || demoMode ? 'work' : 'idle',
            waitTimer: 90 + idx * 35,
            bubbleText: null,
            bubbleTimer: 0,
            bubbleDanger: false,
          };
          map.set(m.id, actor);
        }
        actor.deskIndex = deskIdx;

        const isWorking = ((isDeveloping && (assignedSet.has(m.id) || projects.length > 0)) || demoMode) && m.restingMonths === 0;
        if (m.restingMonths > 0) {
          actor.targetX = seatX;
          actor.targetY = Math.min(walkMaxY, seatY + 26);
          actor.pose = 'rest';
        } else if (isWorking) {
          if (actor.waitTimer <= 0) {
            if (actor.pose === 'work') {
              // Brief stroll to coffee counter or floor then back to work
              actor.targetX = 24 + Math.random() * (LOGICAL_W - 60);
              actor.targetY = 112 + Math.random() * Math.max(40, walkMaxY - 112);
              actor.pose = 'walk';
              actor.waitTimer = 95 + Math.random() * 80;
            } else {
              actor.targetX = seatX;
              actor.targetY = seatY;
              actor.pose = 'walk';
              actor.waitTimer = 340 + Math.random() * 220;
            }
          }
        } else {
          // Even in decision phase, employees alternate between sitting at their desk and strolling around
          if (actor.waitTimer <= 0) {
            if (Math.random() < 0.62) {
              actor.targetX = seatX;
              actor.targetY = seatY;
              actor.pose = 'walk';
              actor.waitTimer = 220 + Math.random() * 160;
            } else {
              actor.targetX = 24 + Math.random() * (LOGICAL_W - 60);
              actor.targetY = 104 + Math.random() * Math.max(48, walkMaxY - 104);
              actor.pose = 'walk';
              actor.waitTimer = 140 + Math.random() * 120;
            }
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
      const isWorkingProjects = cur.activeProjects.length > 0;
      const logicalH = logicalHRef.current;
      const allSlots = getAllDeskSlots(cur.officeLevel, logicalH);
      // Scale visible desks dynamically with headcount so hiring visibly grows the office!
      const visibleDeskCount = Math.min(allSlots.length, Math.max(1, cur.members.length));
      const desks = allSlots.slice(0, visibleDeskCount);

      syncActors(cur.members, desks, cur.activeProjects, isWorkingProjects, logicalH);

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, LOGICAL_W, logicalH);

      const curWeek = cur.week ?? 1;
      const monthRatio = Math.min(0.95, Math.max(0.12, (curWeek - 0.5) / 4));

      drawOfficeBackdrop(
        ctx,
        LOGICAL_W,
        logicalH,
        cur.companyType,
        cur.officeLevel,
        monthRatio,
        tick,
        cur.businesses.length,
      );

      const isAnyWorking = isWorkingProjects || demoMode;

      // Update actors
      const actors = Array.from(actorsRef.current.values());
      const bubblePool = SPEECH_BUBBLES[cur.companyType];

      for (const actor of actors) {
        const member = cur.members.find((m) => m.id === actor.id);
        if (!member) continue;
        const speedScale = isWorkingProjects ? 1.0 : 0.72;
        actor.waitTimer -= dt * 60 * speedScale;

        const dx = actor.targetX - actor.x;
        const dy = actor.targetY - actor.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 1.5) {
          const moveSpd = 0.52 * dt * 60;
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
          } else if (atDesk && (isAnyWorking || !isWorkingProjects)) {
            actor.pose = isAnyWorking ? 'work' : 'idle';
            actor.facingLeft = false;
            if (isAnyWorking && Math.random() < 0.025) {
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

      // Honest Speech Bubbles attached to employees (3-5s during dev, lively chatter during decision)
      if (!demoMode && actors.length > 0) {
        nextBubbleCooldownRef.current -= dt * 60;
        if (nextBubbleCooldownRef.current <= 0) {
          const activeBubblesCount = actors.filter((a) => a.bubbleText !== null).length;
          if (activeBubblesCount === 0) {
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
              const hasCustomLegendLines =
                Boolean(member.isLegendary && member.customSpeechBubbles && member.customSpeechBubbles.length > 0);
              let lines: string[];
              let dangerFlag = isDanger;
              let legendaryFlag = false;
              if (isDanger) {
                lines = isDelegated && isDirectorSpeaker ? DIRECTOR_SPEECH_BUBBLES.lowLoyalty : bubblePool.dissatisfied;
                dangerFlag = true;
              } else if (hasCustomLegendLines && Math.random() < 0.78) {
                lines = member.customSpeechBubbles!;
                legendaryFlag = true;
              } else if (isDelegated && isDirectorSpeaker && (isWorkingProjects || Math.random() < 0.65)) {
                if (member.loyalty <= 45) {
                  lines = DIRECTOR_SPEECH_BUBBLES.lowLoyalty;
                  dangerFlag = true;
                } else if (curBiz.lastDirectorReport?.budgetShortageNote && Math.random() < 0.45) {
                  lines = DIRECTOR_SPEECH_BUBBLES.budgetTight;
                } else {
                  lines = DIRECTOR_SPEECH_BUBBLES[curBiz.directorPolicy];
                }
              } else if (isWorkingProjects) {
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
              speaker.bubbleTimer = 175;
              speaker.bubbleDanger = dangerFlag;
              speaker.bubbleLegendary = legendaryFlag;
            }
          }
          nextBubbleCooldownRef.current = isWorkingProjects
            ? 175 + Math.random() * 110
            : 255 + Math.random() * 140;
        }
      }

      // Depth-sorted render: Chairs -> Seated Characters -> Desks -> Walking Characters in front
      type Drawable = { y: number; draw: () => void };
      const drawables: Drawable[] = [];

      desks.forEach((d, idx) => {
        const occupied = actors.some(
          (a) => a.deskIndex === idx && (a.pose === 'work' || Math.hypot(a.x - (d.x + 2), a.y - (d.y - 10)) < 6),
        );
        // Chair behind seated character
        drawables.push({
          y: d.y + 8,
          draw: () => drawOfficeChair(ctx, d.x, d.y, cur.companyType),
        });
        // Desk in front of seated character's lap
        drawables.push({
          y: d.y + 22,
          draw: () => drawDeskStation(ctx, d.x, d.y, cur.companyType, (occupied && isAnyWorking) || demoMode, tick),
        });
      });

      const animFrame: 0 | 1 = Math.floor(tick / 14) % 2 === 0 ? 0 : 1;
      for (const actor of actors) {
        const member = cur.members.find((m) => m.id === actor.id);
        if (!member) continue;
        const desk = desks[actor.deskIndex];
        const seatedAtDesk = desk && Math.hypot(actor.x - (desk.x + 2), actor.y - (desk.y - 10)) < 6;
        drawables.push({
          y: seatedAtDesk ? desk.y + 16 : actor.y + 28,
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

      // Sync crisp HTML overlay speech bubbles (zero blur, sharp text)
      const nextHtmlBubbles: HtmlSpeechBubble[] = [];
      let sig = '';
      for (const actor of actors) {
        if (!actor.bubbleText) continue;
        const coords = computeBubbleCoords(actor, logicalH);
        nextHtmlBubbles.push({
          id: actor.id,
          text: actor.bubbleText,
          danger: actor.bubbleDanger,
          legendary: actor.bubbleLegendary,
          leftPct: coords.leftPct,
          topPct: coords.topPct,
        });
        sig += `${actor.id}|${actor.bubbleText}|${actor.bubbleDanger ? 1 : 0}|${actor.bubbleLegendary ? 1 : 0};`;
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
  const hasQueuedProjects = state.businesses.some((b) => b.activeProjects.length > 0);
  const leadProject = activeBiz.activeProjects[0] ?? null;
  const canSnack = state.devInterventionsLeft > 0 && state.cash >= 15;
  const canBugfix = state.devInterventionsLeft > 0;
  const activeDirectorMember = getBusinessDirectorMember(activeBiz);
  const barPct = leadProject
    ? Math.min(100, Math.round(leadProject.progress))
    : Math.min(100, ((state.week ?? 1) / 4) * 100);

  return (
    <div
      className="relative flex-1 min-h-0 w-full flex flex-col bg-[#cfa370] overflow-hidden select-none"
      data-testid="office-viewport"
    >
      {/* Full-Screen Pixel-Art Wooden Office Canvas */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#d6ae7d]">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={360}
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
                data-legendary={b.legendary ? 'true' : 'false'}
                style={{
                  left: `${b.leftPct.toFixed(2)}%`,
                  top: `${b.topPct.toFixed(2)}%`,
                  transform: 'translate(-50%, -100%) translateY(-4px)',
                }}
                className={`absolute max-w-[196px] px-2.5 py-1 rounded-md border-2 text-[12px] font-extrabold leading-tight whitespace-nowrap select-none ${
                  b.danger
                    ? 'bg-red-50 text-red-900 border-red-700 shadow-[0_2px_0_#991b1b]'
                    : b.legendary
                      ? 'bg-amber-50 text-amber-950 border-amber-700 shadow-[0_2px_0_#b45309]'
                      : 'bg-[#fffef9] text-[#1e1b18] border-[#1e1b18] shadow-[0_2px_0_#1e1b18]'
                }`}
              >
                <span className="block truncate">{b.text}</span>
                <span
                  aria-hidden="true"
                  className={`absolute left-1/2 -bottom-[6px] -translate-x-1/2 w-2.5 h-2.5 rotate-45 border-r-2 border-b-2 ${
                    b.danger
                      ? 'bg-red-50 border-red-700'
                      : b.legendary
                        ? 'bg-amber-50 border-amber-700'
                        : 'bg-[#fffef9] border-[#1e1b18]'
                  }`}
                />
              </div>
            ))}
          </div>
        )}

        {/* Lightweight Top Floating Overlays (Only rendered when active) */}
        {!demoMode && (state.migrationNotice || state.activeMilestone || activeDirectorMember || (activeBiz.integrationMonthsLeft ?? 0) > 0) && (
          <div className="absolute top-1.5 left-2 right-2 z-20 flex flex-col gap-1 pointer-events-none">
            {(activeBiz.integrationMonthsLeft ?? 0) > 0 && (() => {
              const pmi = getIntegrationStatus(activeBiz);
              return (
                <div
                  data-testid="pmi-status-strip"
                  className={`px-2.5 py-1 border-2 border-[#1e1b18] rounded text-[11px] font-extrabold shadow-[0_2px_0_#1e1b18] ${
                    pmi.hasDirector
                      ? 'bg-emerald-100/95 text-emerald-950'
                      : 'bg-amber-100/95 text-amber-950'
                  }`}
                >
                  {pmi.label}
                </div>
              );
            })()}
            {state.migrationNotice && (
              <div
                data-testid="migration-notice-banner"
                className="pointer-events-auto flex items-center justify-between gap-2 px-2.5 py-1 bg-sky-100/95 text-sky-950 border-2 border-[#1e1b18] rounded text-[11px] font-bold shadow-[0_2px_0_#1e1b18]"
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

            {state.activeMilestone && (
              <div className="bg-amber-50/95 border-2 border-[#1e1b18] rounded px-2.5 py-1 text-[11px] text-[#1e1b18] flex items-center justify-between shadow-[0_2px_0_#1e1b18]">
                <span className="font-bold truncate">
                  目標: {state.activeMilestone.description}
                </span>
                <span className="font-num font-bold text-amber-800 shrink-0 ml-2">
                  あと{Math.max(1, state.activeMilestone.deadlineMonth - state.month)}ヶ月
                </span>
              </div>
            )}

            {activeDirectorMember && (
              <div
                data-testid="director-status-strip"
                className={`pointer-events-auto self-end flex items-center gap-1.5 px-2 py-0.5 rounded border-2 border-[#1e1b18] text-[11px] font-extrabold shadow-[0_2px_0_#1e1b18] ${
                  activeBiz.delegationPaused
                    ? 'bg-stone-200/95 text-stone-900'
                    : activeDirectorMember.loyalty <= 40
                      ? 'bg-red-100/95 text-red-900'
                      : 'bg-emerald-100/95 text-emerald-950'
                }`}
              >
                <span className="truncate max-w-[205px]">
                  {activeDirectorMember.name}部長：
                  {activeBiz.delegationPaused
                    ? '手動一時停止'
                    : `${DIRECTOR_POLICY_META[activeBiz.directorPolicy].label}(上限${activeBiz.monthlyBudgetCap}万)`}
                </span>
                <button
                  type="button"
                  data-testid="toggle-pause-delegation-btn"
                  onClick={() =>
                    onTogglePauseDelegation?.(activeBiz.id, !activeBiz.delegationPaused)
                  }
                  className="px-1.5 py-0.5 bg-white border border-[#1e1b18] rounded text-[10px] font-extrabold text-[#1e1b18] hover:bg-stone-100 shrink-0"
                >
                  {activeBiz.delegationPaused ? '委任再開' : '手動に戻す'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Floating Weekly Field Intervention Controls (1/week while any project is active) */}
        {!demoMode && hasQueuedProjects && (
          <div className="absolute bottom-2 left-2 right-2 z-20 flex flex-col gap-1.5">
            <div
              data-testid="dev-intervention-bar"
              className="bg-[#fdfbf7]/95 border-2 border-[#1e1b18] rounded-lg px-2.5 py-1.5 shadow-[0_3px_0_#1e1b18] flex flex-col gap-1"
            >
              <div className="flex items-center justify-between text-[11px] font-extrabold text-[#1e1b18]">
                <span>
                  今週の現場介入{' '}
                  <span className="font-num text-blue-700">残{state.devInterventionsLeft}/1回</span>
                </span>
                <span
                  className={`font-num ${
                    state.bugRisk >= 0.3
                      ? 'text-red-700'
                      : state.bugRisk >= 0.18
                        ? 'text-amber-800'
                        : 'text-emerald-700'
                  }`}
                >
                  バグ事故率 {Math.round(state.bugRisk * 100)}%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="intervention-snack-btn"
                  disabled={!canSnack}
                  onClick={() => onIntervention?.('snack')}
                  className="pixel-btn min-h-[32px] px-2 bg-amber-200 hover:bg-amber-300 text-[#1e1b18] rounded text-[11px] font-extrabold truncate"
                >
                  差し入れ(-15万)
                </button>
                <button
                  type="button"
                  data-testid="intervention-bugfix-btn"
                  disabled={!canBugfix}
                  onClick={() => onIntervention?.('bugfix')}
                  className="pixel-btn min-h-[32px] px-2 bg-sky-200 hover:bg-sky-300 text-[#1e1b18] rounded text-[11px] font-extrabold truncate"
                >
                  バグ即修正
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Ultra-thin Progress Line along bottom edge of office (project progress or week of month) */}
      {!demoMode && (
        <div className="h-1 w-full bg-[#1e1b18] shrink-0">
          <div
            className={`h-full transition-all duration-200 ${leadProject ? 'bg-emerald-400' : 'bg-amber-400/50'}`}
            style={{
              width: `${barPct}%`,
            }}
          />
        </div>
      )}
    </div>
  );
}
