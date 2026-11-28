import { useMemo, useState } from 'react';
import {
  COMPANY_TYPES,
  generateAutoProductName,
  getComboKey,
  getSynergyLabel,
} from '../../game/data/companyTypes';
import {
  getActiveBusiness,
  getAvailableAxisA,
  getAvailableAxisB,
  getDevPhaseDurationSec,
  getMaxProjectSlots,
  getRepetitionDecay,
} from '../../game/engine';
import { getComboCurrentFreshness } from '../../game/realism';
import { GameState, MemberRole, StockLotLevel } from '../../game/types';
import { ModalFrame } from './ModalFrame';

interface PlanningModalProps {
  state: GameState;
  onClose: () => void;
  onStartProject: (params: {
    slotIndex: number;
    name: string;
    axisAId: string;
    axisBId: string;
    assignedIds: Partial<Record<MemberRole, string>>;
    stockLot?: StockLotLevel;
    deathMarch?: boolean;
    launchDevImmediately?: boolean;
  }) => void;
}

const ROLES: MemberRole[] = ['maker', 'presenter', 'seller'];

export function PlanningModal({ state, onClose, onStartProject }: PlanningModalProps) {
  const activeBiz = getActiveBusiness(state);
  const cfg = COMPANY_TYPES[state.companyType];
  const availA = useMemo(() => getAvailableAxisA(state), [state]);
  const availB = useMemo(() => getAvailableAxisB(state), [state]);
  const maxSlots = getMaxProjectSlots(state);
  const devDuration = getDevPhaseDurationSec(state);

  const openSlot = [0, 1].find(
    (idx) => idx < maxSlots && !state.activeProjects.some((p) => p.slotIndex === idx),
  );

  const [axisAId, setAxisAId] = useState(state.currentTrendAxisA || availA[0].id);
  const [axisBId, setAxisBId] = useState(availB[0].id);
  const [customName, setCustomName] = useState('');
  const [stockLot, setStockLot] = useState<StockLotLevel>('standard');
  const [deathMarch, setDeathMarch] = useState(false);

  // Default assign best available non-resting member per role (or founder for maker)
  const [assignedIds, setAssignedIds] = useState<Partial<Record<MemberRole, string>>>(() => {
    const busyIds = new Set<string>();
    state.activeProjects.forEach((p) =>
      Object.values(p.assignedIds).forEach((id) => {
        if (id) busyIds.add(id);
      }),
    );
    const initial: Partial<Record<MemberRole, string>> = {};
    for (const role of ROLES) {
      const candidate = state.members.find(
        (m) => m.role === role && m.restingMonths === 0 && !busyIds.has(m.id),
      );
      if (candidate) initial[role] = candidate.id;
    }
    if (!initial.maker) {
      const founder = state.members.find((m) => m.isFounder);
      if (founder) initial.maker = founder.id;
    }
    return initial;
  });

  const comboKey = getComboKey(axisAId, axisBId);
  const discovered = state.discoveredCombos[comboKey];
  const comboFreshness = getComboCurrentFreshness(activeBiz, axisAId, axisBId);
  const isRenewal = comboFreshness !== null;
  const isTrend = state.currentTrendAxisA === axisAId;
  const repeatMult = getRepetitionDecay(state, axisAId, axisBId);
  const trendLabel = availA.find((a) => a.id === state.currentTrendAxisA)?.label ?? '';
  const nextTrendLabel = availA.find((a) => a.id === state.nextTrendAxisA)?.label ?? '';
  const autoName = generateAutoProductName(state.companyType, axisAId, axisBId);

  const ecDeposit = state.companyType === 'ec' ? (stockLot === 'low' ? 15 : stockLot === 'standard' ? 35 : 70) : 0;
  const canAfford = state.cash >= ecDeposit;
  const canQueueMultiBiz =
    state.businesses.length > 1 && state.phase === 'decision' && state.activeProjects.length === 0;

  const handleLaunch = (launchDevImmediately: boolean) => {
    if (openSlot === undefined || !canAfford) return;
    onStartProject({
      slotIndex: openSlot,
      name: customName.trim() || autoName,
      axisAId,
      axisBId,
      assignedIds,
      stockLot,
      deathMarch,
      launchDevImmediately,
    });
  };

  return (
    <ModalFrame
      title={`${activeBiz.name} · 新規企画`}
      subtitle={`開発枠 ${state.activeProjects.length}/${maxSlots} · 流行：${trendLabel}（次期：${nextTrendLabel}）`}
      headerBg={cfg.accentDark}
      onClose={onClose}
      footer={
        openSlot === undefined ? (
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn w-full min-h-[46px] bg-stone-200 text-[#1e1b18] rounded-lg text-[15px] font-extrabold"
          >
            この事業の開発枠は稼働中です（閉じる）
          </button>
        ) : (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => handleLaunch(true)}
              disabled={!canAfford}
              className="pixel-btn w-full min-h-[48px] text-white rounded-lg text-[16px] font-extrabold"
              style={{ backgroundColor: cfg.accentColor }}
            >
              {ecDeposit > 0
                ? `手付${ecDeposit}万円で${isRenewal ? 'リニューアル' : ''}開発スタート！（約${devDuration}秒）`
                : isRenewal
                  ? `リニューアル開発スタート！（約${devDuration}秒）`
                  : `開発スタート！（約${devDuration}秒）`}
            </button>
            {canQueueMultiBiz && (
              <button
                type="button"
                onClick={() => handleLaunch(false)}
                disabled={!canAfford}
                className="pixel-btn w-full min-h-[38px] bg-stone-100 text-[#1e1b18] rounded-lg text-[13px] font-bold"
              >
                この事業に予約して他事業も企画する（時間停止のまま）
              </button>
            )}
          </div>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {openSlot === undefined && (
          <div className="p-3 bg-amber-50 border-2 border-amber-500 rounded-lg text-[13px] font-bold text-amber-950">
            この事業はすでに企画がセットされています。別の事業に切り替えて企画するか、オフィス画面から開発スタートしてください！
          </div>
        )}

        {/* Axis A Picker */}
        <section>
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-[14px] font-extrabold">① {cfg.axisALabel}を選ぶ</h3>
            <span className="text-[12px] font-bold text-amber-700">★印は今期の流行！</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {availA.map((item) => {
              const selected = item.id === axisAId;
              const trend = item.id === state.currentTrendAxisA;
              const nextT = item.id === state.nextTrendAxisA;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAxisAId(item.id)}
                  className={`min-h-[42px] px-2.5 py-1.5 border-2 rounded-md text-left text-[13px] font-bold flex items-center justify-between transition-colors ${
                    selected
                      ? 'bg-[#1e1b18] text-amber-300 border-[#1e1b18]'
                      : 'bg-white text-[#1e1b18] border-stone-300 hover:border-[#1e1b18]'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {trend && <span className="text-amber-500 ml-1 shrink-0 text-[12px]">★流行</span>}
                  {!trend && nextT && <span className="text-sky-600 ml-1 shrink-0 text-[11px]">次期</span>}
                </button>
              );
            })}
          </div>
        </section>

        {/* Axis B Picker */}
        <section>
          <h3 className="text-[14px] font-extrabold mb-1.5">② {cfg.axisBLabel}を選ぶ</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {availB.map((item) => {
              const selected = item.id === axisBId;
              const previewDisc = state.discoveredCombos[getComboKey(axisAId, item.id)];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAxisBId(item.id)}
                  className={`min-h-[42px] px-2.5 py-1.5 border-2 rounded-md text-left text-[13px] font-bold flex items-center justify-between transition-colors ${
                    selected
                      ? 'bg-[#1e1b18] text-amber-300 border-[#1e1b18]'
                      : 'bg-white text-[#1e1b18] border-stone-300 hover:border-[#1e1b18]'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {previewDisc && (
                    <span
                      className={`text-[11px] shrink-0 ml-1 ${
                        previewDisc.synergy === 'god'
                          ? 'text-amber-500'
                          : previewDisc.synergy === 'good'
                            ? 'text-emerald-600'
                            : previewDisc.synergy === 'mismatch'
                              ? 'text-red-500'
                              : 'text-stone-400'
                      }`}
                    >
                      {getSynergyLabel(previewDisc.synergy)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Combination Preview Summary */}
        <section className="p-3 bg-stone-100 border-2 border-[#1e1b18] rounded-lg flex flex-col gap-1.5 text-[13px]">
          <div className="flex items-center justify-between">
            <span className="font-bold text-stone-600">組み合わせ相性</span>
            <span className="font-extrabold">
              {discovered ? `発見済み：${getSynergyLabel(discovered.synergy)}` : '未発見（リリースで判明！）'}
            </span>
          </div>
          {isRenewal && (
            <div
              data-testid="renewal-preview-banner"
              className="p-2 bg-emerald-50 border border-emerald-500 rounded text-[12px] font-bold text-emerald-950 leading-snug"
            >
              リニューアル企画（自動判定）：現在の鮮度 <strong className="font-num">{comboFreshness}%</strong> → 完了時に<strong>100%へ回復！</strong>
              <span className="block text-[11px] font-normal text-emerald-900 mt-0.5">
                ※既存作と同じ組み合わせを選ぶと自動でリニューアル扱いになり、落ち込んだ継続売上を回復できます。
              </span>
            </div>
          )}
          {isTrend && (
            <div className="text-amber-800 font-bold">
              追い風ボーナス：今期の流行カテゴリに一致！（獲得＋35%）
            </div>
          )}
          {repeatMult < 1 && (
            <div className="text-red-700 font-bold">
              注意：鮮度が高い状態での連続投入により初動効果が減衰します（{Math.round(repeatMult * 100)}%）
            </div>
          )}
        </section>

        {/* EC-specific Stock Lot Selector */}
        {state.companyType === 'ec' && (
          <section>
            <h3 className="text-[14px] font-extrabold mb-1.5">③ 仕入れ・生産ロット判断（EC固有）</h3>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'low', label: '少なめ', cost: 15, desc: '在庫リスク小' },
                  { id: 'standard', label: '標準発注', cost: 35, desc: 'バランス型' },
                  { id: 'high', label: '強気発注', cost: 70, desc: '大ヒット狙い' },
                ] as { id: StockLotLevel; label: string; cost: number; desc: string }[]
              ).map((lot) => (
                <button
                  key={lot.id}
                  type="button"
                  onClick={() => setStockLot(lot.id)}
                  className={`p-2 border-2 rounded-md text-center ${
                    stockLot === lot.id
                      ? 'bg-emerald-700 text-white border-[#1e1b18]'
                      : 'bg-white text-[#1e1b18] border-stone-300'
                  }`}
                >
                  <div className="text-[13px] font-extrabold">{lot.label}</div>
                  <div className="font-num text-[12px] font-bold">手付{lot.cost}万</div>
                  <div className="text-[11px] opacity-85">{lot.desc}</div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Team Assignment */}
        <section>
          <h3 className="text-[14px] font-extrabold mb-1.5">担当メンバー割り当て（各役割1名まで）</h3>
          <div className="flex flex-col gap-2">
            {ROLES.map((role) => {
              const roleMembers = state.members.filter(
                (m) => (m.role === role || m.isFounder) && m.restingMonths === 0,
              );
              const selectedId = assignedIds[role] ?? '';
              return (
                <div key={role} className="flex items-center justify-between gap-2 bg-white border border-stone-300 rounded-md px-2.5 py-2">
                  <label htmlFor={`assign-${role}`} className="text-[13px] font-bold shrink-0">
                    {cfg.roleNames[role]}
                  </label>
                  <select
                    id={`assign-${role}`}
                    value={selectedId}
                    onChange={(e) =>
                      setAssignedIds((prev) => ({
                        ...prev,
                        [role]: e.target.value || undefined,
                      }))
                    }
                    className="min-h-[36px] max-w-[220px] px-2 bg-stone-50 border border-[#1e1b18] rounded text-[13px] font-bold"
                  >
                    <option value="">担当なし</option>
                    {roleMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}（力{m.skill}/忠{m.loyalty}
                        {(m.onboardingMonthsLeft ?? 0) > 0
                          ? m.hiringTier === 'veteran'
                            ? '・馴染中'
                            : '・育成中'
                          : ''}
                        {m.fatigue >= 70 ? '・疲' : ''}）
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </section>

        {/* Optional Death March / Crunch Switch (Loyalty trade-off) */}
        <section>
          <label
            className={`flex items-start gap-2.5 p-3 border-2 rounded-lg cursor-pointer transition-colors ${
              deathMarch ? 'bg-red-50 border-red-600' : 'bg-white border-stone-300'
            }`}
          >
            <input
              type="checkbox"
              checked={deathMarch}
              onChange={(e) => setDeathMarch(e.target.checked)}
              className="mt-1 w-4 h-4 accent-red-600 shrink-0"
            />
            <div className="text-[12px] leading-snug">
              <div className="text-[13px] font-extrabold text-[#1e1b18]">
                開発加速モード（デスマーチ体制）
              </div>
              <div className="text-stone-700 mt-0.5">
                初期品質+8＆開発スピードUP ／ <span className="text-red-700 font-bold">代償：担当の忠誠度-12・疲労+16・バグ率+14%</span>
              </div>
            </div>
          </label>
        </section>

        {/* Product Name */}
        <section>
          <label htmlFor="product-name-input" className="block text-[14px] font-extrabold mb-1">
            プロダクト名（空欄なら自動命名）
          </label>
          <input
            id="product-name-input"
            type="text"
            maxLength={22}
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder={autoName}
            className="w-full min-h-[42px] px-3 bg-white border-2 border-[#1e1b18] rounded-md text-[14px] font-bold"
          />
        </section>
      </div>
    </ModalFrame>
  );
}
