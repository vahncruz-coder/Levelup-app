import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  User,
  Quest,
  StoryLogEntry,
  Integration,
  Realm,
  Arc,
  SystemMessage,
  TopicDifficulty,
  StoreItem,
  QuestStatus,
  Difficulty,
  ChatMessage,
  Badge,
  Skill,
  WeeklyProgress,
  KnowledgeTopic,
  ActivityData,
  MajorGoal,
  ActiveBuff,
  RewardNotification,
  UserState,
  AiRecommendations,
  SyncStatus,
  JournalEntry,
  ActiveTimedQuest,
  DailyQuickLog,
  QuickLogChoice,
  DayOfWeek,
  ScheduledWorkout,
  WorkoutExerciseItem,
  BodyweightEntry,
  StreakTrack,
  PenaltyQuestState,
  DailyBaseline,
  ModeFlags,
} from './types';
import {
  INITIAL_USER,
  INITIAL_QUESTS,
  INITIAL_STORY_LOG,
  INITIAL_INTEGRATIONS,
  INITIAL_SYSTEM_MESSAGES,
  STORE_ITEMS,
  ALL_ARCS,
  BADGE_DEFINITIONS,
  INITIAL_WEEKLY_PROGRESS,
  INITIAL_ACTIVITY_DATA,
  INITIAL_MAJOR_GOALS,
  getXpThresholdForSkillLevel,
  TOPIC_XP_MAP,
  getTotalXpForSkill,
  INITIAL_JOURNAL_ENTRIES,
} from './constants';
import Header from './components/Header';
import Dashboard from './components/Dashboard';
import SkillTree from './components/SkillTree';
import StoryLog from './components/StoryLog';
import Analytics from './components/Analytics';
import Store from './components/Store';
import Staking from './components/Staking';
import Inventory from './components/Inventory';
import SettingsModal from './components/SettingsModal';
import LevelUpAnimation from './components/LevelUpAnimation';
import Chatbot from './components/Chatbot';
import Badges from './components/Badges';
import SystemLog from './components/SystemLog';
import Menu from './components/Menu';
import Journal from './components/Journal';
import Timer from './components/Timer';
import SystemMechanics from './components/SystemMechanics';
import AddQuestModal from './components/AddQuestModal';
import AddEditSkillModal from './components/AddEditSkillModal';
import AddEditTopicModal from './components/AddEditTopicModal';
import AddBulkTopicsModal from './components/AddBulkTopicsModal';
import AddEditMajorGoalModal from './components/AddEditMajorGoalModal';
import SyllabusBreakdownModal from './components/SyllabusBreakdownModal';
import BulkAddMajorGoalsModal from './components/BulkAddMajorGoalsModal';
import AddEditArcModal from './components/AddEditArcModal';
import RewardToast from './components/RewardToast';
import AddEditBadgeModal from './components/AddEditBadgeModal';
import AddStoreItemModal from './components/AddStoreItemModal';
import RecommendationsModal from './components/RecommendationsModal';
import EnterApiKeyModal from './components/EnterApiKeyModal';
import NameEntryModal from './components/NameEntryModal';
import {
  generateDailyQuests,
  getAiChatResponseAndActions,
  generateKnowledgeTopics,
  generateTopicsFromSyllabus,
  generateBadge,
  generateRecommendations,
  generateJournalChecklist,
  scaleScheduledWorkoutWithAi,
} from './services/geminiService';
import { getUpcomingEvents, formatEventsForPrompt } from './services/googleCalendarService';
import { getRecentActivity, formatActivityForPrompt as formatGithubActivityForPrompt } from './services/githubService';
import { motion, AnimatePresence } from 'framer-motion';
import { Dna, Package, BotMessageSquare, LayoutDashboard, MoreHorizontal, BarChart3 } from 'lucide-react';

type View =
  | 'dashboard'
  | 'stats'
  | 'skill_tree'
  | 'chatbot'
  | 'inventory'
  | 'more'
  | 'store'
  | 'staking'
  | 'system_log'
  | 'analytics'
  | 'story_log'
  | 'badges'
  | 'journal'
  | 'timer'
  | 'system_mechanics';

const SAVE_DATA_PREFIX = 'levelUpAwakeningSaveData_';
const PROFILE_PIC_PREFIX = 'levelUpAwakeningProfilePic_';
const LOCAL_USER_ID = 'local_user';
const MAX_PENALTY_TIER = 4;

const createEmptyStreakTrack = (current = 0, lastCompletedDate: string | null = null): StreakTrack => ({
  current,
  best: current,
  lastCompletedDate,
  history: [],
});

const sanitizeRealm = (realm: any): Realm => {
  if (realm === Realm.Strength || realm === 'Strength' || realm === 'Body') return Realm.Strength;
  if (realm === Realm.Agility || realm === 'Agility' || realm === 'Creation') return Realm.Agility;
  if (realm === Realm.Constitution || realm === 'Constitution' || realm === 'Spirit') return Realm.Constitution;
  return Realm.Mind;
};

const getTodayKey = (date: Date): string => date.toISOString().split('T')[0];

const getDayOfWeekKey = (date: Date): DayOfWeek => {
  const days: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[date.getDay()];
};

const buildPenaltyQuestForTier = (tier: number, assignedDate: string): PenaltyQuestState => {
  const clampedTier = Math.max(1, Math.min(MAX_PENALTY_TIER, tier));
  const penaltyOptions: Record<number, { title: string; target: string; stat: Realm }> = {
    1: { title: 'PENALTY ZONE // TIER 1', target: '2-Min Cold Shower or 25 Burpees', stat: Realm.Mind },
    2: { title: 'PENALTY ZONE // TIER 2', target: '3-Min Cold Shower + 40 Burpees', stat: Realm.Strength },
    3: { title: 'PENALTY ZONE // TIER 3', target: '4-Min Cold Shower + No Screen Time After 8 PM', stat: Realm.Mind },
    4: { title: 'PENALTY ZONE // TIER 4 (CAP)', target: '5-Min Cold Shower + 60 Burpees + Zero Late Screens', stat: Realm.Constitution },
  };
  const chosen = penaltyOptions[clampedTier] || penaltyOptions[1];
  return {
    active: true,
    tier: clampedTier,
    title: chosen.title,
    target: chosen.target,
    stat: chosen.stat,
    assignedDate,
    missedCount: clampedTier,
  };
};

const migrateLoadedState = (loadedState: any): any => {
  if (!loadedState) return undefined;
  const rawUser = loadedState.user || INITIAL_USER;
  const todayStr = new Date().toISOString().split('T')[0];

  const migratedStats: { [key in Realm]: number } = {
    [Realm.Strength]: rawUser.stats?.[Realm.Strength] ?? rawUser.stats?.Body ?? INITIAL_USER.stats[Realm.Strength],
    [Realm.Agility]: rawUser.stats?.[Realm.Agility] ?? rawUser.stats?.Creation ?? INITIAL_USER.stats[Realm.Agility],
    [Realm.Constitution]: rawUser.stats?.[Realm.Constitution] ?? rawUser.stats?.Spirit ?? INITIAL_USER.stats[Realm.Constitution],
    [Realm.Mind]: rawUser.stats?.[Realm.Mind] ?? rawUser.stats?.Mind ?? INITIAL_USER.stats[Realm.Mind],
  };

  const migratedSkillTree: { [skill_id: string]: Skill } = {};
  const sourceSkills = rawUser.skill_tree || INITIAL_USER.skill_tree;
  for (const skillId in sourceSkills) {
    const s = sourceSkills[skillId];
    migratedSkillTree[skillId] = {
      ...s,
      realm: sanitizeRealm(s.realm),
    };
  }

  const defaults: Partial<User> = {
    completedMajorGoals: [],
    activeBuffs: [],
    unlockedBadges: [],
    inventory: [],
    stakedBuffs: {},
    activeTimedQuest: null,
    dailyBaseline: {
      ...INITIAL_USER.dailyBaseline,
      ...(rawUser.dailyBaseline || {}),
    },
    modes: {
      ...INITIAL_USER.modes,
      ...(rawUser.modes || {}),
    },
    quickLog: rawUser.quickLog?.date === todayStr
      ? rawUser.quickLog
      : { date: todayStr, supplements: null, diet: null, sleep: null },
    activePenalty: rawUser.activePenalty || null,
    scheduledWorkouts: Array.isArray(rawUser.scheduledWorkouts) ? rawUser.scheduledWorkouts : [],
    completedWorkoutExerciseIdsByDate: rawUser.completedWorkoutExerciseIdsByDate || {},
    bodyweightLog: Array.isArray(rawUser.bodyweightLog) ? rawUser.bodyweightLog : [],
    streaks: {
      daily_streak: rawUser.streaks?.daily_streak ?? 0,
      lastQuestCompletionDate: rawUser.streaks?.lastQuestCompletionDate ?? null,
      dailies: rawUser.streaks?.dailies || createEmptyStreakTrack(rawUser.streaks?.daily_streak ?? 0, rawUser.streaks?.lastQuestCompletionDate ?? null),
      workouts: rawUser.streaks?.workouts || createEmptyStreakTrack(0, null),
      system: rawUser.streaks?.system || createEmptyStreakTrack(0, null),
    },
  };

  const migratedUser: User = {
    ...INITIAL_USER,
    ...rawUser,
    ...defaults,
    stats: migratedStats,
    skill_tree: migratedSkillTree,
    activeArc: rawUser.activeArc || INITIAL_USER.activeArc,
  };

  const migratedQuests: Quest[] = Array.isArray(loadedState.quests)
    ? loadedState.quests.map((q: Quest) => ({ ...q, realm: sanitizeRealm(q.realm) }))
    : INITIAL_QUESTS;

  return {
    ...loadedState,
    user: migratedUser,
    quests: migratedQuests,
  };
};

const loadUser = (userId: string) => {
  try {
    const serializedState = localStorage.getItem(`${SAVE_DATA_PREFIX}${userId}`);
    if (serializedState === null) return null;
    return migrateLoadedState(JSON.parse(serializedState));
  } catch (err) {
    console.error('Could not load state from localStorage', err);
    return null;
  }
};

const xpThresholdCache = new Map<number, number>();
const getXpThresholdForLevel = (level: number): number => {
  if (xpThresholdCache.has(level)) {
    return xpThresholdCache.get(level)!;
  }
  if (level <= 1) return 130;
  const threshold = Math.floor(getXpThresholdForLevel(level - 1) * 1.5);
  xpThresholdCache.set(level, threshold);
  return threshold;
};

const calculateXpForNextNLevels = (startLevel: number, n: number): number => {
  let totalXp = 0;
  for (let i = 0; i < n; i++) {
    totalXp += getXpThresholdForLevel(startLevel + i);
  }
  return totalXp;
};

const recalculateSkillTree = (
  currentSkillTree: { [id: string]: Skill },
  currentKnowledgeBase: { [id: string]: KnowledgeTopic }
): { [id: string]: Skill } => {
  const newSkillTree = JSON.parse(JSON.stringify(currentSkillTree));
  const topicsBySkill = (Object.values(currentKnowledgeBase) as KnowledgeTopic[]).reduce((acc, topic) => {
    if (!acc[topic.skillId]) acc[topic.skillId] = [];
    acc[topic.skillId].push(topic);
    return acc;
  }, {} as Record<string, KnowledgeTopic[]>);

  for (const skillId in newSkillTree) {
    const skill = newSkillTree[skillId];
    const skillTopics = topicsBySkill[skillId] || [];
    const totalXp = skillTopics.reduce((sum, topic) => sum + (TOPIC_XP_MAP[topic.difficulty] || 0), 0);

    let remainingXp = totalXp;
    let newLevel = 1;
    let xpForNextLevel = getXpThresholdForSkillLevel(1, skill.xpScale);

    while (remainingXp >= xpForNextLevel) {
      remainingXp -= xpForNextLevel;
      newLevel++;
      xpForNextLevel = getXpThresholdForSkillLevel(newLevel, skill.xpScale);
    }

    newSkillTree[skillId] = {
      ...skill,
      level: newLevel,
      xp: Math.floor(remainingXp),
      xpToNextLevel: xpForNextLevel,
    };
  }
  return newSkillTree;
};

const recordStreakCompletion = (track: StreakTrack | undefined, todayStr: string, paused: boolean): StreakTrack => {
  const base = track || createEmptyStreakTrack(0, null);
  if (paused) return base;
  if (base.lastCompletedDate === todayStr) return base;

  const nextCurrent = base.current + 1;
  const nextBest = Math.max(base.best, nextCurrent);
  const filteredHistory = base.history.filter(h => h.date !== todayStr);
  return {
    current: nextCurrent,
    best: nextBest,
    lastCompletedDate: todayStr,
    history: [...filteredHistory.slice(-29), { date: todayStr, completed: true }],
  };
};

const App: React.FC = () => {
  const [userPicture, setUserPicture] = useState<string | null>(() => localStorage.getItem(`${PROFILE_PIC_PREFIX}${LOCAL_USER_ID}`) || null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const saveTimeoutRef = useRef<number | null>(null);
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem('googleAiApiKey') || '');
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(!localStorage.getItem('googleAiApiKey'));
  const [isNameEntryModalOpen, setIsNameEntryModalOpen] = useState(false);

  const [user, _setUser] = useState<User>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.user || INITIAL_USER;
  });
  const [quests, setQuests] = useState<Quest[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.quests || INITIAL_QUESTS;
  });
  const [storyLog, setStoryLog] = useState<StoryLogEntry[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.storyLog || INITIAL_STORY_LOG;
  });
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.journalEntries || INITIAL_JOURNAL_ENTRIES;
  });
  const [weeklyProgress, setWeeklyProgress] = useState<WeeklyProgress[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.weeklyProgress || INITIAL_WEEKLY_PROGRESS;
  });
  const [activityLog, setActivityLog] = useState<ActivityData[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.activityLog || INITIAL_ACTIVITY_DATA;
  });
  const [systemMessages, setSystemMessages] = useState<SystemMessage[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.systemMessages || INITIAL_SYSTEM_MESSAGES;
  });
  const [integrations, setIntegrations] = useState<Integration[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.integrations || INITIAL_INTEGRATIONS;
  });
  const [storeItems, setStoreItems] = useState<StoreItem[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.storeItems || STORE_ITEMS;
  });
  const [allArcs, setAllArcs] = useState<Arc[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.allArcs || ALL_ARCS;
  });
  const [activeArcId, setActiveArcId] = useState<string | null>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.activeArcId || INITIAL_USER.activeArc?.id || null;
  });
  const [allBadges, setAllBadges] = useState<Badge[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.allBadges || BADGE_DEFINITIONS;
  });
  const [view, setView] = useState<View>('dashboard');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLoadingQuests, setIsLoadingQuests] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastLootboxClaim, setLastLootboxClaim] = useState<string | null>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.lastLootboxClaim || null;
  });

  useEffect(() => {
    if (user.name === 'Awakened' || user.name === 'Player') {
      setIsNameEntryModalOpen(true);
    }
  }, [user.name]);

  const handleSaveName = (newName: string) => {
    setUser(prev => ({ ...prev, name: newName.trim() || 'Shane' }));
    setIsNameEntryModalOpen(false);
  };

  const [levelUpData, setLevelUpData] = useState<{ level: number; rank: string } | null>(null);
  const previousLevel = useRef<number>(user.level_overall);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.chatHistory || [];
  });
  const [isChatbotLoading, setIsChatbotLoading] = useState(false);
  const [isAddQuestModalOpen, setIsAddQuestModalOpen] = useState(false);

  const [isSkillModalOpen, setIsSkillModalOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<Skill | null>(null);
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<KnowledgeTopic | null>(null);
  const [defaultSkillForTopic, setDefaultSkillForTopic] = useState<string | undefined>();
  const [isBulkAddModalOpen, setIsBulkAddModalOpen] = useState(false);
  const [skillForBulkAdd, setSkillForBulkAdd] = useState<Skill | null>(null);

  const [majorGoals, setMajorGoals] = useState<MajorGoal[]>(() => {
    const localData = loadUser(LOCAL_USER_ID);
    return localData?.majorGoals || INITIAL_MAJOR_GOALS;
  });
  const [isMajorGoalModalOpen, setIsMajorGoalModalOpen] = useState(false);
  const [editingMajorGoal, setEditingMajorGoal] = useState<MajorGoal | null>(null);
  const [isBulkGoalModalOpen, setIsBulkGoalModalOpen] = useState(false);

  const [isBreakdownModalOpen, setIsBreakdownModalOpen] = useState(false);
  const [goalForBreakdown, setGoalForBreakdown] = useState<MajorGoal | null>(null);
  const [generatedTopics, setGeneratedTopics] = useState<string[]>([]);
  const [isGeneratingTopics, setIsGeneratingTopics] = useState(false);

  const [isArcModalOpen, setIsArcModalOpen] = useState(false);
  const [editingArc, setEditingArc] = useState<Arc | null>(null);
  const [rewardNotifications, setRewardNotifications] = useState<RewardNotification[]>([]);

  const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);
  const [editingBadge, setEditingBadge] = useState<Badge | null>(null);

  const [isStoreItemModalOpen, setIsStoreItemModalOpen] = useState(false);
  const [editingStoreItem, setEditingStoreItem] = useState<StoreItem | null>(null);

  const [isRecommendationsModalOpen, setIsRecommendationsModalOpen] = useState(false);
  const [aiRecommendations, setAiRecommendations] = useState<AiRecommendations | null>(null);
  const [isGeneratingRecommendations, setIsGeneratingRecommendations] = useState(false);

  const [timeOffsetInHours, setTimeOffsetInHours] = useState(0);

  const setStateFromData = useCallback((data: any) => {
    const migrated = migrateLoadedState(data);
    _setUser(migrated.user || INITIAL_USER);
    setQuests(migrated.quests || INITIAL_QUESTS);
    setStoryLog(migrated.storyLog || INITIAL_STORY_LOG);
    setJournalEntries(migrated.journalEntries || INITIAL_JOURNAL_ENTRIES);
    setWeeklyProgress(migrated.weeklyProgress || INITIAL_WEEKLY_PROGRESS);
    setActivityLog(migrated.activityLog || INITIAL_ACTIVITY_DATA);
    setSystemMessages(migrated.systemMessages || INITIAL_SYSTEM_MESSAGES);
    setIntegrations(migrated.integrations || INITIAL_INTEGRATIONS);
    setStoreItems(migrated.storeItems || STORE_ITEMS);
    setAllArcs(migrated.allArcs || ALL_ARCS);
    setActiveArcId(migrated.activeArcId || INITIAL_USER.activeArc?.id || null);
    setAllBadges(migrated.allBadges || BADGE_DEFINITIONS);
    setMajorGoals(migrated.majorGoals || INITIAL_MAJOR_GOALS);
    setLastLootboxClaim(migrated.lastLootboxClaim || null);
    setChatHistory(migrated.chatHistory || []);
  }, []);

  const handleSaveApiKey = useCallback((newKey: string) => {
    localStorage.setItem('googleAiApiKey', newKey);
    setApiKey(newKey);
    setIsApiKeyModalOpen(false);
    setSystemMessages(prev => [{ id: `apikey-saved-${Date.now()}`, text: 'System API key configured.', timestamp: 'Now', type: 'system' }, ...prev]);
  }, []);

  const handleProfilePictureChange = useCallback((dataUrl: string | null) => {
    if (dataUrl) {
      localStorage.setItem(`${PROFILE_PIC_PREFIX}${LOCAL_USER_ID}`, dataUrl);
    } else {
      localStorage.removeItem(`${PROFILE_PIC_PREFIX}${LOCAL_USER_ID}`);
    }
    setUserPicture(dataUrl);
  }, []);

  // Autosave to localStorage on state change
  useEffect(() => {
    const stateToSave = {
      user,
      quests,
      storyLog,
      weeklyProgress,
      activityLog,
      systemMessages,
      integrations,
      storeItems,
      allArcs,
      activeArcId,
      allBadges,
      majorGoals,
      lastLootboxClaim,
      chatHistory,
      journalEntries,
    };

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = window.setTimeout(() => {
      setSyncStatus('syncing');
      try {
        const serializedState = JSON.stringify(stateToSave);
        localStorage.setItem(`${SAVE_DATA_PREFIX}${LOCAL_USER_ID}`, serializedState);
        setSyncStatus('synced');
        setTimeout(() => setSyncStatus('idle'), 1200);
      } catch (err) {
        console.error('Could not save state to localStorage', err);
        setSyncStatus('error');
      }
    }, 600);
  }, [
    user,
    quests,
    storyLog,
    weeklyProgress,
    activityLog,
    systemMessages,
    integrations,
    storeItems,
    allArcs,
    activeArcId,
    allBadges,
    majorGoals,
    lastLootboxClaim,
    chatHistory,
    journalEntries,
  ]);

  const setUser = useCallback((newUserOrFn: React.SetStateAction<User>) => {
    _setUser(currentUser => {
      const next = typeof newUserOrFn === 'function' ? newUserOrFn(currentUser) : newUserOrFn;
      const sanitized: User = {
        ...next,
        wallet: {
          ...next.wallet,
          credits: Math.max(0, next.wallet.credits),
          gems: Math.max(0, next.wallet.gems),
        },
      };

      let skillsChanged = false;
      const sanitizedSkillTree = { ...sanitized.skill_tree };
      for (const skillId in sanitizedSkillTree) {
        if (sanitizedSkillTree[skillId].xp < 0) {
          sanitizedSkillTree[skillId] = { ...sanitizedSkillTree[skillId], xp: 0 };
          skillsChanged = true;
        }
      }
      if (skillsChanged) {
        sanitized.skill_tree = sanitizedSkillTree;
      }
      return sanitized;
    });
  }, []);

  const handleResetData = useCallback(() => {
    if (window.confirm('Reset all System data to defaults? This cannot be undone.')) {
      localStorage.removeItem(`${SAVE_DATA_PREFIX}${LOCAL_USER_ID}`);
      localStorage.removeItem(`${PROFILE_PIC_PREFIX}${LOCAL_USER_ID}`);
      window.location.reload();
    }
  }, []);

  const getCurrentDate = useCallback(() => {
    const date = new Date();
    const timeOffsetMilliseconds = timeOffsetInHours * 60 * 60 * 1000;
    return new Date(date.getTime() + timeOffsetMilliseconds);
  }, [timeOffsetInHours]);

  const getFutureDateWithOffset = useCallback((currentDate: Date, hours: number): Date => {
    const newDate = new Date(currentDate);
    newDate.setHours(newDate.getHours() + hours);
    return newDate;
  }, []);

  // Reset Quick-Log if calendar day rolls over
  useEffect(() => {
    const todayStr = getTodayKey(getCurrentDate());
    if (user.quickLog?.date !== todayStr) {
      setUser(prev => ({
        ...prev,
        quickLog: { date: todayStr, supplements: null, diet: null, sleep: null },
      }));
    }
  }, [getCurrentDate, user.quickLog?.date, setUser]);

  // Badge checks for 4-stat longevity system
  const handleCheckForNewBadges = useCallback(() => {
    const newlyUnlocked: Badge[] = [];
    allBadges.forEach(badge => {
      if (user.unlockedBadges.includes(badge.id)) return;
      let unlocked = false;
      switch (badge.id) {
        case 'level_10':
          unlocked = user.level_overall >= 10;
          break;
        case 'level_25':
          unlocked = user.level_overall >= 25;
          break;
        case 'first_quest':
          unlocked = user.questsCompleted >= 1;
          break;
        case 'ten_quests':
          unlocked = user.questsCompleted >= 10;
          break;
        case 'fifty_quests':
          unlocked = user.questsCompleted >= 50;
          break;
        case 'first_boss':
          unlocked = user.bossQuestsCompleted >= 1;
          break;
        case 'mind_adept':
          unlocked = Object.values(user.skill_tree).some(s => s.realm === Realm.Mind && s.level >= 5);
          break;
        case 'body_adept':
          unlocked = Object.values(user.skill_tree).some(s => s.realm === Realm.Strength && s.level >= 5);
          break;
        case 'spirit_adept':
          unlocked = Object.values(user.skill_tree).some(s => s.realm === Realm.Constitution && s.level >= 5);
          break;
      }
      if (unlocked) newlyUnlocked.push(badge);
    });

    if (newlyUnlocked.length > 0) {
      setUser(prev => ({
        ...prev,
        unlockedBadges: [...prev.unlockedBadges, ...newlyUnlocked.map(b => b.id)],
      }));
      newlyUnlocked.forEach(badge => {
        setSystemMessages(prev => [
          { id: `badge-${badge.id}-${Date.now()}`, text: `Badge unlocked: ${badge.name}`, timestamp: 'Now', type: 'reward' },
          ...prev,
        ]);
      });
    }
  }, [user.unlockedBadges, user.level_overall, user.questsCompleted, user.bossQuestsCompleted, user.skill_tree, allBadges, setUser]);

  useEffect(() => {
    handleCheckForNewBadges();
  }, [user.questsCompleted, user.bossQuestsCompleted, user.level_overall, user.skill_tree, handleCheckForNewBadges]);

  useEffect(() => {
    if (user.level_overall > previousLevel.current) {
      setLevelUpData({ level: user.level_overall, rank: `Lv. ${user.level_overall}` });
    }
    previousLevel.current = user.level_overall;
  }, [user.level_overall]);

  useEffect(() => {
    if (levelUpData) {
      const timer = setTimeout(() => setLevelUpData(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [levelUpData]);

  // Buff expiration
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const expiredBuffs = user.activeBuffs.filter(buff => buff.expiryTimestamp < now);
      if (expiredBuffs.length > 0) {
        setUser(prev => ({
          ...prev,
          activeBuffs: prev.activeBuffs.filter(buff => buff.expiryTimestamp >= now),
        }));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [user.activeBuffs, setUser]);

  // Expired quests -> spawn/escalate Penalty Quest (0 XP, 0 CR) unless Vacation/Stasis mode is active
  useEffect(() => {
    const interval = setInterval(() => {
      if (user.modes?.vacationPaused) return;
      const now = getCurrentDate();
      const todayStr = getTodayKey(now);
      const expiredQuests = quests.filter(q => q.status === QuestStatus.Pending && q.deadline && new Date(q.deadline) < now);

      if (expiredQuests.length > 0) {
        setUser(prev => {
          const currentTier = prev.activePenalty?.active ? prev.activePenalty.tier + 1 : 1;
          return {
            ...prev,
            activePenalty: buildPenaltyQuestForTier(currentTier, todayStr),
          };
        });
        setQuests(currentQuests => currentQuests.filter(q => !expiredQuests.some(eq => eq.id === q.id)));
        setSystemMessages(prev => [
          { id: `penalty-${Date.now()}`, text: `Penalty triggered: ${expiredQuests.length} quest(s) missed.`, timestamp: 'Now', type: 'warning' },
          ...prev,
        ]);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [quests, getCurrentDate, setUser, user.modes?.vacationPaused]);

  const handleGrantReward = useCallback(
    (
      baseXp: number,
      baseCredits: number,
      rawRealm: Realm,
      activitySource: string,
      userUpdateFn?: (u: User) => Partial<User>
    ) => {
      const realm = sanitizeRealm(rawRealm);
      setUser(prevUser => {
        let finalXp = baseXp;
        let finalCredits = baseCredits;

        prevUser.activeBuffs.forEach(buff => {
          if (
            buff.effect.type === 'XP_BOOST' &&
            (!buff.effect.realms || buff.effect.realms.length === 0 || buff.effect.realms.includes(realm))
          ) {
            finalXp = Math.floor(finalXp * (buff.effect.value || 1));
          }
        });

        const streakCount = prevUser.streaks?.dailies?.current ?? prevUser.streaks.daily_streak ?? 0;
        const streakBonus = prevUser.modes?.vacationPaused ? 0 : Math.min(streakCount, 50) * 1;
        finalXp = Math.floor(finalXp * (1 + streakBonus / 100));

        if (finalXp !== baseXp && baseXp > 0) {
          setRewardNotifications(prev => [
            ...prev,
            { id: `reward-xp-${Date.now()}-${Math.random()}`, type: 'xp', originalAmount: baseXp, finalAmount: finalXp },
          ]);
        }
        if (finalCredits !== baseCredits && baseCredits > 0) {
          setRewardNotifications(prev => [
            ...prev,
            { id: `reward-cr-${Date.now()}-${Math.random()}`, type: 'credits', originalAmount: baseCredits, finalAmount: finalCredits },
          ]);
        }

        let newXpTotal = prevUser.xp_total + finalXp;
        let newLevel = prevUser.level_overall;
        let xpForNext = prevUser.xpToNextLevel;

        while (newXpTotal >= xpForNext) {
          newXpTotal -= xpForNext;
          newLevel++;
          xpForNext = getXpThresholdForLevel(newLevel);
        }

        const todayStr = getTodayKey(getCurrentDate());
        if (finalXp > 0) {
          setActivityLog(prev => [...prev, { date: todayStr, skillId: activitySource, xp: finalXp }]);
        }

        // Passive Constitution spillover when Strength or Agility gains points
        const statIncrement = finalXp > 0 ? 1 : 0;
        const constitutionSpillover =
          (realm === Realm.Strength || realm === Realm.Agility) && statIncrement > 0 ? 1 : 0;

        let updatedUser: User = {
          ...prevUser,
          level_overall: newLevel,
          rank: `Lv. ${newLevel}`,
          xp_total: newXpTotal,
          xpToNextLevel: xpForNext,
          stats: {
            ...prevUser.stats,
            [realm]: (prevUser.stats[realm] || 0) + statIncrement,
            [Realm.Constitution]:
              realm === Realm.Constitution
                ? (prevUser.stats[Realm.Constitution] || 0) + statIncrement
                : (prevUser.stats[Realm.Constitution] || 0) + constitutionSpillover,
          },
          wallet: {
            ...prevUser.wallet,
            credits: prevUser.wallet.credits + finalCredits,
          },
        };

        if (userUpdateFn) {
          const additionalUpdates = userUpdateFn(updatedUser);
          updatedUser = { ...updatedUser, ...additionalUpdates };
        }

        return updatedUser;
      });
    },
    [getCurrentDate, setUser]
  );

  const handleCompleteQuest = useCallback(
    (questId: string) => {
      const quest = quests.find(q => q.id === questId);
      if (!quest) return;

      const today = getTodayKey(getCurrentDate());
      const isPaused = Boolean(user.modes?.vacationPaused);

      const questCompleter = (u: User): Partial<User> => {
        const nextDailies = quest.isDailyBaseline
          ? recordStreakCompletion(u.streaks.dailies, today, isPaused)
          : u.streaks.dailies || createEmptyStreakTrack(0, null);

        const nextSystem = !quest.isDailyBaseline
          ? recordStreakCompletion(u.streaks.system, today, isPaused)
          : u.streaks.system || createEmptyStreakTrack(0, null);

        const nextDailyStreak = nextDailies.current;

        return {
          streaks: {
            ...u.streaks,
            daily_streak: nextDailyStreak,
            lastQuestCompletionDate: isPaused ? u.streaks.lastQuestCompletionDate : today,
            dailies: nextDailies,
            system: nextSystem,
          },
          questsCompleted: u.questsCompleted + 1,
          bossQuestsCompleted: u.bossQuestsCompleted + (quest.isBossQuest || quest.isWeeklyBoss ? 1 : 0),
        };
      };

      handleGrantReward(quest.xp_reward, quest.credit_reward, quest.realm, questId, questCompleter);
      setQuests(prev => prev.filter(q => q.id !== questId));
    },
    [quests, getCurrentDate, user.modes?.vacationPaused, handleGrantReward]
  );

  // Quick-log (+ / -) for Supplements, Diet, Sleep
  const handleQuickLog = useCallback(
    (field: 'supplements' | 'diet' | 'sleep', choice: QuickLogChoice) => {
      const todayStr = getTodayKey(getCurrentDate());
      const nextChoice: QuickLogChoice = user.quickLog?.[field] === choice ? null : choice;

      setUser(prev => {
        const updatedQuickLog: DailyQuickLog = {
          date: todayStr,
          supplements: prev.quickLog?.date === todayStr ? prev.quickLog.supplements : null,
          diet: prev.quickLog?.date === todayStr ? prev.quickLog.diet : null,
          sleep: prev.quickLog?.date === todayStr ? prev.quickLog.sleep : null,
          [field]: nextChoice,
        };

        let nextStats = { ...prev.stats };
        let nextPenalty = prev.activePenalty;

        if (field === 'sleep' && nextChoice === 'minus') {
          nextStats[Realm.Constitution] = Math.max(1, (nextStats[Realm.Constitution] || 1) - 1);
        } else if (field === 'sleep' && nextChoice === 'plus') {
          nextStats[Realm.Constitution] = (nextStats[Realm.Constitution] || 0) + 1;
        } else if ((field === 'diet' || field === 'supplements') && nextChoice === 'minus' && !prev.modes?.vacationPaused) {
          const nextTier = prev.activePenalty?.active ? prev.activePenalty.tier + 1 : 1;
          nextPenalty = buildPenaltyQuestForTier(nextTier, todayStr);
        } else if ((field === 'diet' || field === 'supplements') && nextChoice === 'plus') {
          nextStats[Realm.Constitution] = (nextStats[Realm.Constitution] || 0) + 1;
        }

        return {
          ...prev,
          stats: nextStats,
          quickLog: updatedQuickLog,
          activePenalty: nextPenalty,
        };
      });
    },
    [getCurrentDate, setUser, user.quickLog]
  );

  // Complete active 0-XP / 0-CR Penalty Quest to clear infraction
  const handleCompletePenaltyQuest = useCallback(() => {
    setUser(prev => ({
      ...prev,
      activePenalty: null,
      stats: {
        ...prev.stats,
        [Realm.Mind]: (prev.stats[Realm.Mind] || 0) + 1,
      },
    }));
    setSystemMessages(prev => [
      { id: `penalty-cleared-${Date.now()}`, text: 'Penalty cleared. System standing restored.', timestamp: 'Now', type: 'system' },
      ...prev,
    ]);
  }, [setUser]);

  // Vacation / Stasis & Mode Toggles
  const handleToggleMode = useCallback(
    (modeKey: keyof ModeFlags, value?: boolean) => {
      setUser(prev => {
        const nextVal = typeof value === 'boolean' ? value : !prev.modes[modeKey];
        return {
          ...prev,
          modes: {
            ...prev.modes,
            [modeKey]: nextVal,
          },
        };
      });
    },
    [setUser]
  );

  const handleUpdateDailyBaseline = useCallback(
    (patch: Partial<DailyBaseline>) => {
      setUser(prev => ({
        ...prev,
        dailyBaseline: {
          ...prev.dailyBaseline,
          ...patch,
        },
      }));
    },
    [setUser]
  );

  // Bodyweight log
  const handleAddBodyweightEntry = useCallback(
    (weightLbs: number, note?: string) => {
      if (!Number.isFinite(weightLbs) || weightLbs <= 0) return;
      const entry: BodyweightEntry = {
        id: `bw-${Date.now()}`,
        date: getTodayKey(getCurrentDate()),
        weightLbs,
        note: note?.trim() || undefined,
      };
      setUser(prev => ({
        ...prev,
        bodyweightLog: [...(prev.bodyweightLog || []), entry],
      }));
    },
    [getCurrentDate, setUser]
  );

  // Scheduled Workouts: save with AI scaling, preserving local items & checkmarks on AI failure
  const handleSaveScheduledWorkout = useCallback(
    async (workoutInput: {
      id?: string;
      name: string;
      days: DayOfWeek[];
      exercises: { id?: string; name: string; prescription: string; completed?: boolean; stat?: Realm.Strength | Realm.Agility; xpReward?: number; creditReward?: number; xpPending?: boolean }[];
    }) => {
      const cleanedExercises: WorkoutExerciseItem[] = workoutInput.exercises
        .filter(ex => ex.name.trim().length > 0)
        .map((ex, idx) => ({
          id: ex.id || `ex-${Date.now()}-${idx}`,
          name: ex.name.trim(),
          prescription: ex.prescription.trim(),
          completed: Boolean(ex.completed),
          stat: ex.stat === Realm.Agility ? Realm.Agility : Realm.Strength,
          xpReward: typeof ex.xpReward === 'number' ? ex.xpReward : 15,
          creditReward: typeof ex.creditReward === 'number' ? ex.creditReward : 5,
          xpPending: ex.xpPending ?? false,
        }));

      const workoutId = workoutInput.id || `wk-${Date.now()}`;
      const latestWeight =
        user.bodyweightLog && user.bodyweightLog.length > 0
          ? user.bodyweightLog[user.bodyweightLog.length - 1].weightLbs
          : 200;

      const draftWorkout: ScheduledWorkout = {
        id: workoutId,
        name: workoutInput.name.trim() || 'Workout',
        days: workoutInput.days,
        exercises: cleanedExercises,
        lastAiSyncError: false,
      };

      // Save locally first so nothing is lost if AI fails
      setUser(prev => {
        const existing = prev.scheduledWorkouts || [];
        const exists = existing.some(w => w.id === workoutId);
        return {
          ...prev,
          scheduledWorkouts: exists
            ? existing.map(w => (w.id === workoutId ? draftWorkout : w))
            : [...existing, draftWorkout],
        };
      });

      if (!apiKey || cleanedExercises.length === 0) return;

      try {
        const scaled = await scaleScheduledWorkoutWithAi(
          apiKey,
          draftWorkout.name,
          cleanedExercises.map(e => ({ id: e.id, name: e.name, prescription: e.prescription })),
          latestWeight,
          Boolean(user.modes?.freeWeightsEnabled)
        );

        setUser(prev => ({
          ...prev,
          scheduledWorkouts: (prev.scheduledWorkouts || []).map(w => {
            if (w.id !== workoutId) return w;
            return {
              ...w,
              lastAiSyncError: false,
              exercises: w.exercises.map(ex => {
                const match = scaled.find(s => s.id === ex.id);
                if (!match) return ex;
                return {
                  ...ex,
                  stat: match.stat,
                  xpReward: match.xpReward,
                  creditReward: match.creditReward,
                  xpPending: false,
                };
              }),
            };
          }),
        }));
      } catch {
        // Keep workout & checkmarks intact; mark pending so user can retry later
        setUser(prev => ({
          ...prev,
          scheduledWorkouts: (prev.scheduledWorkouts || []).map(w =>
            w.id === workoutId
              ? {
                  ...w,
                  lastAiSyncError: true,
                  exercises: w.exercises.map(ex => ({ ...ex, xpPending: true })),
                }
              : w
          ),
        }));
      }
    },
    [apiKey, setUser, user.bodyweightLog, user.modes?.freeWeightsEnabled]
  );

  const handleDeleteScheduledWorkout = useCallback(
    (workoutId: string) => {
      setUser(prev => ({
        ...prev,
        scheduledWorkouts: (prev.scheduledWorkouts || []).filter(w => w.id !== workoutId),
      }));
    },
    [setUser]
  );

  const handleToggleWorkoutExercise = useCallback(
    (workoutId: string, exerciseId: string) => {
      const workout = (user.scheduledWorkouts || []).find(w => w.id === workoutId);
      const exercise = workout?.exercises.find(e => e.id === exerciseId);
      if (!workout || !exercise) return;

      const todayStr = getTodayKey(getCurrentDate());
      const alreadyCompletedToday = (user.completedWorkoutExerciseIdsByDate?.[todayStr] || []).includes(exerciseId);

      setUser(prev => {
        const currentIds = prev.completedWorkoutExerciseIdsByDate?.[todayStr] || [];
        const nextIds = alreadyCompletedToday
          ? currentIds.filter(id => id !== exerciseId)
          : [...currentIds, exerciseId];

        const nextWorkoutsStreak = !alreadyCompletedToday
          ? recordStreakCompletion(prev.streaks.workouts, todayStr, Boolean(prev.modes?.vacationPaused))
          : prev.streaks.workouts || createEmptyStreakTrack(0, null);

        return {
          ...prev,
          completedWorkoutExerciseIdsByDate: {
            ...(prev.completedWorkoutExerciseIdsByDate || {}),
            [todayStr]: nextIds,
          },
          streaks: {
            ...prev.streaks,
            workouts: nextWorkoutsStreak,
          },
        };
      });

      if (!alreadyCompletedToday) {
        handleGrantReward(exercise.xpReward, exercise.creditReward, exercise.stat, `workout-${exerciseId}`);
      }
    },
    [user.scheduledWorkouts, user.completedWorkoutExerciseIdsByDate, getCurrentDate, setUser, handleGrantReward]
  );

  const handleGenerateQuests = useCallback(async () => {
    setIsLoadingQuests(true);
    setError(null);
    try {
      const now = getCurrentDate();
      const contextualData: { [key: string]: string } = {};
      if (integrations.find(i => i.id === 'google_calendar' && i.connected)) {
        try {
          const events = await getUpcomingEvents();
          contextualData['Google Calendar'] = formatEventsForPrompt(events);
        } catch (e) {
          const errorMessage = e instanceof Error ? e.message : 'Unknown error.';
          setSystemMessages(prev => [{ id: `gcal-err-${Date.now()}`, text: `Calendar sync failed: ${errorMessage}`, timestamp: 'Now', type: 'warning' }, ...prev]);
        }
      }
      if (integrations.find(i => i.id === 'github' && i.connected)) {
        contextualData['GitHub'] = formatGithubActivityForPrompt(await getRecentActivity());
      }

      const newQuestsData = await generateDailyQuests(apiKey, user, contextualData, chatHistory, false);
      const newQuests: Quest[] = newQuestsData.map(q => ({
        ...q,
        realm: sanitizeRealm(q.realm),
        status: QuestStatus.Pending,
        deadline: getFutureDateWithOffset(now, q.deadlineHours || 24).toISOString(),
        penalty: q.penalty || { type: 'xp', amount: Math.max(1, Math.floor(q.xp_reward * 0.25)) },
      }));

      setQuests(newQuests);
      setSystemMessages(prev => [{ id: `quests-gen-${Date.now()}`, text: 'Daily quests updated.', timestamp: 'Now', type: 'system' }, ...prev]);
    } catch (e: unknown) {
      const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
      setError(errorMessage);
    } finally {
      setIsLoadingQuests(false);
    }
  }, [apiKey, user, integrations, chatHistory, getCurrentDate, getFutureDateWithOffset]);

  const handleCompleteMajorGoal = useCallback(
    (goal: MajorGoal) => {
      const realm = goal.skillId ? sanitizeRealm(user.skill_tree[goal.skillId]?.realm) : Realm.Mind;
      handleGrantReward(goal.xp_reward, goal.credit_reward, realm, goal.id, u => ({
        bossQuestsCompleted: u.bossQuestsCompleted + 1,
        completedMajorGoals: [...(u.completedMajorGoals || []), goal],
      }));
      setMajorGoals(prev => prev.filter(g => g.id !== goal.id));
    },
    [user.skill_tree, handleGrantReward]
  );

  const handleOpenLootbox = useCallback(() => {
    const today = getTodayKey(getCurrentDate());
    if (lastLootboxClaim === today) return;

    const streak = user.streaks?.dailies?.current ?? user.streaks.daily_streak ?? 0;
    const mult = 1 + Math.min(streak, 50) * 0.02;
    const baseCredits = Math.floor(Math.random() * 51) + 25;
    handleGrantReward(0, Math.floor(baseCredits * mult), Realm.Constitution, 'lootbox-credits');
    setLastLootboxClaim(today);
  }, [lastLootboxClaim, getCurrentDate, user.streaks, handleGrantReward]);

  const handleUpdateTopicDifficulty = useCallback(
    (topicId: string, newDifficulty: TopicDifficulty) => {
      const topic = user.knowledgeBase[topicId];
      if (!topic || topic.difficulty === newDifficulty) return;
      setUser(prevUser => {
        const nextKb = { ...prevUser.knowledgeBase, [topicId]: { ...topic, difficulty: newDifficulty } };
        return {
          ...prevUser,
          knowledgeBase: nextKb,
          skill_tree: recalculateSkillTree(prevUser.skill_tree, nextKb),
        };
      });
    },
    [user.knowledgeBase, setUser]
  );

  const handleBuyItem = useCallback(
    (item: StoreItem) => {
      if (user.wallet.credits < item.cost) return;
      setUser(prev => {
        const nextInv = [...prev.inventory];
        const existing = nextInv.find(i => i.itemId === item.id);
        if (existing) existing.quantity++;
        else nextInv.push({ itemId: item.id, quantity: 1 });
        return {
          ...prev,
          wallet: { ...prev.wallet, credits: prev.wallet.credits - item.cost },
          inventory: nextInv,
        };
      });
    },
    [user.wallet.credits, setUser]
  );

  const handleUseItem = useCallback(
    (itemId: string) => {
      const itemToUse = storeItems.find(i => i.id === itemId);
      const inventoryItem = user.inventory.find(i => i.itemId === itemId);
      if (!itemToUse || !inventoryItem) return;

      if (itemToUse.effect.type === 'XP_BOOST') {
        const expiry = Date.now() + (itemToUse.effect.duration || 24) * 3600 * 1000;
        const newBuff: ActiveBuff = {
          itemId: itemToUse.id,
          itemName: itemToUse.name,
          expiryTimestamp: expiry,
          effect: itemToUse.effect,
        };
        setUser(prev => ({ ...prev, activeBuffs: [...prev.activeBuffs, newBuff] }));
      } else if (itemToUse.effect.type === 'QUEST_REROLL') {
        handleGenerateQuests();
      } else if (itemToUse.effect.type === 'INSTANT_STREAK') {
        setUser(prev => ({
          ...prev,
          streaks: { ...prev.streaks, daily_streak: Math.max(prev.streaks.daily_streak, 3) },
        }));
      }

      setUser(prev => ({
        ...prev,
        inventory: prev.inventory
          .map(i => (i.itemId === itemId ? { ...i, quantity: i.quantity - 1 } : i))
          .filter(i => i.quantity > 0),
      }));
    },
    [storeItems, user.inventory, setUser, handleGenerateQuests]
  );

  const handleStakeCredits = useCallback(
    (amount: number) => {
      setUser(prev => {
        const stakeable = Math.min(amount, prev.wallet.credits);
        const room = Math.max(0, prev.level_overall * 100 - prev.staked_credits);
        const finalAmt = Math.min(stakeable, room);
        if (finalAmt <= 0) return prev;
        return {
          ...prev,
          wallet: { ...prev.wallet, credits: prev.wallet.credits - finalAmt },
          staked_credits: prev.staked_credits + finalAmt,
        };
      });
    },
    [setUser]
  );

  const handleWithdrawCredits = useCallback(
    (amount: number) => {
      setUser(prev => {
        const amt = Math.min(amount, prev.staked_credits);
        if (amt <= 0) return prev;
        return {
          ...prev,
          wallet: { ...prev.wallet, credits: prev.wallet.credits + amt },
          staked_credits: prev.staked_credits - amt,
        };
      });
    },
    [setUser]
  );

  const handleStakeBuff = useCallback(
    (itemId: string) => {
      setUser(prev => {
        const inv = prev.inventory.find(i => i.itemId === itemId);
        if (!inv || inv.quantity <= 0) return prev;
        const curCount = prev.stakedBuffs[itemId] || 0;
        const limit = Math.floor(prev.level_overall / 10) + 1;
        if (curCount >= limit) return prev;
        return {
          ...prev,
          inventory: prev.inventory.map(i => (i.itemId === itemId ? { ...i, quantity: i.quantity - 1 } : i)).filter(i => i.quantity > 0),
          stakedBuffs: { ...prev.stakedBuffs, [itemId]: curCount + 1 },
        };
      });
    },
    [setUser]
  );

  const handleUpdateUserState = useCallback(
    (newState: Partial<UserState>) => {
      setUser(prev => ({
        ...prev,
        state: { ...prev.state, ...newState },
      }));
    },
    [setUser]
  );

  const handleAddPersonalQuest = useCallback(
    (questData: Omit<Quest, 'id' | 'status' | 'source'>) => {
      const deadline = getFutureDateWithOffset(getCurrentDate(), 24);
      const newQuest: Quest = {
        ...questData,
        realm: sanitizeRealm(questData.realm),
        id: `personal-${Date.now()}`,
        status: QuestStatus.Pending,
        source: 'user',
        deadline: deadline.toISOString(),
        penalty: { type: 'xp', amount: Math.max(1, Math.floor(questData.xp_reward * 0.25)) },
      };
      setQuests(prev => [newQuest, ...prev]);
      setIsAddQuestModalOpen(false);
    },
    [getCurrentDate, getFutureDateWithOffset]
  );

  const handleSendMessage = useCallback(
    async (message: string) => {
      const userMessage: ChatMessage = {
        id: `chat-${Date.now()}`,
        text: message,
        sender: 'user',
        timestamp: new Date().toLocaleTimeString(),
      };
      const newHistory = [...chatHistory, userMessage];
      setChatHistory(newHistory);
      setIsChatbotLoading(true);

      try {
        const { text, functionCalls } = await getAiChatResponseAndActions(
          apiKey,
          user,
          newHistory,
          message,
          quests,
          majorGoals,
          storeItems
        );

        if (functionCalls) {
          for (const call of functionCalls) {
            const args: any = call.args;
            switch (call.name) {
              case 'addQuest':
                handleAddPersonalQuest({
                  title: args.title || 'System Objective',
                  description: '',
                  realm: sanitizeRealm(args.realm || Realm.Mind),
                  knowledgeTopics: [],
                  xp_reward: args.xp_reward || 25,
                  credit_reward: args.credit_reward || 10,
                  difficulty: args.difficulty || Difficulty.Easy,
                  duration_est_min: 0,
                });
                break;
              case 'completeQuest': {
                const match = quests.find(q => q.title.toLowerCase().includes((args.questTitle || '').toLowerCase()));
                if (match) handleCompleteQuest(match.id);
                break;
              }
              case 'updateDailyBaseline':
                handleUpdateDailyBaseline({
                  pushups: typeof args.pushups === 'number' ? args.pushups : user.dailyBaseline.pushups,
                  squats: typeof args.squats === 'number' ? args.squats : user.dailyBaseline.squats,
                  legLifts: typeof args.legLifts === 'number' ? args.legLifts : user.dailyBaseline.legLifts,
                  stretchMinutes: typeof args.stretchMinutes === 'number' ? args.stretchMinutes : user.dailyBaseline.stretchMinutes,
                  runMiles: typeof args.runMiles === 'number' ? args.runMiles : user.dailyBaseline.runMiles,
                });
                break;
              case 'setVacationMode':
                handleToggleMode('vacationPaused', Boolean(args.paused));
                break;
              case 'logBodyweight':
                if (typeof args.weightLbs === 'number') {
                  handleAddBodyweightEntry(args.weightLbs, args.note);
                }
                break;
              case 'updateUserState':
                handleUpdateUserState(args as Partial<UserState>);
                break;
            }
          }
        }

        if (text) {
          setChatHistory(prev => [
            ...prev,
            { id: `chat-${Date.now()}-ai`, text, sender: 'ai', timestamp: new Date().toLocaleTimeString() },
          ]);
        }
      } catch {
        setChatHistory(prev => [
          ...prev,
          { id: `chat-err-${Date.now()}`, text: 'System link unavailable. Local state remains intact.', sender: 'ai', timestamp: new Date().toLocaleTimeString() },
        ]);
      } finally {
        setIsChatbotLoading(false);
      }
    },
    [
      apiKey,
      chatHistory,
      user,
      quests,
      majorGoals,
      storeItems,
      handleAddPersonalQuest,
      handleCompleteQuest,
      handleUpdateDailyBaseline,
      handleToggleMode,
      handleAddBodyweightEntry,
      handleUpdateUserState,
    ]
  );

  const handleJournalSubmit = useCallback(
    async (goalId: string, reflection: string) => {
      const goal = user.completedMajorGoals?.find(g => g.id === goalId);
      if (!goal) return;
      setIsChatbotLoading(true);
      try {
        handleGrantReward(25, 0, Realm.Constitution, 'journal-entry');
        const checklistItems = await generateJournalChecklist(apiKey, reflection, goal, user);
        const newQuests: Quest[] = checklistItems.map((item, idx) => ({
          ...item,
          realm: sanitizeRealm(item.realm),
          id: `journal-quest-${Date.now()}-${idx}`,
          status: QuestStatus.Pending,
          source: 'ai_system',
          difficulty: Difficulty.Easy,
          credit_reward: 5,
          duration_est_min: 0,
          knowledgeTopics: [],
        }));
        const entry: JournalEntry = {
          id: `journal-${Date.now()}`,
          majorGoalId: goal.id,
          majorGoalTitle: goal.title,
          reflectionText: reflection,
          generatedChecklistQuestIds: newQuests.map(q => q.id),
          timestamp: new Date().toISOString(),
        };
        setQuests(prev => [...prev, ...newQuests]);
        setJournalEntries(prev => [...prev, entry]);
      } finally {
        setIsChatbotLoading(false);
      }
    },
    [apiKey, user, handleGrantReward]
  );

  const handleStartTimedQuest = useCallback(
    (title: string, realm: Realm, estimatedMinutes: number) => {
      const timed: ActiveTimedQuest = {
        title,
        realm: sanitizeRealm(realm),
        estimatedMinutes,
        startTime: new Date().toISOString(),
      };
      setUser(prev => ({ ...prev, activeTimedQuest: timed }));
      setView('timer');
    },
    [setUser]
  );

  const handleCompleteTimedQuest = useCallback(() => {
    const activeQuest = user.activeTimedQuest;
    if (!activeQuest) return;
    const elapsedMinutes = Math.max(1, (Date.now() - new Date(activeQuest.startTime).getTime()) / 60000);
    const baseXp = Math.floor(activeQuest.estimatedMinutes * 1.5);
    const baseCredits = Math.floor(activeQuest.estimatedMinutes * 0.5);
    handleGrantReward(baseXp, baseCredits, activeQuest.realm, 'timed-quest');
    setUser(prev => ({ ...prev, activeTimedQuest: null }));
    setView('dashboard');
  }, [user.activeTimedQuest, setUser, handleGrantReward]);

  const handleIntegrationToggle = useCallback((id: string) => {
    setIntegrations(prev => prev.map(i => (i.id === id ? { ...i, connected: !i.connected } : i)));
  }, []);

  const handleSetActiveArc = useCallback(
    (id: string | null) => {
      setActiveArcId(id);
      const chosen = allArcs.find(arc => arc.id === id) || null;
      setUser(prev => ({ ...prev, activeArc: chosen }));
    },
    [allArcs, setUser]
  );

  const handleSaveArc = useCallback(
    (arcData: Omit<Arc, 'id'>, isFromAi: boolean) => {
      if (editingArc) {
        const updated: Arc = { ...editingArc, ...arcData };
        setAllArcs(prev => prev.map(a => (a.id === editingArc.id ? updated : a)));
        if (activeArcId === editingArc.id) {
          setUser(prev => ({ ...prev, activeArc: updated }));
        }
        setEditingArc(null);
      } else {
        const newArc: Arc = { ...arcData, id: `arc-${Date.now()}`, isGenerated: isFromAi };
        setAllArcs(prev => [...prev, newArc]);
      }
      setIsArcModalOpen(false);
    },
    [editingArc, activeArcId, setUser]
  );

  const handleDeleteArc = useCallback(
    (arcId: string) => {
      if (activeArcId === arcId) handleSetActiveArc(null);
      setAllArcs(prev => prev.filter(a => a.id !== arcId));
    },
    [activeArcId, handleSetActiveArc]
  );

  const handleSaveSkill = useCallback(
    (skillData: { id?: string; name: string; realm: Realm }) => {
      setUser(prev => {
        const nextTree = { ...prev.skill_tree };
        const cleanRealm = sanitizeRealm(skillData.realm);
        if (skillData.id && nextTree[skillData.id]) {
          nextTree[skillData.id] = { ...nextTree[skillData.id], name: skillData.name, realm: cleanRealm };
        } else {
          const id = `${skillData.name.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;
          nextTree[id] = {
            id,
            name: skillData.name,
            realm: cleanRealm,
            level: 1,
            xp: 0,
            xpToNextLevel: getXpThresholdForSkillLevel(1, 1.0),
            priority: 3,
            isActive: true,
            xpScale: 1.0,
          };
        }
        return { ...prev, skill_tree: nextTree };
      });
      setIsSkillModalOpen(false);
      setEditingSkill(null);
    },
    [setUser]
  );

  const handleSaveTopic = useCallback(
    (topicData: { id?: string; name: string; skillId: string; difficulty: TopicDifficulty }) => {
      setUser(prev => {
        const nextKb = { ...prev.knowledgeBase };
        if (topicData.id && nextKb[topicData.id]) {
          nextKb[topicData.id] = { ...nextKb[topicData.id], ...topicData };
        } else {
          const id = `topic-${Date.now()}`;
          nextKb[id] = { ...topicData, id };
        }
        return {
          ...prev,
          knowledgeBase: nextKb,
          skill_tree: recalculateSkillTree(prev.skill_tree, nextKb),
        };
      });
      setIsTopicModalOpen(false);
      setEditingTopic(null);
    },
    [setUser]
  );

  const handleSaveBulkTopics = useCallback(
    (skillId: string, topicNames: string[]) => {
      setUser(prev => {
        const nextKb = { ...prev.knowledgeBase };
        topicNames.forEach(name => {
          const id = `topic-${Date.now()}-${name.replace(/\s+/g, '_')}`;
          nextKb[id] = { id, name, skillId, difficulty: TopicDifficulty.Easy };
        });
        return {
          ...prev,
          knowledgeBase: nextKb,
          skill_tree: recalculateSkillTree(prev.skill_tree, nextKb),
        };
      });
      setIsBulkAddModalOpen(false);
    },
    [setUser]
  );

  const handleSaveMajorGoal = useCallback(
    (goalData: Omit<MajorGoal, 'id'>) => {
      setMajorGoals(prev => {
        if (editingMajorGoal) {
          return prev.map(g => (g.id === editingMajorGoal.id ? { ...g, ...goalData } : g));
        }
        return [
          ...prev,
          {
            ...goalData,
            id: `major-goal-${Date.now()}`,
            penalty: goalData.penalty || { type: 'xp', amount: Math.floor(goalData.xp_reward * 0.25) },
          },
        ];
      });
      setIsMajorGoalModalOpen(false);
      setEditingMajorGoal(null);
    },
    [editingMajorGoal]
  );

  const handleSaveBulkMajorGoals = useCallback((goals: Omit<MajorGoal, 'id'>[]) => {
    const newGoals: MajorGoal[] = goals.map(g => ({
      ...g,
      id: `major-goal-${Date.now()}-${g.title.replace(/\s+/g, '_')}`,
      penalty: { type: 'xp', amount: Math.floor(g.xp_reward * 0.25) },
    }));
    setMajorGoals(prev => [...prev, ...newGoals]);
    setIsBulkGoalModalOpen(false);
  }, []);

  const handleBreakdownSyllabus = useCallback(
    async (goal: MajorGoal) => {
      if (!goal.skillId || !goal.syllabus) return;
      const skill = user.skill_tree[goal.skillId];
      if (!skill) return;
      setGoalForBreakdown(goal);
      setIsBreakdownModalOpen(true);
      setIsGeneratingTopics(true);
      setGeneratedTopics([]);
      try {
        const existingTopics = Object.values(user.knowledgeBase).filter(t => t.skillId === skill.id);
        const topics = await generateTopicsFromSyllabus(apiKey, goal.syllabus, skill, existingTopics);
        setGeneratedTopics(topics);
      } finally {
        setIsGeneratingTopics(false);
      }
    },
    [apiKey, user.skill_tree, user.knowledgeBase]
  );

  const handleSaveBadge = useCallback(
    (badgeData: Omit<Badge, 'id'>) => {
      if (editingBadge) {
        setAllBadges(prev => prev.map(b => (b.id === editingBadge.id ? { ...b, ...badgeData } : b)));
      } else {
        setAllBadges(prev => [...prev, { ...badgeData, id: `badge-${Date.now()}` }]);
      }
      setIsBadgeModalOpen(false);
    },
    [editingBadge]
  );

  const handleDeleteBadge = useCallback(
    (badgeId: string) => {
      setAllBadges(prev => prev.filter(b => b.id !== badgeId));
      setUser(prev => ({ ...prev, unlockedBadges: prev.unlockedBadges.filter(id => id !== badgeId) }));
    },
    [setUser]
  );

  const handleSaveStoreItem = useCallback(
    (itemData: Omit<StoreItem, 'id'>) => {
      if (editingStoreItem) {
        setStoreItems(prev => prev.map(i => (i.id === editingStoreItem.id ? { ...i, ...itemData } : i)));
      } else {
        setStoreItems(prev => [...prev, { ...itemData, id: `item-${Date.now()}` }]);
      }
      setIsStoreItemModalOpen(false);
    },
    [editingStoreItem]
  );

  const handleDeleteStoreItem = useCallback((itemId: string) => {
    setStoreItems(prev => prev.filter(i => i.id !== itemId));
  }, []);

  const handleDownloadBackup = useCallback(() => {
    const backupData = {
      user,
      quests,
      storyLog,
      weeklyProgress,
      activityLog,
      systemMessages,
      integrations,
      storeItems,
      allArcs,
      activeArcId,
      allBadges,
      majorGoals,
      lastLootboxClaim,
      chatHistory,
      journalEntries,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `system-protocol-backup-${getTodayKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [
    user,
    quests,
    storyLog,
    weeklyProgress,
    activityLog,
    systemMessages,
    integrations,
    storeItems,
    allArcs,
    activeArcId,
    allBadges,
    majorGoals,
    lastLootboxClaim,
    chatHistory,
    journalEntries,
  ]);

  const handleUploadBackup = useCallback(
    (file: File) => {
      if (!window.confirm('Restore from backup and overwrite current state?')) return;
      const reader = new FileReader();
      reader.onload = event => {
        if (typeof event.target?.result === 'string') {
          setStateFromData(JSON.parse(event.target.result));
        }
      };
      reader.readAsText(file);
    },
    [setStateFromData]
  );

  const handleGenerateRecommendations = useCallback(async () => {
    setIsRecommendationsModalOpen(true);
    setIsGeneratingRecommendations(true);
    setAiRecommendations(null);
    try {
      const recs = await generateRecommendations(apiKey, user, majorGoals);
      setAiRecommendations(recs);
    } finally {
      setIsGeneratingRecommendations(false);
    }
  }, [apiKey, user, majorGoals]);

  const handleSaveRecommendations = useCallback(
    (selectedSkills: { name: string; realm: Realm }[], selectedTopics: { name: string; skillId: string }[]) => {
      selectedSkills.forEach(s => handleSaveSkill(s));
      selectedTopics.forEach(t => handleSaveTopic({ ...t, difficulty: TopicDifficulty.Easy }));
      setIsRecommendationsModalOpen(false);
    },
    [handleSaveSkill, handleSaveTopic]
  );

  const handleToggleSkillActive = useCallback(
    (skillId: string) => {
      setUser(prev => {
        const next = { ...prev.skill_tree };
        if (next[skillId]) next[skillId] = { ...next[skillId], isActive: !next[skillId].isActive };
        return { ...prev, skill_tree: next };
      });
    },
    [setUser]
  );

  const handleUpdateSkillPriority = useCallback(
    (skillId: string, priority: number) => {
      setUser(prev => {
        const next = { ...prev.skill_tree };
        if (next[skillId]) next[skillId] = { ...next[skillId], priority };
        return { ...prev, skill_tree: next };
      });
    },
    [setUser]
  );

  const handleDeleteTopic = useCallback(
    (topicId: string) => {
      const nextKb = { ...user.knowledgeBase };
      delete nextKb[topicId];
      setUser(prev => ({
        ...prev,
        knowledgeBase: nextKb,
        skill_tree: recalculateSkillTree(prev.skill_tree, nextKb),
      }));
    },
    [user.knowledgeBase, setUser]
  );

  const handleDeleteSkill = useCallback(
    (skillId: string) => {
      const nextKb = { ...user.knowledgeBase };
      Object.keys(nextKb).forEach(k => {
        if (nextKb[k].skillId === skillId) delete nextKb[k];
      });
      const nextTree = { ...user.skill_tree };
      delete nextTree[skillId];
      setUser(prev => ({
        ...prev,
        skill_tree: nextTree,
        knowledgeBase: nextKb,
      }));
    },
    [user.knowledgeBase, user.skill_tree, setUser]
  );

  const currentDate = getCurrentDate();
  const todayStr = getTodayKey(currentDate);
  const todayDayOfWeek = getDayOfWeekKey(currentDate);
  const todaysWorkouts = (user.scheduledWorkouts || []).filter(w => w.days.includes(todayDayOfWeek));
  const completedWorkoutIdsToday = user.completedWorkoutExerciseIdsByDate?.[todayStr] || [];

  const renderCombinedStats = () => (
    <div className="space-y-8">
      <Analytics
        user={user}
        weeklyProgress={weeklyProgress}
        activityLog={activityLog}
        currentDate={currentDate}
        onAddBodyweight={handleAddBodyweightEntry}
      />
      <SkillTree
        user={user}
        onUpdateTopicDifficulty={handleUpdateTopicDifficulty}
        onAddSkill={() => setIsSkillModalOpen(true)}
        onEditSkill={skill => {
          setEditingSkill(skill);
          setIsSkillModalOpen(true);
        }}
        onDeleteSkill={handleDeleteSkill}
        onAddTopicToSkill={skillId => {
          setDefaultSkillForTopic(skillId);
          setIsTopicModalOpen(true);
        }}
        onEditTopic={topic => {
          setEditingTopic(topic);
          setIsTopicModalOpen(true);
        }}
        onDeleteTopic={handleDeleteTopic}
        onOpenBulkAddModal={skill => {
          setSkillForBulkAdd(skill);
          setIsBulkAddModalOpen(true);
        }}
        onUpdateSkillPriority={handleUpdateSkillPriority}
        onToggleSkillActive={handleToggleSkillActive}
        onGenerateRecommendations={handleGenerateRecommendations}
      />
    </div>
  );

  const renderDashboard = () => (
    <Dashboard
      user={user}
      quests={quests}
      activeArc={user.activeArc}
      majorGoals={majorGoals}
      onCompleteQuest={handleCompleteQuest}
      onGenerateQuests={handleGenerateQuests}
      isLoading={isLoadingQuests}
      error={error}
      onOpenLootbox={handleOpenLootbox}
      isLootboxClaimed={lastLootboxClaim === todayStr}
      onAddQuestClick={() => setIsAddQuestModalOpen(true)}
      onAddMajorGoal={() => setIsMajorGoalModalOpen(true)}
      onBulkAddMajorGoal={() => setIsBulkGoalModalOpen(true)}
      onEditMajorGoal={goal => {
        setEditingMajorGoal(goal);
        setIsMajorGoalModalOpen(true);
      }}
      onCompleteMajorGoal={handleCompleteMajorGoal}
      onSyllabusBreakdown={handleBreakdownSyllabus}
      currentDate={currentDate}
      onQuickLog={handleQuickLog}
      onCompletePenalty={handleCompletePenaltyQuest}
      todaysWorkouts={todaysWorkouts}
      completedWorkoutExerciseIds={completedWorkoutIdsToday}
      onToggleWorkoutExercise={handleToggleWorkoutExercise}
      onSaveScheduledWorkout={handleSaveScheduledWorkout}
    />
  );

  const renderView = () => {
    switch (view) {
      case 'dashboard':
        return renderDashboard();
      case 'stats':
      case 'skill_tree':
      case 'analytics':
        return renderCombinedStats();
      case 'chatbot':
        return (
          <Chatbot
            history={chatHistory}
            onSendMessage={handleSendMessage}
            isLoading={isChatbotLoading}
            completedMajorGoals={user.completedMajorGoals || []}
            onJournalSubmit={handleJournalSubmit}
          />
        );
      case 'inventory':
        return <Inventory inventory={user.inventory} storeItems={storeItems} onUseItem={handleUseItem} />;
      case 'store':
        return (
          <Store
            items={storeItems}
            onBuyItem={handleBuyItem}
            userCredits={user.wallet.credits}
            onAddItem={() => setIsStoreItemModalOpen(true)}
            onEditItem={item => {
              setEditingStoreItem(item);
              setIsStoreItemModalOpen(true);
            }}
            onDeleteItem={handleDeleteStoreItem}
          />
        );
      case 'staking':
        return (
          <Staking
            user={user}
            storeItems={storeItems}
            onStakeCredits={handleStakeCredits}
            onWithdrawCredits={handleWithdrawCredits}
            onStakeBuff={handleStakeBuff}
          />
        );
      case 'system_log':
        return <SystemLog messages={systemMessages} />;
      case 'story_log':
        return <StoryLog entries={storyLog} />;
      case 'journal':
        return <Journal journalEntries={journalEntries} quests={quests} onCompleteQuest={handleCompleteQuest} currentDate={currentDate} />;
      case 'timer':
        return <Timer activeQuest={user.activeTimedQuest || null} onStartQuest={handleStartTimedQuest} onCompleteQuest={handleCompleteTimedQuest} apiKey={apiKey} />;
      case 'badges':
        return (
          <Badges
            user={user}
            allBadges={allBadges}
            onAddBadge={() => setIsBadgeModalOpen(true)}
            onEditBadge={badge => {
              setEditingBadge(badge);
              setIsBadgeModalOpen(true);
            }}
            onDeleteBadge={handleDeleteBadge}
          />
        );
      case 'system_mechanics':
        return <SystemMechanics />;
      case 'more':
        return <Menu onNavigate={setView} />;
      default:
        return renderDashboard();
    }
  };

  const pageVariants = {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.25 } },
    exit: { opacity: 0, y: -8, transition: { duration: 0.15 } },
  };

  const navItems: { view: View; label: string; icon: React.ElementType }[] = [
    { view: 'dashboard', label: 'Quests', icon: LayoutDashboard },
    { view: 'stats', label: 'Stats', icon: BarChart3 },
    { view: 'inventory', label: 'Inventory', icon: Package },
    { view: 'chatbot', label: 'System', icon: BotMessageSquare },
    { view: 'more', label: 'More', icon: MoreHorizontal },
  ];

  if (isApiKeyModalOpen) {
    return <EnterApiKeyModal onSave={handleSaveApiKey} />;
  }

  if (isNameEntryModalOpen) {
    return <NameEntryModal onSave={handleSaveName} />;
  }

  return (
    <div className="flex flex-col md:flex-row h-full w-full bg-background overflow-hidden relative font-sans">
      <aside className="hidden md:flex flex-col w-24 lg:w-64 bg-primary/80 backdrop-blur-3xl border-r border-white/5 z-50 shrink-0">
        <div className="p-4 border-b border-white/5 flex items-center justify-center lg:justify-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent-primary to-accent-tertiary flex items-center justify-center shrink-0">
            <Dna className="w-6 h-6 text-white" />
          </div>
          <span className="font-display font-bold text-xl tracking-wide text-white hidden lg:block uppercase">
            System
          </span>
        </div>
        <nav className="flex-1 overflow-y-auto py-6 px-3 space-y-2">
          {navItems.map(item => (
            <button
              key={item.view}
              onClick={() => setView(item.view)}
              className={`flex items-center w-full px-3 py-3 rounded-xl transition-all ${
                view === item.view || (item.view === 'stats' && (view === 'skill_tree' || view === 'analytics'))
                  ? 'bg-white/[0.06] text-white border border-white/10'
                  : 'text-text-secondary hover:text-white'
              }`}
            >
              <item.icon size={20} className="shrink-0 md:mx-auto lg:mx-0" />
              <span className="ml-4 font-display font-semibold tracking-wider text-sm uppercase hidden lg:block">
                {item.label}
              </span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex flex-col flex-1 h-full min-w-0">
        <main className="flex-grow overflow-y-auto custom-scrollbar relative flex flex-col">
          <Header
            user={user}
            userPicture={userPicture}
            onSettingsClick={() => setIsSettingsOpen(true)}
            syncStatus={syncStatus}
          />
          <div className="flex-1 w-full relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={view}
                variants={pageVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full h-full pt-4 px-4 sm:px-6 lg:px-8 pb-28"
              >
                {renderView()}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      <footer className="md:hidden fixed bottom-0 left-0 right-0 bg-primary/95 backdrop-blur-3xl border-t border-white/5 p-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom))] z-50">
        <nav className="max-w-7xl mx-auto flex justify-around">
          {navItems.map(item => {
            const isActive = view === item.view || (item.view === 'stats' && (view === 'skill_tree' || view === 'analytics'));
            return (
              <button
                key={item.view}
                onClick={() => setView(item.view)}
                className={`flex flex-col items-center justify-center w-full py-1 px-1 transition-all ${
                  isActive ? 'text-accent-primary' : 'text-text-secondary opacity-65 hover:opacity-100'
                }`}
              >
                <div className={`p-1 rounded-xl ${isActive ? 'bg-accent-primary/15' : ''}`}>
                  <item.icon size={20} />
                </div>
                <span className="font-display text-[10px] mt-0.5 font-semibold tracking-wider uppercase">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </footer>

      {isSettingsOpen && (
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          integrations={integrations}
          onIntegrationToggle={handleIntegrationToggle}
          allArcs={allArcs}
          activeArcId={activeArcId}
          onSetActiveArc={handleSetActiveArc}
          onDeleteArc={handleDeleteArc}
          onOpenArcModal={() => {
            setEditingArc(null);
            setIsArcModalOpen(true);
          }}
          onEditArc={arc => {
            setEditingArc(arc);
            setIsArcModalOpen(true);
          }}
          userState={user.state}
          onUpdateUserState={handleUpdateUserState}
          onDownloadBackup={handleDownloadBackup}
          onUploadBackup={handleUploadBackup}
          onResetData={handleResetData}
          userName={user.name}
          userPicture={userPicture}
          onProfilePictureChange={handleProfilePictureChange}
          apiKey={apiKey}
          onSaveApiKey={handleSaveApiKey}
        />
      )}
      {isAddQuestModalOpen && (
        <AddQuestModal isOpen={isAddQuestModalOpen} onClose={() => setIsAddQuestModalOpen(false)} onAddQuest={handleAddPersonalQuest} apiKey={apiKey} />
      )}
      {isSkillModalOpen && (
        <AddEditSkillModal
          isOpen={isSkillModalOpen}
          onClose={() => {
            setIsSkillModalOpen(false);
            setEditingSkill(null);
          }}
          onSave={handleSaveSkill}
          skillToEdit={editingSkill}
          apiKey={apiKey}
        />
      )}
      {isTopicModalOpen && (
        <AddEditTopicModal
          isOpen={isTopicModalOpen}
          onClose={() => {
            setIsTopicModalOpen(false);
            setEditingTopic(null);
            setDefaultSkillForTopic(undefined);
          }}
          onSave={handleSaveTopic}
          topicToEdit={editingTopic}
          skills={Object.values(user.skill_tree)}
          defaultSkillId={defaultSkillForTopic}
          apiKey={apiKey}
        />
      )}
      {isBulkAddModalOpen && (
        <AddBulkTopicsModal
          isOpen={isBulkAddModalOpen}
          onClose={() => {
            setIsBulkAddModalOpen(false);
            setSkillForBulkAdd(null);
          }}
          skill={skillForBulkAdd}
          onSaveTopics={handleSaveBulkTopics}
          onGenerateTopics={skill => generateKnowledgeTopics(apiKey, skill)}
        />
      )}
      {isMajorGoalModalOpen && (
        <AddEditMajorGoalModal
          isOpen={isMajorGoalModalOpen}
          onClose={() => {
            setIsMajorGoalModalOpen(false);
            setEditingMajorGoal(null);
          }}
          onSave={handleSaveMajorGoal}
          goalToEdit={editingMajorGoal}
          skills={Object.values(user.skill_tree)}
          apiKey={apiKey}
        />
      )}
      {isBulkGoalModalOpen && (
        <BulkAddMajorGoalsModal
          isOpen={isBulkGoalModalOpen}
          onClose={() => setIsBulkGoalModalOpen(false)}
          onSave={handleSaveBulkMajorGoals}
          user={user}
          xpForNextSixLevels={calculateXpForNextNLevels(user.level_overall, 6)}
          apiKey={apiKey}
        />
      )}
      {isBreakdownModalOpen && (
        <SyllabusBreakdownModal
          isOpen={isBreakdownModalOpen}
          onClose={() => setIsBreakdownModalOpen(false)}
          goal={goalForBreakdown}
          isLoading={isGeneratingTopics}
          generatedTopics={generatedTopics}
          onConfirm={selected => handleSaveBulkTopics(goalForBreakdown!.skillId!, selected)}
        />
      )}
      {isArcModalOpen && (
        <AddEditArcModal
          isOpen={isArcModalOpen}
          onClose={() => {
            setIsArcModalOpen(false);
            setEditingArc(null);
          }}
          onSave={handleSaveArc}
          arcToEdit={editingArc}
          apiKey={apiKey}
        />
      )}
      {isBadgeModalOpen && (
        <AddEditBadgeModal
          isOpen={isBadgeModalOpen}
          onClose={() => {
            setIsBadgeModalOpen(false);
            setEditingBadge(null);
          }}
          onSave={handleSaveBadge}
          badgeToEdit={editingBadge}
          onGenerateBadge={prompt => generateBadge(apiKey, prompt)}
        />
      )}
      {isStoreItemModalOpen && (
        <AddStoreItemModal
          isOpen={isStoreItemModalOpen}
          onClose={() => {
            setIsStoreItemModalOpen(false);
            setEditingStoreItem(null);
          }}
          onSave={handleSaveStoreItem}
          itemToEdit={editingStoreItem}
          user={user}
          apiKey={apiKey}
        />
      )}
      {isRecommendationsModalOpen && (
        <RecommendationsModal
          isOpen={isRecommendationsModalOpen}
          onClose={() => setIsRecommendationsModalOpen(false)}
          recommendations={aiRecommendations}
          onSave={handleSaveRecommendations}
          isLoading={isGeneratingRecommendations}
          userSkills={user.skill_tree}
        />
      )}

      {levelUpData && (
        <LevelUpAnimation level={levelUpData.level} rank={levelUpData.rank} onClose={() => setLevelUpData(null)} />
      )}
      <RewardToast
        notifications={rewardNotifications}
        onRemove={id => setRewardNotifications(prev => prev.filter(n => n.id !== id))}
      />
    </div>
  );
};

export default App;
