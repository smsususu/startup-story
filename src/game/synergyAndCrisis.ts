import { getBusinessFreshness } from './realism';
import { ApprovalQueueItem, CompanyTypeId, GameState } from './types';

export type RngFn = () => number;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ============================================================
// 1. 事業間シナジー①：送客シナジー（メディア事業 → 他事業）
// ============================================================

export interface MediaReferralSummary {
  active: boolean;
  mediaBusinessId: string | null;
  mediaBusinessName: string | null;
  mediaCustomers: number;
  totalMonthlyReferrals: number;
  perBusinessReferrals: Record<string, number>;
  summaryText: string;
}

const TARGET_REFERRAL_WEIGHT: Record<CompanyTypeId, number> = {
  saas: 1.0,
  food: 0.72,
  ec: 0.88,
  media: 0,
};

/**
 * Computes monthly cross-referral customer bonus when the company operates a Media business
 * alongside at least one other business unit.
 */
export function getMediaReferralPreview(
  state: Pick<GameState, 'businesses'>,
): MediaReferralSummary {
  const mediaBiz = state.businesses.find((b) => b.type === 'media');
  const otherBusinesses = state.businesses.filter((b) => b.type !== 'media');

  if (!mediaBiz || otherBusinesses.length === 0) {
    return {
      active: false,
      mediaBusinessId: mediaBiz?.id ?? null,
      mediaBusinessName: mediaBiz?.name ?? null,
      mediaCustomers: mediaBiz?.customers ?? 0,
      totalMonthlyReferrals: 0,
      perBusinessReferrals: {},
      summaryText: mediaBiz
        ? '他事業を開放すると、メディア顧客基盤からの送客シナジーが発動します。'
        : 'メディア事業を開放すると、他事業へ毎月の新規顧客を送客できます。',
    };
  }

  const mediaFresh = getBusinessFreshness(mediaBiz);
  // Gentle, steady referral volume scaled by media reach, reputation, and freshness
  const repFactor = clamp(0.6 + (mediaBiz.reputation / 5) * 0.55, 0.7, 1.15);
  const freshFactor = clamp(0.7 + (mediaFresh / 100) * 0.3, 0.8, 1.0);
  const rawBase = Math.max(
    mediaBiz.customers >= 30 ? 4 : 0,
    Math.round(mediaBiz.customers * 0.042 * repFactor * freshFactor),
  );
  const perBizBase = Math.min(360, rawBase);

  const perBusinessReferrals: Record<string, number> = {};
  let totalMonthlyReferrals = 0;

  for (const target of otherBusinesses) {
    const bonus = Math.max(
      perBizBase > 0 ? 3 : 0,
      Math.round(perBizBase * (TARGET_REFERRAL_WEIGHT[target.type] ?? 0.85)),
    );
    perBusinessReferrals[target.id] = bonus;
    totalMonthlyReferrals += bonus;
  }

  return {
    active: totalMonthlyReferrals > 0,
    mediaBusinessId: mediaBiz.id,
    mediaBusinessName: mediaBiz.name,
    mediaCustomers: mediaBiz.customers,
    totalMonthlyReferrals,
    perBusinessReferrals,
    summaryText:
      totalMonthlyReferrals > 0
        ? `メディア顧客基盤(${mediaBiz.customers.toLocaleString()})から他${otherBusinesses.length}事業へ毎月約+${totalMonthlyReferrals.toLocaleString()}人送客`
        : 'メディア事業の視聴者を増やすと他事業への送客シナジーが伸びます',
  };
}

/**
 * Calculates gentle, capped reputation spillover to other businesses when a scandal/controversy happens.
 * Guarantees a single business failure never kills the entire company.
 */
export function calculateScandalSpillover(
  sourceType: CompanyTypeId,
  severity: 'minor' | 'major',
): { repDeltaOther: number; label: string } {
  if (sourceType === 'media') {
    const repDeltaOther = severity === 'major' ? -0.2 : -0.15;
    return {
      repDeltaOther,
      label: `メディア事業の炎上が全社ブランドへ波及（他事業の評判 ${repDeltaOther.toFixed(2)}）`,
    };
  }
  const repDeltaOther = severity === 'major' ? -0.15 : -0.1;
  return {
    repDeltaOther,
    label: `不祥事・不具合の影響が全社評判へ緩やかに波及（他事業の評判 ${repDeltaOther.toFixed(2)}）`,
  };
}

// ============================================================
// 2. 事業間シナジー②：全社ブランド（評判・知名度 → 集客＆採用割引）
// ============================================================

export interface CompanyBrandMetrics {
  grade: 'S' | 'A' | 'B' | 'C';
  label: string;
  customerMult: number; // 0.92..1.20 (gentle across all businesses)
  recruitDiscountPct: number; // 0..20% discount on hiringFee
  summary: string;
}

export function getCompanyBrandMetrics(
  state: Pick<GameState, 'reputation' | 'fame'>,
): CompanyBrandMetrics {
  const rep = clamp(state.reputation ?? 3.0, 1.0, 5.0);
  const fame = Math.max(0, state.fame ?? 0);

  // Gentle multiplier so single low/high spike never breaks early or late game balance
  const repContrib = (rep - 3.0) * 0.055; // -0.11 .. +0.11
  const fameContrib = Math.min(0.09, (fame / 450) * 0.09); // 0 .. +0.09
  const customerMult = Math.round(clamp(1.0 + repContrib + fameContrib, 0.92, 1.2) * 100) / 100;

  // Higher company brand lowers recruiting fee (employer branding effect)
  const rawDisc = Math.max(0, (rep - 3.1) * 6.5) + Math.min(10, (fame / 400) * 10);
  const recruitDiscountPct = clamp(Math.round(rawDisc), 0, 20);

  const grade: 'S' | 'A' | 'B' | 'C' =
    customerMult >= 1.14
      ? 'S'
      : customerMult >= 1.07
        ? 'A'
        : customerMult >= 0.99
          ? 'B'
          : 'C';

  const label =
    grade === 'S'
      ? '全国区トップブランド'
      : grade === 'A'
        ? '信頼ブランド'
        : grade === 'B'
          ? '標準ブランド'
          : '信頼回復中';

  const pctDelta = Math.round((customerMult - 1) * 100);
  const sign = pctDelta >= 0 ? '+' : '';
  const summary = `全事業集客 ${sign}${pctDelta}% · 採用紹介費 -${recruitDiscountPct}%`;

  return {
    grade,
    label,
    customerMult,
    recruitDiscountPct,
    summary,
  };
}

export function getEffectiveHiringFee(
  baseFee: number,
  state: Pick<GameState, 'reputation' | 'fame'>,
): { finalFee: number; discountPct: number; savedAmount: number } {
  const { recruitDiscountPct } = getCompanyBrandMetrics(state);
  if (recruitDiscountPct <= 0) {
    return { finalFee: baseFee, discountPct: 0, savedAmount: 0 };
  }
  const finalFee = Math.max(10, Math.round((baseFee * (100 - recruitDiscountPct)) / 100));
  return {
    finalFee,
    discountPct: recruitDiscountPct,
    savedAmount: Math.max(0, baseFee - finalFee),
  };
}

// ============================================================
// 3. 全社危機イベント（低頻度・規模連動・必ず決裁キュー起案）
// ============================================================

export type CompanyCrisisId =
  | 'sns_firestorm'
  | 'data_leak_scare'
  | 'key_talent_exodus'
  | 'major_client_churn'
  | 'macro_shock_crisis';

export const COMPANY_CRISIS_COOLDOWN_MONTHS = 9;

export function isEligibleForCompanyCrisis(state: GameState): boolean {
  // Never fire in early single-business / small scale
  const totalLastMonthRev = state.businesses.reduce((s, b) => s + (b.lastMonthRevenue ?? 0), 0);
  const scaleReached =
    state.businesses.length >= 2 ||
    (state.month >= 25 && (state.customers >= 400 || totalLastMonthRev >= 500));

  if (!scaleReached) return false;
  if (state.approvalQueue.some((item) => item.kind === 'company_crisis')) return false;

  const lastCrisis = state.lastCompanyCrisisMonth ?? -99;
  if (state.month - lastCrisis < COMPANY_CRISIS_COOLDOWN_MONTHS) return false;

  return true;
}

export function buildCompanyCrisisItem(
  crisisId: CompanyCrisisId,
  state: GameState,
): ApprovalQueueItem {
  const bizCount = state.businesses.length;
  const scaleCash = Math.max(180, Math.min(900, Math.round((state.cash * 0.16) / 10) * 10));
  const smallCash = Math.max(80, Math.round((scaleCash * 0.45) / 10) * 10);
  const id = `crisis_${crisisId}_m${state.month}`;

  switch (crisisId) {
    case 'sns_firestorm':
      return {
        id,
        kind: 'company_crisis',
        title: '【全社危機】全社的なSNS炎上が発生！',
        description: `広報発言と現場対応の行き違いがSNSで拡散され、全${bizCount}事業のブランドに飛び火しています。部長の裁量を超えた全社対応が必要です。`,
        urgency: 'high',
        createdMonth: state.month,
        reasonBadge: '全社危機',
        options: [
          {
            id: 'apologize_and_compensate',
            label: `社長会見＆全社お詫びキャンペーン（-${scaleCash}万円）`,
            hint: `全社現金-${scaleCash}万 / 全事業評判 -0.05で鎮火・知名度+10`,
            cashDelta: -scaleCash,
            reputationDelta: -0.05,
            fameDelta: 10,
            outcomeText: '迅速なトップ対応と誠実な補償が評価され、炎上を最小限で鎮火させました！',
          },
          {
            id: 'statement_only',
            label: `公式声明と再発防止策を公表（-${smallCash}万円）`,
            hint: `全社現金-${smallCash}万 / 全事業評判 -0.2・全社忠誠-4`,
            cashDelta: -smallCash,
            reputationDelta: -0.2,
            loyaltyDelta: -4,
            outcomeText: 'コストは抑えましたが、一部の批判が残り全社評判がやや低下しました。',
          },
          {
            id: 'wait_out',
            label: '静観して自然鎮火を待つ（費用0）',
            hint: '現金温存 / 全事業評判 -0.45・顧客-5%流出',
            reputationDelta: -0.45,
            customerLossPct: 0.05,
            outcomeText: '沈黙が火に油を注ぎ、全事業で評判低下と顧客離反が起きました…',
          },
        ],
      };

    case 'data_leak_scare':
      return {
        id,
        kind: 'company_crisis',
        title: '【全社危機】共通基盤の情報漏えい疑惑！',
        description:
          '外部の専門家から全社共通アカウント基盤の脆弱性が報告されました。全事業の顧客信頼に直結するため社長決裁が求められています。',
        urgency: 'high',
        createdMonth: state.month,
        reasonBadge: '全社危機',
        options: [
          {
            id: 'external_audit',
            label: `外部セキュリティ監査＆即時改修（-${scaleCash}万円）`,
            hint: `全社現金-${scaleCash}万 / 全事業評判 +0.1・信頼防衛`,
            cashDelta: -scaleCash,
            reputationDelta: 0.1,
            fameDelta: 8,
            outcomeText: '徹底した第三者監査と透明な報告により、かえって企業の信頼感が高まりました！',
          },
          {
            id: 'internal_patch',
            label: `社内緊急パッチで対応（-${smallCash}万円）`,
            hint: `全社現金-${smallCash}万 / 全事業評判 -0.15・全社忠誠-6`,
            cashDelta: -smallCash,
            reputationDelta: -0.15,
            loyaltyDelta: -6,
            outcomeText: '社内メンバーの緊急対応で実害は防ぎましたが、現場負荷と若干の不信感が残りました。',
          },
          {
            id: 'minimal_fix',
            label: '最小限の修正でやり過ごす（費用0）',
            hint: '現金温存 / 全事業評判 -0.4・顧客-6%流出',
            reputationDelta: -0.4,
            customerLossPct: 0.06,
            outcomeText: '対応の遅れが報道され、複数事業で解約・離反が相次ぎました…',
          },
        ],
      };

    case 'key_talent_exodus':
      return {
        id,
        kind: 'company_crisis',
        title: '【全社危機】キーパーソンの連鎖退職騒動！',
        description: `事業拡大に伴う業務負荷と評価制度への不満から、全${bizCount}事業の中核メンバー有志が待遇改善と方針説明を求めています。`,
        urgency: 'high',
        createdMonth: state.month,
        reasonBadge: '全社危機',
        options: [
          {
            id: 'bonus_and_townhall',
            label: `全社特別賞与＆評価制度刷新（-${scaleCash}万円）`,
            hint: `全社現金-${scaleCash}万 / 全メンバー忠誠度+18`,
            cashDelta: -scaleCash,
            loyaltyDelta: 18,
            outcomeText: '社長直々のタウンホールと特別賞与で結束が回復！全社の士気が大きく上がりました。',
          },
          {
            id: 'partial_adjust',
            label: `一部手当と業務整理で説得（-${smallCash}万円）`,
            hint: `全社現金-${smallCash}万 / 全メンバー忠誠度+5・評判-0.05`,
            cashDelta: -smallCash,
            loyaltyDelta: 5,
            reputationDelta: -0.05,
            outcomeText: '大規模な離脱は食い止めましたが、今後もこまめなケアが必要です。',
          },
          {
            id: 'hold_salaries',
            label: '現行待遇を維持し引き止めのみ（費用0）',
            hint: '現金温存 / 全メンバー忠誠度-14・評判-0.15',
            loyaltyDelta: -14,
            reputationDelta: -0.15,
            outcomeText: '現場の不満がくすぶり続け、全社の忠誠度が大きく下がってしまいました…',
          },
        ],
      };

    case 'major_client_churn':
      return {
        id,
        kind: 'company_crisis',
        title: '【全社危機】主要大口顧客の喪失危機！',
        description:
          '複数事業を横断して取引している大口パートナー群が、競合の安値攻勢を受けて契約見直しを通告してきました。',
        urgency: 'high',
        createdMonth: state.month,
        reasonBadge: '全社危機',
        options: [
          {
            id: 'retention_package',
            label: `全社専任サポート＆特別割引で防衛（-${scaleCash}万円）`,
            hint: `全社現金-${scaleCash}万 / 顧客維持・全事業評判+0.1`,
            cashDelta: -scaleCash,
            reputationDelta: 0.1,
            outcomeText: '手厚い専任体制が決め手となり、大口顧客の継続契約を勝ち取りました！',
          },
          {
            id: 'selective_keep',
            label: `採算重視で条件交渉（-${smallCash}万円）`,
            hint: `全社現金-${smallCash}万 / 顧客-4%減少・利益率維持`,
            cashDelta: -smallCash,
            customerLossPct: 0.04,
            outcomeText: '一部の大口は離脱しましたが、過度な値引きを避けて体力を守りました。',
          },
          {
            id: 'accept_churn',
            label: '無理な値下げをせず離脱を受け入れる（費用0）',
            hint: '現金温存 / 顧客-9%減少・知名度-10',
            customerLossPct: 0.09,
            fameDelta: -10,
            outcomeText: '大口顧客の流出で一時的に顧客基盤が縮小しました。新規獲得で巻き返しましょう。',
          },
        ],
      };

    case 'macro_shock_crisis':
    default:
      return {
        id,
        kind: 'company_crisis',
        title: '【全社危機】市場急変への全社対応判断！',
        description:
          '金融・消費マインドの急変により取引先と投資家が慎重姿勢を強めています。全社として守りを固めるか、逆張りで攻めるか社長決断が必要です。',
        urgency: 'high',
        createdMonth: state.month,
        reasonBadge: '全社危機',
        options: [
          {
            id: 'counter_invest',
            label: `逆張りブランディング投資を敢行（-${scaleCash}万円）`,
            hint: `全社現金-${scaleCash}万 / 全社知名度+25・評判+0.15`,
            cashDelta: -scaleCash,
            fameDelta: 25,
            reputationDelta: 0.15,
            outcomeText: '他社が縮こまる中での果敢な投資が話題を呼び、全社ブランドが大きく躍進しました！',
          },
          {
            id: 'cost_restructure',
            label: '全社の経費見直しとキャッシュ防衛（+120万円捻出）',
            hint: '全社現金+120万（遊休資産整理） / 全社忠誠度-6・顧客-3%',
            cashDelta: 120,
            loyaltyDelta: -6,
            customerLossPct: 0.03,
            outcomeText: '徹底したスリム化で手元現金を積み増し、嵐を乗り切る体勢を整えました。',
          },
          {
            id: 'steady_course',
            label: '現行計画を維持して慎重に推移を見守る（費用0）',
            hint: '現金増減なし / 顧客-4%・全事業評判-0.05',
            customerLossPct: 0.04,
            reputationDelta: -0.05,
            outcomeText: '大きな出血は避けましたが、市場の逆風でわずかに勢いが鈍りました。',
          },
        ],
      };
  }
}

const CRISIS_POOL: CompanyCrisisId[] = [
  'sns_firestorm',
  'data_leak_scare',
  'key_talent_exodus',
  'major_client_churn',
  'macro_shock_crisis',
];

/**
 * Low-frequency (0-1 times/year) company-wide crisis roll.
 * Always emits an ApprovalQueueItem so the CEO decides in the Approval Queue.
 */
export function maybeCreateCompanyCrisisApproval(
  state: GameState,
  rng: RngFn = Math.random,
): ApprovalQueueItem | null {
  if (!isEligibleForCompanyCrisis(state)) return null;

  // ~11% monthly roll with 9-month cooldown => averages ~0.6-0.9 times per year
  if (rng() >= 0.11) return null;

  const idx = Math.floor(rng() * CRISIS_POOL.length) % CRISIS_POOL.length;
  return buildCompanyCrisisItem(CRISIS_POOL[idx], state);
}
