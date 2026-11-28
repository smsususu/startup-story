import { useState } from 'react';
import { ArrowLeft, Dices, Sparkles } from 'lucide-react';
import { COMPANY_TYPES, generateAutoCompanyName } from '../game/data/companyTypes';
import { CompanyTypeId, NewGamePlusCarryOver } from '../game/types';

interface SetupScreenProps {
  carryOver: NewGamePlusCarryOver | null;
  onBack: () => void;
  onConfirmStart: (companyType: CompanyTypeId, companyName: string, founderName: string) => void;
}

const TYPE_ORDER: CompanyTypeId[] = ['saas', 'food', 'media', 'ec'];

export function SetupScreen({ carryOver, onBack, onConfirmStart }: SetupScreenProps) {
  const [step, setStep] = useState<'type' | 'name'>('type');
  const [selectedType, setSelectedType] = useState<CompanyTypeId>('saas');
  const [companyName, setCompanyName] = useState('');
  const [founderName, setFounderName] = useState('ミナト');

  const cfg = COMPANY_TYPES[selectedType];

  const handleNextToName = (typeId: CompanyTypeId) => {
    setSelectedType(typeId);
    setCompanyName('');
    setStep('name');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCompany = companyName.trim() || generateAutoCompanyName(selectedType);
    const finalFounder = founderName.trim() || '創業者';
    onConfirmStart(selectedType, finalCompany, finalFounder);
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#f4efe6] text-[#1e1b18] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-[#fdfbf7] border-b-2 border-[#1e1b18] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => (step === 'name' ? setStep('type') : onBack())}
          className="pixel-btn min-h-[38px] px-3 bg-white text-[#1e1b18] rounded-md flex items-center gap-1 text-[13px] font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          戻る
        </button>
        <h1 className="font-pixel text-[17px] font-bold">
          {step === 'type' ? '会社タイプを選ぶ' : '社名・創業者名を決める'}
        </h1>
        <div className="text-[12px] font-num font-bold text-stone-500">
          {step === 'type' ? '1 / 2' : '2 / 2'}
        </div>
      </div>

      {/* Scrollable Inner Content */}
      <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-4">
        {step === 'type' ? (
          <div className="flex flex-col gap-3">
            <p className="text-[13px] text-stone-700 leading-relaxed">
              どのジャンルで起業しますか？10年間（120ヶ月）で毎年新要素を解禁しながら、10年目12月末のIPO審査を目指します。
            </p>

            {TYPE_ORDER.map((id) => {
              const item = COMPANY_TYPES[id];
              const cleared = carryOver?.clearedTypes?.includes(id);
              const stars = '★'.repeat(item.difficulty) + '☆'.repeat(3 - item.difficulty);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNextToName(id)}
                  className="pixel-panel w-full text-left p-3.5 rounded-lg hover:bg-amber-50/60 transition-colors flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[16px] font-extrabold"
                      style={{ color: item.accentDark }}
                    >
                      {item.name}
                    </span>
                    <span className="text-[12px] font-bold text-stone-600 shrink-0">
                      難しさ {stars}
                    </span>
                  </div>

                  <div className="text-[13px] font-bold text-[#1e1b18]">
                    {item.tagline}
                  </div>

                  <div className="text-[12px] text-stone-700 leading-snug">
                    {item.revenueModelDesc}
                  </div>

                  <div className="pt-1 border-t border-stone-200 flex items-center justify-between text-[12px] text-stone-600">
                    <span>
                      企画：{item.axisALabel} × {item.axisBLabel}
                    </span>
                    <span className="font-num font-bold text-[#1e1b18]">
                      初期資金 {item.startingCash + (carryOver?.bonusCash ?? 0)}万円
                    </span>
                  </div>

                  {cleared && (
                    <div className="text-[12px] font-bold text-emerald-700">
                      ★ クリア済みジャンル
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div
              className="pixel-panel p-3.5 rounded-lg"
              style={{ backgroundColor: cfg.bgTint }}
            >
              <div className="text-[12px] font-bold text-stone-600">選択中の会社タイプ</div>
              <div className="text-[18px] font-extrabold mt-0.5" style={{ color: cfg.accentDark }}>
                {cfg.name}
              </div>
              <div className="text-[12px] text-stone-700 mt-1">
                職種：{cfg.roleNames.maker} / {cfg.roleNames.presenter} / {cfg.roleNames.seller}
              </div>
            </div>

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
                    placeholder={`例：${cfg.defaultCompanyNames[0]}`}
                    className="flex-1 min-h-[44px] px-3 bg-white border-2 border-[#1e1b18] rounded-md text-[15px] font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setCompanyName(generateAutoCompanyName(selectedType))}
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
                      初期資金+{carryOver.bonusCash}万円 / 初期知名度+{carryOver.bonusFame} / 創業者ステータス強化＆図鑑・実績引き継ぎ
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              data-start="true"
              className="pixel-btn w-full min-h-[54px] rounded-lg text-white text-[17px] font-extrabold"
              style={{ backgroundColor: cfg.accentColor }}
            >
              この内容で起業する！
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
