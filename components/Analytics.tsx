import React, { useState } from 'react';
import { User, WeeklyProgress, ActivityData, Realm, Skill } from '../types';
import WeeklyXpChart from './charts/WeeklyXpChart';
import StatsRadarChart from './charts/StatsRadarChart';
import KpiCard from './analytics/KpiCard';
import TopSkillsList from './analytics/TopSkillsList';
import RealmDistributionPieChart from './charts/RealmDistributionPieChart';
import ActivityHeatmap from './charts/ActivityHeatmap';
import {
  ClipboardList,
  ShieldCheck,
  TrendingUp,
  Star,
  Dumbbell,
  Wind,
  HeartPulse,
  BrainCircuit,
  Scale,
  Flame,
} from 'lucide-react';

interface AnalyticsProps {
  user: User;
  weeklyProgress: WeeklyProgress[];
  activityLog: ActivityData[];
  currentDate: Date;
  onAddBodyweight?: (weightLbs: number, note?: string) => void;
}

const realmDisplayConfig: Record<
  Realm.Strength | Realm.Agility | Realm.Constitution | Realm.Mind,
  { icon: React.ReactNode; name: string; color: string }
> = {
  [Realm.Strength]: { icon: <Dumbbell size={18} />, name: 'Strength', color: 'text-red-400' },
  [Realm.Agility]: { icon: <Wind size={18} />, name: 'Agility', color: 'text-sky-400' },
  [Realm.Constitution]: { icon: <HeartPulse size={18} />, name: 'Constitution', color: 'text-emerald-400' },
  [Realm.Mind]: { icon: <BrainCircuit size={18} />, name: 'Mind', color: 'text-amber-400' },
};

const BodyweightGraph: React.FC<{
  entries: { id: string; date: string; weightLbs: number; note?: string }[];
}> = ({ entries }) => {
  if (!entries || entries.length === 0) {
    return (
      <div className="h-44 rounded-xl bg-background/70 border border-dashed border-white/10 flex items-center justify-center text-xs font-mono text-text-muted">
        No weigh-ins logged yet. Add a weight anytime.
      </div>
    );
  }

  const recent = entries.slice(-14);
  const weights = recent.map(e => e.weightLbs);
  const minW = Math.min(...weights) - 2;
  const maxW = Math.max(...weights) + 2;
  const span = Math.max(1, maxW - minW);

  const width = 420;
  const height = 150;
  const padX = 24;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points = recent.map((entry, idx) => {
    const x =
      recent.length === 1
        ? width / 2
        : padX + (idx / (recent.length - 1)) * plotW;
    const normalized = (entry.weightLbs - minW) / span;
    const y = padY + plotH - normalized * plotH;
    return { x, y, ...entry };
  });

  const polylinePoints = points.map(p => `${p.x},${p.y}`).join(' ');
  const latest = recent[recent.length - 1];
  const first = recent[0];
  const delta = Number((latest.weightLbs - first.weightLbs).toFixed(1));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
        <span className="text-white font-semibold">
          Latest: <span className="text-accent-primary">{latest.weightLbs} lbs</span>
        </span>
        <span className="text-text-secondary">
          Range ({recent.length}):{' '}
          <span className={delta <= 0 ? 'text-accent-green' : 'text-accent-secondary'}>
            {delta > 0 ? `+${delta}` : delta} lbs
          </span>
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40 bg-background/80 rounded-xl border border-white/[0.06]">
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="rgba(148,163,184,0.2)"
          strokeWidth="1"
        />
        {recent.length > 1 && (
          <polyline
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            points={polylinePoints}
          />
        )}
        {points.map(p => (
          <g key={p.id}>
            <circle cx={p.x} cy={p.y} r="4" fill="#38bdf8" />
            <text
              x={p.x}
              y={Math.max(12, p.y - 8)}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {p.weightLbs}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

const StreakTrackCard: React.FC<{
  label: string;
  current: number;
  best: number;
  history: { date: string; completed: boolean }[];
}> = ({ label, current, best, history }) => {
  const slots = Array.from({ length: 14 }, (_, i) => {
    const item = history.slice(-14)[i];
    return Boolean(item?.completed);
  });

  return (
    <div className="rounded-xl bg-background/80 border border-white/[0.06] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="font-display font-bold text-base uppercase tracking-wider text-white flex items-center gap-1.5">
          <Flame size={15} className="text-accent-secondary" />
          {label}
        </span>
        <span className="font-mono text-xs tabular-nums text-text-secondary">
          Best: <strong className="text-white">{best}d</strong>
        </span>
      </div>
      <div className="font-mono text-2xl font-bold tabular-nums text-accent-primary">
        {current} <span className="text-xs font-normal text-text-secondary">days</span>
      </div>
      <div className="grid grid-cols-14 gap-1">
        {slots.map((done, idx) => (
          <div
            key={idx}
            className={`h-2.5 rounded-sm ${
              done ? 'bg-accent-green' : 'bg-white/[0.06]'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

const Analytics: React.FC<AnalyticsProps> = ({
  user,
  weeklyProgress,
  activityLog,
  currentDate,
  onAddBodyweight,
}) => {
  const [weightInput, setWeightInput] = useState('');

  const handleWeightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(weightInput);
    if (!Number.isFinite(parsed) || parsed <= 0 || !onAddBodyweight) return;
    onAddBodyweight(parsed);
    setWeightInput('');
  };

  const skillIdsByRealm = Object.values(user.skill_tree).reduce((acc, skill: Skill) => {
    if (!acc[skill.realm]) acc[skill.realm] = [];
    acc[skill.realm].push(skill.id);
    return acc;
  }, {} as Record<Realm, string[]>);

  const fourRealms = [Realm.Strength, Realm.Agility, Realm.Constitution, Realm.Mind] as const;

  const dailiesStreak = user.streaks?.dailies?.current ?? user.streaks.daily_streak ?? 0;
  const workoutsStreak = user.streaks?.workouts?.current ?? 0;
  const systemStreak = user.streaks?.system?.current ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.06] pb-3">
        <div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-wider text-white">
            Stats &amp; Analytics
          </h2>
          <p className="text-xs font-mono text-text-secondary mt-0.5">
            {user.name} Lv.{user.level_overall} · Stat Points, Streaks &amp; Bodyweight
          </p>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          icon={<ClipboardList size={20} />}
          title="Quests Done"
          value={user.questsCompleted}
          color="text-accent-primary"
        />
        <KpiCard
          icon={<Star size={20} />}
          title="Current Level XP"
          value={user.xp_total.toLocaleString()}
          color="text-accent-secondary"
        />
        <KpiCard
          icon={<TrendingUp size={20} />}
          title="Dailies Streak"
          value={`${dailiesStreak}d`}
          color="text-accent-green"
        />
        <KpiCard
          icon={<ShieldCheck size={20} />}
          title="Protocols Done"
          value={user.bossQuestsCompleted}
          color="text-accent-primary"
        />
      </div>

      {/* 4-Stat Web Graph + Numeric Stat Points */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-primary/75 p-4 rounded-2xl border border-white/[0.06] space-y-3">
          <h3 className="font-display font-bold text-lg uppercase tracking-wider text-white">
            4-Stat Web Graph
          </h3>
          <StatsRadarChart stats={user.stats} />
        </div>

        <div className="bg-primary/75 p-4 rounded-2xl border border-white/[0.06] flex flex-col justify-between space-y-3">
          <h3 className="font-display font-bold text-lg uppercase tracking-wider text-white">
            Stat Points
          </h3>
          <div className="grid grid-cols-2 gap-3 my-auto">
            {fourRealms.map(realm => {
              const cfg = realmDisplayConfig[realm];
              const pts = user.stats?.[realm] ?? 0;
              return (
                <div
                  key={realm}
                  className="rounded-xl bg-background/80 border border-white/[0.06] p-3.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className={cfg.color}>{cfg.icon}</span>
                    <span className="font-display font-bold text-base uppercase tracking-wide text-white">
                      {cfg.name}
                    </span>
                  </div>
                  <span className="font-mono text-lg font-bold tabular-nums text-accent-primary">
                    {pts}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] font-mono text-text-muted">
            Strength and Agility actions grant passive spillover points into Constitution.
          </p>
        </div>
      </div>

      {/* Separate Streaks: Dailies, Workouts, System */}
      <div className="bg-primary/75 p-4 rounded-2xl border border-white/[0.06] space-y-3">
        <h3 className="font-display font-bold text-lg uppercase tracking-wider text-white">
          Separate Streak Tracks
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <StreakTrackCard
            label="Dailies"
            current={dailiesStreak}
            best={user.streaks?.dailies?.best ?? dailiesStreak}
            history={user.streaks?.dailies?.history ?? []}
          />
          <StreakTrackCard
            label="Scheduled Workouts"
            current={workoutsStreak}
            best={user.streaks?.workouts?.best ?? workoutsStreak}
            history={user.streaks?.workouts?.history ?? []}
          />
          <StreakTrackCard
            label="System Quests"
            current={systemStreak}
            best={user.streaks?.system?.best ?? systemStreak}
            history={user.streaks?.system?.history ?? []}
          />
        </div>
      </div>

      {/* Bodyweight Log & Graph */}
      <div className="bg-primary/75 p-4 rounded-2xl border border-white/[0.06] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display font-bold text-lg uppercase tracking-wider text-white flex items-center gap-2">
            <Scale size={18} className="text-accent-primary" />
            <span>Bodyweight Graph</span>
          </h3>
          {onAddBodyweight && (
            <form onSubmit={handleWeightSubmit} className="flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                min="50"
                max="600"
                value={weightInput}
                onChange={e => setWeightInput(e.target.value)}
                placeholder="lbs (e.g. 198.5)"
                className="w-36 px-3 py-1.5 rounded-lg bg-background border border-white/10 text-xs font-mono tabular-nums text-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-accent-primary text-slate-950 font-mono text-xs font-bold uppercase hover:opacity-90"
              >
                + Log
              </button>
            </form>
          )}
        </div>
        <BodyweightGraph entries={user.bodyweightLog || []} />
      </div>

      {/* 4-Stat Activity Heatmaps */}
      <div className="space-y-3">
        <h3 className="font-display font-bold text-lg uppercase tracking-wider text-white">
          4-Stat Activity Heatmaps
        </h3>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {fourRealms.map(realm => {
            const cfg = realmDisplayConfig[realm];
            const data = activityLog.filter(log => skillIdsByRealm[realm]?.includes(log.skillId));
            return (
              <div key={realm} className="bg-primary/75 p-4 rounded-2xl border border-white/[0.06]">
                <h4 className={`font-display font-bold text-base uppercase tracking-wider mb-3 flex items-center gap-2 ${cfg.color}`}>
                  {cfg.icon}
                  <span>{cfg.name}</span>
                </h4>
                <ActivityHeatmap activityData={data} currentDate={currentDate} />
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-primary/75 p-4 rounded-2xl border border-white/[0.06]">
          <h3 className="font-display font-bold text-lg uppercase tracking-wider text-white mb-3">
            Stat Point Distribution
          </h3>
          <RealmDistributionPieChart stats={user.stats} />
        </div>
        <div className="bg-primary/75 p-4 rounded-2xl border border-white/[0.06]">
          <h3 className="font-display font-bold text-lg uppercase tracking-wider text-white mb-3">
            Top Longevity Skills
          </h3>
          <TopSkillsList skills={user.skill_tree} />
        </div>
      </div>

      <div className="bg-primary/75 p-4 rounded-2xl border border-white/[0.06]">
        <h3 className="font-display font-bold text-lg uppercase tracking-wider text-white mb-3">
          Weekly XP Gain
        </h3>
        <WeeklyXpChart data={weeklyProgress} />
      </div>
    </div>
  );
};

export default Analytics;
