import { useState } from 'react';
import {
  CalendarCheck,
  Check,
  Clock,
  Coins,
  Flame,
  Gem,
  RefreshCw,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  BOOST_GEM_COST,
  CAPSULE_GEM_COST,
  QUEST_REROLL_GEM_COST,
  QUICK_JOBS,
  SHOP_GOALS,
  computeLevelState,
  formatCurrency,
  getItemByCode,
} from '../data/inventory';
import { DailyQuestItem, GoalConfig, PersistedShopState, QuickJobConfig } from '../types/vending';

interface DockQuestsProps {
  state: PersistedShopState;
  litterCount: number;
  nowMs: number;
  onClaimDailyLogin: () => void;
  onClaimDailyQuest: (quest: DailyQuestItem) => void;
  onRerollQuests: () => void;
  onActivateBoost: () => void;
  onSpinCapsule: (useGems: boolean) => void;
  onRunJob: (job: QuickJobConfig) => void;
  onClaimGoal: (goal: GoalConfig) => void;
  onCallRushHour: () => void;
  onCollectTipJar: () => void;
  onCleanLitter: () => void;
}

function getGoalProgress(state: PersistedShopState, goal: GoalConfig): number {
  switch (goal.metric) {
    case 'served':
      return state.served;
    case 'restocks':
      return state.restocks;
    case 'lifetimeEarnedCents':
      return state.lifetimeEarnedCents;
    case 'bestStreak':
      return state.bestStreak;
    case 'jobsDone':
      return state.jobsDone;
    case 'vipsServed':
      return state.vipsServed;
    case 'litterCleaned':
      return state.litterCleaned;
  }
}

export function DockQuests({
  state,
  litterCount,
  nowMs,
  onClaimDailyLogin,
  onClaimDailyQuest,
  onRerollQuests,
  onActivateBoost,
  onSpinCapsule,
  onRunJob,
  onClaimGoal,
  onCallRushHour,
  onCollectTipJar,
  onCleanLitter,
}: DockQuestsProps) {
  const [section, setSection] = useState<'daily' | 'jobs' | 'milestones'>('daily');

  const levelInfo = computeLevelState(state.xp);
  const xpPct = Math.min(100, Math.round((levelInfo.xpIntoLevel / levelInfo.xpForNext) * 100));
  const rushRemainingSec = Math.ceil(Math.max(0, state.rushReadyAt - nowMs) / 1000);
  const boostRemainingSec = Math.ceil(Math.max(0, state.boostEndsAt - nowMs) / 1000);
  const capsuleRemainingSec = Math.ceil(Math.max(0, state.capsuleReadyAt - nowMs) / 1000);
  const contractItem = getItemByCode(state.contract.code);

  return (
    <div className="flex flex-col gap-3">
      {/* Top XP + Quick Economy Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-white/[0.07]">
        <div className="flex-1 min-w-[170px]">
          <div className="flex items-baseline justify-between text-xs mb-1">
            <span className="font-semibold text-slate-100">
              Lv {levelInfo.level}
              {boostRemainingSec > 0 && (
                <span className="ml-2 text-fuchsia-300 font-mono">2× {boostRemainingSec}s</span>
              )}
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {levelInfo.xpIntoLevel}/{levelInfo.xpForNext} XP
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div className="h-full rounded-full bg-sky-400 transition-all duration-300" style={{ width: `${xpPct}%` }} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={state.tipJarCents <= 0}
            onClick={onCollectTipJar}
            className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold font-mono tabular-nums ${
              state.tipJarCents > 0
                ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                : 'bg-white/[0.06] text-slate-500 cursor-not-allowed'
            }`}
          >
            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
            {formatCurrency(state.tipJarCents)}
          </button>

          <button
            type="button"
            disabled={litterCount <= 0 && state.cleanliness >= 100}
            onClick={onCleanLitter}
            className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold ${
              litterCount > 0 || state.cleanliness < 100
                ? 'bg-sky-400/20 hover:bg-sky-400/30 border border-sky-400/40 text-sky-200'
                : 'bg-white/[0.06] text-slate-500 cursor-not-allowed'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Clean {litterCount > 0 ? `(${litterCount})` : `${Math.round(state.cleanliness)}%`}
          </button>

          <button
            type="button"
            disabled={rushRemainingSec > 0}
            onClick={onCallRushHour}
            className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold ${
              rushRemainingSec <= 0
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                : 'bg-white/[0.06] text-slate-400 cursor-not-allowed font-mono'
            }`}
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            {rushRemainingSec <= 0 ? 'Rush' : `${rushRemainingSec}s`}
          </button>
        </div>
      </div>

      {/* Sub-navigation + Daily Streak */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {[
            { id: 'daily', label: 'Daily Quests' },
            { id: 'jobs', label: 'Shift Jobs' },
            { id: 'milestones', label: 'Milestones' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id as 'daily' | 'jobs' | 'milestones')}
              className={`min-h-[30px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                section === s.id
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/[0.05] text-slate-300 hover:text-white'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={state.dailyLoginClaimed}
          onClick={onClaimDailyLogin}
          className={`min-h-[30px] inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all ${
            !state.dailyLoginClaimed
              ? 'bg-fuchsia-500 hover:bg-fuchsia-400 text-white'
              : 'bg-white/[0.05] text-slate-400 cursor-not-allowed'
          }`}
        >
          <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {state.dailyLoginClaimed
            ? `Day ${state.dailyStreak} claimed`
            : `Claim Day ${state.dailyStreak} Bonus`}
        </button>
      </div>

      {/* Daily Quests View */}
      {section === 'daily' && (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {state.dailyQuests.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
              const done = q.progress >= q.target;
              return (
                <div
                  key={q.id}
                  className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${
                    q.claimed
                      ? 'bg-white/[0.02] border-white/[0.06] opacity-70'
                      : done
                        ? 'bg-emerald-400/10 border-emerald-400/45'
                        : 'bg-white/[0.04] border-white/[0.09]'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100 truncate">{q.title}</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {q.metric === 'earnedCents'
                          ? `${formatCurrency(Math.min(q.target, q.progress))}/${formatCurrency(q.target)}`
                          : `${Math.min(q.target, q.progress)}/${q.target}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{q.description}</p>
                    <div className="mt-1.5 h-1.5 rounded-full bg-white/[0.09] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          q.claimed ? 'bg-slate-500' : done ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="font-mono text-[11px] text-slate-200 inline-flex items-center gap-1.5 tabular-nums">
                      <span className="text-emerald-400">+{formatCurrency(q.rewardCashCents)}</span>
                      <span className="text-fuchsia-300 inline-flex items-center gap-0.5">
                        +{q.rewardGems}
                        <Gem className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </span>

                    {q.claimed ? (
                      <span className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1">
                        <Check className="h-3 w-3 text-emerald-400" />
                        Done
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!done}
                        onClick={() => onClaimDailyQuest(q)}
                        className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold ${
                          done
                            ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                            : 'bg-white/[0.06] text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        Claim
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gem Perks & Reroll Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/[0.07]">
            <div className="flex items-center gap-2 text-xs text-amber-200">
              <Target className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Contract: Serve {state.contract.target} {contractItem.name} ({state.contract.progress}/{state.contract.target})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={state.gems < QUEST_REROLL_GEM_COST}
                onClick={onRerollQuests}
                className="min-h-[30px] inline-flex items-center gap-1 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 text-xs font-medium text-slate-200"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Reroll ({QUEST_REROLL_GEM_COST}◆)
              </button>
              <button
                type="button"
                disabled={state.gems < BOOST_GEM_COST}
                onClick={onActivateBoost}
                className="min-h-[30px] inline-flex items-center gap-1 px-2.5 rounded-lg bg-fuchsia-500/25 hover:bg-fuchsia-500/35 border border-fuchsia-400/40 disabled:opacity-35 text-xs font-semibold text-fuchsia-200"
              >
                <Zap className="h-3 w-3" aria-hidden="true" />
                2× Cash 60s ({BOOST_GEM_COST}◆)
              </button>
              <button
                type="button"
                disabled={capsuleRemainingSec > 0 || state.gems < CAPSULE_GEM_COST}
                onClick={() => onSpinCapsule(true)}
                className="min-h-[30px] inline-flex items-center gap-1 px-2.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 disabled:opacity-35 text-xs font-semibold text-amber-200 font-mono"
              >
                <Gem className="h-3 w-3" aria-hidden="true" />
                {capsuleRemainingSec > 0 ? `Capsule ${capsuleRemainingSec}s` : `Capsule (${CAPSULE_GEM_COST}◆)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shift Jobs View */}
      {section === 'jobs' && (
        <div className="divide-y divide-white/[0.06] max-h-[168px] overflow-y-auto pr-1">
          {QUICK_JOBS.map((job) => {
            const remainingSec = Math.ceil(Math.max(0, (state.jobReadyAt[job.id] ?? 0) - nowMs) / 1000);
            const isReady = remainingSec <= 0;
            return (
              <div key={job.id} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100 truncate">{job.title}</div>
                  <div className="text-[11px] text-slate-400 truncate">{job.description}</div>
                </div>
                <button
                  type="button"
                  disabled={!isReady}
                  onClick={() => onRunJob(job)}
                  className={`min-h-[34px] px-3 rounded-lg font-mono text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                    isReady
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      : 'bg-white/[0.06] text-slate-400 cursor-not-allowed inline-flex items-center gap-1'
                  }`}
                >
                  {isReady ? (
                    `+${formatCurrency(job.rewardCents)}`
                  ) : (
                    <>
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {remainingSec}s
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Milestones View */}
      {section === 'milestones' && (
        <div className="divide-y divide-white/[0.06] max-h-[168px] overflow-y-auto pr-1">
          {SHOP_GOALS.map((goal) => {
            const value = getGoalProgress(state, goal);
            const pct = Math.min(100, Math.round((value / goal.target) * 100));
            const claimed = state.claimedGoalIds.includes(goal.id);
            const ready = !claimed && value >= goal.target;
            return (
              <div key={goal.id} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-slate-100 truncate inline-flex items-center gap-1.5">
                      <Trophy className="h-3 w-3 text-emerald-400 shrink-0" aria-hidden="true" />
                      {goal.title}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                      {goal.metric === 'lifetimeEarnedCents'
                        ? `${formatCurrency(Math.min(goal.target, value))}/${formatCurrency(goal.target)}`
                        : `${Math.min(goal.target, value)}/${goal.target}`}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        claimed ? 'bg-slate-500' : ready ? 'bg-emerald-400' : 'bg-sky-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {claimed ? (
                  <span className="text-[11px] font-mono text-slate-500 shrink-0 min-w-[82px] text-right">
                    Done
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => onClaimGoal(goal)}
                    className={`min-h-[32px] px-2.5 rounded-lg font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 min-w-[82px] ${
                      ready
                        ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                        : 'bg-white/[0.05] text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {ready
                      ? `+${formatCurrency(goal.rewardCents)} ${goal.rewardGems}◆`
                      : `${formatCurrency(goal.rewardCents)} +${goal.rewardGems}◆`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
