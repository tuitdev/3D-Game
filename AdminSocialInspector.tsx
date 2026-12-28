import { useState, useMemo } from 'react';
import {
  Heart,
  Search,
  Users,
  Sparkles,
  UserPlus,
  GitFork,
  BookOpen,
  Calendar,
  Activity,
  Flame,
  Coffee,
  MessageCircle,
  Shield,
  Smile,
  Compass,
  Trophy,
} from 'lucide-react';
import {
  RelationshipEngine,
  CitizenRelationshipRecord,
  CitizenSocialProfile,
  SocialCircle,
  SocialEventRecord,
} from '../simulation/relationshipEngine';
import { VendingShopScene } from '../three/VendingShopScene';
import { CitySimSnapshot, CitizenRecord } from '../types/vending';

interface AdminSocialInspectorProps {
  scene: VendingShopScene | null;
  citySim?: CitySimSnapshot;
  relationshipEngine?: RelationshipEngine;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

type SocialInspectorTab = 'network' | 'family' | 'timeline' | 'circles' | 'live_feed';

const EMOTION_ICONS: Record<string, string> = {
  happy: '😄',
  excited: '🤩',
  relaxed: '😌',
  lonely: '🥺',
  shy: '😳',
  angry: '😠',
  jealous: '😒',
  sad: '😢',
  in_love: '🥰',
  heartbroken: '💔',
  neutral: '😐',
};

export function AdminSocialInspector({
  scene,
  citySim,
  relationshipEngine,
  onRefresh,
  onNotify,
}: AdminSocialInspectorProps) {
  const [activeTab, setActiveTab] = useState<SocialInspectorTab>('network');
  const [search, setSearch] = useState('');
  const [selectedCitizenId, setSelectedCitizenId] = useState<string | null>(null);

  // Filter citizens
  const citizens = citySim?.citizens ?? [];
  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    return citizens.filter((c) => !q || c.name.toLowerCase().includes(q) || c.occupation.toLowerCase().includes(q));
  }, [citizens, q]);

  // Target selected citizen
  const targetCitizen: CitizenRecord | null = useMemo(() => {
    if (selectedCitizenId) {
      const found = citizens.find((c) => c.id === selectedCitizenId);
      if (found) return found;
    }
    return citizens[0] ?? null;
  }, [citizens, selectedCitizenId]);

  // Active relationships for target citizen
  const citizenRelationships = useMemo(() => {
    if (!targetCitizen || !relationshipEngine) return [];
    return citizens
      .filter((c) => c.id !== targetCitizen.id)
      .map((c) => ({
        other: c,
        rel: relationshipEngine.getRelationship(targetCitizen.id, c.id),
      }))
      .filter((item): item is { other: CitizenRecord; rel: CitizenRelationshipRecord } => item.rel !== null)
      .sort((a, b) => b.rel.friendship - a.rel.friendship);
  }, [citizens, targetCitizen, relationshipEngine]);

  const targetProfile: CitizenSocialProfile | null = useMemo(() => {
    if (!targetCitizen || !relationshipEngine) return null;
    return relationshipEngine.ensureProfile(targetCitizen);
  }, [targetCitizen, relationshipEngine]);

  // Family members
  const familyMembers = useMemo(() => {
    if (!targetProfile || !citizens.length) {
      return { parents: [], spouse: null, children: [], siblings: [] };
    }
    const { parentIds, childrenIds, spouseId, siblingIds } = targetProfile.familyTree;
    return {
      parents: citizens.filter((c) => parentIds.includes(c.id)),
      spouse: spouseId ? citizens.find((c) => c.id === spouseId) ?? null : null,
      children: citizens.filter((c) => childrenIds.includes(c.id)),
      siblings: citizens.filter((c) => siblingIds.includes(c.id)),
    };
  }, [targetProfile, citizens]);

  // Social circles
  const allCircles = useMemo(() => {
    if (!relationshipEngine) return [];
    return Array.from(relationshipEngine.circles.values());
  }, [relationshipEngine]);

  // City-wide social metrics
  const cityMetrics = useMemo(() => {
    if (!relationshipEngine) return { totalRelationships: 0, marriages: 0, dating: 0, bestFriends: 0, totalDates: 0 };
    let marriages = 0;
    let dating = 0;
    let bestFriends = 0;
    let totalDates = 0;
    for (const rel of relationshipEngine.relationships.values()) {
      if (rel.kind === 'married') marriages++;
      else if (rel.kind === 'dating' || rel.kind === 'exclusive_partner') dating++;
      else if (rel.kind === 'best_friend') bestFriends++;
      totalDates += rel.totalDates ?? 0;
    }
    return {
      totalRelationships: relationshipEngine.relationships.size,
      marriages,
      dating,
      bestFriends,
      totalDates,
    };
  }, [relationshipEngine]);

  const currentDay = citySim?.day ?? 1;

  return (
    <div className="flex flex-col gap-3 text-[11px] text-slate-100">
      {/* Top Header & Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
        <div className="flex items-center gap-1.5 bg-[#0a0f18] p-1 rounded-lg border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setActiveTab('network')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold text-xs transition-colors ${
              activeTab === 'network' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Heart className="h-3.5 w-3.5" />
            <span>Social Network & Profiles</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('family')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold text-xs transition-colors ${
              activeTab === 'family' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <GitFork className="h-3.5 w-3.5" />
            <span>Family Trees</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold text-xs transition-colors ${
              activeTab === 'timeline' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Memories & Timeline</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('circles')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold text-xs transition-colors ${
              activeTab === 'circles' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Community Circles</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('live_feed')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold text-xs transition-colors ${
              activeTab === 'live_feed' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Social AI Live Feed</span>
          </button>
        </div>

        {/* Global Social Metric Badges */}
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="px-2 py-0.5 rounded bg-pink-500/15 border border-pink-500/30 text-pink-300">
            💍 {cityMetrics.marriages} Married
          </span>
          <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300">
            💖 {cityMetrics.dating} Dating
          </span>
          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300">
            ⭐ {cityMetrics.bestFriends} Best Friends
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      {activeTab === 'network' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Left: Resident Selector List */}
          <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-3 max-h-[460px] flex flex-col gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search citizen..."
                className="w-full h-7 pl-8 pr-2 rounded bg-[#090d16] border border-white/[0.1] text-[11px] text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <div className="text-[10px] font-bold text-slate-400 border-b border-white/[0.06] pb-1">
              Residents ({filtered.length})
            </div>
            <div className="overflow-y-auto flex-1 flex flex-col gap-1 pr-1">
              {filtered.map((c) => {
                const active = c.id === targetCitizen?.id;
                const p = relationshipEngine?.getProfile(c.id);
                const emotionIcon = p?.emotion ? EMOTION_ICONS[p.emotion] || '😐' : '😐';
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCitizenId(c.id)}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded text-left transition-colors ${
                      active
                        ? 'bg-fuchsia-600/30 border border-fuchsia-400/60 text-white font-semibold'
                        : 'bg-white/[0.02] text-slate-300 hover:bg-white/[0.07]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-xs">{emotionIcon}</span>
                      <span className="truncate">{c.name}</span>
                    </div>
                    <span className="font-mono text-[9.5px] text-slate-400 shrink-0">{c.occupation}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Citizen Social Profile & Connections */}
          <div className="md:col-span-2 rounded-lg border border-white/[0.08] bg-[#0f1624] p-3.5 flex flex-col gap-3 max-h-[460px] overflow-y-auto">
            {targetCitizen ? (
              <>
                {/* Profile Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg">
                        {targetProfile?.emotion ? EMOTION_ICONS[targetProfile.emotion] || '😐' : '😐'}
                      </span>
                      <span className="text-sm font-bold text-white">{targetCitizen.name}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                        {targetCitizen.occupation}
                      </span>
                      {targetProfile?.emotion && (
                        <span className="px-1.5 py-0.5 rounded text-[9.5px] bg-white/[0.06] text-slate-300 uppercase tracking-wide font-mono">
                          {targetProfile.emotion.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      Home: {targetCitizen.homeId ?? 'None'} · Work: {targetCitizen.workplaceId ?? 'Unemployed'} ·
                      Personality: <span className="text-fuchsia-300">{targetCitizen.personality}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-xs text-emerald-400 font-bold">
                      ${((targetCitizen.balanceCents ?? 0) / 100).toFixed(2)}
                    </div>
                    <div className="text-[9.5px] text-slate-400 font-mono">
                      Social Need: {targetCitizen.needs ? `${Math.round(targetCitizen.needs.social)}%` : '75%'}
                    </div>
                  </div>
                </div>

                {/* Personality Vector Matrix */}
                {targetProfile && (
                  <div className="rounded-lg bg-black/25 border border-white/[0.06] p-2.5">
                    <div className="text-[10px] font-bold text-slate-300 mb-1.5 flex items-center gap-1">
                      <Compass className="h-3 w-3 text-cyan-400" />
                      <span>Personality & Social Behavior Matrix</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                      <div>
                        <div className="text-slate-400 flex justify-between">
                          <span>Sociability</span>
                          <span className="font-mono font-bold text-cyan-300">{targetProfile.sociability}%</span>
                        </div>
                        <div className="w-full bg-slate-800 h-1 rounded mt-0.5 overflow-hidden">
                          <div className="bg-cyan-400 h-full" style={{ width: `${targetProfile.sociability}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 flex justify-between">
                          <span>Confidence</span>
                          <span className="font-mono font-bold text-amber-300">{targetProfile.confidence}%</span>
                        </div>
                        <div className="w-full bg-slate-800 h-1 rounded mt-0.5 overflow-hidden">
                          <div className="bg-amber-400 h-full" style={{ width: `${targetProfile.confidence}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 flex justify-between">
                          <span>Empathy</span>
                          <span className="font-mono font-bold text-emerald-300">{targetProfile.empathy}%</span>
                        </div>
                        <div className="w-full bg-slate-800 h-1 rounded mt-0.5 overflow-hidden">
                          <div className="bg-emerald-400 h-full" style={{ width: `${targetProfile.empathy}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 flex justify-between">
                          <span>Romanticism</span>
                          <span className="font-mono font-bold text-pink-300">{targetProfile.romanticism}%</span>
                        </div>
                        <div className="w-full bg-slate-800 h-1 rounded mt-0.5 overflow-hidden">
                          <div className="bg-pink-400 h-full" style={{ width: `${targetProfile.romanticism}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Active Relationships Section */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-300">
                    <Heart className="h-4 w-4 text-fuchsia-400" />
                    <span>Active Relationships & Social Bonds ({citizenRelationships.length})</span>
                  </div>
                </div>

                {citizenRelationships.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 text-xs rounded-lg border border-dashed border-white/[0.1]">
                    No active relationships established yet. Click below to introduce this citizen to another resident!
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {citizenRelationships.map(({ other, rel }) => {
                      const otherProf = relationshipEngine?.getProfile(other.id);
                      return (
                        <div
                          key={other.id}
                          className="rounded-lg border border-white/[0.06] bg-white/[0.03] p-2.5 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 font-bold text-white">
                                <span>{other.name}</span>
                                <span className="font-mono text-[9px] px-1.5 py-0.2 rounded bg-fuchsia-500/20 text-fuchsia-300 uppercase">
                                  {rel.kind.replace(/_/g, ' ')}
                                </span>
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {other.occupation} · Home: {other.homeId}
                              </div>
                            </div>

                            {/* Relationship Action Controls */}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (relationshipEngine && targetCitizen) {
                                    relationshipEngine.interact(targetCitizen.id, other.id, currentDay, true);
                                    onRefresh();
                                    onNotify(`Triggered positive interaction between ${targetCitizen.name} & ${other.name}`);
                                  }
                                }}
                                className="h-6 px-2 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-semibold text-[9.5px] transition-colors"
                              >
                                Chat (+)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (relationshipEngine && targetCitizen) {
                                    relationshipEngine.triggerDate(targetCitizen.id, other.id, currentDay, 'cafe');
                                    onRefresh();
                                    onNotify(`Organized romantic date at cafe for ${targetCitizen.name} & ${other.name}`);
                                  }
                                }}
                                className="h-6 px-2 rounded bg-pink-500/20 hover:bg-pink-500/35 text-pink-200 font-semibold text-[9.5px] transition-colors"
                              >
                                ☕ Date
                              </button>
                              {rel.kind !== 'married' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (relationshipEngine && targetCitizen) {
                                      relationshipEngine.proposeMarriage(targetCitizen.id, other.id, currentDay);
                                      onRefresh();
                                      onNotify(`Celebrated marriage proposal between ${targetCitizen.name} & ${other.name}!`);
                                    }
                                  }}
                                  className="h-6 px-2 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 font-semibold text-[9.5px] transition-colors"
                                >
                                  💍 Marry
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (relationshipEngine && targetCitizen) {
                                    relationshipEngine.interact(targetCitizen.id, other.id, currentDay, false);
                                    onRefresh();
                                    onNotify(`Triggered argument between ${targetCitizen.name} & ${other.name}`);
                                  }
                                }}
                                className="h-6 px-2 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 font-semibold text-[9.5px] transition-colors"
                              >
                                Debate (-)
                              </button>
                            </div>
                          </div>

                          {/* Multi-Metric Relationship Sliders */}
                          <div className="grid grid-cols-4 gap-2 text-[9.5px] font-mono">
                            <div>
                              <span className="text-slate-400">Friendship: </span>
                              <span className="text-cyan-300 font-bold">{Math.round(rel.friendship)}%</span>
                              <div className="w-full bg-slate-800 h-1 rounded mt-0.5 overflow-hidden">
                                <div className="bg-cyan-400 h-full" style={{ width: `${rel.friendship}%` }} />
                              </div>
                            </div>
                            <div>
                              <span className="text-slate-400">Trust: </span>
                              <span className="text-emerald-300 font-bold">{Math.round(rel.trust)}%</span>
                              <div className="w-full bg-slate-800 h-1 rounded mt-0.5 overflow-hidden">
                                <div className="bg-emerald-400 h-full" style={{ width: `${rel.trust}%` }} />
                              </div>
                            </div>
                            <div>
                              <span className="text-slate-400">Affection: </span>
                              <span className="text-pink-300 font-bold">{Math.round(rel.affection)}%</span>
                              <div className="w-full bg-slate-800 h-1 rounded mt-0.5 overflow-hidden">
                                <div className="bg-pink-400 h-full" style={{ width: `${rel.affection}%` }} />
                              </div>
                            </div>
                            <div>
                              <span className="text-slate-400">Attraction: </span>
                              <span className="text-purple-300 font-bold">{Math.round(rel.attraction)}%</span>
                              <div className="w-full bg-slate-800 h-1 rounded mt-0.5 overflow-hidden">
                                <div className="bg-purple-400 h-full" style={{ width: `${rel.attraction}%` }} />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="py-16 text-center text-slate-400">Select a citizen to inspect their social life.</div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Family Trees */}
      {activeTab === 'family' && targetCitizen && (
        <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-1.5">
                <GitFork className="h-4 w-4 text-fuchsia-400" />
                <span>Family Tree: {targetCitizen.name}</span>
              </div>
              <div className="text-[10.5px] text-slate-400 font-mono">
                Household ID: {targetCitizen.householdId || targetCitizen.homeId || 'None'} · Age Category: {targetCitizen.ageCategory || 'Adult'}
              </div>
            </div>
            {familyMembers.spouse && (
              <span className="px-2.5 py-1 rounded bg-pink-500/20 border border-pink-500/40 text-pink-200 text-xs font-semibold">
                💍 Married to {familyMembers.spouse.name}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Parents */}
            <div className="rounded-lg bg-black/25 border border-white/[0.06] p-3 flex flex-col gap-1.5">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1">
                <span>Parents ({familyMembers.parents.length})</span>
              </div>
              {familyMembers.parents.length === 0 ? (
                <div className="text-slate-500 text-[10px] py-4 text-center">First generation resident.</div>
              ) : (
                familyMembers.parents.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedCitizenId(p.id)}
                    className="p-2 rounded bg-white/[0.03] hover:bg-white/[0.08] text-left transition-colors"
                  >
                    <div className="font-semibold text-white">{p.name}</div>
                    <div className="text-[9.5px] font-mono text-slate-400">{p.occupation}</div>
                  </button>
                ))
              )}
            </div>

            {/* Current Citizen & Spouse */}
            <div className="rounded-lg bg-fuchsia-950/20 border border-fuchsia-500/30 p-3 flex flex-col gap-2 text-center items-center justify-center">
              <div className="text-xs font-bold text-fuchsia-300">Target Resident</div>
              <div className="text-sm font-bold text-white">{targetCitizen.name}</div>
              <div className="text-[10px] font-mono text-slate-400">{targetCitizen.occupation}</div>
              {familyMembers.spouse ? (
                <button
                  type="button"
                  onClick={() => setSelectedCitizenId(familyMembers.spouse!.id)}
                  className="mt-2 p-2 rounded bg-pink-500/20 hover:bg-pink-500/30 border border-pink-500/40 w-full transition-colors"
                >
                  <div className="text-[10px] text-pink-300 font-semibold">💍 Spouse</div>
                  <div className="font-bold text-white text-xs">{familyMembers.spouse.name}</div>
                </button>
              ) : (
                <div className="text-slate-400 text-[10px] mt-2">Unmarried</div>
              )}
            </div>

            {/* Children */}
            <div className="rounded-lg bg-black/25 border border-white/[0.06] p-3 flex flex-col gap-1.5">
              <div className="text-xs font-bold text-emerald-300 flex items-center gap-1">
                <span>Children ({familyMembers.children.length})</span>
              </div>
              {familyMembers.children.length === 0 ? (
                <div className="text-slate-500 text-[10px] py-4 text-center">No recorded children.</div>
              ) : (
                familyMembers.children.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => setSelectedCitizenId(child.id)}
                    className="p-2 rounded bg-white/[0.03] hover:bg-white/[0.08] text-left transition-colors"
                  >
                    <div className="font-semibold text-white">{child.name}</div>
                    <div className="text-[9.5px] font-mono text-slate-400">{child.occupation}</div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab: Memories & Timeline */}
      {activeTab === 'timeline' && targetCitizen && (
        <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-4 flex flex-col gap-3 max-h-[460px] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <div className="text-sm font-bold text-white flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-fuchsia-400" />
              <span>Life Story & Social Memories: {targetCitizen.name}</span>
            </div>
            <span className="text-[10px] font-mono text-slate-400">Day {currentDay}</span>
          </div>

          <div className="flex flex-col gap-2">
            {citizenRelationships.flatMap((r) => r.rel.memories).length === 0 ? (
              <div className="py-8 text-center text-slate-400">No milestone memories recorded yet.</div>
            ) : (
              citizenRelationships.map(({ other, rel }) => (
                <div key={other.id} className="p-3 rounded-lg bg-black/25 border border-white/[0.06] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-xs">{other.name}</span>
                    <span className="font-mono text-[9.5px] text-fuchsia-300 uppercase">{rel.kind.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="flex flex-col gap-1 pl-2 border-l-2 border-fuchsia-500/40">
                    {rel.memories.map((m, i) => (
                      <div key={i} className="text-[10.5px] text-slate-300">
                        • {m}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab: Community Circles */}
      {activeTab === 'circles' && (
        <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <div className="text-sm font-bold text-white flex items-center gap-1.5">
              <Users className="h-4 w-4 text-fuchsia-400" />
              <span>City Community Circles & Interest Groups ({allCircles.length})</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {allCircles.map((circle) => {
              const members = citizens.filter((c) => circle.memberIds.includes(c.id));
              return (
                <div
                  key={circle.id}
                  className="rounded-lg bg-black/25 border border-white/[0.06] p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-xs">{circle.name}</span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-cyan-500/20 text-cyan-300 uppercase">
                        {circle.type}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-300 mt-1">{circle.description}</div>
                    <div className="text-[9.5px] font-mono text-slate-400 mt-2">
                      Hangout: <span className="text-amber-300 font-semibold">{circle.hangoutBuildingId}</span> · {members.length} Members
                    </div>
                  </div>

                  <div className="border-t border-white/[0.06] pt-2 flex items-center justify-between">
                    <div className="flex -space-x-1.5 overflow-hidden">
                      {members.slice(0, 5).map((m) => (
                        <div
                          key={m.id}
                          title={m.name}
                          className="inline-block h-5 w-5 rounded-full ring-1 ring-slate-900 bg-fuchsia-600/80 text-[9px] font-bold text-white text-center leading-5"
                        >
                          {m.name.charAt(0)}
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onNotify(`Gathered ${circle.name} at ${circle.hangoutBuildingId}!`);
                      }}
                      className="px-2 py-1 rounded bg-fuchsia-600/30 hover:bg-fuchsia-600/50 text-fuchsia-200 text-[10px] font-semibold transition-colors"
                    >
                      Host Meetup
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab: Social AI Live Event Feed */}
      {activeTab === 'live_feed' && (
        <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-4 flex flex-col gap-3 max-h-[460px] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <div className="text-sm font-bold text-white flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-emerald-400" />
              <span>Real-Time Social Event Feed & Autonomous AI History</span>
            </div>
            <span className="font-mono text-[10px] text-slate-400">{relationshipEngine?.events.length ?? 0} Recorded Events</span>
          </div>

          <div className="flex flex-col gap-2">
            {(!relationshipEngine || relationshipEngine.events.length === 0) ? (
              <div className="py-8 text-center text-slate-400">
                City social cycle is actively running. Unscripted dates, conversations, and weddings will log here in real-time!
              </div>
            ) : (
              relationshipEngine.events.map((evt) => (
                <div
                  key={evt.id}
                  className="rounded-lg bg-black/25 border border-white/[0.06] p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">
                      {evt.type === 'wedding' ? '💍' : evt.type === 'date' ? '☕' : evt.type === 'birthday' ? '🎂' : '💬'}
                    </span>
                    <div>
                      <div className="font-bold text-white text-xs">{evt.title}</div>
                      <div className="text-[10px] text-slate-300">{evt.description}</div>
                    </div>
                  </div>
                  <div className="text-right font-mono text-[9.5px] text-slate-400 shrink-0">
                    Day {evt.day} · {evt.venueId}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
