import { useState } from 'react';
import {
  ANNUAL_UNLOCKS,
  COMPANY_TYPES,
  FAME_UNLOCKS,
  getSynergyLabel,
} from '../../game/data/companyTypes';
import { ACHIEVEMENTS, HOW_TO_PLAY_SECTIONS } from '../../game/data/texts';
import {
  exportSaveString,
  getAvailableAxisA,
  getAvailableAxisB,
  getGameYear,
  importSaveString,
} from '../../game/engine';
import { Competitor, GameState } from '../../game/types';
import { PixelAvatar } from '../PixelAvatar';
import { ModalFrame } from './ModalFrame';

interface MenuModalProps {
  state: GameState;
  onClose: () => void;
  onImportState: (imported: GameState) => void;
  onReturnToTitle: () => void;
  onStartNewGamePlus: () => void;
}

type MenuTab = 'encyclopedia' | 'rivals' | 'achievements' | 'history' | 'chart' | 'save';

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

export function MenuModal({
  state,
  onClose,
  onImportState,
  onReturnToTitle,
  onStartNewGamePlus,
}: MenuModalProps) {
  const [tab, setTab] = useState<MenuTab>('encyclopedia');
  const [exportText, setExportText] = useState('');
  const [importText, setImportText] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const primaryBiz = state.businesses.find((b) => b.isPrimary) ?? state.businesses[0];
  const activeBiz = state.businesses.find((b) => b.id === state.activeBusinessId) ?? primaryBiz;
  const cfg = COMPANY_TYPES[state.companyType];
  const availA = getAvailableAxisA(state);
  const availB = getAvailableAxisB(state);
  const totalCombos = availA.length * availB.length;
  const discoveredCount = Object.keys(state.discoveredCombos).length;

  const handleGenerateExport = () => {
    const str = exportSaveString(state);
    setExportText(str);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(str).then(
        () => setSaveMessage('セーブ文字列を作成し、クリップボードにコピーしました！'),
        () => setSaveMessage('セーブ文字列を作成しました。下の欄からコピーしてください。'),
      );
    } else {
      setSaveMessage('セーブ文字列を作成しました。下の欄からコピーしてください。');
    }
  };

  const handleImport = () => {
    const res = importSaveString(importText);
    if (!res.ok) {
      setSaveMessage(res.error);
      return;
    }
    setSaveMessage('セーブデータを復元しました！');
    onImportState(res.state);
  };

  return (
    <ModalFrame
      title="メニュー・図鑑・競合・記録"
      subtitle={`${state.companyName} · 操作中：${activeBiz.name}`}
      headerBg="#334155"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        {/* 6 Crisp Tabs in 3x2 grid */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-stone-200 border-2 border-[#1e1b18] rounded-lg">
          {(
            [
              { id: 'encyclopedia', label: `図鑑(${discoveredCount})` },
              { id: 'rivals', label: `競合(${state.playerMarketShare}%)` },
              { id: 'achievements', label: `実績(${state.achievements.length}/${ACHIEVEMENTS.length})` },
              { id: 'history', label: `履歴(${state.products.length})` },
              { id: 'chart', label: '業績・解放' },
              { id: 'save', label: 'セーブ管理' },
            ] as { id: MenuTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[36px] px-1 rounded text-[12px] font-extrabold truncate ${
                tab === t.id ? 'bg-[#1e1b18] text-amber-300' : 'text-[#1e1b18] hover:bg-white/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 1. Combination Encyclopedia */}
        {tab === 'encyclopedia' && (
          <div className="flex flex-col gap-2.5">
            <div className="text-[13px] font-bold text-stone-700">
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

        {/* 2. Named Rivals & 100% Market Share */}
        {tab === 'rivals' && (
          <div className="flex flex-col gap-3">
            <MarketShareBar
              companyName={state.companyName}
              playerShare={state.playerMarketShare}
              competitors={state.competitors}
              accentColor={cfg.accentColor}
            />

            <div className="p-2.5 bg-stone-100 border border-stone-300 rounded-lg text-[12px] text-stone-700 leading-snug">
              <strong className="text-[#1e1b18]">最新ニュース：</strong>
              {state.industryNews}
            </div>

            {state.competitors.length === 0 ? (
              <div className="p-3 bg-white border border-stone-300 rounded-lg text-[12px] text-stone-700 leading-relaxed">
                <strong>{activeBiz.name}</strong>は「市場全体」に対する簡易シェアで成長を競っています（顔のあるライバル2社との直接対決は第1事業で進行中）。
              </div>
            ) : (
              state.competitors.map((comp, idx) => (
                <div key={comp.id} className="pixel-panel p-3 rounded-lg flex flex-col gap-2">
                  <div className="flex items-start gap-2.5">
                    <div className="bg-stone-100 border-2 border-[#1e1b18] rounded p-0.5 shrink-0">
                      <PixelAvatar appearance={comp.appearance} size={48} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[15px] font-extrabold truncate">{comp.name}</span>
                        <span
                          className={`text-[11px] font-extrabold px-1.5 py-0.5 text-white rounded shrink-0 ${
                            idx === 0 ? 'bg-slate-600' : 'bg-rose-600'
                          }`}
                        >
                          {comp.personalityLabel}
                        </span>
                      </div>
                      <div className="text-[12px] font-bold text-stone-700 mt-0.5">
                        代表：{comp.ceoName}
                      </div>
                      <div className="text-[12px] italic text-stone-600 mt-0.5">
                        「{comp.catchphrase}」
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center pt-1.5 border-t border-stone-200">
                    <div className="bg-stone-50 border border-stone-200 rounded p-1.5">
                      <div className="text-[11px] text-stone-600">市場シェア</div>
                      <div className="font-num text-[14px] font-bold">{comp.marketShare}%</div>
                    </div>
                    <div className="bg-stone-50 border border-stone-200 rounded p-1.5">
                      <div className="text-[11px] text-stone-600">企業評価額</div>
                      <div className="font-num text-[14px] font-bold">{comp.valuation.toLocaleString()}万</div>
                    </div>
                    <div className="bg-stone-50 border border-stone-200 rounded p-1.5">
                      <div className="text-[11px] text-stone-600">開発スピード</div>
                      <div className="font-num text-[14px] font-bold">{comp.devSpeed}</div>
                    </div>
                  </div>

                  {comp.recruitedExMembers && comp.recruitedExMembers.length > 0 && (
                    <div className="text-[12px] font-bold text-red-700 bg-red-50 border border-red-300 rounded px-2 py-1">
                      移籍した元自社メンバー：{comp.recruitedExMembers.join('、')}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* 3. Achievements */}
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

        {/* 4. Product History */}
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

        {/* 5. Performance Chart, 10-Year Annual Unlocks, Fame Unlocks, How-to-Play & Log */}
        {tab === 'chart' && (
          <div className="flex flex-col gap-3">
            <QuarterlyChartSvg records={state.history} />

            {/* 10-Year Annual Unlock Schedule */}
            <div data-testid="annual-unlocks-section">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3 className="text-[13px] font-extrabold whitespace-nowrap">年次アンロック（10年計画）</h3>
                <span className="font-num text-[12px] font-bold text-blue-800 whitespace-nowrap shrink-0">
                  現在 {getGameYear(state.month)}/10年目
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                {ANNUAL_UNLOCKS[primaryBiz.type].map((u) => {
                  const unlocked =
                    getGameYear(state.month) >= u.year || state.unlockedYears.includes(u.year);
                  return (
                    <div
                      key={u.id}
                      className={`p-2.5 border-2 rounded-lg ${
                        unlocked ? 'bg-blue-50 border-blue-700' : 'bg-white border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-extrabold">
                          {u.year}年目：{u.title}
                        </span>
                        <span className="font-num text-[12px] font-bold shrink-0">
                          {unlocked ? '解禁済み' : `${u.year}年目で解禁`}
                        </span>
                      </div>
                      <div className="text-[12px] text-stone-700 mt-0.5">{u.effectSummary}</div>
                    </div>
                  );
                })}
                <div
                  className={`p-2.5 border-2 rounded-lg ${
                    state.month >= 120 || state.hasCleared
                      ? 'bg-amber-50 border-amber-600'
                      : 'bg-amber-50/40 border-amber-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-extrabold text-amber-950">
                      10年目12月：IPO（上場）審査
                    </span>
                    <span className="font-num text-[12px] font-bold text-amber-900 shrink-0">
                      仮クリア目標
                    </span>
                  </div>
                  <div className="text-[12px] text-stone-700 mt-0.5">
                    評価額・市場シェア・評判の総合評価でIPO可否を判定。達成後は高速モード（22秒）解禁！
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-[13px] font-extrabold">知名度による先行・追加解放</h3>
                <span className="font-num text-[12px] font-bold text-stone-700">知名度 {state.fame}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {FAME_UNLOCKS.map((u) => {
                  const unlocked = state.fame >= u.fame;
                  return (
                    <div
                      key={u.id}
                      className={`p-2.5 border-2 rounded-lg ${
                        unlocked ? 'bg-emerald-50 border-emerald-700' : 'bg-white border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-extrabold">{u.title}</span>
                        <span className="font-num text-[12px] font-bold shrink-0">
                          {unlocked ? '解放済み' : `知名度 ${u.fame}`}
                        </span>
                      </div>
                      <div className="text-[12px] text-stone-700 mt-0.5">{u.desc}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* How to Play Guide */}
            <div data-testid="how-to-play-section">
              <h3 className="text-[13px] font-extrabold mb-1.5">遊び方・長期経営ルール</h3>
              <div className="flex flex-col gap-1.5">
                {HOW_TO_PLAY_SECTIONS.map((sec) => (
                  <div key={sec.title} className="p-2.5 bg-white border border-stone-300 rounded-lg">
                    <div className="text-[13px] font-extrabold text-[#1e1b18]">{sec.title}</div>
                    <p className="text-[12px] text-stone-700 leading-relaxed mt-0.5">{sec.body}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-[13px] font-extrabold mb-1.5">最近の経営ログ</h3>
              <div className="bg-white border border-stone-300 rounded-lg p-2.5 flex flex-col gap-1.5 text-[12px]">
                {state.recentLog.map((line, idx) => (
                  <div key={idx} className="pb-1 border-b border-stone-100 last:border-0 last:pb-0">
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 6. Save Management & NG+ */}
        {tab === 'save' && (
          <div className="flex flex-col gap-3">
            <div className="p-3 bg-emerald-50 border border-emerald-400 rounded-lg text-[12px] text-emerald-950 font-bold">
              主要アクション時にブラウザ（localStorage）へ自動保存されます。タブを離れて戻っても途中から再開できます。
            </div>

            {saveMessage && (
              <div className="p-2.5 bg-amber-100 border-2 border-[#1e1b18] rounded text-[12px] font-bold">
                {saveMessage}
              </div>
            )}

            <div className="pixel-panel p-3 rounded-lg flex flex-col gap-2">
              <h3 className="text-[14px] font-extrabold">セーブデータのエクスポート</h3>
              <button
                type="button"
                onClick={handleGenerateExport}
                className="pixel-btn min-h-[42px] bg-blue-600 text-white rounded-md text-[13px] font-extrabold"
              >
                セーブ文字列を作成・コピー
              </button>
              {exportText && (
                <textarea
                  readOnly
                  rows={3}
                  value={exportText}
                  aria-label="エクスポート用セーブ文字列"
                  className="w-full p-2 text-[12px] font-num bg-stone-100 border border-stone-400 rounded"
                />
              )}
            </div>

            <div className="pixel-panel p-3 rounded-lg flex flex-col gap-2">
              <h3 className="text-[14px] font-extrabold">セーブデータのインポート</h3>
              <textarea
                rows={3}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="SUI1:... で始まるセーブ文字列を貼り付け"
                aria-label="インポート用セーブ文字列"
                className="w-full p-2 text-[12px] font-num bg-white border-2 border-[#1e1b18] rounded"
              />
              <button
                type="button"
                onClick={handleImport}
                disabled={!importText.trim()}
                className="pixel-btn min-h-[42px] bg-emerald-600 text-white rounded-md text-[13px] font-extrabold"
              >
                文字列から復元する
              </button>
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-stone-300">
              {state.hasCleared && (
                <button
                  type="button"
                  onClick={onStartNewGamePlus}
                  className="pixel-btn min-h-[44px] bg-amber-400 text-[#1e1b18] rounded-md text-[14px] font-extrabold"
                >
                  引き継ぎ特典つきで2周目を始める
                </button>
              )}
              <button
                type="button"
                onClick={onReturnToTitle}
                className="pixel-btn min-h-[42px] bg-white text-[#1e1b18] rounded-md text-[13px] font-bold"
              >
                タイトル画面へ戻る（進行状況は保存）
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalFrame>
  );
}
