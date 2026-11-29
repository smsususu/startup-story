import { useState } from 'react';
import { ArrowLeft, ArrowRight, Dices, Sparkles } from 'lucide-react';
import {
  BUSINESS_UNIT_NAMES,
  COMPANY_TYPES,
  RECEIVABLE_DESC,
  generateNeutralCompanyName,
} from '../game/data/companyTypes';
import { CompanyTypeId, NewGamePlusCarryOver } from '../game/types';

interface SetupScreenProps {
  carryOver: NewGamePlusCarryOver | null;
  onBack: () => void;
  onConfirmStart: (firstBusinessType: CompanyTypeId, companyName: string, founderName: string) => void;
}

const TYPE_ORDER: CompanyTypeId[] = ['saas', 'food', 'media', 'ec'];

export function SetupScreen({ carryOver, onBack, onConfirmStart }: SetupScreenProps) {
  const [step, setStep] = useState<'name' | 'business'>('name');
  const [companyName, setCompanyName] = useState('');
  const [founderName, setFounderName] = useState('ミナト');
  const [selectedBusiness, setSelectedBusiness] = useState<CompanyTypeId>('saas');

  const cfg = COMPANY_TYPES[selectedBusiness];

  const handleNextToBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    setStep('business');
  };

  const handleConfirm = () => {
    const finalCompany = companyName.trim() || generateNeutralCompanyName(0);
    const finalFounder = founderName.trim() || '創業者';
    onConfirmStart(selectedBusiness, finalCompany, finalFounder);
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#f4efe6] text-[#1e1b18] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-[#fdfbf7] border-b-2 border-[#1e1b18] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => (step === 'business' ? setStep('name') : onBack())}
          className="pixel-btn min-h-[38px] px-3 bg-white text-[#1e1b18] rounded-md flex items-center gap-1 text-[13px] font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          戻る
        </button>
        <h1 className="font-pixel text-[16px] font-bold">
          {step === 'name' ? '会社名・創業者名を決める' : '最初に手がける事業を選ぶ'}
        </h1>
        <div className="text-[12px] font-num font-bold text-stone-500">
          {step === 'name' ? '1 / 2' : '2 / 2'}
        </div>
      </div>

      {/* Scrollable Inner Content */}
      <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-4">
        {step === 'name' ? (
          <form onSubmit={handleNextToBusiness} className="flex flex-col gap-4">
            <p className="text-[13px] text-stone-700 leading-relaxed">
              あなたの会社を設立しましょう！1つの事業から始め、会社が成長すると5・7・9年目に新しい事業を追加して最大4事業まで広げられます。
            </p>

            <div className="pixel-panel p-4 rounded-lg flex flex-col gap-4">
              <div>
                <label htmlFor="company-name-input" className="block text-[13px] font-bold mb-1.5">
                  会社名（空欄なら自動生成）
                </label>
                <div className="flex gap-2">
                  <input
                    id="company-name-input"
                    type="text"
                    maxLength={18}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={`例：${generateNeutralCompanyName(0)}`}
                    className="flex-1 min-h-[44px] px-3 bg-white border-2 border-[#1e1b18] rounded-md text-[15px] font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setCompanyName(generateNeutralCompanyName())}
                    aria-label="会社名をランダム生成"
                    className="pixel-btn min-h-[44px] px-3 bg-amber-100 hover:bg-amber-200 rounded-md flex items-center gap-1 text-[12px] font-bold shrink-0"
                  >
                    <Dices className="w-4 h-4" />
                    おまかせ
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="founder-name-input" className="block text-[13px] font-bold mb-1.5">
                  創業者（あなた）の名前
                </label>
                <input
                  id="founder-name-input"
                  type="text"
                  maxLength={12}
                  value={founderName}
                  onChange={(e) => setFounderName(e.target.value)}
                  placeholder="例：ミナト"
                  className="w-full min-h-[44px] px-3 bg-white border-2 border-[#1e1b18] rounded-md text-[15px] font-bold"
                />
              </div>

              {carryOver && carryOver.playthroughCount >= 1 && (
                <div className="p-2.5 bg-amber-50 border border-amber-400 rounded text-[12px] text-amber-950 flex items-start gap-2">
                  <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <div className="font-bold">2周目以降・引き継ぎボーナス適用！</div>
                    <div>
                      {carryOver.bonusCash > 0 || carryOver.bonusFame > 0
                        ? `初期資金+${carryOver.bonusCash}万円 / 初期知名度+${carryOver.bonusFame} / `
                        : ''}
                      創業者ステータス強化＆図鑑・実績引き継ぎ
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              data-testid="setup-next-btn"
              className="pixel-btn w-full min-h-[52px] rounded-lg bg-[#1e1b18] hover:bg-stone-800 text-amber-300 text-[16px] font-extrabold flex items-center justify-center gap-1.5"
            >
              次へ：最初に手がける事業を選ぶ
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-3 pb-2">
            <div className="text-[13px] text-stone-700 leading-relaxed">
              <strong className="text-[#1e1b18]">{companyName.trim() || generateNeutralCompanyName(0)}</strong> の
              <strong>「最初に手がける事業（第1事業）」</strong>を1つ選んでください。他の事業は5・7・9年目に追加開放できます。
            </div>

            {TYPE_ORDER.map((id) => {
              const item = COMPANY_TYPES[id];
              const isSelected = selectedBusiness === id;
              const cleared = carryOver?.clearedTypes?.includes(id);
              const stars = '★'.repeat(item.difficulty) + '☆'.repeat(3 - item.difficulty);
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`select-first-biz-${id}`}
                  onClick={() => setSelectedBusiness(id)}
                  className={`pixel-panel w-full text-left p-3.5 rounded-lg transition-colors flex flex-col gap-1.5 ${
                    isSelected ? 'bg-amber-50 ring-2 ring-[#1e1b18]' : 'bg-[#fdfbf7] hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="text-[16px] font-extrabold"
                        style={{ color: item.accentDark }}
                      >
                        {BUSINESS_UNIT_NAMES[id]}
                      </span>
                      {isSelected && (
                        <span className="px-1.5 py-0.5 text-[11px] font-extrabold bg-[#1e1b18] text-amber-300">
                          選択中
                        </span>
                      )}
                    </div>
                    <span className="text-[12px] font-bold text-stone-600 shrink-0">
                      難しさ {stars}
                    </span>
                  </div>

                  <div className="text-[13px] font-bold text-[#1e1b18]">{item.tagline}</div>

                  <div className="text-[12px] text-stone-700 leading-snug">
                    {item.revenueModelDesc}
                  </div>

                  <div className="text-[11px] text-sky-900 bg-sky-50 border border-sky-200 px-2 py-1 rounded">
                    現金回収：{RECEIVABLE_DESC[id]}
                  </div>

                  <div className="pt-1 border-t border-stone-200 flex items-center justify-between text-[12px] text-stone-600">
                    <span>
                      企画：{item.axisALabel} × {item.axisBLabel}
                    </span>
                    <span className="font-num font-bold text-[#1e1b18]">
                      初期現金 {item.startingCash + (carryOver?.bonusCash ?? 0)}万円
                    </span>
                  </div>

                  {cleared && (
                    <div className="text-[12px] font-bold text-emerald-700">
                      ★ クリア実績あり
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Confirmation CTA in Step 2 */}
      {step === 'business' && (
        <div className="p-3 bg-[#fdfbf7] border-t-2 border-[#1e1b18] shrink-0">
          <button
            type="button"
            data-start="true"
            onClick={handleConfirm}
            className="pixel-btn w-full min-h-[52px] rounded-lg text-white text-[16px] font-extrabold"
            style={{ backgroundColor: cfg.accentColor }}
          >
            「{BUSINESS_UNIT_NAMES[selectedBusiness]}」で起業する！
          </button>
        </div>
      )}
    </div>
  );
}
