import React from 'react';
import {
  User,
  Skill,
  Realm,
  Quest,
  Difficulty,
  QuestStatus,
  StoryLogEntry,
  Integration,
  Arc,
  KnowledgeTopic,
  TopicDifficulty,
  SystemMessage,
  StoreItem,
  Badge,
  WeeklyProgress,
  ActivityData,
  MajorGoal,
  JournalEntry,
} from './types';
import {
  Award,
  Star,
  Crown,
  Swords,
  Target,
  BrainCircuit,
  Heart,
  Zap,
  Sparkles,
  Coins,
  ShieldCheck,
  TrendingUp,
  ClipboardList,
  BookMarked,
  Shield,
  RefreshCw,
  ChevronsUp,
  Gift,
  FlaskConical,
  Milestone,
  BookOpen,
  Repeat,
  BookText,
  Timer,
} from 'lucide-react';

export const ICON_MAP: { [key: string]: React.ElementType } = {
  Award,
  Star,
  Crown,
  Swords,
  Target,
  BrainCircuit,
  Heart,
  Zap,
  Sparkles,
  Coins,
  ShieldCheck,
  TrendingUp,
  ClipboardList,
  BookMarked,
  Shield,
  RefreshCw,
  ChevronsUp,
  Gift,
  FlaskConical,
  Milestone,
  BookOpen,
  Repeat,
  BookText,
  Timer,
};

export const TOPIC_XP_MAP: { [key in TopicDifficulty]: number } = {
  [TopicDifficulty.Easy]: 25,
  [TopicDifficulty.Medium]: 50,
  [TopicDifficulty.Hard]: 100,
  [TopicDifficulty.SuperHard]: 200,
};

const skillXpThresholdCache = new Map<string, number>();
export const getXpThresholdForSkillLevel = (level: number, xpScale: number = 1.0): number => {
  const cacheKey = `${level}-${xpScale}`;
  if (skillXpThresholdCache.has(cacheKey)) {
    return skillXpThresholdCache.get(cacheKey)!;
  }
  if (level <= 1) return Math.floor(100 * xpScale);

  const threshold = Math.floor(getXpThresholdForSkillLevel(level - 1, xpScale) * 1.2);
  skillXpThresholdCache.set(cacheKey, threshold);
  return threshold;
};

export const getTotalXpForSkill = (skill: Skill): number => {
  let total = 0;
  for (let i = 1; i < skill.level; i++) {
    total += getXpThresholdForSkillLevel(i, skill.xpScale);
  }
  total += skill.xp;
  return total;
};

export const SKILL_DEFINITIONS: Omit<Skill, 'level' | 'xp' | 'xpToNextLevel'>[] = [
  { id: 'calisthenics_base', name: 'Calisthenics Foundation', realm: Realm.Strength, priority: 5, isActive: true, xpScale: 1.0 },
  { id: 'relative_strength', name: 'Relative Strength', realm: Realm.Strength, priority: 4, isActive: true, xpScale: 1.2 },
  { id: 'aerobic_engine', name: 'Aerobic Engine & VO2', realm: Realm.Agility, priority: 5, isActive: true, xpScale: 1.0 },
  { id: 'joint_mobility', name: 'Mobility & Elasticity', realm: Realm.Agility, priority: 4, isActive: true, xpScale: 1.0 },
  { id: 'longevity_nutrition', name: 'Longevity Nutrition', realm: Realm.Constitution, priority: 5, isActive: true, xpScale: 1.0 },
  { id: 'sleep_recovery', name: 'Sleep & Recovery', realm: Realm.Constitution, priority: 5, isActive: true, xpScale: 1.1 },
  { id: 'supplement_protocol', name: 'Supplement Adherence', realm: Realm.Constitution, priority: 4, isActive: true, xpScale: 1.0 },
  { id: 'stress_resilience', name: 'Stress & Cold Resilience', realm: Realm.Mind, priority: 4, isActive: true, xpScale: 1.1 },
  { id: 'mental_clarity', name: 'Focus & Impulse Control', realm: Realm.Mind, priority: 4, isActive: true, xpScale: 1.1 },
];

const initialSkillTree: { [skill_id: string]: Skill } = {};
SKILL_DEFINITIONS.forEach(skillDef => {
  initialSkillTree[skillDef.id] = {
    ...skillDef,
    level: 1,
    xp: 0,
    xpToNextLevel: getXpThresholdForSkillLevel(1, skillDef.xpScale),
  };
});

const INITIAL_KNOWLEDGE_BASE: { [topic_id: string]: KnowledgeTopic } = {
  'str_1': { id: 'str_1', name: 'Strict Push-Up & Squat Mechanics', skillId: 'calisthenics_base', difficulty: TopicDifficulty.Easy },
  'str_2': { id: 'str_2', name: 'Core & Leg Lift Control', skillId: 'relative_strength', difficulty: TopicDifficulty.Easy },
  'agi_1': { id: 'agi_1', name: '2-Mile Steady Aerobic Pace', skillId: 'aerobic_engine', difficulty: TopicDifficulty.Easy },
  'agi_2': { id: 'agi_2', name: 'Daily Hip, Thoracic & Ankle Mobility', skillId: 'joint_mobility', difficulty: TopicDifficulty.Easy },
  'con_1': { id: 'con_1', name: 'Whole-Food Longevity Staples', skillId: 'longevity_nutrition', difficulty: TopicDifficulty.Easy },
  'con_2': { id: 'con_2', name: 'Consistent Sleep Window & Wind-Down', skillId: 'sleep_recovery', difficulty: TopicDifficulty.Easy },
  'con_3': { id: 'con_3', name: 'Daily Supplement Consistency', skillId: 'supplement_protocol', difficulty: TopicDifficulty.Easy },
  'mnd_1': { id: 'mnd_1', name: 'Cold Exposure & Calm Under Pressure', skillId: 'stress_resilience', difficulty: TopicDifficulty.Easy },
  'mnd_2': { id: 'mnd_2', name: 'Evening Screen Boundaries', skillId: 'mental_clarity', difficulty: TopicDifficulty.Easy },
};

export const LONGEVITY_ARC: Arc = {
  id: 'longevity_arc_core',
  title: 'Biological Optimization Protocol',
  description: 'Prioritize long-term healthspan, sleep consistency, daily calisthenics, and sustainable habits around family life.',
  type: 'Longevity',
  effects: ['Constitution passive spillover active', 'High-leverage calisthenics dailies', 'Zero burnout over multi-hour sessions'],
};

export const RESILIENCE_ARC: Arc = {
  id: 'resilience_arc_sprint',
  title: 'Aerobic & Discipline Sprint',
  description: 'Sharpen aerobic endurance, mobility, and cold/impulse discipline with minimal schedule friction.',
  type: 'Fitness',
  effects: ['Consistent 2-mile run & mobility focus', 'Penalty zone enforcement active', 'Steady family-compatible pacing'],
};

export const ALL_ARCS: Arc[] = [LONGEVITY_ARC, RESILIENCE_ARC];

const todayIsoDate = new Date().toISOString().split('T')[0];

export const INITIAL_USER: User = {
  name: 'Shane',
  level_overall: 1,
  xp_total: 0,
  xpToNextLevel: 130,
  stats: {
    [Realm.Strength]: 10,
    [Realm.Agility]: 10,
    [Realm.Constitution]: 12,
    [Realm.Mind]: 10,
  },
  wallet: {
    credits: 100,
    gems: 5,
  },
  skill_tree: initialSkillTree,
  knowledgeBase: INITIAL_KNOWLEDGE_BASE,
  streaks: {
    daily_streak: 0,
    lastQuestCompletionDate: null,
    dailies: { current: 0, best: 0, lastCompletedDate: null, history: [] },
    workouts: { current: 0, best: 0, lastCompletedDate: null, history: [] },
    system: { current: 0, best: 0, lastCompletedDate: null, history: [] },
  },
  dailyBaseline: {
    pushups: 60,
    squats: 60,
    legLifts: 30,
    stretchMinutes: 15,
    runMiles: 2,
    bonusQuestCount: 2,
  },
  modes: {
    vacationPaused: false,
    vacationUntil: null,
    fatigueProtocol: false,
    quietMode: false,
    freeWeightsEnabled: false,
  },
  quickLog: {
    date: todayIsoDate,
    supplements: null,
    diet: null,
    sleep: null,
  },
  activePenalty: null,
  scheduledWorkouts: [],
  completedWorkoutExerciseIdsByDate: {},
  bodyweightLog: [],
  activeArc: LONGEVITY_ARC,
  inventory: [],
  activeBuffs: [],
  questsCompleted: 0,
  bossQuestsCompleted: 0,
  unlockedBadges: [],
  staked_credits: 0,
  stakedBuffs: {},
  lastWeeklyBossDate: null,
  completedMajorGoals: [],
  activeTimedQuest: null,
  state: {
    coreMission:
      'Maximize healthspan, longevity, strength, aerobic capacity, sleep quality, and mental resilience with high-leverage daily habits that fit family life.',
    longTermGoals: 'Maintain high cardiovascular fitness, durable joints, clean biomarkers, and calm emotional baseline for decades.',
    shortTermGoals: 'Lock in daily push-ups, squats, leg lifts, stretching, 2-mile run, supplements, clean
