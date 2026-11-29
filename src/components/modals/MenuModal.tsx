import { useState } from 'react';
import { COMPANY_TYPES, getSynergyLabel } from '../../game/data/companyTypes';
import { ACHIEVEMENTS } from '../../game/data/texts';
import { getAvailableAxisA, getAvailableAxisB } from '../../game/engine';
import { Competitor, GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';

export function MarketShareBar({
  companyName,
  playerShare,
  competitors,
  accentColor,
}: {
  companyName: string;
  playerShare: number;
  competitors: Pick<Competitor, 'id' | 'name' | 'marketShare'>[];
  accentColor: string;
}) {
  const c0 = competitors[0];
  const c1 = competitors[1];
  const s0 = c0?.marketShare ?? 0;
  const s1 = c1?.marketShare ?? 0;
  const simplifiedRest = Math.max(0, 100 - playerShare);
  const isSimplified = competitors.length === 0;

  return (
    <div
      data-testid="market-share-bar"
      className="bg-white border-2 border-[#1e1b18] rounded-lg p-2.5 flex flex-col gap-2"
    >
      <div className="flex items-center justify-between text-[12px] font-extrabold">
        <span>{isSimplified ? '市場シェア（対・市場全体）' : '市場シェア争奪（合計100%）'}</span>
        <span className="font-num text-blue-700">自社 {playerShare}%</span>
      </div>

      {/* Horizontal 100% stacked bar */}
      <div
        className="w-full h-5 border-2 border-[#1e1b18] rounded overflow-hidden flex font-num text-[11px] font-extrabold text-white"
        role="img"
        aria-label={
          isSimplified
            ? `${companyName}の市場シェア ${playerShare}%、市場全体 ${simplifiedRest}%`
            : `市場シェア 自社${playerShare}%、${c0?.name ?? '競合A'}${s0}%、${c1?.name ?? '競合B'}${s1}%`
        }
      >
        <div
          className="h-full flex items-center justify-center transition-all duration-300"
          style={{ width: `${playerShare}%`, backgroundColor: accentColor }}
        >
          {playerShare >= 12 ? `${playerShare}%` : ''}
        </div>
        {isSimplified ? (
          <div
            className="h-full bg-stone-500 flex items-center justify-center transition-all duration-300 border-l border-[#1e1b18]"
            style={{ width: `${simplifiedRest}%` }}
          >
            {simplifiedRest >= 12 ? `市場全体 ${simplifiedRest}%` : ''}
          </div>
        ) : (
          <>
            {c0 && (
              <div
                className="h-full bg-slate-600 flex items-center justify-center transition-all duration-300 border-l border-[#1e1b18]"
                style={{ width: `${s0}%` }}
              >
                {s0 >= 12 ? `${s0}%` : ''}
              </div>
            )}
            {c1 && (
              <div
                className="h-full bg-rose-600 flex items-center justify-center transition-all duration-300 border-l border-[#1e1b18]"
                style={{ width: `${s1}%` }}
              >
                {s1 >= 12 ? `${s1}%` : ''}
              </div>
            )}
          </>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[12px] font-bold">
        <div className="flex items-center gap-1">
          <span
            className="w-2.5 h-2.5 border border-[#1e1b18] shrink-0"
            style={{ backgroundColor: accentColor }}
          />
          <span>自社</span>
          <span className="font-num">{playerShare}%</span>
        </div>
        {isSimplified ? (
          <div className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 bg-stone-500 border border-[#1e1b18] shrink-0" />
            <span>市場全体</span>
            <span className="font-num">{simplifiedRest}%</span>
          </div>
        ) : (
          <>
            {c0 && (
              <div className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-slate-600 border border-[#1e1b18] shrink-0" />
                <span>{c0.name}</span>
                <span className="font-num">{s0}%</span>
              </div>
            )}
            {c1 && (
              <div className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-rose-600 border border-[#1e1b18] shrink-0" />
                <span>{c1.name}</span>
                <span className="font-num">{s1}%</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function QuarterlyChartSvg({ records }: { records: GameState['history'] }) {
  const slice = records.slice(-8);
  if (slice.length === 0) {
    return (
      <div className="p-4 text-center text-[13px] text-stone-600 bg-stone-100 rounded-lg border border-stone-300">
        まだ月次決算データがありません。1ヶ月経過すると推移グラフが表示されます！
      </div>
    );
  }
  const maxRev = Math.max(100, ...slice.map((r) => r.revenue));
  const maxCust = Math.max(50, ...slice.map((r) => r.customers));
  const w = 320;
  const h = 150;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const barW = Math.min(24, Math.floor(plotW / slice.length) - 6);

  const linePoints = slice
    .map((r, i) => {
      const cx = padL + ((i + 0.5) / slice.length) * plotW;
      const cy = padT + plotH - (r.customers / maxCust) * plotH;
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="bg-white border-2 border-[#1e1b18] rounded-lg p-2.5">
      <div className="flex items-center justify-between text-[12px] font-bold mb-1.5">
        <span className="text-blue-700">■ 月次売上（万円）</span>
        <span className="text-amber-600">● 顧客数推移</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="売上と顧客数の推移グラフ">
        {[0, 0.5, 1].map((ratio) => {
          const y = padT + plotH * (1 - ratio);
          return (
            <g key={ratio}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#e7e5e4" strokeWidth="1" />
              <text x={padL - 4} y={y + 4} textAnchor="end" fontSize="9" fill="#57534e">
                {Math.round(maxRev * ratio)}
              </text>
            </g>
          );
        })}

        {slice.map((r, i) => {
          const cx = padL + ((i + 0.5) / slice.length) * plotW;
          const bh = (r.revenue / maxRev) * plotH;
          const y = padT + plotH - bh;
          return (
            <g key={r.month}>
              <rect
                x={cx - barW / 2}
                y={y}
                width={barW}
                height={Math.max(2, bh)}
                fill="#3b82f6"
                stroke="#1e1b18"
                strokeWidth="1"
              />
              <text x={cx} y={h - 8} textAnchor="middle" fontSize="9" fill="#1e1b18" fontWeight="700">
                {r.month}月
              </text>
            </g>
          );
        })}

        {slice.length > 1 && (
          <polyline fill="none" stroke="#d97706" strokeWidth="2.5" points={linePoints} />
        )}
        {slice.map((r, i) => {
          const cx = padL + ((i + 0.5) / slice.length) * plotW;
          const cy = padT + plotH - (r.customers / maxCust) * plotH;
          return <circle key={r.month} cx={cx} cy={cy} r="3.5" fill="#f59e0b" stroke="#1e1b18" strokeWidth="1.2" />;
        })}
      </svg>
    </div>
  );
}

interface EncyclopediaModalProps {
  state: GameState;
  onClose: () => void;
}

type EncyclopediaTab = 'encyclopedia' | 'history' | 'achievements';

export function EncyclopediaModal({ state, onClose }: EncyclopediaModalProps) {
  const [tab, setTab] = useState<EncyclopediaTab>('encyclopedia');

  const activeBiz = state.businesses.find((b) => b.id === state.activeBusinessId) ?? state.businesses[0];
  const cfg = COMPANY_TYPES[state.companyType];
  const availA = getAvailableAxisA(state);
  const availB = getAvailableAxisB(state);
  const totalCombos = availA.length * availB.length;
  const discoveredCount = Object.keys(state.discoveredCombos).length;

  return (
    <ModalFrame
      title="図鑑・実績・作品履歴"
      subtitle={`${state.companyName} · 表示中：${activeBiz.name}`}
      headerBg="#6d28d9"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3" data-testid="encyclopedia-modal">
        <div className="grid grid-cols-3 gap-1 p-1 bg-stone-200 border-2 border-[#1e1b18] rounded-lg">
          {(
            [
              { id: 'encyclopedia', label: `図鑑(${discoveredCount})` },
              { id: 'history', label: `履歴(${state.products.length})` },
              { id: 'achievements', label: `実績(${state.achievements.length}/${ACHIEVEMENTS.length})` },
            ] as { id: EncyclopediaTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[34px] px-1 rounded text-[12px] font-extrabold truncate ${
                tab === t.id ? 'bg-[#1e1b18] text-amber-300' : 'text-[#1e1b18] hover:bg-white/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Combination Encyclopedia */}
        {tab === 'encyclopedia' && (
          <div className="flex flex-col gap-2">
            <div className="text-[12px] font-bold text-stone-700">
              発見済み：{discoveredCount} / {totalCombos} 通り（新しい組み合わせを試すと相性が記録されます）
            </div>
            {discoveredCount === 0 ? (
              <div className="p-4 bg-stone-100 border border-stone-300 rounded-lg text-[13px] text-stone-600 text-center">
                まだ発見済みの組み合わせがありません。最初のプロダクトをリリースしましょう！
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {Object.values(state.discoveredCombos)
                  .sort((a, b) => {
                    const order = { god: 0, good: 1, normal: 2, mismatch: 3 };
                    return order[a.synergy] - order[b.synergy];
                  })
                  .map((c) => {
                    const aLabel = cfg.axisA.find((x) => x.id === c.axisAId)?.label ?? c.axisAId;
                    const bLabel = cfg.axisB.find((x) => x.id === c.axisBId)?.label ?? c.axisBId;
                    return (
                      <div
                        key={c.key}
                        className="p-2.5 bg-white border border-stone-300 rounded-lg flex items-center justify-between text-[13px]"
                      >
                        <div>
                          <div className="font-extrabold">
                            {aLabel} × {bLabel}
                          </div>
                          <div className="text-[12px] text-stone-500">
                            最高品質 {c.bestQuality} · 使用 {c.timesUsed}回
                          </div>
                        </div>
                        <span
                          className={`text-[13px] font-extrabold ${
                            c.synergy === 'god'
                              ? 'text-amber-600'
                              : c.synergy === 'good'
                                ? 'text-emerald-700'
                                : c.synergy === 'mismatch'
                                  ? 'text-red-600'
                                  : 'text-stone-600'
                          }`}
                        >
                          {c.synergy === 'god' ? '★ ' : ''}
                          {getSynergyLabel(c.synergy)}
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* Product History */}
        {tab === 'history' && (
          <div className="flex flex-col gap-2">
            {state.products.length === 0 ? (
              <div className="p-4 bg-stone-100 border border-stone-300 rounded-lg text-[13px] text-stone-600 text-center">
                まだリリースしたプロダクトがありません。
              </div>
            ) : (
              [...state.products].reverse().map((p) => (
                <div key={p.id} className="pixel-panel p-3 rounded-lg flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-extrabold truncate">{p.name}</span>
                    <span className="font-num text-[13px] font-bold text-amber-700 shrink-0">
                      ★{p.rating.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-[12px] text-stone-600">
                    {p.axisALabel} × {p.axisBLabel} · {getSynergyLabel(p.synergy)} · {p.releaseMonth}ヶ月目
                  </div>
                  <div className="font-num text-[13px] font-bold text-[#1e1b18] flex justify-between pt-1 border-t border-stone-200">
                    <span>初動売上 {p.initialRevenue.toLocaleString()}万円</span>
                    <span>
                      新規 +{p.newCustomers.toLocaleString()}
                      {cfg.customerUnit}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Achievements */}
        {tab === 'achievements' && (
          <div className="flex flex-col gap-2">
            {ACHIEVEMENTS.map((a) => {
              const done = state.achievements.includes(a.id);
              return (
                <div
                  key={a.id}
                  className={`p-2.5 border-2 rounded-lg flex items-center gap-2.5 ${
                    done ? 'bg-amber-50 border-[#1e1b18]' : 'bg-stone-100 border-stone-300 opacity-70'
                  }`}
                >
                  <div className="text-[20px] shrink-0" aria-hidden="true">
                    {done ? a.icon : '🔒'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-extrabold truncate">{a.title}</div>
                    <div className="text-[12px] text-stone-700">{a.desc}</div>
                  </div>
                  <div className="text-[12px] font-extrabold shrink-0 text-amber-800">
                    {done ? '達成' : '未達'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalFrame>
  );
}
