export enum Realm {
  Strength = "Strength",
  Agility = "Agility",
  Constitution = "Constitution",
  Mind = "Mind",
}

export enum Difficulty {
  Easy = "Easy",
  Medium = "Medium",
  Hard = "Hard",
}

export enum QuestStatus {
  Pending = "pending",
  InProgress = "in_progress",
  Completed = "completed",
}

export enum TopicDifficulty {
  Easy = "Easy",
  Medium = "Medium",
  Hard = "Hard",
  SuperHard = "SuperHard",
}

export type DayOfWeek = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

export type QuickLogChoice = "plus" | "minus" | null;

export interface DailyQuickLog {
  date: string; // YYYY-MM-DD
  supplements: QuickLogChoice;
  diet: QuickLogChoice;
  sleep: QuickLogChoice;
}

export interface DailyBaseline {
  pushups: number;       // Default 40-100 range, e.g. 60
  squats: number;         // Default 40-100 range, e.g. 60
  legLifts: number;       // Default 20-50 range, e.g. 30
  stretchMinutes: number; // e.g. 15
  runMiles: number;       // e.g. 2
  bonusQuestCount: number;// 2-3 bonus longevity/discipline quests
}

export interface ModeFlags {
  vacationPaused: boolean;
  vacationUntil?: string | null; // ISO or YYYY-MM-DD
  fatigueProtocol: boolean;
  quietMode: boolean;
  freeWeightsEnabled: boolean; // Strength can expand beyond calisthenics when gym access is active
}

export interface PenaltyQuestState {
  active: boolean;
  tier: number; // 1..MAX_PENALTY_TIER (capped)
  title: string;
  target: string;
  stat: Realm;
  assignedDate: string; // YYYY-MM-DD
  missedCount: number;
}

export interface WorkoutExerciseItem {
  id: string;
  name: string;
  prescription: string; // e.g., "6x190, 5x140" or "5, 3, 2" or "5 min"
  completed: boolean;
  stat: Realm.Strength | Realm.Agility;
  xpReward: number;
  creditReward: number;
  xpPending?: boolean; // True if AI scaling failed; can retry later without losing item/check
}

export interface ScheduledWorkout {
  id: string;
  name: string; // e.g., "Pull"
  days: DayOfWeek[];
  exercises: WorkoutExerciseItem[];
  lastAiSyncError?: boolean;
}

export interface BodyweightEntry {
  id: string;
  date: string; // YYYY-MM-DD or ISO
  weightLbs: number;
  note?: string;
}

export interface StreakTrack {
  current: number;
  best: number;
  lastCompletedDate: string | null; // YYYY-MM-DD
  history: { date: string; completed: boolean }[];
}

export interface KnowledgeTopic {
  id: string;
  name: string;
  difficulty: TopicDifficulty;
  skillId: string;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  realm: Realm;
  knowledgeTopics: string[];
  xp_reward: number;
  credit_reward: number;
  difficulty: Difficulty;
  duration_est_min: number;
  status: QuestStatus;
  deadline?: string;
  penalty?: {
    type: "xp" | "credits";
    amount: number;
  };
  isDailyBaseline?: boolean;
  isMystery?: boolean;
  chain?: {
    current: number;
    total: number;
  };
  isBossQuest?: boolean;
  isWeeklyBoss?: boolean;
  source?: "google_calendar" | "github" | "user" | "ai_chatbot" | "ai_system";
}

export interface Skill {
  id: string;
  name: string;
  level: number;
  xp: number;
  xpToNextLevel: number;
  realm: Realm;
  priority: number; // 1 to 5
  isActive: boolean;
  xpScale: number;
}

export interface Arc {
  id: string;
  title: string;
  description: string;
  type: "Longevity" | "Fitness" | "Recovery" | "Custom";
  effects: string[];
  isGenerated?: boolean;
}

export interface StoreItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  category: "Buff" | "Utility" | "Reward";
  effect: {
    type: "XP_BOOST" | "STREAK_SAVER" | "QUEST_REROLL" | "INSTANT_STREAK" | "REAL_WORLD_REWARD";
    value?: number;
    duration?: number;
    realms?: Realm[];
  };
  isGenerated?: boolean;
}

export interface ActiveBuff {
  itemId: string;
  itemName: string;
  expiryTimestamp: number;
  effect: StoreItem["effect"];
}

export interface InventoryItem {
  itemId: string;
  quantity: number;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  isGenerated?: boolean;
}

export interface UserState {
  coreMission: string;
  longTermGoals: string;
  shortTermGoals: string;
  emergencyGoals: string;
  sideQuests: string;
}

export interface ActiveTimedQuest {
  title: string;
  realm: Realm;
  estimatedMinutes: number;
  startTime: string;
}

export interface User {
  name: string;
  rank?: string; // Retained optionally for backward-compatible saves; UI uses level_overall
  level_overall: number;
  xp_total: number;
  xpToNextLevel: number;
  stats: {
    [key in Realm]: number;
  };
  wallet: {
    credits: number;
    gems: number;
  };
  skill_tree: { [skill_id: string]: Skill };
  knowledgeBase: { [topic_id: string]: KnowledgeTopic };
  streaks: {
    daily_streak: number;
    lastQuestCompletionDate?: string | null;
    dailies?: StreakTrack;
    workouts?: StreakTrack;
    system?: StreakTrack;
  };
  dailyBaseline: DailyBaseline;
  modes: ModeFlags;
  quickLog: DailyQuickLog;
  activePenalty: PenaltyQuestState | null;
  scheduledWorkouts: ScheduledWorkout[];
  completedWorkoutExerciseIdsByDate: { [date: string]: string[] };
  bodyweightLog: BodyweightEntry[];
  activeArc: Arc | null;
  inventory: InventoryItem[];
  activeBuffs: ActiveBuff[];
  questsCompleted: number;
  bossQuestsCompleted: number;
  unlockedBadges: string[];
  staked_credits: number;
  stakedBuffs: { [itemId: string]: number };
  lastWeeklyBossDate?: string | null;
  state: UserState;
  completedMajorGoals?: MajorGoal[];
  activeTimedQuest?: ActiveTimedQuest | null;
}

export interface StoryLogEntry {
  id: string;
  date: string;
  title: string;
  narrative: string;
}

export interface SystemMessage {
  id: string;
  text: string;
  timestamp: string;
  type: "info" | "warning" | "system" | "reward";
}

export interface Integration {
  id: string;
  name: string;
  connected: boolean;
  description: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  sender: "user" | "ai";
  timestamp: string;
}

export interface WeeklyProgress {
  day: string;
  xp: number;
}

export interface ActivityData {
  date: string; // YYYY-MM-DD
  skillId: string;
  xp: number;
}

export interface MajorGoal {
  id: string;
  title: string;
  description: string;
  type: "Siege" | "Forge" | "Gauntlet" | "Protocol";
  deadline: string;
  xp_reward: number;
  credit_reward: number;
  syllabus?: string;
  skillId?: string;
  penalty?: {
    type: "xp" | "credits";
    amount: number;
  };
}

export interface JournalEntry {
  id: string;
  majorGoalId: string;
  majorGoalTitle: string;
  reflectionText: string;
  generatedChecklistQuestIds: string[];
  timestamp: string;
}

export interface RewardNotification {
  id: string;
  type: "xp" | "credits";
  originalAmount: number;
  finalAmount: number;
}

export interface AiSkillRecommendation {
  name: string;
  realm: Realm;
  reason: string;
}

export interface AiTopicRecommendation {
  name: string;
  skillId: string;
  reason: string;
}

export interface AiRecommendations {
  skills: AiSkillRecommendation[];
  topics: AiTopicRecommendation[];
}

export type SyncStatus = "idle" | "syncing" | "synced" | "error";
