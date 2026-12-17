import React from 'react';
import { User, Realm, SyncStatus } from '../types';
import XpBar from './XpBar';
import {
  Settings,
  Flame,
  Dumbbell,
  Wind,
  HeartPulse,
  BrainCircuit,
  Zap,
  CheckCircle,
  Loader2,
  AlertTriangle,
  PauseCircle,
} from 'lucide-react';

interface HeaderProps {
  user: User;
  userPicture?: string | null;
  onSettingsClick: () => void;
  syncStatus: SyncStatus;
}

const StatChip: React.FC<{
  icon: React.ReactNode;
  value: number;
  colorClass: string;
  label: string;
}> = ({ icon, value, colorClass, label }) => (
  <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-background/70 border border-white/[0.06] shrink-0">
    <span className={colorClass}>{icon}</span>
    <span className="font-mono text-[10px] text-text-muted uppercase">{label}</span>
    <span className={`font-mono text-xs font-bold tabular-nums ${colorClass}`}>{value}</span>
  </div>
);

const SyncIndicator: React.FC<{ status: SyncStatus }> = ({ status }) => {
  if (status === 'idle') return null;
  const config = {
    syncing: { icon: <Loader2 size={14} className="animate-spin" />, text: 'Saving', color: 'text-accent-primary' },
    synced: { icon: <CheckCircle size={14} />, text: 'Saved', color: 'text-accent-green' },
    error: { icon: <AlertTriangle size={14} />, text: 'Error', color: 'text-accent-red' },
  };
  const current = config[status];

  return (
    <div className={`flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-white/[0.04] border border-white/10 ${current.color}`}>
      {current.icon}
      <span>{current.text}</span>
    </div>
  );
};

const Header: React.FC<HeaderProps> = ({ user, userPicture, onSettingsClick, syncStatus }) => {
  const activeBuffNames = user.activeBuffs.map(b => b.itemName).join(', ');
  const dailiesStreak = user.streaks?.dailies?.current ?? user.streaks.daily_streak ?? 0;

  return (
    <header className="bg-primary/80 backdrop-blur-xl border-b border-white/[0.06] px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          {/* Identity: Name Lv.X */}
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={
                userPicture ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=0f172a&color=38bdf8`
              }
              alt={user.name}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-background border border-accent-primary/40 object-cover shrink-0"
            />
            <div className="flex items-center flex-wrap gap-2 min-w-0">
              <h1 className="font-display font-bold text-xl sm:text-2xl tracking-wide text-white uppercase leading-none truncate">
                {user.name}{' '}
                <span className="font-mono text-sm sm:text-base font-semibold text-accent-primary tabular-nums">
                  Lv.{user.level_overall}
                </span>
              </h1>

              {user.modes?.vacationPaused && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[10px] font-mono uppercase">
                  <PauseCircle size={12} />
                  Paused
                </span>
              )}

              {user.activeBuffs.length > 0 && (
                <span title={`Active Buffs: ${activeBuffNames}`} className="text-accent-primary">
                  <Zap size={16} />
                </span>
              )}

              {dailiesStreak > 0 && (
                <span
                  title={`Dailies streak: ${dailiesStreak} days`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-accent-secondary/15 border border-accent-secondary/30 text-accent-secondary text-xs font-mono tabular-nums font-bold"
                >
                  <Flame size={12} />
                  {dailiesStreak}d
                </span>
              )}
            </div>
          </div>

          {/* Right: Sync + Desktop 4-Stats + Settings */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden lg:flex items-center gap-1.5">
              <StatChip icon={<Dumbbell size={13} />} value={user.stats[Realm.Strength] ?? 0} colorClass="text-red-400" label="STR" />
              <StatChip icon={<Wind size={13} />} value={user.stats[Realm.Agility] ?? 0} colorClass="text-sky-400" label="AGI" />
              <StatChip icon={<HeartPulse size={13} />} value={user.stats[Realm.Constitution] ?? 0} colorClass="text-emerald-400" label="CON" />
              <StatChip icon={<BrainCircuit size={13} />} value={user.stats[Realm.Mind] ?? 0} colorClass="text-amber-400" label="MND" />
            </div>

            <SyncIndicator status={syncStatus} />

            <button
              type="button"
              onClick={onSettingsClick}
              className="p-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-text-secondary hover:text-white transition-colors"
              aria-label="Settings"
            >
              <Settings size={18} />
            </button>
          </div>
        </div>

        {/* Mobile / Tablet 4-Stat Strip */}
        <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto hide-scrollbar">
          <StatChip icon={<Dumbbell size={13} />} value={user.stats[Realm.Strength] ?? 0} colorClass="text-red-400" label="STR" />
          <StatChip icon={<Wind size={13} />} value={user.stats[Realm.Agility] ?? 0} colorClass="text-sky-400" label="AGI" />
          <StatChip icon={<HeartPulse size={13} />} value={user.stats[Realm.Constitution] ?? 0} colorClass="text-emerald-400" label="CON" />
          <StatChip icon={<BrainCircuit size={13} />} value={user.stats[Realm.Mind] ?? 0} colorClass="text-amber-400" label="MND" />
        </div>

        <XpBar currentXp={user.xp_total} xpToNextLevel={user.xpToNextLevel} />
      </div>
    </header>
  );
};

export default Header;
