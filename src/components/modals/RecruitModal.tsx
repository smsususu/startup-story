import { useState } from 'react';
import { CANDIDATE_POOL, PERSONALITY_META } from '../../game/data/candidates';
import { COMPANY_TYPES, SOCIAL_INSURANCE_RATE } from '../../game/data/companyTypes';
import { getActiveBusiness, getAvailableCandidates, getGameYear, getMaxMembers } from '../../game/engine';
import { evaluateHeadhuntCandidates } from '../../game/headhunting';
import { getCandidateHiringTier, getOnboardingConfig } from '../../game/realism';
import { getCompanyBrandMetrics, getEffectiveHiringFee } from '../../game/synergyAndCrisis';
import { GameState, MemberRole } from '../../game/types';
import { PixelAvatar } from '../PixelAvatar';
import { ModalFrame } from './ModalFrame';

interface RecruitModalProps {
  state: GameState;
  onClose: () => void;
  onHire: (candidateId: string) => void;
  onHeadhunt?: (candidateId: string) => void;
  onDismissHeadhuntRejection?: () => void;
}

export function RecruitModal({
  state,
  onClose,
  onHire,
  onHeadhunt,
  onDismissHeadhuntRejection,
}: RecruitModalProps) {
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
  const lockedSpecialistCount = Math.max(
    0,
    CANDIDATE_POOL.filter((c) => !state.recruitedIds.includes(c.id)).length - unlockedPool.length,
  );

  const headhuntStatuses = evaluateHeadhuntCandidates(state, state.members.length, maxMembers);
  const unlockedLegendCount = headhuntStatuses.filter((s) => s.unlocked).length;
  const currentRep = Math.round(state.reputation * 10) / 10;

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

        {/* Legendary Headhunting Section */}
        <section
          data-testid="headhunt-section"
          className="p-2.5 bg-amber-50/70 border-2 border-[#1e1b18] rounded-lg flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-extrabold text-[#1e1b18]">
                ヘッドハンティング（伝説級人材）
              </div>
              <div className="text-[11px] text-amber-950/80 font-bold">
                条件達成で出現・即戦力100%・部長任命可（必須ではありません）
              </div>
            </div>
            <span className="font-num text-[11px] font-extrabold px-2 py-0.5 bg-[#1e1b18] text-amber-300 rounded shrink-0">
              発見 {unlockedLegendCount}/{headhuntStatuses.length}
            </span>
          </div>

          {state.lastHeadhuntRejection && (
            <div
              data-testid="headhunt-rejection-banner"
              className="p-2.5 bg-rose-50 border-2 border-rose-700 rounded-lg flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-extrabold text-rose-900">
                  オファー辞退：{state.lastHeadhuntRejection.name}（{state.lastHeadhuntRejection.title}）
                </span>
                {onDismissHeadhuntRejection && (
                  <button
                    type="button"
                    onClick={onDismissHeadhuntRejection}
                    className="text-[11px] font-extrabold text-rose-800 underline shrink-0"
                  >
                    閉じる
                  </button>
                )}
              </div>
              <p className="text-[12px] text-rose-950 font-bold leading-snug">
                「{state.lastHeadhuntRejection.message}」
              </p>
              <div className="text-[11px] font-num font-bold text-rose-800">
                現在の全社評判 ★{state.lastHeadhuntRejection.currentReputation.toFixed(1)} ／ 必要評判 ★
                {state.lastHeadhuntRejection.requiredReputation.toFixed(1)}以上（評判を上げて再挑戦できます・費用消費なし）
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {headhuntStatuses.map(({ candidate, unlocked, recruited, meetsReputation, canAfford }) => {
              if (!unlocked) {
                return (
                  <div
                    key={candidate.id}
                    data-testid={`headhunt-locked-${candidate.id}`}
                    className="p-2.5 bg-stone-900/95 border-2 border-[#1e1b18] rounded-lg text-stone-100 flex items-start gap-2.5"
                  >
                    <div
                      aria-hidden="true"
                      className="w-[46px] h-[46px] bg-stone-800 border border-stone-600 rounded flex items-center justify-center shrink-0 overflow-hidden"
                    >
                      <div className="brightness-0 opacity-75">
                        <PixelAvatar appearance={candidate.appearance} size={42} />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-extrabold text-amber-300">？？？</span>
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 bg-stone-800 border border-stone-600 text-stone-300 rounded shrink-0">
                          未解禁 · 業界の噂
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-200 leading-snug mt-0.5">
                        {candidate.rumorHint}
                      </p>
                      <div className="text-[10px] font-bold text-amber-300/90 mt-1">
                        条件目安：{candidate.unlockConditionLabel}
                      </div>
                    </div>
                  </div>
                );
              }

              const pMeta = PERSONALITY_META[candidate.personality];
              return (
                <div
                  key={candidate.id}
                  data-testid={`headhunt-card-${candidate.id}`}
                  className="pixel-panel p-2.5 rounded-lg bg-gradient-to-br from-amber-50 via-[#fffef9] to-amber-100/60 border-2 border-amber-700 flex flex-col gap-2"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="bg-amber-100 border-2 border-amber-700 rounded p-0.5 shrink-0">
                      <PixelAvatar appearance={candidate.appearance} size={46} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="px-1.5 py-0.5 bg-amber-500 text-[#1e1b18] border border-[#1e1b18] rounded text-[10px] font-extrabold shrink-0">
                            LEGEND
                          </span>
                          <span className="text-[15px] font-extrabold truncate text-[#1e1b18]">
                            {candidate.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-extrabold text-amber-900 shrink-0">
                          {cfg.roleNames[candidate.role]}
                        </span>
                      </div>
                      <div className="text-[11px] font-extrabold text-amber-950 mt-0.5">
                        {candidate.title} · 性格：{pMeta.label}
                      </div>
                      <div className="text-[11px] text-stone-700 leading-snug mt-0.5">
                        {candidate.bio}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-300">
                    <div className="flex flex-col gap-0.5">
                      <div className="text-[12px] font-num font-extrabold text-[#1e1b18] flex flex-wrap gap-x-2.5 gap-y-0.5">
                        <span>専門力 {candidate.skill}</span>
                        <span>機動力 {candidate.speed}</span>
                        <span>
                          月給 {candidate.salary}万
                          <span className="text-[10px] font-sans font-bold text-stone-600">
                            (社保込{Math.round(candidate.salary * (1 + SOCIAL_INSURANCE_RATE))}万)
                          </span>
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-num font-bold ${
                          meetsReputation ? 'text-emerald-800' : 'text-rose-700'
                        }`}
                      >
                        必要評判 ★{candidate.minReputation.toFixed(1)}以上（現在 ★{currentRep.toFixed(1)}）
                        {!meetsReputation && ' ※評判不足で辞退の可能性'}
                      </div>
                    </div>

                    {recruited ? (
                      <span
                        data-testid={`headhunt-recruited-${candidate.id}`}
                        className="px-2.5 py-1.5 bg-emerald-100 border border-emerald-600 rounded text-[11px] font-extrabold text-emerald-950 shrink-0"
                      >
                        入社済み
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`headhunt-offer-${candidate.id}`}
                        disabled={isFull || !canAfford || !onHeadhunt}
                        onClick={() => onHeadhunt?.(candidate.id)}
                        aria-label={`${candidate.name}にヘッドハンティングをオファーする（契約費${candidate.headhuntFee}万円）`}
                        className="pixel-btn min-h-[40px] px-2.5 bg-amber-400 hover:bg-amber-300 text-[#1e1b18] rounded-md text-[12px] font-extrabold shrink-0"
                      >
                        オファー({candidate.headhuntFee}万)
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="p-2 bg-stone-100 border border-stone-300 rounded-lg text-[11px] text-stone-700 leading-snug">
          ※通常採用時は<strong>紹介料・求人費</strong>がかかり、入社直後は育成期間（通常採用：2ヶ月・能力70%／即戦力：1ヶ月・能力85%）を経て100%戦力化します。
        </div>

        {brand.recruitDiscountPct > 0 && (
          <div
            data-testid="brand-recruit-discount"
            className="p-2 bg-emerald-50 border border-emerald-500 rounded-lg text-[12px] font-extrabold text-emerald-950"
          >
            全社ブランド効果（{brand.label}）：通常採用の紹介費 -{brand.recruitDiscountPct}% OFF 適用中！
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
          通常採用候補：{available.length}名（現在の解禁枠 {unlockedPool.length}名）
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
