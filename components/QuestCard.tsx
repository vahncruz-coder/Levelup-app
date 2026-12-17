import React, { useState, useEffect } from 'react';
import { Quest, Realm, Difficulty } from '../types';
import { Check } from 'lucide-react';

interface QuestCardProps {
  quest: Quest;
  onComplete: (questId: string) => void;
  currentDate: Date;
}

const difficultyTextClass: Record<Difficulty, string> = {
  [Difficulty.Easy]: 'text-accent-green',
  [Difficulty.Medium]: 'text-accent-secondary',
  [Difficulty.Hard]: 'text-accent-red',
};

const realmBorderClass: Record<Realm, string> = {
  [Realm.Strength]: 'border-l-red-500',
  [Realm.Agility]: 'border-l-sky-400',
  [Realm.Constitution]: 'border-l-emerald-400',
  [Realm.Mind]: 'border-l-amber-400',
};

const Countdown: React.FC<{ deadline: string; onExpire: () => void }> = ({ deadline, onExpire }) => {
  const [timeLeftMs, setTimeLeftMs] = useState(() => +new Date(deadline) - Date.now());
  const expiredRef = React.useRef(false);

  useEffect(() => {
    if (timeLeftMs <= 0) {
      if (!expiredRef.current) {
        onExpire();
        expiredRef.current = true;
      }
      return;
    }

    const timer = setInterval(() => {
      setTimeLeftMs(prev => prev - 1000);
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeftMs, onExpire]);

  if (timeLeftMs <= 0) {
    return <span className="font-mono tabular-nums text-accent-red">00:00:00</span>;
  }

  const hours = Math.floor(timeLeftMs / (1000 * 60 * 60));
  const minutes = Math.floor((timeLeftMs / (1000 * 60)) % 60);
  const seconds = Math.floor((timeLeftMs / 1000) % 60);

  return (
    <span className="font-mono tabular-nums text-text-secondary">
      {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
    </span>
  );
};

const QuestCard: React.FC<QuestCardProps> = ({ quest, onComplete }) => {
  const [isFailed, setIsFailed] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);

  const borderClass = realmBorderClass[quest.realm] || 'border-l-sky-400';

  const handleComplete = () => {
    if (isFailed || isCompleting) return;
    setIsCompleting(true);
    setTimeout(() => {
      onComplete(quest.id);
    }, 220);
  };

  return (
    <div
      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-primary/85 border border-white/[0.06] border-l-[3px] ${borderClass} transition-opacity ${
        isCompleting ? 'opacity-30' : isFailed ? 'opacity-50' : 'opacity-100'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {quest.deadline && (
          <div className="text-[11px] shrink-0 w-[60px]">
            <Countdown deadline={quest.deadline} onExpire={() => setIsFailed(true)} />
          </div>
        )}
        <span className="font-display font-bold text-base tracking-wide text-text-primary truncate uppercase">
          {quest.title}
        </span>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 text-[11px] font-mono tabular-nums shrink-0">
        <span className="text-accent-secondary font-medium">+{quest.xp_reward} XP</span>
        <span className="text-accent-green font-medium hidden xs:inline">+{quest.credit_reward} CR</span>
        <span className={`uppercase font-semibold hidden sm:inline ${difficultyTextClass[quest.difficulty] || 'text-text-secondary'}`}>
          {quest.difficulty}
        </span>
        {quest.penalty && (
          <span className="text-accent-red/90 hidden md:inline">-{quest.penalty.amount} XP</span>
        )}
        <button
          type="button"
          onClick={handleComplete}
          disabled={isFailed || isCompleting}
          className="flex items-center gap-1 px-2.5 py-1 rounded bg-accent-green/15 border border-accent-green/35 text-accent-green hover:bg-accent-green hover:text-slate-950 font-sans font-semibold text-[11px] uppercase tracking-wider transition-colors disabled:opacity-40"
        >
          <Check size={13} />
          <span>Done</span>
        </button>
      </div>
    </div>
  );
};

export default QuestCard;
