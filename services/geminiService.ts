import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import {
  User,
  Quest,
  Realm,
  Difficulty,
  QuestStatus,
  ChatMessage,
  Skill,
  KnowledgeTopic,
  MajorGoal,
  Arc,
  Badge,
  StoreItem,
  AiRecommendations,
} from '../types';
import { ICON_MAP } from '../constants';

const MODEL_ID = 'gemini-3.5-flash-lite';

const handleApiError = (error: unknown): never => {
  const errorMessage = error instanceof Error ? error.message : String(error);
  console.error('Gemini API Error:', error);
  if (errorMessage.includes('JSON')) {
    throw new Error('AI response was not valid JSON. Please try again.');
  }
  throw new Error(`Failed to communicate with Gemini API: ${errorMessage}`);
};

function getSanitizedUserForPrompt(user: User) {
  const { name, level_overall, stats, knowledgeBase, skill_tree, state, dailyBaseline, modes } = user;
  const activeSkillIds = new Set(
    Object.values(skill_tree)
      .filter((s: Skill) => s.isActive)
      .map((s: Skill) => s.id)
  );

  const skills = Object.values(skill_tree)
    .filter((s: Skill) => s.isActive)
    .map((s: Skill) => ({ id: s.id, name: s.name, realm: s.realm, level: s.level, priority: s.priority }));

  const topics = Object.values(knowledgeBase)
    .filter((t: KnowledgeTopic) => activeSkillIds.has(t.skillId))
    .map((t: KnowledgeTopic) => ({
      topic_id: t.id,
      topic_name: t.name,
      difficulty: t.difficulty,
      skill: skill_tree[t.skillId]?.name,
    }));

  return { name, level: level_overall, stats, dailyBaseline, modes, state, skills, knowledge_topics: topics };
}

export const generateDailyQuests = async (
  apiKey: string,
  user: User,
  contextualData: { [key: string]: string },
  chatHistory: ChatMessage[],
  _shouldGenerateWeeklyBoss: boolean
): Promise<any[]> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const userProfile = getSanitizedUserForPrompt(user);

    const scaleFactor = user.modes?.fatigueProtocol ? 0.6 : 1.0;
    const pushups = Math.max(15, Math.round((user.dailyBaseline?.pushups ?? 60) * scaleFactor));
    const squats = Math.max(15, Math.round((user.dailyBaseline?.squats ?? 60) * scaleFactor));
    const legLifts = Math.max(10, Math.round((user.dailyBaseline?.legLifts ?? 30) * scaleFactor));
    const stretchMin = Math.max(5, Math.round((user.dailyBaseline?.stretchMinutes ?? 15) * scaleFactor));
    const runMiles = user.modes?.quietMode
      ? `${Math.max(1, Number(((user.dailyBaseline?.runMiles ?? 2) * 0.5).toFixed(1)))} Mile Brisk Walk / Mobility`
      : `${user.dailyBaseline?.runMiles ?? 2}-Mile Run`;
    const bonusCount = Math.min(3, Math.max(2, user.dailyBaseline?.bonusQuestCount ?? 2));

    const formattedHistory =
      chatHistory.length > 0
        ? `RECENT SYSTEM CHAT:\n${chatHistory
            .slice(-4)
            .map(m => `${m.sender === 'user' ? 'User' : 'System'}:${m.text}`)
            .join('\n')}\n`
        : '';

    const contextualDataString = Object.entries(contextualData)
      .map(([source, data]) => `--- ${source.toUpperCase()} ---\n${data}`)
      .join('\n\n');

    const prompt = `
You are the System in a minimalist biological optimization and longevity tracker for a busy parent with kids.
Focus strictly on longevity, calisthenics/bodyweight fitness, aerobic capacity, mobility, nutrition, sleep, supplements, and mental resilience. No coding, exams, or multi-hour gym blocks.

USER PROFILE:
${JSON.stringify(userProfile, null, 2)}

${contextualDataString}
${formattedHistory}
${user.activeArc ? `ACTIVE ARC: ${user.activeArc.title} —${user.activeArc.description}` : ''}

INSTRUCTIONS:
1. First, output these EXACT 5 baseline daily quests (set isDailyBaseline: true on each):
   - "${pushups} Push-Ups" (realm: "Strength")
   - "${squats} Squats" (realm: "Strength")
   - "${legLifts} Leg Lifts" (realm: "Strength")
   - "${stretchMin}m Stretching" (realm: "Agility")
   - "${runMiles}" (realm: "Agility")
2. After those 5 quests, generate ${bonusCount} short, practical longevity or mental discipline quests (set isDailyBaseline: false) that fit family/work life (e.g., cold shower, no late screens, 10-min mobility, hydration/protein check, calm breathing).
3. Keep titles concise and exact. Leave description as an empty string "". Set duration_est_min to 0.
4. Set deadlineHours to 24 and penalty to { "type": "xp", "amount": 8 }.
`;

    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              realm: { type: Type.STRING, enum: Object.values(Realm) },
              knowledgeTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
              xp_reward: { type: Type.INTEGER },
              credit_reward: { type: Type.INTEGER },
              difficulty: { type: Type.STRING, enum: Object.values(Difficulty) },
              duration_est_min: { type: Type.INTEGER },
              isDailyBaseline: { type: Type.BOOLEAN },
              source: { type: Type.STRING, enum: ['google_calendar', 'github', 'ai_system'] },
              deadlineHours: { type: Type.INTEGER },
              penalty: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, enum: ['xp', 'credits'] },
                  amount: { type: Type.INTEGER },
                },
              },
            },
            required: ['title', 'description', 'realm', 'knowledgeTopics', 'xp_reward', 'credit_reward', 'difficulty', 'duration_est_min'],
          },
        },
      },
    });

    const jsonResponse = JSON.parse(response.text || '[]');
    if (!Array.isArray(jsonResponse)) {
      throw new Error('Invalid quest array from Gemini API.');
    }

    return jsonResponse.map((questData: any, index: number) => ({
      ...questData,
      id: `gemini-quest-${Date.now()}-${index}`,
      status: QuestStatus.Pending,
      source: questData.source || 'ai_system',
    }));
  } catch (error) {
    handleApiError(error);
  }
};

const tools: FunctionDeclaration[] = [
  {
    name: 'addQuest',
    description: 'Adds a new personal quest to the active quest list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Exact quest title/target.' },
        realm: { type: Type.STRING, enum: Object.values(Realm) },
        difficulty: { type: Type.STRING, enum: Object.values(Difficulty) },
        xp_reward: { type: Type.INTEGER },
        credit_reward: { type: Type.INTEGER },
      },
      required: ['title', 'realm'],
    },
  },
  {
    name: 'completeQuest',
    description: 'Completes an active quest matching the given title.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        questTitle: { type: Type.STRING },
      },
      required: ['questTitle'],
    },
  },
  {
    name: 'updateDailyBaseline',
    description: 'Updates daily calisthenics/mobility/run baseline targets when the user asks to make dailies harder, easier, or adjust specific numbers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        pushups: { type: Type.INTEGER },
        squats: { type: Type.INTEGER },
        legLifts: { type: Type.INTEGER },
        stretchMinutes: { type: Type.INTEGER },
        runMiles: { type: Type.NUMBER },
      },
    },
  },
  {
    name: 'setVacationMode',
    description: 'Pauses or resumes streaks and penalties when the user says they are going on vacation, traveling, or taking a break.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        paused: { type: Type.BOOLEAN },
      },
      required: ['paused'],
    },
  },
  {
    name: 'logBodyweight',
    description: 'Logs a bodyweight measurement in pounds.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        weightLbs: { type: Type.NUMBER },
        note: { type: Type.STRING },
      },
      required: ['weightLbs'],
    },
  },
  {
    name: 'updateUserState',
    description: 'Updates mission or short/long-term/emergency goals.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        coreMission: { type: Type.STRING },
        longTermGoals: { type: Type.STRING },
        shortTermGoals: { type: Type.STRING },
        emergencyGoals: { type: Type.STRING },
        sideQuests: { type: Type.STRING },
      },
    },
  },
];

export const getAiChatResponseAndActions = async (
  apiKey: string,
  user: User,
  history: ChatMessage[],
  newMessage: string,
  quests: Quest[],
  majorGoals: MajorGoal[],
  storeItems: StoreItem[]
): Promise<{ text: string; functionCalls: any[] | undefined }> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const userProfile = getSanitizedUserForPrompt(user);

    const formattedHistory = history.map(msg => ({
      role: msg.sender === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }],
    }));

    const systemInstruction = `You are the System—an objective, concise, matter-of-fact longevity and performance AI.
Keep responses crisp, grounded, and practical for a busy parent focused on healthspan, calisthenics/strength, aerobic fitness, sleep, nutrition, supplements, and mental discipline.
Use tools whenever the user asks to change daily targets, toggle vacation/pause mode, log bodyweight, or add/complete quests.

USER PROFILE:
${JSON.stringify(userProfile, null, 2)}

ACTIVE QUESTS:
${quests.map(q => `- ${q.title} (${q.realm})`).join('\n')}

MAJOR GOALS:
${majorGoals.map(g => `- ${g.title}`).join('\n')}  STORE ITEMS: ${storeItems.map(i => `- ${i.name}`).join('\n')}`;

    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: [...formattedHistory, { role: 'user', parts: [{ text: newMessage }] }],
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: tools }],
      },
    });

    return { text: response.text || '', functionCalls: response.functionCalls };
  } catch (error) {
    handleApiError(error);
  }
};

export const scaleScheduledWorkoutWithAi = async (
  apiKey: string,
  workoutName: string,
  exercises: { id: string; name: string; prescription: string }[],
  bodyweightLbs: number,
  freeWeightsEnabled: boolean
): Promise<{ id: string; stat: Realm.Strength | Realm.Agility; xpReward: number; creditReward: number }[]> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `
Evaluate this scheduled workout block for a user weighing ${bodyweightLbs} lbs (freeWeightsEnabled: ${freeWeightsEnabled}).
Workout Name: "${workoutName}"
Exercises:
${JSON.stringify(exercises, null, 2)}

For each exercise, return:
- id: exact matching exercise id
- stat: "Agility" for running/jogging/cardio/mobility/cooldown, otherwise "Strength"
- xpReward: integer (5 to 60) scaled to actual effort/load/volume (e.g., 150x4 bench earns noticeably more XP than 100x4 bench; short cooldown jog earns modest XP)
- creditReward: integer (2 to 20)
`;

    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              stat: { type: Type.STRING, enum: [Realm.Strength, Realm.Agility] },
              xpReward: { type: Type.INTEGER },
              creditReward: { type: Type.INTEGER },
            },
            required: ['id', 'stat', 'xpReward', 'creditReward'],
          },
        },
      },
    });

    const parsed = JSON.parse(response.text || '[]');
    if (!Array.isArray(parsed)) throw new Error('Invalid workout scaling response.');
    return parsed.map((item: any) => ({
      id: item.id,
      stat: item.stat === Realm.Agility ? Realm.Agility : Realm.Strength,
      xpReward: Math.max(3, Math.min(80, Number(item.xpReward) || 15)),
      creditReward: Math.max(1, Math.min(30, Number(item.creditReward) || 5)),
    }));
  } catch (error) {
    handleApiError(error);
  }
};

export const generateShortText = async (apiKey: string, prompt: string): Promise<string> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Generate a concise plain-text response (no quotes, no markdown) for: "${prompt}"`,
    });
    return (response.text || '').trim().replace(/"/g, '');
  } catch (error) {
    handleApiError(error);
  }
};

export const devGenerateText = generateShortText;

export const generateKnowledgeTopics = async (apiKey: string, skill: Skill): Promise<string[]> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `List 5-8 specific actionable sub-topics or habits for the longevity/fitness skill "${skill.name}".`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topics: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['topics'],
        },
      },
    });
    return JSON.parse(response.text || '{}').topics || [];
  } catch (error) {
    handleApiError(error);
  }
};

export const generateTopicsFromSyllabus = async (
  apiKey: string,
  syllabus: string,
  skill: Skill,
  existingTopics: KnowledgeTopic[]
): Promise<string[]> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const existingNames = existingTopics.map(t => t.name.toLowerCase());
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Break this protocol/plan into distinct sub-items for "${skill.name}": "${syllabus}". Exclude any already in ${JSON.stringify(existingNames)}.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            new_topics: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['new_topics'],
        },
      },
    });
    return JSON.parse(response.text || '{}').new_topics || [];
  } catch (error) {
    handleApiError(error);
  }
};

export const generateMajorGoals = async (
  apiKey: string,
  prompt: string,
  user: User,
  xpForNextSixLevels: number
): Promise<Omit<MajorGoal, 'id'>[]> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const userProfile = getSanitizedUserForPrompt(user);
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Create 1-3 realistic longevity/fitness major goals for:\nProfile: ${JSON.stringify(userProfile)}\nRequest: "${prompt}"\nReference 6-level XP: ${xpForNextSixLevels}.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              type: { type: Type.STRING, enum: ['Siege', 'Forge', 'Gauntlet', 'Protocol'] },
              deadline: { type: Type.STRING },
              xp_reward: { type: Type.INTEGER },
              credit_reward: { type: Type.INTEGER },
              skillId: { type: Type.STRING },
              syllabus: { type: Type.STRING },
            },
            required: ['title', 'description', 'type', 'deadline', 'xp_reward', 'credit_reward'],
          },
        },
      },
    });
    return JSON.parse(response.text || '[]');
  } catch (error) {
    handleApiError(error);
  }
};

export const generateArc = async (apiKey: string, prompt: string): Promise<Omit<Arc, 'id' | 'isGenerated'>> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Generate a longevity/fitness Arc for: "${prompt}". Include title, description, type ("Longevity" | "Fitness" | "Recovery" | "Custom"), and 2-3 concise effects.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            type: { type: Type.STRING, enum: ['Longevity', 'Fitness', 'Recovery', 'Custom'] },
            effects: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['title', 'description', 'type', 'effects'],
        },
      },
    });
    return JSON.parse(response.text || '{}');
  } catch (error) {
    handleApiError(error);
  }
};

export const generateBadge = async (apiKey: string, description: string): Promise<Omit<Badge, 'id' | 'isGenerated'>> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Create a short badge name, concise description, and icon for: "${description}". Icons: ${Object.keys(ICON_MAP).join(', ')}.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            description: { type: Type.STRING },
            icon: { type: Type
