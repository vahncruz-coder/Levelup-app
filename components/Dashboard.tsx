import React, { useState } from 'react';
import {
  Quest,
  Arc,
  MajorGoal,
  User,
  QuickLogChoice,
  DayOfWeek,
  ScheduledWorkout,
  Realm,
} from '../types';
import QuestBoard from './QuestBoard';
import QuestCard from './QuestCard';
import MajorGoals from './MajorGoals';
import ActiveBuffs from './ActiveBuffs';
import {
  Gift,
  PlusCircle,
  Sparkles,
  ShieldAlert,
  Plus,
  Minus,
  CheckSquare,
  Square,
  CalendarPlus,
  Trash2,
  X,
  PauseCircle,
} from 'lucide-react';

interface DashboardProps {
  user: User;
  quests: Quest[];
  activeArc: Arc | null;
  majorGoals: MajorGoal[];
  onCompleteQuest: (questId: string) => void;
  onGenerateQuests: () => void;
  isLoading: boolean;
  error: string | null;
  onOpenLootbox: () => void;
  isLootboxClaimed: boolean;
  onAddQuestClick: () => void;
  onAddMajorGoal: () => void;
  onBulkAddMajorGoal: () => void;
  onEditMajorGoal: (goal: MajorGoal) => void;
  onCompleteMajorGoal: (goal: MajorGoal) => void;
  onSyllabusBreakdown: (goal: MajorGoal) => void;
  currentDate: Date;
  onQuickLog: (field: 'supplements' | 'diet' | 'sleep', choice: QuickLogChoice) => void;
  onCompletePenalty: () => void;
  todaysWorkouts: ScheduledWorkout[];
  completedWorkoutExerciseIds: string[];
  onToggleWorkoutExercise: (workoutId: string, exerciseId: string) => void;
  onSaveScheduledWorkout: (input: {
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
  }) => Promise<void>;
}

const ALL_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const QuickLogPill: React.FC<{
  label: string;
  value: QuickLogChoice;
  onSelect: (choice: QuickLogChoice) => void;
}> = ({ label, value, onSelect }) => (
  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-primary/85 border border-white/[0.06] flex-1 min-w-[140px]">
    <span className="font-display font-bold text-sm uppercase tracking-wider text-text-primary">{label}</span>
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onSelect('plus')}
        aria-label={`${label} plus`}
        className={`w-7 h-7 rounded flex items-center justify-center border transition-colors ${
          value === 'plus'
            ? 'bg-accent-green text-slate-950 border-accent-green font-bold'
            : 'bg-white/[0.03] text-text-secondary border-white/10 hover:text-accent-green'
        }`}
      >
        <Plus size={14} />
      </button>
      <button
        type="button"
        onClick={() => onSelect('minus')}
        aria-label={`${label} minus`}
        className={`w-7 h-7 rounded flex items-center justify-center border transition-colors ${
          value === 'minus'
            ? 'bg-accent-red text-white border-accent-red font-bold'
            : 'bg-white/[0.03] text-text-secondary border-white/10 hover:text-accent-red'
        }`}
      >
        <Minus size={14} />
      </button>
    </div>
  </div>
);

const WorkoutPlannerModal: React.FC<{
  existingWorkouts: ScheduledWorkout[];
  onClose: () => void;
  onSave: DashboardProps['onSaveScheduledWorkout'];
}> = ({ existingWorkouts, onClose, onSave }) => {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('Pull');
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>(['Mon']);
  const [rows, setRows] = useState<{ name: string; prescription: string }[]>([
    { name: 'Incline-bench', prescription: '6x190, 5x140' },
    { name: 'Dips', prescription: '5, 3, 2' },
    { name: 'Cooldown', prescription: '5 min' },
    { name: 'Jog', prescription: '5 min' },
  ]);
  const [isSaving, setIsSaving] = useState(false);

  const loadWorkoutForEdit = (wk: ScheduledWorkout) => {
    setEditingId(wk.id);
    setName(wk.name);
    setSelectedDays(wk.days);
    setRows(wk.exercises.map(e => ({ name: e.name, prescription: e.prescription })));
  };

  const toggleDay = (day: DayOfWeek) => {
    setSelectedDays(prev => (prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]));
  };

  const handleRowChange = (index: number, key: 'name' | 'prescription', val: string) => {
    setRows(prev => prev.map((r, i) => (i === index ? { ...r, [key]: val } : r)));
  };

  const addRow = () => setRows(prev => [...prev, { name: '', prescription: '' }]);
  const removeRow = (index: number) => setRows(prev => prev.filter((_, i) => i !== index));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || selectedDays.length === 0) return;
    setIsSaving(true);
    try {
      await onSave({
        id: editingId,
        name: name.trim(),
        days: selectedDays,
        exercises: rows,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-primary border border-white/10 p-5 space-y-4 max-h-[90vh] overflow-y-auto custom-scrollbar">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="font-display font-bold text-xl uppercase tracking-wider text-white">
            Scheduled Workout
          </h3>
          <button type="button" onClick={onClose} className="text-text-secondary hover:text-white">
            <X size={20} />
          </button>
        </div>

        {existingWorkouts.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {existingWorkouts.map(wk => (
              <button
                key={wk.id}
                type="button"
                onClick={() => loadWorkoutForEdit(wk)}
                className={`px-2.5 py-1 rounded text-xs font-mono border ${
                  editingId === wk.id
                    ? 'bg-accent-primary/20 border-accent-primary text-white'
                    : 'bg-white/[0.03] border-white/10 text-text-secondary hover:text-white'
                }`}
              >
                {wk.name} ({wk.days.join(', ')})
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-mono uppercase text-text-secondary mb-1">
              Workout Name
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Pull"
              className="w-full px-3 py-2 rounded-lg bg-background border border-white/10 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase text-text-secondary mb-1.5">
              Select Days
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_DAYS.map(day => {
                const active = selectedDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 rounded text-xs font-mono uppercase border transition-colors ${
                      active
                        ? 'bg-accent-primary text-slate-950 border-accent-primary font-bold'
                        : 'bg-white/[0.03] text-text-secondary border-white/10 hover:text-white'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase text-text-secondary">
                Exercise &amp; Sets / Reps / Weight / Time
              </span>
              <button
                type="button"
                onClick={addRow}
                className="text-xs font-mono text-accent-primary hover:underline"
              >
                + Add Line
              </button>
            </div>

            {rows.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={row.name}
                  onChange={e => handleRowChange(idx, 'name', e.target.value)}
                  placeholder="Incline-bench"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-background border border-white/10 text-sm text-white"
                />
                <input
                  type="text"
                  value={row.prescription}
                  onChange={e => handleRowChange(idx, 'prescription', e.target.value)}
                  placeholder="6x190, 5x140"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-background border border-white/10 text-sm font-mono text-white"
                />
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    className="p-1.5 text-text-muted hover:text-accent-red"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-mono uppercase text-text-secondary hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-lg text-xs font-mono uppercase font-bold bg-accent-primary text-slate-950 hover:opacity-90 disabled:opacity-50"
            >
              {isSaving ? 'Scaling XP...' : 'Save Workout'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Dashboard: React.FC<DashboardProps> = ({
  user,
  quests,
  onCompleteQuest,
  onGenerateQuests,
  isLoading,
  error,
  onOpenLootbox,
  isLootboxClaimed,
  onAddQuestClick,
  majorGoals,
  onAddMajorGoal,
  onBulkAddMajorGoal,
  onEditMajorGoal,
  onCompleteMajorGoal,
  onSyllabusBreakdown,
  currentDate,
  onQuickLog,
  onCompletePenalty,
  todaysWorkouts,
  completedWorkoutExerciseIds,
  onToggleWorkoutExercise,
  onSaveScheduledWorkout,
}) => {
  const [isWorkoutModalOpen, setIsWorkoutModalOpen] = useState(false);

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-8">
      {user.modes?.vacationPaused && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-300 text-xs font-mono uppercase">
          <div className="flex items-center gap-2">
            <PauseCircle size={16} />
            <span>Vacation / Pause Mode Active — Streaks &amp; Penalties Frozen</span>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-accent-red/10 border border-accent-red/40 text-accent-red px-4 py-3 rounded-xl flex items-start text-xs font-mono">
          <ShieldAlert className="w-4 h-4 mr-2.5 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Binary + / - Quick-Log */}
      <div className="flex flex-wrap gap-2">
        <QuickLogPill
          label="Supplements"
          value={user.quickLog?.supplements ?? null}
          onSelect={c => onQuickLog('supplements', c)}
        />
        <QuickLogPill
          label="Diet"
          value={user.quickLog?.diet ?? null}
          onSelect={c => onQuickLog('diet', c)}
        />
        <QuickLogPill
          label="Sleep"
          value={user.quickLog?.sleep ?? null}
          onSelect={c => onQuickLog('sleep', c)}
        />
      </div>

      {/* Escalating Red Penalty Quest Box (0 XP / 0 CR) */}
      {user.activePenalty?.active && (
        <div className="p-4 rounded-xl bg-red-950/55 border-2 border-red-500 shadow-glow-red flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-display font-bold text-lg tracking-wider uppercase text-red-400">
              <ShieldAlert size={18} className="text-red-500" />
              <span>{user.activePenalty.title}</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-red-500/20 text-red-300">
                0 XP / 0 CR
              </span>
            </div>
            <p className="font-mono text-xs text-red-200">{user.activePenalty.target}</p>
          </div>
          <button
            type="button"
            onClick={onCompletePenalty}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm uppercase tracking-wider shrink-0 transition-colors"
          >
            Clear Penalty
          </button>
        </div>
      )}

      <ActiveBuffs activeBuffs={user.activeBuffs} />

      <div className="flex flex-col xl:flex-row gap-5">
        <div className="flex-1 space-y-5 min-w-0">
          {/* Dailies & Bonus Quests */}
          <section className="bg-primary/65 border border-white/[0.06] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
              <h
