export type CompanyTypeId = 'saas' | 'food' | 'media' | 'ec';

export type MemberRole = 'maker' | 'presenter' | 'seller';

export type GameStageId = 'seed' | 'pmf' | 'growth' | 'expansion' | 'exit';

export type SynergyRank = 'god' | 'good' | 'normal' | 'mismatch';

export type GameSpeed = 1 | 2 | 4;

export type GamePhase = 'decision' | 'developing';

export type ScreenMode = 'title' | 'setup' | 'playing' | 'gameover';

export type ActiveView = 'office' | 'portfolio';

export type ActiveModal =
  | null
  | 'plan'
  | 'team'
  | 'recruit'
  | 'finance'
  | 'menu'
  | 'portfolio'
  | 'management'
  | 'encyclopedia'
  | 'help'
  | 'settings'
  | 'event'
  | 'release'
  | 'settlement'
  | 'quarterly'
  | 'pitch'
  | 'award'
  | 'annual_unlock'
  | 'ipo_review'
  | 'exit_offer'
  | 'approval'
  | 'weekly_report'
  | 'headhunt_join'
  | 'gameover';

export type DirectorPolicy = 'conservative' | 'balanced' | 'aggressive';

export type DirectorStyleId =
  | 'steady'
  | 'balanced'
  | 'challenger'
  | 'trend_hunter'
  | 'quality_first'
  | 'people_first';

export interface BusinessDirector {
  memberId: string;
  appointedMonth: number;
}

export interface DirectorMonthlyReport {
  month: number;
  businessId: string;
  businessName: string;
  directorName: string;
  directorStyleLabel: string;
  policy: DirectorPolicy;
  budgetCap: number;
  budgetSpent: number;
  plannedProjectName: string | null;
  planReason: string;
  hiredMemberName: string | null;
  adPlanChangedTo: string | null;
  budgetShortageNote: string | null;
  minorEventHandled: string | null;
  loyaltyWarning: string | null;
  freshnessAlert?: string | null;
  summaryLines: string[];
}

export type EconomyPhase = 'boom' | 'normal' | 'recession';

export interface EconomyCycleState {
  phase: EconomyPhase;
  monthsRemaining: number;
  nextPhase: EconomyPhase;
}

export interface BankLoan {
  id: string;
  lenderName: string;
  principal: number; // 万円
  remainingPrincipal: number; // 万円
  annualRate: number; // e.g. 0.036 = 3.6%
  termMonths: number;
  remainingMonths: number;
  monthlyPrincipal: number; // 万円/月
  startedMonth: number;
}

export interface BankLoanOffer {
  id: string;
  tier: 'small' | 'standard' | 'large';
  lenderName: string;
  label: string;
  amount: number; // 万円
  annualRate: number; // e.g. 0.036
  termMonths: number;
  monthlyPrincipal: number; // 万円/月
  firstMonthInterest: number; // 万円/月
  eligible: boolean;
  rejectReason?: string;
}

export interface AcquisitionMemberTemplate {
  name: string;
  role: MemberRole;
  skill: number;
  speed: number;
  salary: number;
  personality: PersonalityId;
  bio: string;
  appearance: PixelAppearance;
}

export interface AcquisitionCandidate {
  id: string;
  targetName: string;
  originLabel: string;
  type: CompanyTypeId;
  customers: number;
  reputation: number;
  retentionRate: number;
  estimatedMonthlyRevenue: number; // 万円/月（安定時・通常期の目安）
  basePrice: number; // 万円（通常期基準価格）
  integrationMonths: number; // 買収直後の統合摩擦期間（4〜5ヶ月）
  initialProductName: string;
  initialAxisAId: string;
  initialAxisBId: string;
  members: AcquisitionMemberTemplate[];
  createdMonth: number;
  expiresMonth: number;
}

export interface AcquisitionApprovalOffer {
  candidate: AcquisitionCandidate;
  finalPrice: number;
  economyPhase: EconomyPhase;
  economyPriceNote: string;
}

export interface AcquisitionApprovalPreview {
  targetName: string;
  originLabel: string;
  type: CompanyTypeId;
  price: number;
  customers: number;
  estimatedMonthlyRevenue: number;
  reputation: number;
  memberCount: number;
  integrationMonths: number;
  economyPhase: EconomyPhase;
  economyPriceNote: string;
}

export type ApprovalItemKind =
  | 'large_investment'
  | 'company_crisis'
  | 'director_loyalty_crisis'
  | 'bank_loan'
  | 'acquisition';

export interface ApprovalOption {
  id: string;
  label: string;
  hint: string;
  cashDelta?: number;
  reputationDelta?: number;
  customersDelta?: number;
  fameDelta?: number;
  loyaltyDelta?: number;
  officeLevelTarget?: 2 | 3;
  majorCampaignBoost?: boolean;
  directorLeave?: boolean;
  salaryRaise?: number;
  bankLoanOffer?: BankLoanOffer;
  acquisitionOffer?: AcquisitionApprovalOffer;
  customerLossPct?: number; // 全社危機などで顧客が割合減少する場合 (e.g. 0.08 = -8%)
  outcomeText: string;
}

export interface ApprovalQueueItem {
  id: string;
  kind: ApprovalItemKind;
  title: string;
  description: string;
  businessId?: string;
  businessName?: string;
  targetMemberId?: string;
  costAmount?: number;
  urgency: 'high' | 'normal';
  createdMonth: number;
  reasonBadge: string;
  acquisitionPreview?: AcquisitionApprovalPreview;
  options: ApprovalOption[];
}

export interface ApprovalOutcomeNotice {
  title: string;
  outcomeText: string;
  deltas: string[];
}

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
  hiringTier?: 'standard' | 'veteran';
  onboardingMonthsLeft?: number;
  onboardingTotalMonths?: number;
  isLegendary?: boolean;
  legendaryTitle?: string;
  customSpeechBubbles?: string[];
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

export interface LegendaryCandidate {
  id: string;
  name: string;
  title: string;
  role: MemberRole;
  skill: number;
  speed: number;
  salary: number; // 万円/月
  headhuntFee: number; // 万円（契約時の一時金）
  personality: PersonalityId;
  bio: string;
  appearance: PixelAppearance;
  rumorHint: string;
  unlockConditionLabel: string;
  minReputation: number; // 必要全社評判（未満だと断られる）
  joinHeadline: string;
  joinSpeech: string;
  rejectSpeech: string;
  customSpeechBubbles: string[];
}

export interface HeadhuntJoinNotice {
  candidateId: string;
  name: string;
  title: string;
  role: MemberRole;
  skill: number;
  speed: number;
  salary: number;
  headhuntFee: number;
  businessName: string;
  appearance: PixelAppearance;
  headline: string;
  speech: string;
  fameGain: number;
}

export interface HeadhuntRejectionNotice {
  candidateId: string;
  name: string;
  title: string;
  currentReputation: number;
  requiredReputation: number;
  message: string;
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
  isRenewal?: boolean; // Existing combo selected -> refreshes freshness to 100%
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
  freshness?: number; // 0..100 (100% fresh, gentle decay after grace period)
  lastRefreshedMonth?: number;
  isRenewal?: boolean;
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

export interface BusinessUnit {
  id: string;
  type: CompanyTypeId;
  name: string;
  isPrimary: boolean;
  openedMonth: number;
  customers: number;
  reputation: number; // 1.0..5.0
  retentionRate: number;
  officeLevel: 1 | 2 | 3;
  overseasUnlocked: boolean;
  members: Member[];
  activeProjects: ActiveProject[];
  products: ReleasedProduct[];
  discoveredCombos: Record<string, DiscoveredCombo>;
  adPlanId: string;
  currentTrendAxisA: string;
  nextTrendAxisA: string;
  trendMonthsLeft: number;
  competitors: Competitor[]; // 2 named rivals for primary business; [] for 2nd-4th businesses (simplified vs whole market)
  marketShare: number; // 1..88
  industryNews: string;
  pendingCompetitorEffect: CompetitorTurnEffect | null;
  accountsReceivable: number; // 売掛金（翌月入金予定）
  lastMonthRevenue: number;
  lastMonthProfit: number;
  lastMonthCashFlow: number;
  // 事業部長と自動経営
  director: BusinessDirector | null;
  directorPolicy: DirectorPolicy;
  monthlyBudgetCap: number; // 万円/月 (部長の任意支出ハードキャップ)
  delegationPaused: boolean; // trueで一時的に手動操作へ切替
  lastDirectorReport: DirectorMonthlyReport | null;
  // ターン制：当月の週次累計（月末決算で二重計上を防ぎつつ完全精算するための台帳）
  weeklyAccruedRecurringRev?: number;
  weeklyAccruedImmediateCash?: number;
  weeklyAccruedNewAR?: number;
  weeklyAccruedAdCost?: number;
  weeklyAccruedCustomerDelta?: number;
  directorAutoRanMonth?: number;
  directorWeeklyActionWeek?: number;
  // 買収（M&A）由来および統合摩擦（PMI）
  acquiredViaMa?: boolean;
  integrationMonthsLeft?: number;
  integrationTotalMonths?: number;
}

export interface WeeklyProjectProgressItem {
  businessId: string;
  businessName: string;
  projectName: string;
  prevProgress: number;
  nextProgress: number;
  deltaProgress: number;
  completed: boolean;
  isRenewal?: boolean;
}

export interface WeeklyBusinessLine {
  businessId: string;
  businessName: string;
  businessType: CompanyTypeId;
  weeklyRevenue: number;
  weeklyAdCost: number;
  customerDelta: number;
  customersAfter: number;
}

export interface WeeklyReport {
  month: number;
  startWeek: 1 | 2 | 3 | 4;
  endWeek: 1 | 2 | 3 | 4;
  weeksAdvanced: number;
  isMonthEnd: boolean;
  stopReason?: string | null;
  totalRevenue: number;
  totalAdCost: number;
  totalImmediateCashIn: number;
  totalNewReceivable: number;
  netCashDelta: number;
  totalCustomerDelta: number;
  businessLines: WeeklyBusinessLine[];
  projectProgress: WeeklyProjectProgressItem[];
  events: string[];
  releasedNames: string[];
  pendingApprovalCount: number;
  hasTriggeredEvent: boolean;
}

export interface BusinessPLRecord {
  businessId: string;
  businessName: string;
  businessType: CompanyTypeId;
  revenue: number;
  recurringRevenue: number;
  productRevenue: number;
  cogs: number;
  baseSalaries: number;
  socialInsurance: number;
  laborCost: number; // baseSalaries + socialInsurance
  adCost: number;
  rent: number;
  businessProfit: number; // revenue - cogs - laborCost - adCost - rent
  receivableCollected: number;
  newReceivable: number;
  cashChange: number;
  customers: number;
  reputation: number;
  marketShare: number;
  mediaReferralCustomers?: number; // メディア事業からの送客シナジー上乗せ
  brandCustomerMult?: number; // 全社ブランド集客倍率
}

export interface MonthlyRecord {
  month: number;
  revenue: number;
  recurringRevenue: number;
  productRevenue: number;
  salaries: number; // total laborCost (baseSalaries + socialInsurance) for compatibility
  baseSalaries?: number;
  socialInsurance?: number;
  rent: number;
  adCost: number;
  cogsAndInventory: number;
  netProfit: number; // 全社営業利益 (PL上の利益)
  cashChange?: number; // 当月の現金増減（売掛回収・新規売掛反映後）
  receivableCollected?: number;
  newReceivable?: number;
  endingReceivable?: number;
  businessPLs?: BusinessPLRecord[];
  burnRate: number; // >0 when cash is burning (monthly cash deficit), 0 when cash-flow positive
  endingCash: number;
  customers: number;
  reputation: number;
  retentionRate: number;
  fame: number;
  playerShare?: number;
  competitorShares?: { id: string; name: string; share: number }[];
  competitorHeadline?: string;
  competitorCustomerImpact?: number;
  directorReports?: DirectorMonthlyReport[];
  loanInterest?: number; // 支払利息（PL上の費用）
  loanPrincipalRepayment?: number; // 借入元本返済（費用ではなく現金減）
  endingDebt?: number; // 月末借入残高
  economyPhase?: EconomyPhase;
  totalMediaReferralCustomers?: number; // メディア送客シナジー合計
  companyBrandMultiplier?: number; // 全社ブランド集客倍率
  brandRecruitDiscountPct?: number; // 全社ブランド採用紹介費割引(%)
  scandalSpilloverNote?: string; // 不祥事・炎上の他事業への評判波及メモ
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
  founderEquityPct?: number;
  equityScoreDelta?: number;
  controlStatus?: 'majority' | 'veto' | 'minority';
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
  // Multi-Business Unit Architecture (事業制・第1段階)
  businesses: BusinessUnit[];
  activeBusinessId: string;
  activeView: ActiveView;
  migrationNotice: string | null;
  // Active-business mirrored fields (synced cleanly by syncActiveBusinessMirrors)
  companyType: CompanyTypeId;
  companyName: string;
  founderName: string;
  month: number;
  week: 1 | 2 | 3 | 4; // ターン制：1ヶ月＝4週間（W1..W4）
  phase: GamePhase; // ターン制では常時 'decision'（時間自動停止）
  monthElapsedSec: number; // 旧リアルタイム互換用（ターン制では0）
  devInterventionsLeft: number; // ターン制：1週間に1回まで（週送りで1にリセット）
  bugRisk: number; // 0.03..0.65 probability of release bug accident
  speed: GameSpeed;
  cash: number; // 全社共通の現金（1つの財布）
  customers: number; // 全社合計顧客数
  reputation: number; // 全社ブランド評判（事業加重平均）
  fame: number; // 全社知名度
  retentionRate: number;
  stage: GameStageId; // 全社ステージ
  officeLevel: 1 | 2 | 3;
  overseasUnlocked: boolean;
  members: Member[]; // 選択中事業のメンバー
  recruitedIds: string[]; // 全社で採用済みの候補ID
  activeProjects: ActiveProject[]; // 選択中事業の進行中企画
  products: ReleasedProduct[]; // 選択中事業のリリース済みプロダクト
  discoveredCombos: Record<string, DiscoveredCombo>; // 選択中事業の図鑑
  history: MonthlyRecord[]; // 全社月次決算（簡易PL＋キャッシュ推移）
  adPlanId: string;
  currentTrendAxisA: string;
  nextTrendAxisA: string;
  trendMonthsLeft: number;
  environment: MacroEnvironment;
  // 改善3: 2 named rival companies + 100% market share + news ticker (active business)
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
  pendingWeeklyReport: WeeklyReport | null;
  eventQueue: ActiveModal[];
  lastSavedAt: number;
  totalRevenueAccum: number;
  consecutiveProfitMonths: number;
  recentLog: string[];
  // 決裁キュー（重要事項のみ起案）
  approvalQueue: ApprovalQueueItem[];
  lastApprovalOutcome: ApprovalOutcomeNotice | null;
  // リアルな経営の簡略化（銀行融資・持株比率・景気サイクル）
  bankLoans: BankLoan[];
  founderEquityPct: number; // 創業者持株比率 (0..100%)
  economyCycle: EconomyCycleState;
  ipoControlOutcome?: 'owner_ipo' | 'board_led_ipo' | 'ma_exit' | null;
  // Synergy & Company-Wide Crisis (Phase 4D)
  lastCompanyCrisisMonth?: number;
  pendingScandalNote?: string | null;
  // Turn-based monthly deduplication guards (Phase 6B)
  lastApprovalGeneratedMonth?: number;
  monthlyEventIds?: string[];
  // 買収市場（M&A）
  acquisitionMarket?: AcquisitionCandidate[];
  lastAcquisitionMarketRefreshMonth?: number;
  // ヘッドハンティング（伝説級人材）
  pendingHeadhuntJoin?: HeadhuntJoinNotice | null;
  lastHeadhuntRejection?: HeadhuntRejectionNotice | null;
}
