import { getCompanyBrandMetrics } from './synergyAndCrisis';
import { GameState, LegendaryCandidate } from './types';

export const HEADHUNT_FAME_GAIN = 25;

export const LEGENDARY_CANDIDATES: LegendaryCandidate[] = [
  {
    id: 'lh_kurokawa',
    name: '黒川 ジン',
    title: '元メガテック伝説CTO',
    role: 'maker',
    skill: 96,
    speed: 88,
    salary: 155,
    headhuntFee: 680,
    personality: 'perfectionist',
    bio: '世界規模の基幹インフラを単独設計した元メガテックCTO。圧倒的な開発品質と技術選定眼で事業の格を引き上げる。',
    appearance: {
      skin: '#f3cfb3',
      hair: '#1e293b',
      hairStyle: 2,
      shirt: '#0f172a',
      accent: '#f59e0b',
      glasses: true,
      hat: false,
    },
    rumorHint:
      'かつてメガテックの基盤を支えた伝説のCTOが、累計売上3,000万円を超える本気の挑戦者を探しているらしい…',
    unlockConditionLabel: '累計売上 3,000万円以上（または成長期到達）',
    minReputation: 3.6,
    joinHeadline: '元メガテック伝説CTO・黒川 ジンが入社！',
    joinSpeech:
      '面白いコードと本気の経営陣が揃っているな。妥協のない設計で、この会社を業界の頂点まで押し上げよう。',
    rejectSpeech:
      '条件は悪くないが、今の御社の評判（★評価）では私のやりたい技術投資ができない。まずは顧客からの信頼を積み上げてからもう一度声をかけてくれ。',
    customSpeechBubbles: [
      'アーキテクチャを根本から磨くぞ',
      'この規模ならまだ10倍速くできる',
      '妥協したコードは絶対に出さない',
      '技術負債は今のうちに潰しておこう',
      '本物のプロダクトを世界に届けるぞ',
    ],
  },
  {
    id: 'lh_shiratori',
    name: '白鳥 レイカ',
    title: '社会現象のカリスママーケター',
    role: 'presenter',
    skill: 92,
    speed: 93,
    salary: 145,
    headhuntFee: 580,
    personality: 'spark',
    bio: '数々の無名サービスを社会現象へ押し上げた伝説の仕掛け人。企画の訴求力と拡散力で市場の空気を一変させる。',
    appearance: {
      skin: '#fde0c8',
      hair: '#7c2d12',
      hairStyle: 5,
      shirt: '#be123c',
      accent: '#fde047',
      glasses: false,
      hat: false,
    },
    rumorHint:
      '数々の社会現象を生んだカリスママーケターが、ブランド格付A以上（または知名度220以上）の勢いある企業に注目しているという噂…',
    unlockConditionLabel: '全社ブランド格付 A以上（または知名度 220以上）',
    minReputation: 3.7,
    joinHeadline: 'カリスママーケター・白鳥 レイカが入社！',
    joinSpeech:
      'あなたの会社、いま一番面白い風が吹いてるわね！世間が思わず語りたくなる次のブーム、私と一緒に仕掛けましょう！',
    rejectSpeech:
      'オファーは嬉しいけど、今の評判では私の描くブランドストーリーが響かないわ。お客様から愛される評判を磨いてから、また誘ってちょうだい。',
    customSpeechBubbles: [
      '次のトレンドはもう見えてるわよ！',
      'ブランドは一日にして成らず、ね',
      'SNSがざわつく仕掛けを入れましょう',
      '顧客の心を動かすのは本物の熱量よ',
      'この企画、社会現象にしてみせるわ！',
    ],
  },
  {
    id: 'lh_mido',
    name: '御堂 誠一郎',
    title: '上場請負人の名物CFO',
    role: 'seller',
    skill: 94,
    speed: 86,
    salary: 150,
    headhuntFee: 620,
    personality: 'steady',
    bio: '複数社の大型IPOと多角化経営を成功させた名物CFO兼ビジネス参謀。収益構造の設計と事業部長としての手腕も随一。',
    appearance: {
      skin: '#f2cba8',
      hair: '#64748b',
      hairStyle: 0,
      shirt: '#1e3a8a',
      accent: '#eab308',
      glasses: true,
      hat: false,
    },
    rumorHint:
      '複数社の大型上場を導いた名物CFOが、2事業以上を展開する多角化フェーズの経営陣に関心を示しているらしい…',
    unlockConditionLabel: '保有事業数 2事業以上',
    minReputation: 3.6,
    joinHeadline: '上場請負人・御堂 誠一郎が入社！',
    joinSpeech:
      '多角化へ踏み出した判断、実にお見事です。キャッシュと収益の筋を通し、盤石な上場体制を一緒に築き上げましょう。',
    rejectSpeech:
      '熱意は買いますが、現状の市場評判では資本市場の信頼を勝ち取る土台が足りません。評判を回復・向上させてから改めてお話ししましょう。',
    customSpeechBubbles: [
      '数字は嘘をつかない、着実に伸ばそう',
      'キャッシュフローの余裕が攻めを生む',
      '上場審査まで逆算して手を打とう',
      '事業シナジーを利益に変えるのが腕の見せ所だ',
      '盤石な財務基盤で競合を突き放そう',
    ],
  },
  {
    id: 'lh_amano',
    name: '天野 カナデ',
    title: '伝説のプロダクトマネージャー',
    role: 'maker',
    skill: 93,
    speed: 94,
    salary: 165,
    headhuntFee: 780,
    personality: 'competitive',
    bio: '数々の国民的ヒット作を率いた業界最高峰の伝説PM。圧倒的な推進力と品質感覚を兼ね備え、どの事業でもエースとして君臨する。',
    appearance: {
      skin: '#fce2c9',
      hair: '#312e81',
      hairStyle: 4,
      shirt: '#4338ca',
      accent: '#38bdf8',
      glasses: false,
      hat: true,
    },
    rumorHint:
      '業界最高峰の伝説PMが、累計売上8,000万円超＆ブランドA以上（または3事業以上）の本格スケール企業を密かに見定めているという…',
    unlockConditionLabel: '累計売上 8,000万円以上 ＆ ブランドA以上（または3事業以上）',
    minReputation: 3.8,
    joinHeadline: '伝説のプロダクトマネージャー・天野 カナデが入社！',
    joinSpeech:
      'ずっとこの会社の成長を見ていました。次の時代を代表するプロダクトを創る準備はできています——最高傑作を世に出しましょう！',
    rejectSpeech:
      '素晴らしい挑戦ですが、今の御社の評判では私が妥協なくプロダクトに命を懸けることができません。顧客満足と評判を一段引き上げてから、もう一度勝負させてください。',
    customSpeechBubbles: [
      'ユーザー体験の細部にこそ魂が宿る！',
      'スピードも品質も、両方トップを狙うよ',
      '次のリリースで市場の常識を塗り替えよう',
      'チーム全員の力を120%引き出すよ！',
      '伝説になるプロダクトをここで創ろう',
    ],
  },
];

export function getLegendaryCandidateById(id: string): LegendaryCandidate | undefined {
  return LEGENDARY_CANDIDATES.find((c) => c.id === id);
}

/**
 * Deterministic unlock evaluation for each hidden legendary candidate.
 * Never depends on RNG.
 */
export function isLegendaryCandidateUnlocked(
  candidate: LegendaryCandidate,
  state: GameState,
): boolean {
  const brand = getCompanyBrandMetrics(state);
  const isHighBrand = brand.grade === 'A' || brand.grade === 'S';
  const isGrowthOrLater =
    state.stage === 'growth' || state.stage === 'expansion' || state.stage === 'exit';

  switch (candidate.id) {
    case 'lh_kurokawa':
      return state.totalRevenueAccum >= 3000 || isGrowthOrLater;
    case 'lh_shiratori':
      return isHighBrand || state.fame >= 220;
    case 'lh_mido':
      return state.businesses.length >= 2;
    case 'lh_amano':
      return (state.totalRevenueAccum >= 8000 && isHighBrand) || state.businesses.length >= 3;
    default:
      return false;
  }
}

export interface HeadhuntCandidateStatus {
  candidate: LegendaryCandidate;
  unlocked: boolean;
  recruited: boolean;
  meetsReputation: boolean;
  canAfford: boolean;
  hasCapacity: boolean;
}

export function evaluateHeadhuntCandidates(
  state: GameState,
  activeMemberCount: number,
  activeMaxMembers: number,
): HeadhuntCandidateStatus[] {
  const hasCapacity = activeMemberCount < activeMaxMembers;
  const currentRep = Math.round(state.reputation * 10) / 10;

  return LEGENDARY_CANDIDATES.map((candidate) => {
    const recruited =
      state.recruitedIds.includes(candidate.id) ||
      state.businesses.some((b) => b.members.some((m) => m.id === candidate.id));
    const unlocked = recruited || isLegendaryCandidateUnlocked(candidate, state);
    const meetsReputation = currentRep >= candidate.minReputation;
    const canAfford = state.cash >= candidate.headhuntFee;
    return {
      candidate,
      unlocked,
      recruited,
      meetsReputation,
      canAfford,
      hasCapacity,
    };
  });
}
