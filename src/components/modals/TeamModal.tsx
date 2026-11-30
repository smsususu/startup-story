import { useState } from 'react';
import { COMPANY_TYPES, OFFICE_LEVELS } from '../../game/data/companyTypes';
import { PERSONALITY_META } from '../../game/data/candidates';
import { getActiveBusiness, getBusinessFixedCost, getMaxMembers } from '../../game/engine';
import { getOnboardingLabel } from '../../game/realism';
import { GameState } from '../../game/types';
import { PixelAvatar } from '../PixelAvatar';
import { ModalFrame } from './ModalFrame';

interface TeamModalProps {
  state: GameState;
  onClose: () => void;
  onRaiseMember: (memberId: string) => void;
  onRestMember: (memberId: string) => void;
  onDismissMember: (memberId: string) => void;
}

export function TeamModal({
  state,
  onClose,
  onRaiseMember,
  onRestMember,
  onDismissMember,
}: TeamModalProps) {
  const activeBiz = getActiveBusiness(state);
  const cfg = COMPANY_TYPES[state.companyType];
  const maxMembers = getMaxMembers(state, activeBiz);
  const officeInfo = OFFICE_LEVELS.find((o) => o.level === state.officeLevel) ?? OFFICE_LEVELS[0];
  const bizCost = getBusinessFixedCost(activeBiz, state);
  const [confirmDismissId, setConfirmDismissId] = useState<string | null>(null);

  return (
    <ModalFrame
      title={`${activeBiz.name} · メンバー`}
      subtitle={`${officeInfo.name}（${state.members.length}/${maxMembers}名） · 人件費 ${bizCost.laborCost}万/月（給与${bizCost.baseSalaries}＋社保15% ${bizCost.socialInsurance}）`}
      headerBg="#2563eb"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <p className="text-[12px] text-stone-700 leading-relaxed">
          忠誠度が<strong>30以下</strong>になると競合へ引き抜かれる危険があります！また毎月の人件費には給与に加えて<strong>社会保険料等（+15%）</strong>がかかります。
        </p>

        {state.members.map((m) => {
          const roleName = m.isFounder ? '創業者（オールラウンダー）' : cfg.roleNames[m.role];
          const pMeta = PERSONALITY_META[m.personality];
          const isTired = m.fatigue >= 70;
          const isLoyaltyDanger = !m.isFounder && m.loyalty <= 30;
          const isLoyaltyWarn = !m.isFounder && m.loyalty > 30 && m.loyalty <= 50;
          const nextLevelExp = m.level * 60;

          return (
            <div
              key={m.id}
              className={`pixel-panel p-3 rounded-lg flex flex-col gap-2 ${
                isLoyaltyDanger ? 'ring-2 ring-red-600 bg-red-50/40' : ''
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className="bg-stone-100 border-2 border-[#1e1b18] rounded p-0.5 shrink-0">
                  <PixelAvatar appearance={m.appearance} isFounder={m.isFounder} tired={isTired} size={46} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {m.isLegendary && (
                        <span
                          data-testid={`team-legend-badge-${m.id}`}
                          className="text-[10px] font-extrabold px-1.5 py-0.5 bg-amber-400 text-[#1e1b18] border border-[#1e1b18] rounded shrink-0"
                        >
                          LEGEND
                        </span>
                      )}
                      <span className="text-[15px] font-extrabold truncate">{m.name}</span>
                      {isLoyaltyDanger && (
                        <span className="text-[11px] font-extrabold px-1.5 py-0.5 bg-red-600 text-white rounded shrink-0">
                          引き抜き危険
                        </span>
                      )}
                    </div>
                    <span className="font-num text-[13px] font-bold text-blue-700 shrink-0">
                      Lv.{m.level}
                    </span>
                  </div>
                  <div className="text-[12px] text-stone-600 font-bold">
                    {m.legendaryTitle ? `${m.legendaryTitle} · ` : ''}
                    {roleName} · {pMeta.label}
                  </div>
                  {(() => {
                    const obLabel = getOnboardingLabel(m);
                    if (!obLabel) return null;
                    return (
                      <div
                        data-testid="member-onboarding-badge"
                        className="inline-block mt-0.5 px-1.5 py-0.5 bg-indigo-50 border border-indigo-400 rounded text-[11px] font-extrabold text-indigo-950"
                      >
                        {obLabel}
                      </div>
                    );
                  })()}
                  <div className="text-[12px] text-stone-700 mt-0.5 flex items-center gap-3 font-num font-bold">
                    <span>専門力 {m.skill}</span>
                    <span>機動力 {m.speed}</span>
                    <span>{m.isFounder ? '月給 0万' : `月給 ${m.salary}万`}</span>
                  </div>
                </div>
              </div>

              {/* EXP, Fatigue & Loyalty bars */}
              <div className="grid grid-cols-3 gap-2 text-[12px]">
                <div>
                  <div className="flex justify-between font-bold text-stone-600 mb-0.5">
                    <span>経験</span>
                    <span className="font-num">
                      {m.level >= 10 ? 'MAX' : `${m.exp}/${nextLevelExp}`}
                    </span>
                  </div>
                  <div className="h-2 bg-stone-200 border border-[#1e1b18]">
                    <div
                      className="h-full bg-blue-500"
                      style={{ width: `${m.level >= 10 ? 100 : Math.min(100, (m.exp / nextLevelExp) * 100)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold mb-0.5">
                    <span className={isTired ? 'text-red-700' : 'text-stone-600'}>疲労</span>
                    <span className="font-num">{m.fatigue}%</span>
                  </div>
                  <div className="h-2 bg-stone-200 border border-[#1e1b18]">
                    <div
                      className={`h-full ${isTired ? 'bg-red-500' : m.fatigue >= 45 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                      style={{ width: `${m.fatigue}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold mb-0.5">
                    <span
                      className={
                        isLoyaltyDanger
                          ? 'text-red-700'
                          : isLoyaltyWarn
                            ? 'text-amber-700'
                            : 'text-stone-600'
                      }
                    >
                      忠誠度
                    </span>
                    <span className="font-num">{m.loyalty}</span>
                  </div>
                  <div className="h-2 bg-stone-200 border border-[#1e1b18]">
                    <div
                      className={`h-full ${
                        isLoyaltyDanger
                          ? 'bg-red-600'
                          : isLoyaltyWarn
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                      style={{ width: `${m.loyalty}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Trade-off Loyalty & Fatigue Actions */}
              {!m.isFounder && (
                <div className="flex flex-col gap-1.5 pt-1.5 border-t border-stone-200">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRaiseMember(m.id)}
                      disabled={state.cash < 15 || m.loyalty >= 100}
                      className="pixel-btn min-h-[40px] px-2 bg-amber-100 hover:bg-amber-200 text-[#1e1b18] rounded text-[12px] font-extrabold leading-tight"
                    >
                      <div>昇給 (+6万/月)</div>
                      <div className="text-[11px] font-normal text-amber-900">費用15万 · 忠誠+22</div>
                    </button>

                    {m.restingMonths > 0 ? (
                      <div className="min-h-[40px] px-2 bg-sky-50 border border-sky-400 rounded flex items-center justify-center text-[12px] font-bold text-sky-800">
                        特別休暇中（今月離脱）
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRestMember(m.id)}
                        className="pixel-btn min-h-[40px] px-2 bg-sky-100 hover:bg-sky-200 text-sky-950 rounded text-[12px] font-extrabold leading-tight"
                      >
                        <div>特別休暇 (今月離脱)</div>
                        <div className="text-[11px] font-normal text-sky-900">忠誠+18 · 疲労回復</div>
                      </button>
                    )}
                  </div>

                  {(!activeBiz.isPrimary && state.members.length <= 1) ? (
                    <div className="text-right text-[11px] text-stone-500">
                      ※新規事業は最低1名の在籍が必要です
                    </div>
                  ) : (
                    <div className="flex justify-end">
                      {confirmDismissId === m.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDismissMember(m.id);
                              setConfirmDismissId(null);
                            }}
                            className="pixel-btn min-h-[34px] px-2.5 bg-red-600 text-white rounded text-[12px] font-bold"
                          >
                            本当に退社
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDismissId(null)}
                            className="min-h-[34px] px-2 text-[12px] font-bold text-stone-600"
                          >
                            キャンセル
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDismissId(m.id)}
                          className="min-h-[30px] px-2 text-[12px] font-bold text-stone-500 hover:text-red-700"
                        >
                          退社相談
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </ModalFrame>
  );
}
