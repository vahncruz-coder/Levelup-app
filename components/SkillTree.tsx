import React, { useState } from 'react';
import { User, Skill, Realm, KnowledgeTopic, TopicDifficulty } from '../types';
import {
  Dumbbell,
  Wind,
  HeartPulse,
  BrainCircuit,
  Sparkles,
  Edit,
  Trash2,
  PlusCircle,
  Layers,
  Wand2,
  Search,
} from 'lucide-react';
import StatsRadarChart from './charts/StatsRadarChart';

interface SkillTreeProps {
  user: User;
  onUpdateTopicDifficulty?: (topicId: string, difficulty: TopicDifficulty) => void;
  onAddSkill: () => void;
  onEditSkill: (skill: Skill) => void;
  onDeleteSkill?: (skillId: string) => void;
  onAddTopicToSkill?: (skillId: string) => void;
  onAddTopic?: (skillId: string) => void;
  onEditTopic: (topic: KnowledgeTopic) => void;
  onDeleteTopic: (topicId: string) => void;
  onOpenBulkAddModal?: (skill: Skill) => void;
  onBulkAddTopics?: (skill: Skill) => void;
  onUpdateSkillPriority?: (skillId: string, priority: number) => void;
  onToggleSkillActive?: (skillId: string) => void;
  onGenerateRecommendations?: () => void;
  onGenerateTopics?: (skill: Skill) => Promise<void>;
}

const FOUR_REALMS = [
  Realm.Strength,
  Realm.Agility,
  Realm.Constitution,
  Realm.Mind,
] as const;

const realmConfig: Record<
  (typeof FOUR_REALMS)[number],
  { icon: React.ReactNode; color: string; barBg: string }
> = {
  [Realm.Strength]: {
    icon: <Dumbbell size={18} />,
    color: 'text-red-400',
    barBg: 'bg-red-500',
  },
  [Realm.Agility]: {
    icon: <Wind size={18} />,
    color: 'text-sky-400',
    barBg: 'bg-sky-400',
  },
  [Realm.Constitution]: {
    icon: <HeartPulse size={18} />,
    color: 'text-emerald-400',
    barBg: 'bg-emerald-400',
  },
  [Realm.Mind]: {
    icon: <BrainCircuit size={18} />,
    color: 'text-amber-400',
    barBg: 'bg-amber-400',
  },
};

const difficultyConfig: Record<TopicDifficulty, { color: string; label: string }> = {
  [TopicDifficulty.Easy]: { color: 'bg-accent-green', label: 'E' },
  [TopicDifficulty.Medium]: { color: 'bg-accent-secondary', label: 'M' },
  [TopicDifficulty.Hard]: { color: 'bg-accent-red', label: 'H' },
  [TopicDifficulty.SuperHard]: { color: 'bg-accent-primary', label: 'S' },
};

const priorityLabels: Record<number, string> = {
  1: 'Lowest',
  2: 'Low',
  3: 'Medium',
  4: 'High',
  5: 'Crucial',
};

const DifficultyButton: React.FC<{
  level: TopicDifficulty;
  current: TopicDifficulty;
  onClick: () => void;
}> = ({ level, current, onClick }) => {
  const isActive = level === current;
  const config = difficultyConfig[level];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-6 h-6 text-[11px] font-mono font-bold rounded transition-colors ${
        isActive
          ? `${config.color} text-slate-950`
          : 'bg-white/[0.04] text-text-secondary hover:bg-white/[0.08]'
      }`}
    >
      {config.label}
    </button>
  );
};

interface SkillCardProps {
  skill: Skill;
  topics: KnowledgeTopic[];
  onUpdateTopicDifficulty?: (topicId: string, difficulty: TopicDifficulty) => void;
  onEditSkill: (skill: Skill) => void;
  onDeleteSkill?: (skillId: string) => void;
  onAddTopic: (skillId: string) => void;
  onEditTopic: (topic: KnowledgeTopic) => void;
  onDeleteTopic: (topicId: string) => void;
  onOpenBulkAdd: (skill: Skill) => void;
  onToggleSkillActive?: (skillId: string) => void;
  onGenerateTopics?: (skill: Skill) => Promise<void>;
}

const SkillCard: React.FC<SkillCardProps> = ({
  skill,
  topics,
  onUpdateTopicDifficulty,
  onEditSkill,
  onDeleteSkill,
  onAddTopic,
  onEditTopic,
  onDeleteTopic,
  onOpenBulkAdd,
  onToggleSkillActive,
  onGenerateTopics,
}) => {
  const config =
    realmConfig[skill.realm as (typeof FOUR_REALMS)[number]] ||
    realmConfig[Realm.Mind];
  const progress = Math.min(
    100,
    Math.max(0, (skill.xp / Math.max(1, skill.xpToNextLevel)) * 100)
  );

  return (
    <div
      className={`bg-primary/75 p-4 rounded-2xl border border-white/[0.06] flex flex-col gap-3 transition-opacity ${
        !skill.isActive ? 'opacity-50' : 'opacity-100'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className={`flex items-center gap-2.5 min-w-0 ${config.color}`}>
          <div className="p-1.5 bg-background rounded-lg border border-white/[0.06] shrink-0">
            {config.icon}
          </div>
          <h3 className="font-display font-bold text-lg uppercase tracking-wide text-white truncate">
            {skill.name}
          </h3>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-xs font-bold tabular-nums px-2 py-0.5 rounded bg-background border border-white/10 text-accent-primary">
            Lv.{skill.level}
          </span>
          {onToggleSkillActive && (
            <button
              type="button"
              title="Toggle Active"
              onClick={() => onToggleSkillActive(skill.id)}
              className={`relative inline-flex h-5 w-9 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                skill.isActive ? 'bg-accent-primary' : 'bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  skill.isActive ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => onEditSkill(skill)}
            className="p-1 text-text-secondary hover:text-white"
            aria-label="Edit skill"
          >
            <Edit size={15} />
          </button>
          {onDeleteSkill && (
            <button
              type="button"
              onClick={() => onDeleteSkill(skill.id)}
              className="p-1 text-text-secondary hover:text-accent-red"
              aria-label="Delete skill"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* XP Bar */}
      <div>
        <div className="flex justify-between text-[11px] font-mono tabular-nums text-text-secondary mb-1">
          <span>XP</span>
          <span className="text-white">
            {skill.xp} / {skill.xpToNextLevel}
          </span>
        </div>
        <div className="w-full bg-background rounded-full h-2 border border-white/[0.06] overflow-hidden">
          <div
            className={`h-full ${config.barBg} transition-all duration-300`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Priority */}
      <div className="flex justify-between items-center bg-background/70 rounded-lg px-3 py-1.5 border border-white/[0.05] text-xs font-mono">
        <span className="text-text-secondary flex items-center gap-1.5 uppercase">
          <Sparkles size={12} className="text-accent-primary" />
          Priority
        </span>
        <span className="text-white font-semibold uppercase">
          {priorityLabels[skill.priority] || 'Medium'}
        </span>
      </div>

      {/* Topics */}
      <div className="border-t border-white/[0.06] pt-2.5 flex-grow flex flex-col gap-2">
        <div className="flex justify-between items-center">
          <h4 className="text-xs font-mono uppercase text-text-secondary">
            Topics &amp; Habits
          </h4>
          <div className="flex items-center gap-1.5">
            {onGenerateTopics && (
              <button
                type="button"
                onClick={() => onGenerateTopics(skill)}
                title="AI Generate Topics"
                className="text-text-secondary hover:text-accent-primary"
              >
                <Wand2 size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onAddTopic(skill.id)}
              title="Add topic"
              className="text-text-secondary hover:text-accent-primary"
            >
              <PlusCircle size={16} />
            </button>
            <button
              type="button"
              onClick={() => onOpenBulkAdd(skill)}
              title="Bulk add topics"
              className="text-text-secondary hover:text-accent-primary"
            >
              <Layers size={16} />
            </button>
          </div>
        </div>

        {topics.length > 0 ? (
          <div className="space-y-1.5">
            {topics.map(topic => (
              <div
                key={topic.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-background/60 border border-white/[0.04]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-text-primary truncate">
                    {topic.name}
                  </p>
                  <p className="text-[10px] font-mono text-text-muted uppercase">
                    {topic.difficulty}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {onUpdateTopicDifficulty && (
                    <>
                      <DifficultyButton
                        level={TopicDifficulty.Easy}
                        current={topic.difficulty}
                        onClick={() =>
                          onUpdateTopicDifficulty(topic.id, TopicDifficulty.Easy)
                        }
                      />
                      <DifficultyButton
                        level={TopicDifficulty.Medium}
                        current={topic.difficulty}
                        onClick={() =>
                          onUpdateTopicDifficulty(topic.id, TopicDifficulty.Medium)
                        }
                      />
                      <DifficultyButton
                        level={TopicDifficulty.Hard}
                        current={topic.difficulty}
                        onClick={() =>
                          onUpdateTopicDifficulty(topic.id, TopicDifficulty.Hard)
                        }
                      />
                      <DifficultyButton
                        level={TopicDifficulty.SuperHard}
                        current={topic.difficulty}
                        onClick={() =>
                          onUpdateTopicDifficulty(topic.id, TopicDifficulty.SuperHard)
                        }
                      />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onEditTopic(topic)}
                    className="p-1 text-text-secondary hover:text-white ml-1"
                    aria-label="Edit topic"
                  >
                    <Edit size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTopic(topic.id)}
                    className="p-1 text-text-secondary hover:text-accent-red"
                    aria-label="Delete topic"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-3 bg-background/40 rounded-lg border border-dashed border-white/10">
            <p className="text-[11px] font-mono text-text-muted">
              No topics yet. Tap + to add one.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

const SkillTree: React.FC<SkillTreeProps> = ({
  user,
  onUpdateTopicDifficulty,
  onAddSkill,
  onEditSkill,
  onDeleteSkill,
  onAddTopicToSkill,
  onAddTopic,
  onEditTopic,
  onDeleteTopic,
  onOpenBulkAddModal,
  onBulkAddTopics,
  onToggleSkillActive,
  onGenerateRecommendations,
  onGenerateTopics,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const handleAddTopic = onAddTopicToSkill || onAddTopic || (() => {});
  const handleBulkAdd = onOpenBulkAddModal || onBulkAddTopics || (() => {});

  const skillsByRealm = Object.values(user.skill_tree).reduce(
    (acc, skill: Skill) => {
      const realm = FOUR_REALMS.includes(skill.realm as (typeof FOUR_REALMS)[number])
        ? (skill.realm as (typeof FOUR_REALMS)[number])
        : Realm.Mind;
      if (!acc[realm]) acc[realm] = [];
      acc[realm].push(skill);
      return acc;
    },
    {} as Record<(typeof FOUR_REALMS)[number], Skill[]>
  );

  const topicsBySkillId = Object.values(user.knowledgeBase).reduce(
    (acc: Record<string, KnowledgeTopic[]>, topic: KnowledgeTopic) => {
      if (!acc[topic.skillId]) acc[topic.skillId] = [];
      acc[topic.skillId].push(topic);
      return acc;
    },
    {}
  );

  const skillLevelTotals: Record<Realm, number> = {
    [Realm.Strength]: (skillsByRealm[Realm.Strength] || []).reduce((s, k) => s + k.level, 0),
    [Realm.Agility]: (skillsByRealm[Realm.Agility] || []).reduce((s, k) => s + k.level, 0),
    [Realm.Constitution]: (skillsByRealm[Realm.Constitution] || []).reduce((s, k) => s + k.level, 0),
    [Realm.Mind]: (skillsByRealm[Realm.Mind] || []).reduce((s, k) => s + k.level, 0),
  };

  const query = searchQuery.trim().toLowerCase();

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
        <div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-wider text-white">
            Skills &amp; Protocols
          </h2>
          <p className="text-xs font-mono text-text-secondary mt-0.5">
            Track longevity habits across Strength, Agility, Constitution, and Mind.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAddSkill}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent-primary text-slate-950 font-mono text-xs font-bold uppercase hover:opacity-90"
          >
            <PlusCircle size={15} />
            <span>New Skill</span>
          </button>
          {onGenerateRecommendations && (
            <button
              type="button"
              onClick={onGenerateRecommendations}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-text-primary font-mono text-xs uppercase hover:bg-white/[0.08]"
            >
              <Wand2 size={15} className="text-accent-primary" />
              <span>AI Ideas</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Stat Skill Web Graph */}
      <div className="bg-primary/65 border border-white/[0.06] rounded-2xl p-4">
        <h3 className="font-display font-bold text-base uppercase tracking-wider text-white mb-2 text-center">
          Skill Level Web (By Stat)
        </h3>
        <StatsRadarChart stats={skillLevelTotals} />
      </div>

      {/* Search */}
      <div className="relative max-w-md mx-auto">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
        <input
          type="text"
          
