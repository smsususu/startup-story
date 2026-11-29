# スタートアップ一代記 — Claude Code 向け説明書

ドット絵のスマホ向けスタートアップ経営シミュレーション。
公開URL: https://smsususu.github.io/startup-story/ （main へ push すると GitHub Actions で自動公開）

## オーナーと進め方（必ず守る）
- オーナーは角倉進（GitHub: smsususu）。返答は短い日本語で、結論と次の一手を先に。判断が要るときは選択肢を出す。
- 作業開始時に見込み所要時間を伝える。変更は小さく、元に戻せる単位で。
- **更新は即公開してよい**（2026-11-29 本人了承）：`npm test` と `npm run build` が両方通ったら、確認なしでコミットして main にプッシュ（＝自動公開）する。報告では変更点と公開済みであることを伝える。
  - テストかビルドが通らないときはプッシュしない。
  - ただし、リポジトリ設定・公開設定・GitHub Actions の変更、セーブデータが消える／互換性が壊れる変更、大きな方針変更は、事前に内容を見せて確認を取る。
- **ファイルは削除しない。** 不要そうなものは候補として一覧にして本人に判断してもらう。
- 完成したら実際に動かして確認してから報告（`npm test`、`npm run dev` でスマホ幅 375px 表示も確認）。
- 作業の終わりに、Obsidian 用の作業ログ（日付・やったこと・次回やること）を出す。
- 作品を X で見せるかどうかは本人が決める。

## 技術構成
- React 19 + Vite + TypeScript + Tailwind v4。サーバー不要の静的サイト（API 依存なし）。
- インストール: `npm install --legacy-peer-deps`
- 開発: `npm run dev`（port 3000） / テスト: `npm test`（node:test + tsx） / 型チェック: `npm run lint`
- フォント: DotGothic16・M PLUS 1p・JetBrains Mono（Google Fonts、商用利用可）。素材は商用利用 OK のものだけ使う。

## ファイルの地図
- `src/App.tsx` … 画面遷移・ゲームループ（4Hz、開発フェーズ中のみ進行）・オートセーブ
- `src/game/engine.ts` … ゲームロジックの中心（純粋関数。状態を受け取り新しい状態を返す）
- `src/game/types.ts` … GameState などの型。業種は `saas | food | media | ec`
- `src/game/{directors,realism,synergyAndCrisis}.ts` … 取締役委任／経済・資本政策／シナジー・全社危機
- `src/game/data/` … 業種・候補者・イベント・競合・テキストのデータ
- `src/components/` … 画面とモーダル（`modals/EventAndResultModals.tsx` にクリア・倒産画面）
- `src/share.ts` … X シェア文面 / `src/analytics.ts` … GA4（`VITE_GA_ID` 未設定なら無効）
- `public/` … ogp.png（1200×630）・favicon
- テスト: `src/game/engine.test.ts`、`src/components/ui.verification.test.tsx`

## 約束ごと
- ゲームロジックは engine 側の純粋関数に書き、React の state updater の中で副作用（保存など）をしない。
- 新しいロジックには engine.test.ts にテストを足す。
- セーブは localStorage（`startup_ichidaiki_save_v1`、2周目引き継ぎは `startup_ichidaiki_ngplus_v1`）。GameState に項目を足すときは `migrateGameState` で古いセーブを補完する。
- スマホ操作が最優先。ボタンは高さ 44px 前後、文字は 11px 以上を目安に。

## 経緯
- 2026-11-28〜29: AI Studio で作成 → 年次解放・IPO、複数事業、取締役委任、銀行融資、シナジーを追加。
- 2026-11-29（7c78327）: X シェアボタン、OGP 画像・favicon、GA4 計測、倒産時も図鑑・実績を引き継ぎ、開発中イベント消失バグ修正、不要依存（Gemini/express/dotenv）削除。

## 次にやること（優先順）
1. スマホ実機で動作確認（シェアボタン、倒産画面、OGP カード表示）
2. GA4 の ID を GitHub の Variables `GA_MEASUREMENT_ID` に登録（本人作業）
3. 序盤の簡略化：最初の数年は機能を絞り、年ごとに解放する流れを徹底（遊んだ感想をもとに）
4. 9〜10px の文字（約 38 箇所）を 11px 以上にそろえ、スマホ幅で崩れないか確認
5. 収益化の検討（itch.io / Plicy への掲載など）
