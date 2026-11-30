import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { HOW_TO_PLAY_SECTIONS } from '../../game/data/texts';
import { exportSaveString, importSaveString } from '../../game/engine';
import { GameState } from '../../game/types';
import { ModalFrame } from './ModalFrame';

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalFrame
      title="遊び方・ヘルプ"
      subtitle="リアルな経営の仕組みと基本ガイド"
      headerBg="#0f766e"
      onClose={onClose}
    >
      <div className="flex flex-col gap-2.5" data-testid="help-modal">
        <div className="p-2.5 bg-amber-50 border-2 border-[#1e1b18] rounded-lg text-[12px] text-[#1e1b18] leading-relaxed">
          <strong>基本の流れ：</strong>判断フェーズ中に「メニュー」から企画・採用・資金調達・決裁を進め、準備できたら右下の「次の週へ」（1週間）または「4週」（月送り）でターンを進めます。
        </div>

        <div
          data-testid="help-media-start-card"
          className="p-2.5 bg-violet-50 border border-violet-400 rounded-lg text-[12px] text-violet-950 leading-relaxed"
        >
          <div className="font-extrabold mb-0.5">最初の事業（メディア事業）と送客シナジー</div>
          <p>
            最初の事業は<strong>メディア事業</strong>です。読者・視聴者の基盤を作ることが、5・7・9年目に全業種から新規事業を開放した際の<strong>送客シナジー</strong>の土台になります。
          </p>
        </div>

        <div className="p-2.5 bg-sky-50 border border-sky-400 rounded-lg text-[12px] text-sky-950 leading-relaxed">
          <div className="font-extrabold mb-0.5">簡易PLと現金（キャッシュ）の違い</div>
          <p>
            売掛金（翌月入金）や銀行融資の元本返済があるため、<strong>「黒字なのに現金が減る（黒字倒産）」</strong>ことがあります。利息はPL上の費用、元本返済は現金のみの減少です。
          </p>
        </div>

        <div className="p-2.5 bg-emerald-50 border border-emerald-400 rounded-lg text-[12px] text-emerald-950 leading-relaxed">
          <div className="font-extrabold mb-0.5">銀行融資 vs VC調達（持株比率）</div>
          <p>
            VC調達は大型資金を得られますが創業者持株比率が下がります。銀行融資は利息・返済がある代わりに持株比率が薄まらず、10年目IPO審査の支配権維持に有効です。
          </p>
        </div>

        <div
          data-testid="help-ma-card"
          className="p-2.5 bg-indigo-50 border border-indigo-400 rounded-lg text-[12px] text-indigo-950 leading-relaxed"
        >
          <div className="font-extrabold mb-0.5">買収市場（M&A）と統合摩擦（PMI）</div>
          <p>
            3年目以降、事業枠（最大4事業）に空きがあると「事業一覧」に未保有業種の買収候補が届きます。不況期は割安の買い時、好況期は割高になります。大支出のため必ず<strong>社長決裁キュー経由</strong>で実行され、買収直後の数ヶ月は統合摩擦で売上・評判が不安定になりますが、買収直後から事業部長を任命すると安定化が2倍速になります（買収なしでもIPO審査通過は可能です）。
          </p>
        </div>

        <div
          data-testid="help-headhunt-card"
          className="p-2.5 bg-amber-50 border border-amber-500 rounded-lg text-[12px] text-amber-950 leading-relaxed"
        >
          <div className="font-extrabold mb-0.5">ヘッドハンティング（伝説級人材）</div>
          <p>
            累計売上・ブランド格付・多角化などの条件を達成すると、「採用」画面の噂シルエットから<strong>伝説級人材（全4名）</strong>が解禁されます。高額の契約費・月給が必要ですが、通常採用の上限を超える即戦力100%で入社し、事業部長への任命も可能です。ただし<strong>全社評判が低い場合はオファーを断られる</strong>ため、評判を高めて再挑戦しましょう（必須ではなく、通常採用のみでもIPO審査通過は可能です）。
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          {HOW_TO_PLAY_SECTIONS.map((sec) => (
            <div key={sec.title} className="p-2.5 bg-white border border-stone-300 rounded-lg">
              <div className="text-[13px] font-extrabold text-[#1e1b18]">{sec.title}</div>
              <p className="text-[12px] text-stone-700 leading-relaxed mt-0.5">{sec.body}</p>
            </div>
          ))}
        </div>
      </div>
    </ModalFrame>
  );
}

interface SettingsModalProps {
  state: GameState;
  muted: boolean;
  onClose: () => void;
  onToggleMute: () => void;
  onImportState: (imported: GameState) => void;
  onReturnToTitle: () => void;
  onStartNewGamePlus: () => void;
}

export function SettingsModal({
  state,
  muted,
  onClose,
  onToggleMute,
  onImportState,
  onReturnToTitle,
  onStartNewGamePlus,
}: SettingsModalProps) {
  const [exportText, setExportText] = useState('');
  const [importText, setImportText] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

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
      title="設定・セーブ管理"
      subtitle={`${state.companyName} · 自動保存対応`}
      headerBg="#334155"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3" data-testid="settings-modal">
        {/* Audio Settings */}
        <div className="pixel-panel p-3 rounded-lg flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-extrabold">効果音</span>
            <button
              type="button"
              onClick={onToggleMute}
              className="pixel-btn min-h-[34px] px-3 bg-white text-[#1e1b18] rounded text-[12px] font-extrabold flex items-center gap-1.5"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              {muted ? 'ミュート中（ONにする）' : 'ON（ミュートにする）'}
            </button>
          </div>
        </div>

        {/* Save Auto-Save Notice & Export/Import */}
        <div className="p-2.5 bg-emerald-50 border border-emerald-400 rounded-lg text-[12px] text-emerald-950 font-bold">
          主要アクション時にブラウザ（localStorage）へ自動保存されます。リロードしても途中からそのまま再開できます。
        </div>

        {saveMessage && (
          <div className="p-2.5 bg-amber-100 border-2 border-[#1e1b18] rounded text-[12px] font-bold">
            {saveMessage}
          </div>
        )}

        <div className="pixel-panel p-3 rounded-lg flex flex-col gap-2">
          <h3 className="text-[13px] font-extrabold">セーブデータの書き出し（エクスポート）</h3>
          <button
            type="button"
            onClick={handleGenerateExport}
            className="pixel-btn min-h-[40px] bg-blue-600 text-white rounded-md text-[13px] font-extrabold"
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
          <h3 className="text-[13px] font-extrabold">セーブデータの読み込み（インポート）</h3>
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
            className="pixel-btn min-h-[40px] bg-emerald-600 text-white rounded-md text-[13px] font-extrabold"
          >
            文字列から復元する
          </button>
        </div>

        <div className="flex flex-col gap-2 pt-2 border-t border-stone-300">
          {state.hasCleared && (
            <button
              type="button"
              onClick={onStartNewGamePlus}
              className="pixel-btn min-h-[42px] bg-amber-400 text-[#1e1b18] rounded-md text-[13px] font-extrabold"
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
    </ModalFrame>
  );
}
