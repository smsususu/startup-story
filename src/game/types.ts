export type CompanyTypeId = 'saas' | 'food' | 'media' | 'ec';

export type MemberRole = 'maker' | 'presenter' | 'seller';

export type GameStageId = 'seed' | 'pmf' | 'growth' | 'expansion' | 'exit';

export type SynergyRank = 'god' | 'good' | 'normal' | 'mismatch';

export type GameSpeed = 1 | 2 | 4;

export type GamePhase = 'decision' | 'developing';

export type ScreenMode = 'title' | 'setup' | 'playing' | 'gameover';

export type ActiveModal =
  | null
  | 'plan'
  | 'team'
  | 'recruit'
  | 'finance'
  | 'menu'
  | 'event'
  | 'release'
  | 'settlement'
  | 'quarterly'
  | 'pitch'
  | 'award'
  | 'annual_unlock'
  | 'ipo_review'
  | 'exit_offer'
  | 'gameover';

export type StockLotLevel = 'low' | 'standard' | 'high';

export type PersonalityId =
  | 'steady'
  | 'spark'
  | 'competitive'
  | 'moodmaker'
  | 'perfectionist'
  | 'efficient';

export type CompetitorPersonality = 'steady_corp' | 'aggressive_serial';

export interface PixelAppearance {
  skin: string;
  hair: string;
  hairStyle: number; // 0..5
  shirt: string;
  accent: string;
  glasses?: boolean;
  hat?: boolean;
}

export interface Competitor {
  id: string;
  name: string;
  ceoName: string;
  personality: CompetitorPersonality;
  personalityLabel: string;
  catchphrase: string;
  appearance: PixelAppearance;
  marketShare: number; // percentage, sum with player = 100
  valuation: number; // 万円
  devSpeed: number; // 20..120
  recruitedExMembers?: string[];
}

export interface CompetitorTurnEffect {
  headline: string;
  competitorId: string;
  eventType: 'major_release' | 'funding' | 'pr_push' | 'stumble' | 'poach_transfer';
  customerStealRatio: number; // e.g. 0.22 means rival steals 22% of player's new customers or hurts base
  shareShiftPlayer: number; // negative hurts player share
}

export interface Member {
  id: string;
  name: string;
  role: MemberRole;
  skill: number; // 専門力 (10..100)
  speed: number; // 機動力・センス (10..100)
  level: number; // 1..10
  exp: number;
  fatigue: number; // 0..100
  loyalty: number; // 0..100 (改善4)
  monthsWithoutRest: number;
  monthsWithoutRaise: number;
  salary: number; // 万円 / 月
  hiringFee: number; // 万円
  personality: PersonalityId;
  bio: string;
  appearance: PixelAppearance;
  restingMonths: number; // >0 if on paid/special leave
  isFounder?: boolean;
}

export interface CandidateTemplate {
  id: string;
  name: string;
  role: MemberRole;
  skill: number;
  speed: number;
  salary: number;
  hiringFee: number;
  personality: PersonalityId;
  bio: string;
  appearance: PixelAppearance;
}

export interface AxisItem {
  id: string;
  label: string;
  unlockTier: 0 | 1 | 2;
  basePrice: number;
  costRatio: number;
}

export interface CompanyTypeConfig {
  id: CompanyTypeId;
  name: string;
  shortName: string;
  tagline: string;
  revenueModelDesc: string;
  difficulty: 1 | 2 | 3;
  difficultyLabel: string;
  accentColor: string;
  accentDark: string;
  bgTint: string;
  startingCash: number; // 万円
  baseRent: number; // 万円/月
  customerLabel: string;
  customerUnit: string;
  retentionLabel: string;
  pmfRetentionTarget: number;
  pmfCustomerTarget: number;
  growthRevenueTarget: number;
  expansionRevenueTarget: number;
  exitValuationTarget: number;
  axisALabel: string;
  axisBLabel: string;
  roleNames: Record<MemberRole, string>;
  axisA: AxisItem[];
  axisB: AxisItem[];
  defaultCompanyNames: string[];
  productSuffixes: string[];
}

export interface ActiveProject {
  slotIndex: number; // 0 or 1
  id: string;
  name: string;
  axisAId: string;
  axisBId: string;
  assignedIds: Partial<Record<MemberRole, string>>;
  progress: number; // 0..100
  qualityScore: number;
  appealScore: number;
  bugCount: number;
  stockLot: StockLotLevel;
  midEventTriggered: boolean;
  startedMonth: number;
  deathMarch?: boolean; // Optional accelerated crunch mode costing loyalty & fatigue
}

export interface ReleasedProduct {
  id: string;
  name: string;
  axisAId: string;
  axisBId: string;
  axisALabel: string;
  axisBLabel: string;
  synergy: SynergyRank;
  quality: number;
  appeal: number;
  rating: number; // 1.0..5.0
  newCustomers: number;
  initialRevenue: number; // 万円
  totalRevenue: number; // 万円
  releaseMonth: number;
  wasTrend: boolean;
  wasBuzz: boolean;
  wasControversy: boolean;
  hadBugAccident?: boolean;
  stolenByCompetitorName?: string;
  stolenCustomers?: number;
  reviews: { author: string; stars: number; text: string }[];
  inventoryLoss?: number;
}

export interface DiscoveredCombo {
  key: string;
  axisAId: string;
  axisBId: string;
  synergy: SynergyRank;
  bestQuality: number;
  timesUsed: number;
  lastUsedMonth: number;
}

export interface MonthlyRecord {
  month: number;
  revenue: number;
  recurringRevenue: number;
  productRevenue: number;
  salaries: number;
  rent: number;
  adCost: number;
  cogsAndInventory: number;
  netProfit: number;
  burnRate: number; // >0 when burning cash (monthly deficit), 0 when profitable
  endingCash: number;
  customers: number;
  reputation: number;
  retentionRate: number;
  fame: number;
  playerShare?: number;
  competitorShares?: { id: string; name: string; share: number }[];
  competitorHeadline?: string;
  competitorCustomerImpact?: number;
}

export interface FundingMilestone {
  description: string;
  targetType: 'customers' | 'revenue';
  targetValue: number;
  deadlineMonth: number;
  rewardFame: number;
  roundName: string;
}

export interface MacroEnvironment {
  id: string;
  title: string;
  description: string;
  revenueMult: number;
  costMult: number;
  customerMult: number;
  monthsRemaining: number;
}

export interface EventEffectBundle {
  cash?: number;
  reputation?: number;
  customers?: number;
  fame?: number;
  fatigue?: number;
  loyalty?: number;
  projectQuality?: number;
  projectProgress?: number;
  retention?: number;
  bugRiskDelta?: number;
  leaveMemberId?: string;
  transferToCompetitorId?: string;
  salaryRaise?: number;
}

export interface EventChoice {
  id: string;
  label: string;
  hint: string;
  effects: EventEffectBundle;
  outcomeText: string;
  // Optional 2-choice dilemma risk branch (改善4)
  riskChance?: number; // e.g. 0.35 (35%)
  riskEffects?: EventEffectBundle;
  riskOutcomeText?: string;
}

export interface GameEvent {
  id: string;
  title: string;
  description: string;
  category: 'common' | CompanyTypeId | 'poach';
  isDevEvent?: boolean;
  isDilemma?: boolean;
  choices: EventChoice[];
  targetMemberName?: string;
  targetCompetitorId?: string;
  targetCompetitorName?: string;
}

export interface PendingEventOutcome {
  eventTitle: string;
  choiceLabel: string;
  outcomeText: string;
  wasAccident?: boolean;
  deltas: string[];
}

export interface AwardResult {
  year: number;
  categoryName: string;
  nominated: boolean;
  won: boolean;
  productName: string;
  prizeCash: number;
  fameGain: number;
  comment: string;
}

export interface AnnualUnlockDef {
  year: number;
  id: string;
  title: string;
  desc: string;
  effectSummary: string;
}

export interface AnnualUnlockNotice {
  year: number;
  title: string;
  desc: string;
  effectSummary: string;
}

export interface IpoReviewResult {
  valuation: number;
  valuationTarget: number;
  valuationScore: number; // 0..40
  marketShare: number;
  shareScore: number; // 0..35
  reputation: number;
  reputationScore: number; // 0..25
  totalScore: number; // 0..100
  grade: 'S' | 'A' | 'B' | 'C';
  ipoApproved: boolean;
  summaryComment: string;
}

export interface AdPlan {
  id: string;
  name: string;
  monthlyCost: number;
  customerBoost: number;
  famePerMonth: number;
  requiredFame: number;
  requiredYear?: number;
  description: string;
}

export interface NewGamePlusCarryOver {
  playthroughCount: number;
  bonusCash: number;
  bonusFame: number;
  unlockedAchievements: string[];
  discoveredCombosByType: Partial<Record<CompanyTypeId, Record<string, DiscoveredCombo>>>;
  clearedTypes: CompanyTypeId[];
}

export interface GameState {
  version: number;
  companyType: CompanyTypeId;
  companyName: string;
  founderName: string;
  month: number;
  phase: GamePhase; // 改善1: 'decision' (paused) | 'developing' (45s realtime, or 22s in fast mode)
  monthElapsedSec: number; // 0..devDuration during developing phase
  devInterventionsLeft: number; // 改善2: max 2 per dev phase
  bugRisk: number; // 0.03..0.65 probability of release bug accident
  speed: GameSpeed;
  cash: number;
  customers: number;
  reputation: number;
  fame: number;
  retentionRate: number;
  stage: GameStageId;
  officeLevel: 1 | 2 | 3;
  overseasUnlocked: boolean;
  members: Member[];
  recruitedIds: string[];
  activeProjects: ActiveProject[];
  products: ReleasedProduct[];
  discoveredCombos: Record<string, DiscoveredCombo>;
  history: MonthlyRecord[];
  adPlanId: string;
  currentTrendAxisA: string;
  nextTrendAxisA: string;
  trendMonthsLeft: number;
  environment: MacroEnvironment;
  // 改善3: 2 named rival companies + 100% market share + news ticker
  competitors: Competitor[];
  playerMarketShare: number;
  industryNews: string;
  pendingCompetitorEffect: CompetitorTurnEffect | null;
  fundingRound: number;
  valuationPenalty: number;
  activeMilestone: FundingMilestone | null;
  pitchAvailableMonth: number;
  achievements: string[];
  seenEvents: string[];
  unlockedFameTiers: number[];
  // 修正2: 10-year long-term progression & post-clear fast mode
  unlockedYears: number[];
  lastMaOfferYear: number;
  majorCampaignActive: boolean;
  fastModeUnlocked: boolean;
  fastModeEnabled: boolean;
  hasCleared: boolean;
  exitType: 'ipo' | 'ma' | null;
  playthroughCount: number;
  tutorialStep: number;
  activeModal: ActiveModal;
  pendingEvent: GameEvent | null;
  pendingEventOutcome: PendingEventOutcome | null;
  pendingRelease: ReleasedProduct | null;
  pendingSettlement: MonthlyRecord | null;
  pendingQuarterly: MonthlyRecord[] | null;
  pendingAward: AwardResult | null;
  pendingAnnualUnlock: AnnualUnlockNotice | null;
  pendingIpoReview: IpoReviewResult | null;
  eventQueue: ActiveModal[];
  lastSavedAt: number;
  totalRevenueAccum: number;
  consecutiveProfitMonths: number;
  recentLog: string[];
}
