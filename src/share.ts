/**
 * Builds X (Twitter) share posts for run results.
 */

import type { GameState } from './game/types';

export const SHARE_HASHTAG = 'スタートアップ一代記';

/** Public URL of the game (works both on GitHub Pages and locally). */
export function getGameUrl(): string {
  try {
    return new URL(import.meta.env?.BASE_URL || '/', window.location.origin).toString();
  } catch {
    return 'https://smsususu.github.io/startup-story/';
  }
}

/** 12345 (万円) -> "1.2億円", 850 -> "850万円" */
export function formatManYen(man: number): string {
  const v = Math.round(man);
  if (Math.abs(v) >= 10000) {
    const oku = v / 10000;
    return `${oku >= 100 ? Math.round(oku).toLocaleString() : oku.toFixed(1)}億円`;
  }
  return `${v.toLocaleString()}万円`;
}

export function buildClearShareText(state: GameState, valuationMan: number): string {
  const equity = (state.founderEquityPct ?? 100).toFixed(1);
  const how =
    state.exitType === 'ma'
      ? '大型M&Aでイグジット'
      : state.ipoControlOutcome === 'board_led_ipo'
        ? '取締役会主導でIPO上場'
        : 'オーナーIPOを達成';
  return [
    `🎉「${state.companyName}」が${state.month}ヶ月で${how}！`,
    `評価額 ${formatManYen(valuationMan)}／創業者持株 ${equity}%`,
    `#${SHARE_HASHTAG}`,
  ].join('\n');
}

export function buildGameOverShareText(state: GameState, isKurojiTosan: boolean): string {
  const products = state.businesses.reduce((s, b) => s + b.products.length, 0);
  return [
    `💸「${state.companyName}」は${state.month}ヶ月で${isKurojiTosan ? '黒字倒産' : '倒産'}…`,
    `リリース${products}作／累計売上 ${formatManYen(state.totalRevenueAccum)}`,
    `次こそIPOを目指す！ #${SHARE_HASHTAG}`,
  ].join('\n');
}

export function openXShare(text: string): void {
  const url = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(getGameUrl())}`;
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch {
    window.location.href = url;
  }
}
