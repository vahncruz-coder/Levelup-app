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

      let scaledMap = new Map<string, { stat: Realm.Strength | Realm.Agility; xpReward: number; creditReward: number }>();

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
      const userMessage: ChatMessage = { id: `msg-${Date.now()}`, sender: 'user', text: messageText };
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
        };
        setChatHistory(prev => [...prev, aiReply]);
      } catch (err: any) {
        setChatHistory(prev => [
          ...prev,
          { id: `err-${Date.now()}`, sender: 'ai', text: `System error: ${err.message}` },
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
        inventory: [...prev.inventory, item],
      }));
    },
    [user.wallet.credits, setUser]
  );

  const handleUseInventoryItem = useCallback(
    (itemId: string) => {
      const item = user.inventory.find(i => i.id === itemId);
      if (!item) return;
      const now = Date.now();
      const durationMs = (item.effect.duration || 24) * 60 * 60 * 1000;
      const buff: ActiveBuff = {
        id: `buff-${Date.now()}`,
        itemId: item.id,
        itemName: item.name,
        effect: item.effect,
        expiryTimestamp: now + durationMs,
      };
      setUser(prev => ({
        ...prev,
        inventory: prev.inventory.filter(i => i.id !== itemId),
        activeBuffs: [...prev.activeBuffs, buff],
      }));
    },
    [user.inventory, setUser]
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
        completedMajorGoals: [...prev.completedMajorGoals, goal.id],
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

      {/* Top Navigation Bar */}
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

      {/* Main Content */}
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
                  setIsBadgeModalOpen
