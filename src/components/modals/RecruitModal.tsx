import { useState } from 'react';
import { CANDIDATE_POOL, PERSONALITY_META } from '../../game/data/candidates';
import { COMPANY_TYPES, SOCIAL_INSURANCE_RATE } from '../../game/data/companyTypes';
import { getActiveBusiness, getAvailableCandidates, getGameYear, getMaxMembers } from '../../game/engine';
import { getCandidateHiringTier, getOnboardingConfig } from '../../game/realism';
import { getCompanyBrandMetrics, getEffectiveHiringFee } from '../../game/synergyAndCrisis';
import { GameState, MemberRole } from '../../game/types';
import { PixelAvatar } from '../PixelAvatar';
import { ModalFrame } from './ModalFrame';

interface RecruitModalProps {
  state: GameState;
  onClose: () => void;
  onHire: (candidateId: string) => void;
}

export function RecruitModal({ state, onClose, onHire }: RecruitModalProps) {
  const activeBiz = getActiveBusiness(state);
  const cfg = COMPANY_TYPES[state.companyType];
  const maxMembers = getMaxMembers(state, activeBiz);
  const isFull = state.members.length >= maxMembers;
  const [roleFilter, setRoleFilter] = useState<'all' | MemberRole>('all');
  const currentYear = getGameYear(state.month);
  const brand = getCompanyBrandMetrics(state);

  const unlockedPool = getAvailableCandidates(state);
  const available = unlockedPool.filter(
    (c) => roleFilter === 'all' || c.role === roleFilter,
  );
  const lockedSpecialistCount = Math.max(0, CANDIDATE_POOL.length - state.recruitedIds.length - unlockedPool.length);

  return (
    <ModalFrame
      title={`${activeBiz.name} · 採用`}
      subtitle={`配属先 ${state.members.length}/${maxMembers}名 · 全社現金 ${Math.round(state.cash).toLocaleString()}万円`}
      headerBg="#0f766e"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        {isFull && (
          <div className="p-2.5 bg-amber-50 border-2 border-amber-500 rounded-lg text-[13px] font-bold text-amber-950">
            オフィスが満員です！知名度を上げてオフィスを拡張する（知名度60／260）と枠が増えます。
          </div>
        )}

        <div className="p-2 bg-stone-100 border border-stone-300 rounded-lg text-[11px] text-stone-700 leading-snug">
          ※採用時は<strong>紹介料・求人費</strong>がかかり、入社直後は育成期間（通常採用：2ヶ月・能力70%／即戦力：1ヶ月・能力85%）を経て100%戦力化します。
        </div>

        {brand.recruitDiscountPct > 0 && (
          <div
            data-testid="brand-recruit-discount"
            className="p-2 bg-emerald-50 border border-emerald-500 rounded-lg text-[12px] font-extrabold text-emerald-950"
          >
            全社ブランド効果（{brand.label}）：採用紹介費 -{brand.recruitDiscountPct}% OFF 適用中！
          </div>
        )}

        {currentYear < 2 && lockedSpecialistCount > 0 && (
          <div className="p-2.5 bg-sky-50 border border-sky-400 rounded-lg text-[12px] font-bold text-sky-950">
            2年目突入で専門職の上位候補（+{lockedSpecialistCount}名）が採用市場に解禁されます！1年目は人件費を抑えて堅実に立ち上げましょう。
          </div>
        )}

        {/* Role filter tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-stone-200 border-2 border-[#1e1b18] rounded-lg">
          {(
            [
              { id: 'all', label: 'すべて' },
              { id: 'maker', label: cfg.roleNames.maker },
              { id: 'presenter', label: cfg.roleNames.presenter },
              { id: 'seller', label: cfg.roleNames.seller },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`min-h-[36px] px-1 rounded text-[12px] font-extrabold truncate transition-colors ${
                roleFilter === tab.id
                  ? 'bg-[#1e1b18] text-amber-300'
                  : 'text-[#1e1b18] hover:bg-white/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="text-[12px] font-bold text-stone-600">
          採用候補：{available.length}名（現在の解禁枠 {unlockedPool.length}名）
        </div>

        <div className="flex flex-col gap-2.5">
          {available.map((c) => {
            const pMeta = PERSONALITY_META[c.personality];
            const feeInfo = getEffectiveHiringFee(c.hiringFee, state);
            const canAfford = state.cash >= feeInfo.finalFee;
            const tier = getCandidateHiringTier(c);
            const obCfg = getOnboardingConfig(tier);
            return (
              <div key={c.id} className="pixel-panel p-3 rounded-lg flex flex-col gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="bg-stone-100 border-2 border-[#1e1b18] rounded p-0.5">
                    <PixelAvatar appearance={c.appearance} size={46} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-extrabold truncate">{c.name}</span>
                      <span className="text-[12px] font-bold text-teal-800 shrink-0">
                        {cfg.roleNames[c.role]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span
                        data-testid={`candidate-tier-${tier}`}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${
                          tier === 'veteran'
                            ? 'bg-indigo-100 text-indigo-950 border-indigo-400'
                            : 'bg-stone-100 text-stone-800 border-stone-400'
                        }`}
                      >
                        {obCfg.badge} · {obCfg.months}ヶ月(発揮{Math.round(obCfg.mult * 100)}%)
                      </span>
                      <span className="text-[11px] text-stone-600 font-bold">
                        性格：{pMeta.label}
                      </span>
                    </div>
                    <div className="text-[12px] text-stone-700 mt-0.5">{c.bio}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200">
                  <div className="text-[12px] font-num font-bold text-[#1e1b18] flex flex-wrap gap-x-2.5 gap-y-0.5">
                    <span>専門力 {c.skill}</span>
                    <span>機動力 {c.speed}</span>
                    <span>
                      月給 {c.salary}万
                      <span className="text-[10px] font-sans text-stone-500">
                        (社保込{Math.round(c.salary * (1 + SOCIAL_INSURANCE_RATE))}万)
                      </span>
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid={`hire-btn-${c.id}`}
                    disabled={isFull || !canAfford}
                    onClick={() => onHire(c.id)}
                    aria-label={`${c.name}を採用する（紹介・求人費${feeInfo.finalFee}万円）`}
                    className="pixel-btn min-h-[40px] px-3 bg-teal-600 hover:bg-teal-500 text-white rounded-md text-[12px] font-extrabold shrink-0"
                  >
                    採用(紹介費{feeInfo.finalFee}万{feeInfo.discountPct > 0 ? ` / -${feeInfo.discountPct}%` : ''})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalFrame>
  );
}
