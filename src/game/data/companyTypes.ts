import { AdPlan, CompanyTypeConfig, CompanyTypeId, SynergyRank } from '../types';

export const DEV_PHASE_DURATION_SEC = 45; // 開発フェーズ = 実時間約45秒（1倍速）
export const MONTH_DURATION_SEC = DEV_PHASE_DURATION_SEC;

export const OFFICE_LEVELS = [
  { level: 1 as const, name: 'ワンルーム拠点', maxMembers: 4, rentAdd: 0, requiredFame: 0 },
  { level: 2 as const, name: 'シェアオフィス中規模', maxMembers: 6, rentAdd: 45, requiredFame: 30 },
  { level: 3 as const, name: '自社フロア本社', maxMembers: 8, rentAdd: 120, requiredFame: 200 },
];

export const AD_PLANS: AdPlan[] = [
  {
    id: 'none',
    name: '広告なし（口コミのみ）',
    monthlyCost: 0,
    customerBoost: 1.0,
    famePerMonth: 0,
    requiredFame: 0,
    description: 'コストゼロ。純粋な品質と相性で勝負します。',
  },
  {
    id: 'sns_basic',
    name: 'SNS運用・少額広告',
    monthlyCost: 25,
    customerBoost: 1.25,
    famePerMonth: 4,
    requiredFame: 0,
    description: 'コスパ良く新規顧客を獲得し、知名度もじわじわ上昇。',
  },
  {
    id: 'web_media',
    name: 'Webメディア・タイアップ',
    monthlyCost: 85,
    customerBoost: 1.55,
    famePerMonth: 12,
    requiredFame: 70,
    description: '知名度70で解放。特集記事やインフルエンサー経由で大幅増。',
  },
  {
    id: 'mass_ad',
    name: 'テレビCM・交通広告',
    monthlyCost: 240,
    customerBoost: 2.1,
    famePerMonth: 30,
    requiredFame: 300,
    description: '知名度300で解放。全国区へ一気に駆け上がる大型出稿。',
  },
];

export const FAME_UNLOCKS = [
  {
    fame: 30,
    id: 'office_2',
    title: 'オフィス拡張（中規模）',
    desc: 'メンバー上限が4名→6名に拡大！',
  },
  {
    fame: 70,
    id: 'ad_web',
    title: '上位広告「Webタイアップ」解放',
    desc: '集客力1.55倍の広告プランが利用可能に。',
  },
  {
    fame: 120,
    id: 'axis_tier_1',
    title: '新企画カテゴリ①解放',
    desc: '軸A・軸Bにそれぞれ新たな選択肢が追加！',
  },
  {
    fame: 200,
    id: 'office_3',
    title: '本社フロア拡張（大型）',
    desc: 'メンバー上限が6名→8名に拡大！',
  },
  {
    fame: 300,
    id: 'ad_mass',
    title: 'マス広告「TV・交通広告」解放',
    desc: '集客力2.1倍の大型広告が可能に。',
  },
  {
    fame: 420,
    id: 'overseas',
    title: '海外展開 & 新カテゴリ②解放',
    desc: '全売上にグローバル補正(+35%)＆最上位カテゴリ解放！',
  },
];

export const COMPANY_TYPES: Record<CompanyTypeId, CompanyTypeConfig> = {
  saas: {
    id: 'saas',
    name: 'アプリ・SaaS系',
    shortName: 'SaaS',
    tagline: '毎月積み上がるサブスク収益で堅実にスケール',
    revenueModelDesc: 'ユーザー数 × 月額単価 × 継続率。解約率を抑えるほど安定黒字に！',
    difficulty: 1,
    difficultyLabel: 'おすすめ・安定型',
    accentColor: '#2563eb',
    accentDark: '#1d4ed8',
    bgTint: '#eff6ff',
    startingCash: 420,
    baseRent: 35,
    customerLabel: 'ユーザー数',
    customerUnit: '人',
    retentionLabel: '継続率',
    pmfRetentionTarget: 86,
    pmfCustomerTarget: 350,
    growthRevenueTarget: 420,
    expansionRevenueTarget: 950,
    exitValuationTarget: 18000,
    axisALabel: '機能',
    axisBLabel: 'ターゲット',
    roleNames: {
      maker: 'エンジニア',
      presenter: 'デザイナー',
      seller: '営業',
    },
    axisA: [
      { id: 'task', label: 'タスク管理', unlockTier: 0, basePrice: 0.22, costRatio: 0.1 },
      { id: 'kakeibo', label: '家計簿', unlockTier: 0, basePrice: 0.16, costRatio: 0.08 },
      { id: 'reserve', label: '予約システム', unlockTier: 0, basePrice: 0.34, costRatio: 0.12 },
      { id: 'inventory', label: '在庫管理', unlockTier: 0, basePrice: 0.38, costRatio: 0.14 },
      { id: 'study', label: '学習支援', unlockTier: 0, basePrice: 0.2, costRatio: 0.09 },
      { id: 'health', label: '健康管理', unlockTier: 0, basePrice: 0.19, costRatio: 0.09 },
      { id: 'chat', label: 'チャット', unlockTier: 0, basePrice: 0.28, costRatio: 0.13 },
      { id: 'photo', label: '写真加工', unlockTier: 0, basePrice: 0.17, costRatio: 0.11 },
      { id: 'auto_ai', label: '業務自動化', unlockTier: 1, basePrice: 0.48, costRatio: 0.16 },
      { id: 'payment', label: '決済基盤', unlockTier: 2, basePrice: 0.56, costRatio: 0.15 },
    ],
    axisB: [
      { id: 'individual', label: '個人', unlockTier: 0, basePrice: 0.85, costRatio: 0.08 },
      { id: 'restaurant', label: '飲食店', unlockTier: 0, basePrice: 1.25, costRatio: 0.1 },
      { id: 'smb', label: '中小企業', unlockTier: 0, basePrice: 1.45, costRatio: 0.12 },
      { id: 'student', label: '学生', unlockTier: 0, basePrice: 0.75, costRatio: 0.07 },
      { id: 'homemaker', label: '主婦層', unlockTier: 0, basePrice: 0.85, costRatio: 0.08 },
      { id: 'freelance', label: 'フリーランス', unlockTier: 0, basePrice: 1.15, costRatio: 0.09 },
      { id: 'senior', label: '高齢者', unlockTier: 0, basePrice: 0.95, costRatio: 0.1 },
      { id: 'municipality', label: '自治体', unlockTier: 0, basePrice: 1.65, costRatio: 0.15 },
      { id: 'enterprise', label: '大企業', unlockTier: 1, basePrice: 1.9, costRatio: 0.16 },
      { id: 'global', label: '海外チーム', unlockTier: 2, basePrice: 2.1, costRatio: 0.18 },
    ],
    defaultCompanyNames: ['クラウドノヴァ', 'ネクストワークス', 'ピボットラボ', 'スイッチソフト', 'ハブクラフト'],
    productSuffixes: ['Cloud', 'Pro', 'Note', 'Mate', 'Flow', 'Desk', 'Hub'],
  },

  food: {
    id: 'food',
    name: 'フード系',
    shortName: 'フード',
    tagline: '即金性バツグン！評判と原価を操る飲食経営',
    revenueModelDesc: '来客数 × 客単価 − 原価。回転と即金性が高いが評判と食材費の波に注意。',
    difficulty: 2,
    difficultyLabel: '標準・現金回転型',
    accentColor: '#d97706',
    accentDark: '#b45309',
    bgTint: '#fffbeb',
    startingCash: 450,
    baseRent: 50,
    customerLabel: '来客数',
    customerUnit: '人',
    retentionLabel: 'リピート率',
    pmfRetentionTarget: 64,
    pmfCustomerTarget: 420,
    growthRevenueTarget: 460,
    expansionRevenueTarget: 1050,
    exitValuationTarget: 18500,
    axisALabel: 'メニュー',
    axisBLabel: 'コンセプト',
    roleNames: {
      maker: '料理人',
      presenter: '空間・接客担当',
      seller: '宣伝担当',
    },
    axisA: [
      { id: 'ramen', label: 'ラーメン', unlockTier: 0, basePrice: 0.18, costRatio: 0.34 },
      { id: 'curry', label: 'カレー', unlockTier: 0, basePrice: 0.2, costRatio: 0.3 },
      { id: 'sweets', label: 'スイーツ', unlockTier: 0, basePrice: 0.24, costRatio: 0.28 },
      { id: 'healthy', label: '健康食', unlockTier: 0, basePrice: 0.25, costRatio: 0.35 },
      { id: 'yakitori', label: '焼き鳥', unlockTier: 0, basePrice: 0.32, costRatio: 0.36 },
      { id: 'cafe', label: 'カフェ飯', unlockTier: 0, basePrice: 0.22, costRatio: 0.29 },
      { id: 'bread', label: 'パン', unlockTier: 0, basePrice: 0.16, costRatio: 0.27 },
      { id: 'ethnic', label: 'エスニック', unlockTier: 0, basePrice: 0.26, costRatio: 0.33 },
      { id: 'craft_drink', label: 'クラフト飲料', unlockTier: 1, basePrice: 0.34, costRatio: 0.24 },
      { id: 'mealkit', label: '冷凍ミール', unlockTier: 2, basePrice: 0.42, costRatio: 0.31 },
    ],
    axisB: [
      { id: 'lineup', label: '行列店', unlockTier: 0, basePrice: 1.2, costRatio: 0.04 },
      { id: 'luxury', label: '高級路線', unlockTier: 0, basePrice: 1.85, costRatio: 0.1 },
      { id: 'takeout', label: 'テイクアウト特化', unlockTier: 0, basePrice: 0.95, costRatio: -0.05 },
      { id: 'midnight', label: '深夜営業', unlockTier: 0, basePrice: 1.35, costRatio: 0.05 },
      { id: 'photogenic', label: '映え重視', unlockTier: 0, basePrice: 1.25, costRatio: 0.04 },
      { id: 'local', label: '地元密着', unlockTier: 0, basePrice: 1.0, costRatio: -0.02 },
      { id: 'fit', label: 'ヘルシー志向', unlockTier: 0, basePrice: 1.3, costRatio: 0.05 },
      { id: 'onecoin', label: 'ワンコイン', unlockTier: 0, basePrice: 0.72, costRatio: -0.04 },
      { id: 'foodtruck', label: '移動販売', unlockTier: 1, basePrice: 1.15, costRatio: -0.06 },
      { id: 'franchise', label: 'フランチャイズ', unlockTier: 2, basePrice: 1.95, costRatio: 0.02 },
    ],
    defaultCompanyNames: ['満腹ダイニング', 'こもれびキッチン', '味彩ベース', 'ほしぞら食堂', 'マルシェ亭'],
    productSuffixes: ['特製', '極み', 'スタンド', '食堂', 'ボウル', 'セット', '堂'],
  },

  media: {
    id: 'media',
    name: 'メディア系',
    shortName: 'メディア',
    tagline: 'バズで一発大逆転！高分散＆炎上スリルの配信経営',
    revenueModelDesc: '再生数・フォロワー × 広告単価。バズで一気に跳ねるが炎上リスクも。',
    difficulty: 2,
    difficultyLabel: 'ハイリスク・バズ型',
    accentColor: '#e11d48',
    accentDark: '#be123c',
    bgTint: '#fff1f2',
    startingCash: 380,
    baseRent: 30,
    customerLabel: 'フォロワー数',
    customerUnit: '人',
    retentionLabel: '定着視聴率',
    pmfRetentionTarget: 68,
    pmfCustomerTarget: 650,
    growthRevenueTarget: 400,
    expansionRevenueTarget: 920,
    exitValuationTarget: 17500,
    axisALabel: 'コンテンツ',
    axisBLabel: 'ジャンル',
    roleNames: {
      maker: 'クリエイター',
      presenter: '編集者',
      seller: '営業・PR',
    },
    axisA: [
      { id: 'explainer', label: '解説動画', unlockTier: 0, basePrice: 0.14, costRatio: 0.08 },
      { id: 'news', label: 'ニュースまとめ', unlockTier: 0, basePrice: 0.13, costRatio: 0.09 },
      { id: 'music', label: '音楽', unlockTier: 0, basePrice: 0.16, costRatio: 0.12 },
      { id: 'gaming', label: 'ゲーム実況', unlockTier: 0, basePrice: 0.12, costRatio: 0.07 },
      { id: 'cooking', label: '料理動画', unlockTier: 0, basePrice: 0.15, costRatio: 0.11 },
      { id: 'travel', label: '旅行記', unlockTier: 0, basePrice: 0.18, costRatio: 0.16 },
      { id: 'course', label: '学習講座', unlockTier: 0, basePrice: 0.22, costRatio: 0.1 },
      { id: 'comedy', label: 'コメディ', unlockTier: 0, basePrice: 0.13, costRatio: 0.08 },
      { id: 'docu', label: 'ドキュメンタリー', unlockTier: 1, basePrice: 0.26, costRatio: 0.15 },
      { id: 'live', label: '生配信番組', unlockTier: 2, basePrice: 0.3, costRatio: 0.12 },
    ],
    axisB: [
      { id: 'edu', label: '教育', unlockTier: 0, basePrice: 1.25, costRatio: 0.02 },
      { id: 'entame', label: 'エンタメ', unlockTier: 0, basePrice: 1.15, costRatio: 0.03 },
      { id: 'biz', label: 'ビジネス', unlockTier: 0, basePrice: 1.55, costRatio: 0.02 },
      { id: 'hobby', label: '趣味', unlockTier: 0, basePrice: 1.0, costRatio: 0.01 },
      { id: 'sports', label: 'スポーツ', unlockTier: 0, basePrice: 1.2, costRatio: 0.04 },
      { id: 'beauty', label: '美容', unlockTier: 0, basePrice: 1.4, costRatio: 0.03 },
      { id: 'tech', label: 'テクノロジー', unlockTier: 0, basePrice: 1.5, costRatio: 0.03 },
      { id: 'daily', label: '日常', unlockTier: 0, basePrice: 0.9, costRatio: 0.01 },
      { id: 'subculture', label: 'サブカル', unlockTier: 1, basePrice: 1.35, costRatio: 0.02 },
      { id: 'world', label: '国際トレンド', unlockTier: 2, basePrice: 1.75, costRatio: 0.04 },
    ],
    defaultCompanyNames: ['バズスタジオ', 'チャンネル虹', 'パルス配信社', 'ネクストメディア', 'ピクセル放送局'],
    productSuffixes: ['TV', 'チャンネル', '研究所', 'ラジオ', 'タイムズ', 'ライブ', 'ch'],
  },

  ec: {
    id: 'ec',
    name: 'EC・ものづくり系',
    shortName: 'EC・物販',
    tagline: '仕入れと在庫の読みが命！ブランドを育てる物販経営',
    revenueModelDesc: '販売数 × 単価 − 在庫コスト。発注量の判断が利益を大きく左右！',
    difficulty: 3,
    difficultyLabel: 'やり応え・在庫戦略型',
    accentColor: '#059669',
    accentDark: '#047857',
    bgTint: '#ecfdf5',
    startingCash: 480,
    baseRent: 45,
    customerLabel: '購入者数',
    customerUnit: '人',
    retentionLabel: '再購入率',
    pmfRetentionTarget: 60,
    pmfCustomerTarget: 320,
    growthRevenueTarget: 480,
    expansionRevenueTarget: 1100,
    exitValuationTarget: 19000,
    axisALabel: '商品',
    axisBLabel: '売り方',
    roleNames: {
      maker: '商品開発',
      presenter: 'デザイナー',
      seller: '販促担当',
    },
    axisA: [
      { id: 'stationery', label: '文具', unlockTier: 0, basePrice: 0.24, costRatio: 0.32 },
      { id: 'cosme', label: 'コスメ', unlockTier: 0, basePrice: 0.36, costRatio: 0.26 },
      { id: 'outdoor', label: 'アウトドア用品', unlockTier: 0, basePrice: 0.45, costRatio: 0.38 },
      { id: 'gift', label: '食品ギフト', unlockTier: 0, basePrice: 0.32, costRatio: 0.36 },
      { id: 'pet', label: 'ペット用品', unlockTier: 0, basePrice: 0.28, costRatio: 0.31 },
      { id: 'interior', label: 'インテリア', unlockTier: 0, basePrice: 0.42, costRatio: 0.37 },
      { id: 'gadget', label: 'ガジェット', unlockTier: 0, basePrice: 0.48, costRatio: 0.4 },
      { id: 'apparel', label: 'アパレル', unlockTier: 0, basePrice: 0.38, costRatio: 0.35 },
      { id: 'smart_home', label: 'スマート家電', unlockTier: 1, basePrice: 0.62, costRatio: 0.42 },
      { id: 'eco_goods', label: 'サステナ雑貨', unlockTier: 2, basePrice: 0.52, costRatio: 0.29 },
    ],
    axisB: [
      { id: 'regular', label: '通常販売', unlockTier: 0, basePrice: 1.0, costRatio: 0.0 },
      { id: 'subbox', label: 'サブスク便', unlockTier: 0, basePrice: 1.2, costRatio: -0.04 },
      { id: 'limited', label: '限定販売', unlockTier: 0, basePrice: 1.55, costRatio: -0.05 },
      { id: 'mass', label: '量販', unlockTier: 0, basePrice: 0.82, costRatio: -0.08 },
      { id: 'mto', label: '受注生産', unlockTier: 0, basePrice: 1.35, costRatio: -0.1 },
      { id: 'sale', label: 'セール連動', unlockTier: 0, basePrice: 0.88, costRatio: 0.02 },
      { id: 'collab', label: 'コラボ', unlockTier: 0, basePrice: 1.48, costRatio: 0.04 },
      { id: 'overseas', label: '海外向け', unlockTier: 0, basePrice: 1.6, costRatio: 0.06 },
      { id: 'popup', label: 'ポップアップ店', unlockTier: 1, basePrice: 1.5, costRatio: 0.03 },
      { id: 'b2b', label: '法人卸売', unlockTier: 2, basePrice: 1.75, costRatio: -0.05 },
    ],
    defaultCompanyNames: ['クラフトワークス', 'モモノキ商店', 'ソラモノ工房', 'グッドグッズ社', 'アトリエ結'],
    productSuffixes: ['シリーズ', 'コレクション', 'ボックス', 'ギア', 'ブランド', 'ライン', 'セット'],
  },
};

// Curated signature "神相性" (god) and "好相性" (good) combos per type so players feel genuine discovery
const CURATED_SYNERGIES: Record<CompanyTypeId, Record<string, SynergyRank>> = {
  saas: {
    task__smb: 'god',
    task__freelance: 'god',
    kakeibo__homemaker: 'god',
    kakeibo__individual: 'good',
    reserve__restaurant: 'god',
    reserve__municipality: 'good',
    inventory__restaurant: 'god',
    inventory__smb: 'god',
    study__student: 'god',
    study__individual: 'good',
    health__senior: 'god',
    health__homemaker: 'good',
    chat__smb: 'good',
    chat__freelance: 'god',
    photo__student: 'god',
    photo__individual: 'good',
    auto_ai__enterprise: 'god',
    auto_ai__smb: 'good',
    payment__restaurant: 'god',
    payment__global: 'god',
    // Notable mismatches
    inventory__student: 'mismatch',
    photo__municipality: 'mismatch',
    kakeibo__municipality: 'mismatch',
    study__restaurant: 'mismatch',
    reserve__student: 'mismatch',
  },
  food: {
    ramen__lineup: 'god',
    ramen__midnight: 'god',
    curry__takeout: 'god',
    curry__onecoin: 'good',
    sweets__photogenic: 'god',
    sweets__luxury: 'god',
    healthy__fit: 'god',
    healthy__takeout: 'good',
    yakitori__midnight: 'god',
    yakitori__local: 'god',
    cafe__photogenic: 'god',
    cafe__local: 'good',
    bread__local: 'god',
    bread__takeout: 'god',
    ethnic__lineup: 'good',
    ethnic__photogenic: 'god',
    craft_drink__foodtruck: 'god',
    mealkit__franchise: 'god',
    // Mismatches
    sweets__midnight: 'mismatch',
    yakitori__fit: 'mismatch',
    ramen__fit: 'mismatch',
    bread__midnight: 'mismatch',
    healthy__onecoin: 'mismatch',
  },
  media: {
    explainer__edu: 'god',
    explainer__tech: 'god',
    news__biz: 'god',
    news__world: 'god',
    music__entame: 'god',
    music__subculture: 'god',
    gaming__entame: 'god',
    gaming__hobby: 'god',
    cooking__daily: 'god',
    cooking__beauty: 'good',
    travel__hobby: 'god',
    travel__daily: 'good',
    course__edu: 'god',
    course__biz: 'god',
    comedy__entame: 'god',
    comedy__daily: 'good',
    docu__sports: 'god',
    live__entame: 'god',
    // Mismatches
    comedy__biz: 'mismatch',
    gaming__beauty: 'mismatch',
    cooking__tech: 'mismatch',
    course__entame: 'mismatch',
    news__hobby: 'mismatch',
  },
  ec: {
    stationery__mto: 'good',
    stationery__collab: 'god',
    cosme__subbox: 'god',
    cosme__limited: 'god',
    outdoor__mto: 'god',
    outdoor__collab: 'god',
    gift__limited: 'god',
    gift__subbox: 'good',
    pet__subbox: 'god',
    pet__regular: 'good',
    interior__mto: 'god',
    interior__popup: 'god',
    gadget__overseas: 'god',
    gadget__limited: 'god',
    apparel__collab: 'god',
    apparel__limited: 'good',
    smart_home__overseas: 'god',
    eco_goods__b2b: 'god',
    // Mismatches
    gift__mass: 'mismatch',
    interior__sale: 'mismatch',
    outdoor__subbox: 'mismatch',
    cosme__mass: 'mismatch',
    stationery__overseas: 'mismatch',
  },
};

export function getComboKey(axisAId: string, axisBId: string): string {
  return `${axisAId}__${axisBId}`;
}

export function evaluateSynergy(
  companyType: CompanyTypeId,
  axisAId: string,
  axisBId: string,
): SynergyRank {
  const key = getComboKey(axisAId, axisBId);
  const curated = CURATED_SYNERGIES[companyType][key];
  if (curated) return curated;

  // Deterministic hash for remaining pairs so all 64-100 combinations have consistent hidden synergy
  let hash = 0;
  const seed = `${companyType}:${key}`;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 1000;
  }
  if (hash < 120) return 'god';
  if (hash < 450) return 'good';
  if (hash < 860) return 'normal';
  return 'mismatch';
}

export function getSynergyMultiplier(rank: SynergyRank): number {
  switch (rank) {
    case 'god':
      return 1.48;
    case 'good':
      return 1.22;
    case 'normal':
      return 1.0;
    case 'mismatch':
      return 0.72;
  }
}

export function getSynergyLabel(rank: SynergyRank): string {
  switch (rank) {
    case 'god':
      return '神相性';
    case 'good':
      return '好相性';
    case 'normal':
      return '標準';
    case 'mismatch':
      return 'ミスマッチ';
  }
}

export function generateAutoCompanyName(companyType: CompanyTypeId, seedIndex?: number): string {
  const names = COMPANY_TYPES[companyType].defaultCompanyNames;
  const idx = seedIndex !== undefined ? seedIndex % names.length : Math.floor(Math.random() * names.length);
  return `株式会社${names[idx]}`;
}

export function generateAutoProductName(
  companyType: CompanyTypeId,
  axisAId: string,
  axisBId: string,
): string {
  const cfg = COMPANY_TYPES[companyType];
  const a = cfg.axisA.find((x) => x.id === axisAId)?.label ?? '';
  const b = cfg.axisB.find((x) => x.id === axisBId)?.label ?? '';
  const suffixes = cfg.productSuffixes;
  const idx = (axisAId.length + axisBId.length) % suffixes.length;
  if (companyType === 'saas') {
    return `${b}向け${a}${suffixes[idx]}`;
  }
  if (companyType === 'food') {
    return `${b}・${a}${suffixes[idx]}`;
  }
  if (companyType === 'media') {
    return `${b}の${a}${suffixes[idx]}`;
  }
  return `${b}×${a}${suffixes[idx]}`;
}
