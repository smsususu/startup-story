import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { HOW_TO_PLAY_SECTIONS } from '../../game/data/texts';
import { exportSaveString, importSaveString } from '../../game/engine';
import { GameSpeed, GameState } from '../../game/types';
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
          <strong>基本の流れ：</strong>右下の「メニュー」から企画・採用・資金調達・決裁を進め、準備ができたらオフィスの「開発スタート！」で1ヶ月を進めます。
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
  onChangeSpeed: (speed: GameSpeed) => void;
  onToggleFastMode: () => void;
  onToggleMute: () => void;
  onImportState: (imported: GameState) => void;
  onReturnToTitle: () => void;
  onStartNewGamePlus: () => void;
}

export function SettingsModal({
  state,
  muted,
  onClose,
  onChangeSpeed,
  onToggleFastMode,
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
        {/* Speed & Audio Settings */}
        <div className="pixel-panel p-3 rounded-lg flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-extrabold">進行速度</span>
            <div className="flex border-2 border-[#1e1b18] rounded overflow-hidden">
              {([1, 2, 4] as GameSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onChangeSpeed(spd)}
                  className={`min-w-[40px] min-h-[34px] text-[12px] font-num font-bold ${
                    state.speed === spd
                      ? 'bg-[#1e1b18] text-amber-300'
                      : 'bg-white text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200">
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

          {state.fastModeUnlocked && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200">
              <div>
                <div className="text-[13px] font-extrabold">高速モード（クリア特典）</div>
                <div className="text-[11px] text-stone-600">開発フェーズを約22秒に短縮</div>
              </div>
              <button
                type="button"
                onClick={onToggleFastMode}
                className={`pixel-btn min-h-[34px] px-3 rounded text-[12px] font-extrabold ${
                  state.fastModeEnabled ? 'bg-amber-400 text-[#1e1b18]' : 'bg-white text-stone-700'
                }`}
              >
                {state.fastModeEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          )}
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
