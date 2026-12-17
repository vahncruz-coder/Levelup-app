    shortTermGoals:
      'Lock in daily push-ups, squats, leg lifts, stretching, 2-mile run, supplements, clean whole-food diet, and consistent sleep.',
    emergencyGoals: 'Keep the baseline streak alive on busy days. Use Fatigue Protocol (60% volume) rather than skipping.',
    sideQuests: 'Scheduled gym strength blocks (Mon/Wed/Fri) and bodyweight tracking.',
  },
};

export const INITIAL_QUESTS: Quest[] = [
  {
    id: 'daily-pushups',
    title: '60 Push-Ups',
    description: '',
    realm: Realm.Strength,
    knowledgeTopics: ['str_1'],
    xp_reward: 15,
    credit_reward: 5,
    difficulty: Difficulty.Easy,
    duration_est_min: 0,
    status: QuestStatus.Pending,
    isDailyBaseline: true,
    penalty: { type: 'xp', amount: 8 },
    source: 'ai_system',
  },
  {
    id: 'daily-squats',
    title: '60 Squats',
    description: '',
    realm: Realm.Strength,
    knowledgeTopics: ['str_1'],
    xp_reward: 15,
    credit_reward: 5,
    difficulty: Difficulty.Easy,
    duration_est_min: 0,
    status: QuestStatus.Pending,
    isDailyBaseline: true,
    penalty: { type: 'xp', amount: 8 },
    source: 'ai_system',
  },
  {
    id: 'daily-leglifts',
    title: '30 Leg Lifts',
    description: '',
    realm: Realm.Strength,
    knowledgeTopics: ['str_2'],
    xp_reward: 12,
    credit_reward: 4,
    difficulty: Difficulty.Easy,
    duration_est_min: 0,
    status: QuestStatus.Pending,
    isDailyBaseline: true,
    penalty: { type: 'xp', amount: 8 },
    source: 'ai_system',
  },
  {
    id: 'daily-stretch',
    title: '15m Stretching',
    description: '',
    realm: Realm.Agility,
    knowledgeTopics: ['agi_2'],
    xp_reward: 12,
    credit_reward: 4,
    difficulty: Difficulty.Easy,
    duration_est_min: 0,
    status: QuestStatus.Pending,
    isDailyBaseline: true,
    penalty: { type: 'xp', amount: 8 },
    source: 'ai_system',
  },
  {
    id: 'daily-run',
    title: '2-Mile Run',
    description: '',
    realm: Realm.Agility,
    knowledgeTopics: ['agi_1'],
    xp_reward: 25,
    credit_reward: 8,
    difficulty: Difficulty.Medium,
    duration_est_min: 0,
    status: QuestStatus.Pending,
    isDailyBaseline: true,
    penalty: { type: 'xp', amount: 8 },
    source: 'ai_system',
  },
];

export const INITIAL_STORY_LOG: StoryLogEntry[] = [
  {
    id: 'story-init',
    date: todayIsoDate,
    title: 'System Initialized',
    narrative: 'Biological Optimization Protocol online. Baseline dailies locked across Strength, Agility, Constitution, and Mind.',
  },
];

export const INITIAL_INTEGRATIONS: Integration[] = [
  {
    id: 'gcal',
    name: 'Google Calendar',
    connected: false,
    description: 'Sync upcoming schedule blocks for context-aware quest pacing.',
  },
  {
    id: 'github',
    name: 'GitHub Activity',
    connected: false,
    description: 'Optional activity feed integration.',
  },
];

export const INITIAL_SYSTEM_MESSAGES: SystemMessage[] = [
  {
    id: 'sys-init-1',
    text: 'System online. Daily baseline quests calibrated.',
    timestamp: 'Now',
    type: 'system',
  },
];

export const STORE_ITEMS: StoreItem[] = [
  {
    id: 'item-xp-boost-con',
    name: 'Recovery Tonic (24h)',
    description: '+25% XP on Constitution quests for 24 hours.',
    cost: 40,
    category: 'Buff',
    effect: {
      type: 'XP_BOOST',
      value: 1.25,
      duration: 24,
      realms: [Realm.Constitution],
    },
  },
  {
    id: 'item-xp-boost-all',
    name: 'Protocol Surge (24h)',
    description: '+20% XP across all 4 stats for 24 hours.',
    cost: 75,
    category: 'Buff',
    effect: {
      type: 'XP_BOOST',
      value: 1.2,
      duration: 24,
      realms: [Realm.Strength, Realm.Agility, Realm.Constitution, Realm.Mind],
    },
  },
  {
    id: 'item-streak-saver',
    name: 'Grace Token',
    description: 'Protects your daily streak if an emergency prevents completion.',
    cost: 100,
    category: 'Utility',
    effect: {
      type: 'STREAK_SAVER',
      value: 1,
    },
  },
  {
    id: 'item-reward-movie',
    name: 'Guilt-Free Downtime Block',
    description: 'Redeem for an uninterrupted 2-hour gaming or movie session.',
    cost: 60,
    category: 'Reward',
    effect: {
      type: 'REAL_WORLD_REWARD',
    },
  },
];

export const BADGE_DEFINITIONS: Badge[] = [
  {
    id: 'first_quest',
    name: 'First Rep',
    description: 'Complete your first quest.',
    icon: 'CheckCircle' in ICON_MAP ? 'CheckCircle' : 'Star',
  },
  {
    id: 'ten_quests',
    name: 'Consistent Operator',
    description: 'Complete 10 quests.',
    icon: 'Repeat',
  },
  {
    id: 'fifty_quests',
    name: 'Protocol Veteran',
    description: 'Complete 50 quests.',
    icon: 'ShieldCheck',
  },
  {
    id: 'first_boss',
    name: 'Major Milestone',
    description: 'Complete a boss or protocol quest.',
    icon: 'Crown',
  },
  {
    id: 'level_10',
    name: 'Level 10',
    description: 'Reach overall Level 10.',
    icon: 'Award',
  },
  {
    id: 'level_25',
    name: 'Level 25',
    description: 'Reach overall Level 25.',
    icon: 'ChevronsUp',
  },
  {
    id: 'body_adept',
    name: 'Strength Foundation',
    description: 'Reach Level 5 in any Strength skill.',
    icon: 'Swords',
  },
  {
    id: 'spirit_adept',
    name: 'Longevity Core',
    description: 'Reach Level 5 in any Constitution skill.',
    icon: 'Heart',
  },
  {
    id: 'mind_adept',
    name: 'Iron Focus',
    description: 'Reach Level 5 in any Mind skill.',
    icon: 'BrainCircuit',
  },
];

export const INITIAL_WEEKLY_PROGRESS: WeeklyProgress[] = [
  { day: 'Mon', xp: 0 },
  { day: 'Tue', xp: 0 },
  { day: 'Wed', xp: 0 },
  { day: 'Thu', xp: 0 },
  { day: 'Fri', xp: 0 },
  { day: 'Sat', xp: 0 },
  { day: 'Sun', xp: 0 },
];

export const INITIAL_ACTIVITY_DATA: ActivityData[] = [];

export const INITIAL_MAJOR_GOALS: MajorGoal[] = [
  {
    id: 'goal-longevity-90',
    title: '90-Day Baseline Consistency',
    description: 'Maintain daily calisthenics, supplements, whole-food nutrition, and sleep boundaries for 90 days.',
    type: 'Protocol',
    deadline: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    xp_reward: 500,
    credit_reward: 150,
    skillId: 'longevity_nutrition',
  },
];

export const INITIAL_JOURNAL_ENTRIES: JournalEntry[] = [];
