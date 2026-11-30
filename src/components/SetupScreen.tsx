import { useState } from 'react';
import { ArrowLeft, Dices, Sparkles, Tv } from 'lucide-react';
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

export function SetupScreen({ carryOver, onBack, onConfirmStart }: SetupScreenProps) {
  const [companyName, setCompanyName] = useState('');
  const [founderName, setFounderName] = useState('ミナト');

  const mediaCfg = COMPANY_TYPES.media;
  const startingCash = mediaCfg.startingCash + (carryOver?.bonusCash ?? 0);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCompany = companyName.trim() || generateNeutralCompanyName(0);
    const finalFounder = founderName.trim() || '創業者';
    onConfirmStart('media', finalCompany, finalFounder);
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#f4efe6] text-[#1e1b18] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-[#fdfbf7] border-b-2 border-[#1e1b18] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="pixel-btn min-h-[38px] px-3 bg-white text-[#1e1b18] rounded-md flex items-center gap-1 text-[13px] font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          戻る
        </button>
        <h1 className="font-pixel text-[16px] font-bold">会社を設立する</h1>
        <div className="text-[12px] font-bold text-stone-500">新規起業</div>
      </div>

      {/* Scrollable Inner Content */}
      <form onSubmit={handleConfirm} className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll p-4 flex flex-col gap-4">
          <p className="text-[13px] text-stone-700 leading-relaxed">
            あなたの会社を設立しましょう！会社名と創業者名を決めたら、すぐに経営スタートです。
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

          {/* Media-first starting business explanation */}
          <div
            data-testid="media-start-info"
            className="pixel-panel p-3.5 rounded-lg bg-[#fdfbf7] flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Tv className="w-4 h-4 shrink-0" style={{ color: mediaCfg.accentDark }} />
                <span className="text-[15px] font-extrabold" style={{ color: mediaCfg.accentDark }}>
                  最初の事業：{BUSINESS_UNIT_NAMES.media}
                </span>
              </div>
              <span className="font-num text-[12px] font-extrabold text-[#1e1b18] shrink-0">
                初期現金 {startingCash}万円
              </span>
            </div>

            <p className="text-[12px] text-[#1e1b18] font-bold leading-relaxed">
              最初の事業はメディア事業です。読者・視聴者の基盤を作ることが、後の事業展開（送客シナジー）の土台になります。
            </p>

            <div className="text-[11px] text-sky-900 bg-sky-50 border border-sky-200 px-2 py-1 rounded leading-snug">
              企画：{mediaCfg.axisALabel} × {mediaCfg.axisBLabel} ／ 現金回収：{RECEIVABLE_DESC.media}
            </div>

            <div className="text-[11px] text-stone-600 leading-snug">
              ※5・7・9年目に第2〜第4事業が開放されると、SaaS・飲食・ECなど全業種から自由に新規事業を追加できます。
            </div>
          </div>
        </div>

        {/* Pinned Confirmation CTA */}
        <div className="p-3 bg-[#fdfbf7] border-t-2 border-[#1e1b18] shrink-0">
          <button
            type="submit"
            data-start="true"
            data-testid="setup-start-media-btn"
            className="pixel-btn w-full min-h-[52px] rounded-lg text-white text-[16px] font-extrabold"
            style={{ backgroundColor: mediaCfg.accentColor }}
          >
            「{BUSINESS_UNIT_NAMES.media}」で起業する！
          </button>
        </div>
      </form>
    </div>
  );
}
