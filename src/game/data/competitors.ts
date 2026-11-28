import { CompanyTypeId, Competitor, CompetitorTurnEffect } from '../types';

export function createInitialCompetitors(companyType: CompanyTypeId): Competitor[] {
  const templates: Record<CompanyTypeId, Competitor[]> = {
    saas: [
      {
        id: 'comp_saas_1',
        name: 'クラウド大成',
        ceoName: '黒田 誠',
        personality: 'steady_corp',
        personalityLabel: '堅実な大手出身',
        catchphrase: '品質と信頼こそが王道だ',
        appearance: { skin: '#efc393', hair: '#334155', hairStyle: 5, shirt: '#1e3a8a', accent: '#94a3b8', glasses: true },
        marketShare: 52,
        valuation: 4200,
        devSpeed: 48,
        recruitedExMembers: [],
      },
      {
        id: 'comp_saas_2',
        name: 'ハイパーシフト',
        ceoName: '神崎 レイ',
        personality: 'aggressive_serial',
        personalityLabel: '連続起業家',
        catchphrase: 'スピードがすべてを破壊する！',
        appearance: { skin: '#f8d8b4', hair: '#4c1d95', hairStyle: 1, shirt: '#7c3aed', accent: '#f59e0b' },
        marketShare: 38,
        valuation: 3400,
        devSpeed: 62,
        recruitedExMembers: [],
      },
    ],
    food: [
      {
        id: 'comp_food_1',
        name: '大和フーズ',
        ceoName: '白石 厳',
        personality: 'steady_corp',
        personalityLabel: '老舗飲食グループ出身',
        catchphrase: '出汁と基本は決して裏切らぬ',
        appearance: { skin: '#e8b888', hair: '#57534e', hairStyle: 0, shirt: '#78350f', accent: '#fef3c7' },
        marketShare: 54,
        valuation: 4500,
        devSpeed: 46,
        recruitedExMembers: [],
      },
      {
        id: 'comp_food_2',
        name: 'バズイート社',
        ceoName: '一条 レンヤ',
        personality: 'aggressive_serial',
        personalityLabel: '飲食トレンド仕掛け人',
        catchphrase: '映えと行列が正義っしょ！',
        appearance: { skin: '#f5cfa0', hair: '#b45309', hairStyle: 4, shirt: '#ea580c', accent: '#fde047', hat: true },
        marketShare: 36,
        valuation: 3200,
        devSpeed: 64,
        recruitedExMembers: [],
      },
    ],
    media: [
      {
        id: 'comp_media_1',
        name: 'ジャパンメディア',
        ceoName: '橘 玲子',
        personality: 'steady_corp',
        personalityLabel: '大手放送局出身',
        catchphrase: '視聴者の信頼は一日にして成らず',
        appearance: { skin: '#fae0c8', hair: '#1e1b18', hairStyle: 2, shirt: '#0f172a', accent: '#e11d48', glasses: true },
        marketShare: 50,
        valuation: 4100,
        devSpeed: 50,
        recruitedExMembers: [],
      },
      {
        id: 'comp_media_2',
        name: 'バイラルキング',
        ceoName: 'DJ ケン',
        personality: 'aggressive_serial',
        personalityLabel: '連続バズ起業家',
        catchphrase: '数字が取れるなら何でもアリ！',
        appearance: { skin: '#f2c89c', hair: '#9f1239', hairStyle: 1, shirt: '#e11d48', accent: '#38bdf8', hat: true },
        marketShare: 40,
        valuation: 3500,
        devSpeed: 66,
        recruitedExMembers: [],
      },
    ],
    ec: [
      {
        id: 'comp_ec_1',
        name: '匠クラフト社',
        ceoName: '松原 剛',
        personality: 'steady_corp',
        personalityLabel: '大手メーカー出身',
        catchphrase: '良いモノは必ず顧客に届く',
        appearance: { skin: '#efc393', hair: '#292524', hairStyle: 0, shirt: '#065f46', accent: '#d6b48c', glasses: true },
        marketShare: 53,
        valuation: 4400,
        devSpeed: 47,
        recruitedExMembers: [],
      },
      {
        id: 'comp_ec_2',
        name: 'フラッシュD2C',
        ceoName: '早乙女 ミカ',
        personality: 'aggressive_serial',
        personalityLabel: '敏腕D2C起業家',
        catchphrase: '在庫は回転！トレンドを獲れ！',
        appearance: { skin: '#f8d8b4', hair: '#7c2d12', hairStyle: 3, shirt: '#059669', accent: '#f59e0b' },
        marketShare: 37,
        valuation: 3300,
        devSpeed: 63,
        recruitedExMembers: [],
      },
    ],
  };

  return templates[companyType].map((c) => ({ ...c, appearance: { ...c.appearance }, recruitedExMembers: [] }));
}

export function getInitialNewsHeadline(companyType: CompanyTypeId, competitors: Competitor[]): string {
  const c1 = competitors[0];
  const c2 = competitors[1];
  const industryLabel: Record<CompanyTypeId, string> = {
    saas: 'SaaS業界',
    food: 'フード市場',
    media: '配信メディア界',
    ec: 'D2C・物販市場',
  };
  return `【業界動向】${industryLabel[companyType]}は${c1.name}と${c2.name}の2強が激突中！「${c2.catchphrase}」と${c2.ceoName}社長`;
}

export function rollCompetitorMonthlyAction(
  competitors: Competitor[],
  month: number,
  trendLabel: string,
  rng: () => number,
): { updatedCompetitors: Competitor[]; effect: CompetitorTurnEffect } {
  const idx = rng() < 0.5 ? 0 : 1;
  const actor = competitors[idx];
  const roll = rng();

  let eventType: CompetitorTurnEffect['eventType'] = 'pr_push';
  let headline = '';
  let customerStealRatio = 0;
  let shareShiftPlayer = 0;
  let valMult = 1.04;
  let speedDelta = 0;

  // Aggressive serial founders launch major releases & fundraise more frequently, steady corps build steady valuation
  const majorThreshold = actor.personality === 'aggressive_serial' ? 0.38 : 0.28;

  if (roll < majorThreshold) {
    eventType = 'major_release';
    customerStealRatio = 0.2 + Math.min(0.12, actor.devSpeed / 700);
    shareShiftPlayer = -2.2;
    valMult = 1.1;
    speedDelta = 1;
    headline = `【競合強襲】${actor.name}が「${trendLabel}」大型リリース！『${actor.catchphrase}』と${actor.ceoName}社長（顧客流入に圧力）`;
  } else if (roll < 0.65) {
    eventType = 'funding';
    const raised = Math.round((actor.valuation * (0.15 + rng() * 0.1)) / 50) * 50;
    customerStealRatio = 0.08;
    shareShiftPlayer = -1.2;
    valMult = 1.14;
    speedDelta = 2;
    headline = `【速報】${actor.name}が${raised.toLocaleString()}万円の資金調達！『${actor.catchphrase}』と${actor.ceoName}社長`;
  } else if (roll < 0.85) {
    eventType = 'pr_push';
    customerStealRatio = 0.05;
    shareShiftPlayer = -0.8;
    valMult = 1.05;
    headline = `【注目】${actor.name}が大規模キャンペーンを展開。${actor.ceoName}社長「${actor.catchphrase}」`;
  } else {
    eventType = 'stumble';
    customerStealRatio = 0;
    shareShiftPlayer = 2.0;
    valMult = 0.95;
    speedDelta = -1;
    headline = `【好機】${actor.name}で開発遅延トラブル発生！市場シェアを奪うチャンス（${month}ヶ月目）`;
  }

  const updatedCompetitors = competitors.map((c, i) => {
    const isActor = i === idx;
    const baseGrowth = c.personality === 'steady_corp' ? 1.03 : 1.02;
    return {
      ...c,
      valuation: Math.max(800, Math.round((c.valuation * (isActor ? valMult : baseGrowth)) / 50) * 50),
      devSpeed: Math.max(25, Math.min(120, c.devSpeed + (isActor ? speedDelta : 0))),
    };
  });

  return {
    updatedCompetitors,
    effect: {
      headline,
      competitorId: actor.id,
      eventType,
      customerStealRatio,
      shareShiftPlayer,
    },
  };
}

export function normalizeMarketShares(
  rawPlayerShare: number,
  competitors: Competitor[],
  actorId?: string,
  actorBonus = 0,
): { playerShare: number; competitors: Competitor[] } {
  const playerShare = Math.max(1, Math.min(88, Math.round(rawPlayerShare)));
  const remaining = 100 - playerShare;

  const w0 = Math.max(10, competitors[0].marketShare + (competitors[0].id === actorId ? actorBonus : 0));
  const w1 = Math.max(10, competitors[1].marketShare + (competitors[1].id === actorId ? actorBonus : 0));
  const sumW = w0 + w1;

  const s0 = Math.max(2, Math.min(remaining - 2, Math.round((w0 / sumW) * remaining)));
  const s1 = remaining - s0;

  return {
    playerShare,
    competitors: [
      { ...competitors[0], marketShare: s0 },
      { ...competitors[1], marketShare: s1 },
    ],
  };
}
