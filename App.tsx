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
  SyncStatus,
  JournalEntry,
  DailyQuickLog,
  QuickLogChoice,
  DayOfWeek,
  ScheduledWorkout,
  WorkoutExerciseItem,
  BodyweightEntry,
  StreakTrack,
  PenaltyQuestState,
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
    quickLog:
      rawUser.quickLog?.date === todayStr
        ? rawUser.quickLog
        : { date: todayStr, supplements: null, diet: null, sleep: null },
    activePenalty: rawUser.activePenalty || null,
    scheduledWorkouts: Array.isArray(rawUser.scheduledWorkouts) ? rawUser.scheduledWorkouts : [],
    completedWorkoutExerciseIdsByDate: rawUser.completedWorkoutExerciseIdsByDate || {},
    bodyweightLog: Array.isArray(rawUser.bodyweightLog) ? rawUser.bodyweightLog : [],
    streaks: {
      daily_streak: rawUser.streaks?.daily_streak ?? 0,
      lastQuestCompletionDate: rawUser.streaks?.lastQuestCompletionDate ?? null,
      dailies:
        rawUser.streaks?.dailies ||
        createEmptyStreakTrack(rawUser.streaks?.daily_streak ?? 0, rawUser.streaks?.lastQuestCompletionDate ?? null),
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

  useEffect(() => {
    const todayStr = getTodayKey(getCurrentDate());
    if (user.quickLog?.date !== todayStr) {
      setUser(prev => ({
        ...prev,
        quickLog: { date: todayStr, supplements: null, diet: null, sleep: null },
      }));
    }
  }, [getCurrentDate, user.quickLog?.date, setUser]);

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

        return {
          streaks: {
            ...u.streaks,
            daily_streak: nextDailies.current,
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
        }

        return {
          ...prev,
          quickLog: updatedQuickLog,
          stats: nextStats,
          activePenalty: nextPenalty,
        };
      });
    },
    [getCurrentDate, user.quickLog, setUser]
  );

  const handleCompletePenalty = useCallback(() => {
    setUser(prev => ({
      ...prev,
      activePenalty: null,
    }));
    setSystemMessages(prev => [
      { id: `penalty-cleared-${Date.now()}`, text: 'Penalty quest cleared (0 XP / 0 CR).', timestamp: 'Now', type: 'system' },
      ...prev,
    ]);
  }, [setUser]);

  const handleAddBodyweight = useCallback(
    (weightLbs: number, note?: string) => {
      const todayStr = getTodayKey(getCurrentDate());
      const entry: BodyweightEntry = {
        id: `bw-${Date.now()}`,
        date: todayStr,
        weightLbs,
        note,
      };
      setUser(prev => ({
        ...prev,
        bodyweightLog: [...(prev.bodyweightLog || []), entry],
      }));
    },
    [getCurrentDate, setUser]
  );

  const handleSaveScheduledWorkout = useCallback(
    async (input: {
      id?: string;
      name: string;
      days: DayOfWeek[];
      exercises: {
        id?: string;
        name: string;
        prescription: string;
        completed?: boolean;
        stat?: Realm.Strength | Realm.Agility;
        xpReward?: number;
        creditReward?: number;
        xpPending?: boolean;
      }[];
    }) => {
      const cleanedRows = input.exercises
        .filter(r => r.name.trim() || r.prescription.trim())
        .map((r, idx) => ({
          id: r.id || `ex-${Date.now()}-${idx}`,
          name: r.name.trim() || 'Exercise',
          prescription: r.prescription.trim(),
        }));

      const latestWeight =
        user.bodyweightLog && user.bodyweightLog.length > 0
          ? user.bodyweightLog[user.bodyweightLog.length - 1].weightLbs
          : 200;

      const scaledMap = new Map<string, { stat: Realm.Strength | Realm.Agility; xpReward: number; creditReward: number }>();

      if (apiKey) {
        try {
          const scaled = await scaleScheduledWorkoutWithAi(
            apiKey,
            input.name,
            cleanedRows,
            latestWeight,
            Boolean(user.modes?.freeWeightsEnabled)
          );
          scaled.forEach(item => scaledMap.set(item.id, item));
        } catch (err) {
          console.error('Failed to scale workout with AI, using fallback:', err);
        }
      }

      const finalExercises: WorkoutExerciseItem[] = cleanedRows.map(row => {
        const aiItem = scaledMap.get(row.id);
        const isAgility = /run|jog|walk|cardio|row|bike|stretch|mobility|cooldown/i.test(row.name);
        return {
          id: row.id,
          name: row.name,
          prescription: row.prescription,
          completed: false,
          stat: aiItem?.stat || (isAgility ? Realm.Agility : Realm.Strength),
          xpReward: aiItem?.xpReward ?? (isAgility ? 12 : 18),
          creditReward: aiItem?.creditReward ?? 5,
          xpPending: !apiKey,
        };
      });

      const workoutId = input.id || `wk-${Date.now()}`;
      const newWorkout: ScheduledWorkout = {
        id: workoutId,
        name: input.name,
        days: input.days,
        exercises: finalExercises,
      };

      setUser(prev => {
        const existing = prev.scheduledWorkouts || [];
        const exists = existing.some(w => w.id === workoutId);
        const updatedWorkouts = exists
          ? existing.map(w => (w.id === workoutId ? newWorkout : w))
          : [...existing, newWorkout];

        return {
          ...prev,
          scheduledWorkouts: updatedWorkouts,
        };
      });
    },
    [apiKey, user.bodyweightLog, user.modes?.freeWeightsEnabled, setUser]
  );

  const handleToggleWorkoutExercise = useCallback(
    (workoutId: string, exerciseId: string) => {
      const todayStr = getTodayKey(getCurrentDate());
      const workout = (user.scheduledWorkouts || []).find(w => w.id === workoutId);
      const exercise = workout?.exercises.find(e => e.id === exerciseId);
      if (!workout || !exercise) return;

      const currentCompleted = user.completedWorkoutExerciseIdsByDate?.[todayStr] || [];
      const alreadyDone = currentCompleted.includes(exerciseId);

      if (alreadyDone) {
        setUser(prev => ({
          ...prev,
          completedWorkoutExerciseIdsByDate: {
            ...(prev.completedWorkoutExerciseIdsByDate || {}),
            [todayStr]: (prev.completedWorkoutExerciseIdsByDate?.[todayStr] || []).filter(id => id !== exerciseId),
          },
        }));
        return;
      }

      const nextCompleted = [...currentCompleted, exerciseId];
      const allWorkoutExercisesDone = workout.exercises.every(ex => nextCompleted.includes(ex.id));
      const isPaused = Boolean(user.modes?.vacationPaused);

      handleGrantReward(
        exercise.xpReward || 15,
        exercise.creditReward || 5,
        exercise.stat || Realm.Strength,
        exerciseId,
        u => ({
          completedWorkoutExerciseIdsByDate: {
            ...(u.completedWorkoutExerciseIdsByDate || {}),
            [todayStr]: nextCompleted,
          },
          streaks: {
            ...u.streaks,
            workouts: allWorkoutExercisesDone
              ? recordStreakCompletion(u.streaks.workouts, todayStr, isPaused)
              : u.streaks.workouts,
          },
        })
      );
    },
    [getCurrentDate, user.scheduledWorkouts, user.completedWorkoutExerciseIdsByDate, user.modes?.vacationPaused, handleGrantReward, setUser]
  );

  const handleGenerateQuests = useCallback(async () => {
    if (!apiKey) {
      setIsApiKeyModalOpen(true);
      return;
    }
    setIsLoadingQuests(true);
    setError(null);
    try {
      const contextualData: { [key: string]: string } = {};
      const gcal = integrations.find(i => i.id === 'gcal' && i.connected);
      const github = integrations.find(i => i.id === 'github' && i.connected);

      if (gcal) {
        const events = await getUpcomingEvents();
        contextualData.google_calendar = formatEventsForPrompt(events);
      }
      if (github) {
        const activity = await getRecentActivity('octocat');
        contextualData.github = formatGithubActivityForPrompt(activity);
      }

      const currentDate = getCurrentDate();
      const generated = await generateDailyQuests(apiKey, user, contextualData, chatHistory, false);
      const formattedQuests: Quest[] = generated.map((q: any) => ({
        ...q,
        realm: sanitizeRealm(q.realm),
        deadline: getFutureDateWithOffset(currentDate, q.deadlineHours || 24).toISOString(),
        penalty: q.penalty || { type: 'xp', amount: 8 },
        status: QuestStatus.Pending,
      }));

      setQuests(formattedQuests);
    } catch (err: any) {
      setError(err.message || 'Failed to generate daily quests.');
    } finally {
      setIsLoadingQuests(false);
    }
  }, [apiKey, integrations, getCurrentDate, user, chatHistory, getFutureDateWithOffset]);

  const handleAddQuest = useCallback(
    (newQuestData: Omit<Quest, 'id' | 'status'>) => {
      const currentDate = getCurrentDate();
      const newQuest: Quest = {
        ...newQuestData,
        id: `quest-${Date.now()}`,
        realm: sanitizeRealm(newQuestData.realm),
        status: QuestStatus.Pending,
        deadline: getFutureDateWithOffset(currentDate, 24).toISOString(),
        source: 'user',
      };
      setQuests(prev => [newQuest, ...prev]);
      setIsAddQuestModalOpen(false);
    },
    [getCurrentDate, getFutureDateWithOffset]
  );

  const handleSendMessage = useCallback(
    async (messageText: string) => {
      if (!apiKey) {
        setIsApiKeyModalOpen(true);
        return;
      }
      const userMessage: ChatMessage = {
        id: `msg-${Date.now()}`,
        sender: 'user',
        text: messageText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      const updatedHistory = [...chatHistory, userMessage];
      setChatHistory(updatedHistory);
      setIsChatbotLoading(true);

      try {
        const response = await getAiChatResponseAndActions(
          apiKey,
          user,
          updatedHistory,
          messageText,
          quests,
          majorGoals,
          storeItems
        );

        let actionSummary = '';
        if (response.functionCalls && response.functionCalls.length > 0) {
          for (const call of response.functionCalls) {
            const args = call.args || {};
            if (call.name === 'addQuest') {
              handleAddQuest({
                title: args.title || 'Custom Protocol',
                description: '',
                realm: sanitizeRealm(args.realm || Realm.Constitution),
                knowledgeTopics: [],
                xp_reward: args.xp_reward || 15,
                credit_reward: args.credit_reward || 5,
                difficulty: args.difficulty || Difficulty.Easy,
                duration_est_min: 0,
              });
              actionSummary += `\n[Added quest: ${args.title}]`;
            } else if (call.name === 'completeQuest') {
              const match = quests.find(q => q.title.toLowerCase().includes(String(args.questTitle || '').toLowerCase()));
              if (match) {
                handleCompleteQuest(match.id);
                actionSummary += `\n[Completed quest: ${match.title}]`;
              }
            } else if (call.name === 'updateDailyBaseline') {
              setUser(prev => ({
                ...prev,
                dailyBaseline: {
                  ...prev.dailyBaseline,
                  pushups: typeof args.pushups === 'number' ? args.pushups : prev.dailyBaseline.pushups,
                  squats: typeof args.squats === 'number' ? args.squats : prev.dailyBaseline.squats,
                  legLifts: typeof args.legLifts === 'number' ? args.legLifts : prev.dailyBaseline.legLifts,
                  stretchMinutes: typeof args.stretchMinutes === 'number' ? args.stretchMinutes : prev.dailyBaseline.stretchMinutes,
                  runMiles: typeof args.runMiles === 'number' ? args.runMiles : prev.dailyBaseline.runMiles,
                },
              }));
              actionSummary += `\n[Updated daily baseline targets]`;
            } else if (call.name === 'setVacationMode') {
              setUser(prev => ({
                ...prev,
                modes: {
                  ...prev.modes,
                  vacationPaused: Boolean(args.paused),
                },
              }));
              actionSummary += `\n[Vacation / Pause Mode: ${args.paused ? 'ON' : 'OFF'}]`;
            } else if (call.name === 'logBodyweight' && typeof args.weightLbs === 'number') {
              handleAddBodyweight(args.weightLbs, args.note);
              actionSummary += `\n[Logged bodyweight: ${args.weightLbs} lbs]`;
            } else if (call.name === 'updateUserState') {
              setUser(prev => ({
                ...prev,
                state: {
                  ...prev.state,
                  ...args,
                },
              }));
              actionSummary += `\n[Updated protocol goals]`;
            }
          }
        }

        const aiReply: ChatMessage = {
          id: `msg-${Date.now() + 1}`,
          sender: 'ai',
          text: `${response.text || 'Acknowledged.'}${actionSummary}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setChatHistory(prev => [...prev, aiReply]);
      } catch (err: any) {
        setChatHistory(prev => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            sender: 'ai',
            text: `System error: ${err.message}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } finally {
        setIsChatbotLoading(false);
      }
    },
    [apiKey, chatHistory, user, quests, majorGoals, storeItems, handleAddQuest, handleCompleteQuest, setUser, handleAddBodyweight]
  );

  const handleOpenLootbox = useCallback(() => {
    const today = getTodayKey(getCurrentDate());
    if (lastLootboxClaim === today) return;
    setLastLootboxClaim(today);
    handleGrantReward(35, 15, Realm.Constitution, 'daily-payload');
  }, [getCurrentDate, lastLootboxClaim, handleGrantReward]);

  const handleBuyStoreItem = useCallback(
    (item: StoreItem) => {
      if (user.wallet.credits < item.cost) return;
      setUser(prev => ({
        ...prev,
        wallet: { ...prev.wallet, credits: prev.wallet.credits - item.cost },
        inventory: [...prev.inventory, { itemId: item.id, quantity: 1 }],
      }));
    },
    [user.wallet.credits, setUser]
  );

  const handleUseInventoryItem = useCallback(
    (itemId: string) => {
      const entry = user.inventory.find(i => i.itemId === itemId);
      const storeItem = storeItems.find(s => s.id === itemId);
      if (!entry || !storeItem) return;
      const now = Date.now();
      const durationMs = (storeItem.effect.duration || 24) * 60 * 60 * 1000;
      const buff: ActiveBuff = {
        id: `buff-${Date.now()}`,
        itemId: storeItem.id,
        itemName: storeItem.name,
        effect: storeItem.effect,
        expiryTimestamp: now + durationMs,
      };
      setUser(prev => ({
        ...prev,
        inventory: prev.inventory
          .map(i => (i.itemId === itemId ? { ...i, quantity: i.quantity - 1 } : i))
          .filter(i => i.quantity > 0),
        activeBuffs: [...prev.activeBuffs, buff],
      }));
    },
    [user.inventory, storeItems, setUser]
  );

  const handleStakeBuff = useCallback(
    (itemId: string, amount: number) => {
      if (user.wallet.credits < amount) return;
      setUser(prev => ({
        ...prev,
        wallet: { ...prev.wallet, credits: prev.wallet.credits - amount },
        stakedBuffs: {
          ...prev.stakedBuffs,
          [itemId]: (prev.stakedBuffs[itemId] || 0) + amount,
        },
      }));
    },
    [user.wallet.credits, setUser]
  );

  const handleUnstakeBuff = useCallback(
    (itemId: string) => {
      const staked = user.stakedBuffs[itemId] || 0;
      if (staked <= 0) return;
      setUser(prev => {
        const nextStaked = { ...prev.stakedBuffs };
        delete nextStaked[itemId];
        return {
          ...prev,
          wallet: { ...prev.wallet, credits: prev.wallet.credits + staked },
          stakedBuffs: nextStaked,
        };
      });
    },
    [user.stakedBuffs, setUser]
  );

  const handleSaveSkill = useCallback(
    (skillData: Omit<Skill, 'id' | 'level' | 'xp' | 'xpToNextLevel'>, id?: string) => {
      const sanitized = { ...skillData, realm: sanitizeRealm(skillData.realm) };
      setUser(prev => {
        const nextTree = { ...prev.skill_tree };
        if (id && nextTree[id]) {
          nextTree[id] = { ...nextTree[id], ...sanitized };
        } else {
          const newId = `skill-${Date.now()}`;
          nextTree[newId] = {
            id: newId,
            ...sanitized,
            level: 1,
            xp: 0,
            xpToNextLevel: getXpThresholdForSkillLevel(1, sanitized.xpScale),
          };
        }
        return { ...prev, skill_tree: recalculateSkillTree(nextTree, prev.knowledgeBase) };
      });
      setIsSkillModalOpen(false);
      setEditingSkill(null);
    },
    [setUser]
  );

  const handleSaveTopic = useCallback(
    (topicData: Omit<KnowledgeTopic, 'id'>, id?: string) => {
      setUser(prev => {
        const nextKb = { ...prev.knowledgeBase };
        if (id && nextKb[id]) {
          nextKb[id] = { ...nextKb[id], ...topicData };
        } else {
          const newId = `topic-${Date.now()}`;
          nextKb[newId] = { id: newId, ...topicData };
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

  const handleDeleteTopic = useCallback(
    (topicId: string) => {
      setUser(prev => {
        const nextKb = { ...prev.knowledgeBase };
        delete nextKb[topicId];
        return {
          ...prev,
          knowledgeBase: nextKb,
          skill_tree: recalculateSkillTree(prev.skill_tree, nextKb),
        };
      });
    },
    [setUser]
  );

  const handleBulkAddTopics = useCallback(
    (skillId: string, topicNames: string[]) => {
      setUser(prev => {
        const nextKb = { ...prev.knowledgeBase };
        topicNames.forEach((name, idx) => {
          const clean = name.trim();
          if (!clean) return;
          const id = `topic-${Date.now()}-${idx}`;
          nextKb[id] = { id, skillId, name: clean, difficulty: TopicDifficulty.Medium };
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
    (goalData: Omit<MajorGoal, 'id'>, id?: string) => {
      if (id) {
        setMajorGoals(prev => prev.map(g => (g.id === id ? { ...goalData, id } : g)));
      } else {
        setMajorGoals(prev => [{ ...goalData, id: `goal-${Date.now()}` }, ...prev]);
      }
      setIsMajorGoalModalOpen(false);
      setEditingMajorGoal(null);
    },
    []
  );

  const handleCompleteMajorGoal = useCallback(
    (goal: MajorGoal) => {
      const skill = goal.skillId ? user.skill_tree[goal.skillId] : undefined;
      handleGrantReward(goal.xp_reward, goal.credit_reward, skill?.realm || Realm.Constitution, goal.id);
      setMajorGoals(prev => prev.filter(g => g.id !== goal.id));
      setUser(prev => ({
        ...prev,
        completedMajorGoals: [...(prev.completedMajorGoals || []), goal],
      }));
    },
    [user.skill_tree, handleGrantReward, setUser]
  );

  const handleSyllabusBreakdown = useCallback(
    async (goal: MajorGoal) => {
      if (!apiKey) {
        setIsApiKeyModalOpen(true);
        return;
      }
      setGoalForBreakdown(goal);
      setIsBreakdownModalOpen(true);
      setIsGeneratingTopics(true);
      try {
        const skill = (goal.skillId && user.skill_tree[goal.skillId]) || Object.values(user.skill_tree)[0];
        const existing = Object.values(user.knowledgeBase).filter(t => t.skillId === skill?.id);
        const topics = skill
          ? await generateTopicsFromSyllabus(apiKey, goal.syllabus || goal.description, skill, existing)
          : [];
        setGeneratedTopics(topics);
      } catch (err) {
        console.error(err);
        setGeneratedTopics([]);
      } finally {
        setIsGeneratingTopics(false);
      }
    },
    [apiKey, user.skill_tree, user.knowledgeBase]
  );

  const currentDate = getCurrentDate();
  const todayKey = getTodayKey(currentDate);
  const todayDayName = getDayOfWeekKey(currentDate);
  const todaysWorkouts = (user.scheduledWorkouts || []).filter(w => w.days.includes(todayDayName));
  const completedWorkoutExerciseIds = user.completedWorkoutExerciseIdsByDate?.[todayKey] || [];
  const activeArc = allArcs.find(a => a.id === activeArcId) || null;

  const navItems: { id: View; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Quests', icon: <LayoutDashboard size={18} /> },
    { id: 'stats', label: 'Stats', icon: <BarChart3 size={18} /> },
    { id: 'skill_tree', label: 'Skills', icon: <Dna size={18} /> },
    { id: 'chatbot', label: 'System', icon: <BotMessageSquare size={18} /> },
    { id: 'inventory', label: 'Gear', icon: <Package size={18} /> },
    { id: 'more', label: 'More', icon: <MoreHorizontal size={18} /> },
  ];

  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col">
      <Header
        user={user}
        userPicture={userPicture}
        onSettingsClick={() => setIsSettingsOpen(true)}
        syncStatus={syncStatus}
      />

      <nav className="bg-primary/50 border-b border-white/[0.06] px-3 sm:px-6 lg:px-8 py-1.5">
        <div className="max-w-7xl mx-auto flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
          {navItems.map(item => {
            const isActive =
              view === item.id ||
              (item.id === 'stats' && view === 'analytics') ||
              (item.id === 'more' &&
                ['store', 'staking', 'system_log', 'story_log', 'badges', 'journal', 'timer', 'system_mechanics'].includes(view));

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider transition-colors shrink-0 ${
                  isActive
                    ? 'bg-accent-primary text-slate-950 font-bold'
                    : 'text-text-secondary hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main className="flex-1 overflow-y-auto custom-scrollbar px-3 sm:px-6 lg:px-8 py-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
          >
            {view === 'dashboard' && (
              <Dashboard
                user={user}
                quests={quests}
                activeArc={activeArc}
                majorGoals={majorGoals}
                onCompleteQuest={handleCompleteQuest}
                onGenerateQuests={handleGenerateQuests}
                isLoading={isLoadingQuests}
                error={error}
                onOpenLootbox={handleOpenLootbox}
                isLootboxClaimed={lastLootboxClaim === todayKey}
                onAddQuestClick={() => setIsAddQuestModalOpen(true)}
                onAddMajorGoal={() => {
                  setEditingMajorGoal(null);
                  setIsMajorGoalModalOpen(true);
                }}
                onBulkAddMajorGoal={() => setIsBulkGoalModalOpen(true)}
                onEditMajorGoal={g => {
                  setEditingMajorGoal(g);
                  setIsMajorGoalModalOpen(true);
                }}
                onCompleteMajorGoal={handleCompleteMajorGoal}
                onSyllabusBreakdown={handleSyllabusBreakdown}
                currentDate={currentDate}
                onQuickLog={handleQuickLog}
                onCompletePenalty={handleCompletePenalty}
                todaysWorkouts={todaysWorkouts}
                completedWorkoutExerciseIds={completedWorkoutExerciseIds}
                onToggleWorkoutExercise={handleToggleWorkoutExercise}
                onSaveScheduledWorkout={handleSaveScheduledWorkout}
              />
            )}

            {(view === 'stats' || view === 'analytics') && (
              <Analytics
                user={user}
                weeklyProgress={weeklyProgress}
                activityLog={activityLog}
                currentDate={currentDate}
                onAddBodyweight={handleAddBodyweight}
              />
            )}

            {view === 'skill_tree' && (
              <SkillTree
                user={user}
                onAddSkill={() => {
                  setEditingSkill(null);
                  setIsSkillModalOpen(true);
                }}
                onEditSkill={s => {
                  setEditingSkill(s);
                  setIsSkillModalOpen(true);
                }}
                onAddTopic={skillId => {
                  setEditingTopic(null);
                  setDefaultSkillForTopic(skillId);
                  setIsTopicModalOpen(true);
                }}
                onEditTopic={t => {
                  setEditingTopic(t);
                  setIsTopicModalOpen(true);
                }}
                onDeleteTopic={handleDeleteTopic}
                onBulkAddTopics={skill => {
                  setSkillForBulkAdd(skill);
                  setIsBulkAddModalOpen(true);
                }}
                onGenerateTopics={async skill => {
                  if (!apiKey) {
                    setIsApiKeyModalOpen(true);
                    return;
                  }
                  const topics = await generateKnowledgeTopics(apiKey, skill);
                  handleBulkAddTopics(skill.id, topics);
                }}
              />
            )}

            {view === 'chatbot' && (
              <Chatbot
                messages={chatHistory}
                onSendMessage={handleSendMessage}
                isLoading={isChatbotLoading}
              />
            )}

            {view === 'inventory' && (
              <Inventory
                inventory={user.inventory}
                onUseItem={handleUseInventoryItem}
              />
            )}

            {view === 'store' && (
              <Store
                items={storeItems}
                userCredits={user.wallet.credits}
                onBuyItem={handleBuyStoreItem}
                onAddStoreItem={() => {
                  setEditingStoreItem(null);
                  setIsStoreItemModalOpen(true);
                }}
                onEditStoreItem={item => {
                  setEditingStoreItem(item);
                  setIsStoreItemModalOpen(true);
                }}
              />
            )}

            {view === 'staking' && (
              <Staking
                items={storeItems}
                stakedBuffs={user.stakedBuffs}
                userCredits={user.wallet.credits}
                onStake={handleStakeBuff}
                onUnstake={handleUnstakeBuff}
              />
            )}

            {view === 'system_log' && <SystemLog messages={systemMessages} />}
            {view === 'story_log' && <StoryLog entries={storyLog} />}
            {view === 'badges' && (
              <Badges
                allBadges={allBadges}
                unlockedBadgeIds={user.unlockedBadges}
                onAddBadge={() => {
                  setEditingBadge(null);
                  setIsBadgeModalOpen(true);
                }}
                onEditBadge={b => {
                  setEditingBadge(b);
                  setIsBadgeModalOpen(true);
                }}
              />
            )}
            {view === 'journal' && (
              <Journal
                entries={journalEntries}
                majorGoals={majorGoals}
                onAddEntry={entry => setJournalEntries(prev => [entry, ...prev])}
                onGenerateChecklist={async (reflection, goal) => {
                  if (!apiKey) return [];
                  return generateJournalChecklist(apiKey, reflection, goal, user);
                }}
                onAddGeneratedQuests={items => {
                  items.forEach(item =>
                    handleAddQuest({
                      title: item.title,
                      description: item.description,
                      realm: item.realm,
                      knowledgeTopics: [],
                      xp_reward: item.xp_reward,
                      credit_reward: 5,
                      difficulty: Difficulty.Easy,
                      duration_est_min: 0,
                    })
                  );
                }}
              />
            )}
            {view === 'timer' && <Timer />}
            {view === 'system_mechanics' && <SystemMechanics />}

            {view === 'more' && (
              <Menu
                onNavigate={target => setView(target as View)}
                onOpenRecommendations={async () => {
                  if (!apiKey) {
                    setIsApiKeyModalOpen(true);
                    return;
                  }
                  setIsRecommendationsModalOpen(true);
                  setIsGeneratingRecommendations(true);
                  try {
                    const recs = await generateRecommendations(apiKey, user, majorGoals);
                    setAiRecommendations(recs);
                  } finally {
                    setIsGeneratingRecommendations(false);
                  }
                }}
                onOpenArcModal={() => {
                  setEditingArc(null);
                  setIsArcModalOpen(true);
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <RewardToast notifications={rewardNotifications} onDismiss={id => setRewardNotifications(prev => prev.filter(n => n.id !== id))} />
      {levelUpData && <LevelUpAnimation level={levelUpData.level} rank={levelUpData.rank} />}

      <EnterApiKeyModal
        isOpen={isApiKeyModalOpen}
        onSave={handleSaveApiKey}
        onClose={() => setIsApiKeyModalOpen(false)}
        currentKey={apiKey}
      />

      <NameEntryModal
        isOpen={isNameEntryModalOpen}
        onSave={handleSaveName}
        currentName={user.name}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
        onUpdateUser={updates => setUser(prev => ({ ...prev, ...updates }))}
        integrations={integrations}
        onToggleIntegration={id =>
          setIntegrations(prev => prev.map(i => (i.id === id ? { ...i, connected: !i.connected } : i)))
        }
        onResetData={handleResetData}
        onExportData={() => {
          const blob = new Blob([JSON.stringify({ user, quests, majorGoals, journalEntries }, null, 2)], {
            type: 'application/json',
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `system-backup-${todayKey}.json`;
          a.click();
          URL.revokeObjectURL(url);
        }}
        onImportData={raw => {
          const parsed = JSON.parse(raw);
          setStateFromData(parsed);
        }}
        userPicture={userPicture}
        onProfilePictureChange={handleProfilePictureChange}
        apiKey={apiKey}
        onOpenApiKeyModal={() => {
          setIsSettingsOpen(false);
          setIsApiKeyModalOpen(true);
        }}
      />

      <AddQuestModal
        isOpen={isAddQuestModalOpen}
        onClose={() => setIsAddQuestModalOpen(false)}
        onAddQuest={handleAddQuest}
        user={user}
      />

      <AddEditSkillModal
        isOpen={isSkillModalOpen}
        onClose={() => {
          setIsSkillModalOpen(false);
          setEditingSkill(null);
        }}
        onSave={handleSaveSkill}
        skill={editingSkill}
      />

      <AddEditTopicModal
        isOpen={isTopicModalOpen}
        onClose={() => {
          setIsTopicModalOpen(false);
          setEditingTopic(null);
        }}
        onSave={handleSaveTopic}
        topic={editingTopic}
        skills={Object.values(user.skill_tree)}
        defaultSkillId={defaultSkillForTopic}
      />

      <AddBulkTopicsModal
        isOpen={isBulkAddModalOpen}
        onClose={() => {
          setIsBulkAddModalOpen(false);
          setSkillForBulkAdd(null);
        }}
        skill={skillForBulkAdd}
        onBulkAdd={handleBulkAddTopics}
      />

      <AddEditMajorGoalModal
        isOpen={isMajorGoalModalOpen}
        onClose={() => {
          setIsMajorGoalModalOpen(false);
          setEditingMajorGoal(null);
        }}
        onSave={handleSaveMajorGoal}
        goal={editingMajorGoal}
        skills={Object.values(user.skill_tree)}
        xpForNextSixLevels={calculateXpForNextNLevels(user.level_overall, 6)}
      />

      <BulkAddMajorGoalsModal
        isOpen={isBulkGoalModalOpen}
        onClose={() => setIsBulkGoalModalOpen(false)}
        onAddGoals={goals => setMajorGoals(prev => [...goals.map((g, i) => ({ ...g, id: `goal-${Date.now()}-${i}` })), ...prev])}
        user={user}
        apiKey={apiKey}
        xpForNextSixLevels={calculateXpForNextNLevels(user.level_overall, 6)}
      />

      <SyllabusBreakdownModal
        isOpen={isBreakdownModalOpen}
        onClose={() => {
          setIsBreakdownModalOpen(false);
          setGoalForBreakdown(null);
        }}
        goal={goalForBreakdown}
        topics={generatedTopics}
        isLoading={isGeneratingTopics}
        onAddSelectedTopics={selected => {
          const fallbackSkill = (goalForBreakdown?.skillId && user.skill_tree[goalForBreakdown.skillId]) || Object.values(user.skill_tree)[0];
          if (fallbackSkill) handleBulkAddTopics(fallbackSkill.id, selected);
          setIsBreakdownModalOpen(false);
        }}
      />

      <AddEditArcModal
        isOpen={isArcModalOpen}
        onClose={() => {
          setIsArcModalOpen(false);
          setEditingArc(null);
        }}
        onSave={arcData => {
          const newArc: Arc = { ...arcData, id: editingArc?.id || `arc-${Date.now()}`, isGenerated: true };
          setAllArcs(prev => (editingArc ? prev.map(a => (a.id === editingArc.id ? newArc : a)) : [...prev, newArc]));
          setActiveArcId(newArc.id);
          setIsArcModalOpen(false);
        }}
        arc={editingArc}
        apiKey={apiKey}
      />

      <AddEditBadgeModal
        isOpen={isBadgeModalOpen}
        onClose={() => {
          setIsBadgeModalOpen(false);
          setEditingBadge(null);
        }}
        onSave={async badgeData => {
          let finalBadge = badgeData;
          if (!editingBadge && apiKey) {
            finalBadge = await generateBadge(apiKey, badgeData.description);
          }
          if (editingBadge) {
            setAllBadges(prev => prev.map(b => (b.id === editingBadge.id ? { ...editingBadge, ...finalBadge } : b)));
          } else {
            setAllBadges(prev => [...prev, { ...finalBadge, id: `badge-${Date.now()}`, isGenerated: true }]);
          }
          setIsBadgeModalOpen(false);
        }}
        badge={editingBadge}
      />

      <AddStoreItemModal
        isOpen={isStoreItemModalOpen}
        onClose={() => {
          setIsStoreItemModalOpen(false);
          setEditingStoreItem(null);
        }}
        onSave={itemData => {
          if (editingStoreItem) {
            setStoreItems(prev => prev.map(i => (i.id === editingStoreItem.id ? { ...editingStoreItem, ...itemData } : i)));
          } else {
            setStoreItems(prev => [...prev, { ...itemData, id: `item-${Date.now()}` }]);
          }
          setIsStoreItemModalOpen(false);
        }}
        item={editingStoreItem}
        user={user}
        apiKey={apiKey}
      />

      <RecommendationsModal
        isOpen={isRecommendationsModalOpen}
        onClose={() => setIsRecommendationsModalOpen(false)}
        recommendations={aiRecommendations}
        isLoading={isGeneratingRecommendations}
        onAddSkill={rec =>
          handleSaveSkill({
            name: rec.name,
            realm: sanitizeRealm(rec.realm),
            description: rec.reason,
            isActive: true,
            priority: 3,
            xpScale: 1,
          })
        }
        onAddTopic={rec =>
          handleSaveTopic({
            skillId: rec.skillId || Object.keys(user.skill_tree)[0] || 'skill-longevity',
            name: rec.name,
            difficulty: TopicDifficulty.Medium,
          })
        }
      />
    </div>
  );
};

export default App;
