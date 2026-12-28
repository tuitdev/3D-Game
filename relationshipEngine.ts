import { CitizenRecord, CitizenPersonality, BuildingId } from '../types/vending';

export type RelationshipKind =
  | 'stranger'
  | 'acquaintance'
  | 'friend'
  | 'close_friend'
  | 'best_friend'
  | 'coworker'
  | 'rival'
  | 'enemy'
  | 'romantic_interest'
  | 'dating'
  | 'exclusive_partner'
  | 'engaged'
  | 'married'
  | 'divorced'
  | 'parent'
  | 'child'
  | 'sibling'
  | 'grandparent';

export type CitizenEmotion =
  | 'happy'
  | 'excited'
  | 'relaxed'
  | 'lonely'
  | 'shy'
  | 'angry'
  | 'jealous'
  | 'sad'
  | 'in_love'
  | 'heartbroken'
  | 'neutral';

export interface SocialMemory {
  id: string;
  day: number;
  timeStr: string;
  kind: 'milestone' | 'romance' | 'friendship' | 'conflict' | 'work' | 'gift' | 'event';
  sentiment: 'positive' | 'negative' | 'neutral';
  description: string;
  otherCitizenId: string;
  otherCitizenName: string;
}

export interface CitizenRelationshipRecord {
  id: string; // citizenAId_citizenBId
  citizenAId: string;
  citizenBId: string;
  kind: RelationshipKind;
  friendship: number; // 0..100
  trust: number; // 0..100
  affection: number; // 0..100
  attraction: number; // 0..100
  respect: number; // 0..100
  compatibility: number; // 0..100
  satisfaction: number; // 0..100
  memories: string[];
  structuredMemories?: SocialMemory[];
  lastInteractionDay: number;
  totalDates?: number;
  giftsExchanged?: number;
  anniversaryDay?: number;
}

export interface CitizenFamilyTree {
  parentIds: string[];
  childrenIds: string[];
  spouseId: string | null;
  siblingIds: string[];
}

export interface ActiveEmoteState {
  icon: string;
  label: string;
  expiresAtSec: number;
}

export interface CitizenSocialProfile {
  citizenId: string;
  sociability: number; // 0..100
  confidence: number;
  empathy: number;
  patience: number;
  humor: number;
  ambition: number;
  jealousy: number;
  romanticism: number;
  independence: number;
  emotion: CitizenEmotion;
  emotionTimer: number;
  circleIds: string[];
  familyTree: CitizenFamilyTree;
  activeEmote: ActiveEmoteState | null;
}

export interface SocialCircle {
  id: string;
  name: string;
  type: 'friends' | 'workplace' | 'hobby' | 'neighborhood' | 'family';
  memberIds: string[];
  hangoutBuildingId: BuildingId | string;
  description: string;
}

export interface SocialEventRecord {
  id: string;
  day: number;
  minuteOfDay: number;
  title: string;
  type: 'wedding' | 'date' | 'birthday' | 'hangout' | 'argument' | 'work_party' | 'festival';
  participantIds: string[];
  venueId: string;
  description: string;
  costCents: number;
  happinessBoost: number;
}

export interface PersistedSocialEngineState {
  relationships: CitizenRelationshipRecord[];
  profiles: CitizenSocialProfile[];
  circles: SocialCircle[];
  events: SocialEventRecord[];
}

export const ALL_PERSONALITIES: CitizenPersonality[] = [
  'frugal',
  'balanced',
  'social',
  'ambitious',
  'homebody',
  'introverted',
  'extroverted',
  'romantic',
  'shy',
  'jealous',
  'aggressive',
  'caring',
  'independent',
];

export class RelationshipEngine {
  public relationships = new Map<string, CitizenRelationshipRecord>();
  public profiles = new Map<string, CitizenSocialProfile>();
  public circles = new Map<string, SocialCircle>();
  public events: SocialEventRecord[] = [];

  private lastSimTimeSec = 0;
  private stepCooldownSec = 0;

  constructor(saved?: PersistedSocialEngineState | CitizenRelationshipRecord[]) {
    if (Array.isArray(saved)) {
      for (const r of saved) {
        this.relationships.set(r.id, r);
      }
    } else if (saved && typeof saved === 'object') {
      if (Array.isArray(saved.relationships)) {
        for (const r of saved.relationships) {
          this.relationships.set(r.id, r);
        }
      }
      if (Array.isArray(saved.profiles)) {
        for (const p of saved.profiles) {
          this.profiles.set(p.citizenId, p);
        }
      }
      if (Array.isArray(saved.circles)) {
        for (const c of saved.circles) {
          this.circles.set(c.id, c);
        }
      }
      if (Array.isArray(saved.events)) {
        this.events = saved.events.slice(-100);
      }
    }
  }

  public getPairKey(aId: string, bId: string): string {
    return aId < bId ? `${aId}_${bId}` : `${bId}_${aId}`;
  }

  public getRelationship(aId: string, bId: string): CitizenRelationshipRecord | null {
    return this.relationships.get(this.getPairKey(aId, bId)) ?? null;
  }

  public getProfile(citizenId: string): CitizenSocialProfile | null {
    return this.profiles.get(citizenId) ?? null;
  }

  public ensureProfile(citizen: CitizenRecord): CitizenSocialProfile {
    let p = this.profiles.get(citizen.id);
    if (!p) {
      // Deterministic seed based on citizen ID
      let hash = 0;
      for (let i = 0; i < citizen.id.length; i++) {
        hash = (hash * 31 + citizen.id.charCodeAt(i)) & 0xffffff;
      }
      const trait = (shift: number, base: number, spread: number) => {
        const rnd = ((hash >> shift) & 0xff) / 255;
        return Math.max(10, Math.min(95, Math.round(base + (rnd - 0.5) * spread)));
      };

      const isRom = citizen.personality === 'romantic';
      const isIntro = citizen.personality === 'introverted' || citizen.personality === 'shy';
      const isExtro = citizen.personality === 'extroverted' || citizen.personality === 'social';

      p = {
        citizenId: citizen.id,
        sociability: isExtro ? trait(0, 85, 20) : isIntro ? trait(0, 25, 25) : trait(0, 55, 40),
        confidence: trait(2, 60, 40),
        empathy: citizen.personality === 'caring' ? 90 : trait(4, 65, 35),
        patience: trait(6, 60, 40),
        humor: trait(8, 65, 35),
        ambition: citizen.personality === 'ambitious' ? 92 : trait(10, 58, 40),
        jealousy: citizen.personality === 'jealous' ? 88 : trait(12, 35, 35),
        romanticism: isRom ? 92 : trait(14, 55, 40),
        independence: citizen.personality === 'independent' ? 90 : trait(16, 50, 40),
        emotion: 'neutral',
        emotionTimer: 120,
        circleIds: [],
        familyTree: {
          parentIds: [],
          childrenIds: [],
          spouseId: null,
          siblingIds: [],
        },
        activeEmote: null,
      };
      this.profiles.set(citizen.id, p);
    }
    return p;
  }

  public ensureRelationship(
    aId: string,
    bId: string,
    initialKind: RelationshipKind = 'acquaintance',
    initialFriendship = 35
  ): CitizenRelationshipRecord {
    const key = this.getPairKey(aId, bId);
    let existing = this.relationships.get(key);
    if (!existing) {
      existing = {
        id: key,
        citizenAId: aId,
        citizenBId: bId,
        kind: initialKind,
        friendship: initialFriendship,
        trust: Math.max(10, Math.min(90, Math.round(initialFriendship * 0.95))),
        affection: initialKind === 'married' ? 85 : initialKind === 'dating' ? 65 : 20,
        attraction: 30,
        respect: 50,
        compatibility: 60,
        satisfaction: 65,
        memories: ['First met in the city.'],
        structuredMemories: [
          {
            id: `mem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            day: 1,
            timeStr: '08:00',
            kind: 'milestone',
            sentiment: 'positive',
            description: 'First crossed paths in the vibrant city.',
            otherCitizenId: bId,
            otherCitizenName: bId,
          },
        ],
        lastInteractionDay: 1,
        totalDates: 0,
        giftsExchanged: 0,
      };
      this.relationships.set(key, existing);
    }
    return existing;
  }

  /**
   * Set up default social circles and seed realistic family networks across initial citizens.
   */
  public initializeDefaultSocialEcosystem(citizens: CitizenRecord[], day = 1): void {
    if (citizens.length === 0) return;

    // 1. Ensure profiles for all citizens
    for (const c of citizens) {
      this.ensureProfile(c);
    }

    // 2. Default Social Circles
    if (this.circles.size === 0) {
      const defaultCircles: SocialCircle[] = [
        {
          id: 'circle_cafe_regulars',
          name: 'Central Cafe Regulars',
          type: 'friends',
          memberIds: [],
          hangoutBuildingId: 'cafe',
          description: 'A cozy morning group bonding over espresso and fresh pastries.',
        },
        {
          id: 'circle_park_runners',
          name: 'Emerald Park Joggers',
          type: 'hobby',
          memberIds: [],
          hangoutBuildingId: 'park',
          description: 'Active residents who gather at the park for morning runs and fitness.',
        },
        {
          id: 'circle_tech_innovators',
          name: 'Silicon Hub Innovators',
          type: 'workplace',
          memberIds: [],
          hangoutBuildingId: 'office',
          description: 'Engineers, designers, and entrepreneurs discussing new city tech.',
        },
        {
          id: 'circle_night_market',
          name: 'Night Market Foodies',
          type: 'hobby',
          memberIds: [],
          hangoutBuildingId: 'market',
          description: 'Food enthusiasts exploring street food delicacies and fresh produce.',
        },
        {
          id: 'circle_arcade_gamers',
          name: 'Neon Arcade Champions',
          type: 'hobby',
          memberIds: [],
          hangoutBuildingId: 'arcade',
          description: 'Competitive gamers and casual arcade fans chasing high scores.',
        },
      ];

      for (const circ of defaultCircles) {
        this.circles.set(circ.id, circ);
      }

      // Assign citizens to circles based on personality & occupation
      for (let i = 0; i < citizens.length; i++) {
        const c = citizens[i];
        const p = this.ensureProfile(c);
        if (c.occupation === 'accountant' || c.occupation === 'manager' || c.archetype === 'scientist') {
          this.circles.get('circle_tech_innovators')?.memberIds.push(c.id);
          p.circleIds.push('circle_tech_innovators');
        } else if (c.personality === 'social' || c.personality === 'extroverted') {
          this.circles.get('circle_cafe_regulars')?.memberIds.push(c.id);
          p.circleIds.push('circle_cafe_regulars');
        } else if (c.personality === 'balanced' || c.archetype === 'sports_star') {
          this.circles.get('circle_park_runners')?.memberIds.push(c.id);
          p.circleIds.push('circle_park_runners');
        } else if (c.archetype === 'chess_champion' || c.personality === 'homebody') {
          this.circles.get('circle_arcade_gamers')?.memberIds.push(c.id);
          p.circleIds.push('circle_arcade_gamers');
        } else {
          this.circles.get('circle_night_market')?.memberIds.push(c.id);
          p.circleIds.push('circle_night_market');
        }
      }
    }

    // 3. Coworker bonds for shared workplaces
    const byWork = new Map<string, CitizenRecord[]>();
    for (const c of citizens) {
      if (c.workplaceId) {
        const list = byWork.get(c.workplaceId) ?? [];
        list.push(c);
        byWork.set(c.workplaceId, list);
      }
    }
    for (const [, coworkers] of byWork.entries()) {
      if (coworkers.length > 1) {
        for (let i = 0; i < coworkers.length; i++) {
          for (let j = i + 1; j < coworkers.length; j++) {
            const rel = this.ensureRelationship(coworkers[i].id, coworkers[j].id, 'coworker', 50);
            rel.respect = 60;
            rel.trust = 55;
          }
        }
      }
    }

    // 4. Household family & couple ties for shared homes
    const byHome = new Map<string, CitizenRecord[]>();
    for (const c of citizens) {
      if (c.homeId) {
        const list = byHome.get(c.homeId) ?? [];
        list.push(c);
        byHome.set(c.homeId, list);
      }
    }

    for (const [, housemates] of byHome.entries()) {
      if (housemates.length >= 2) {
        const a = housemates[0];
        const b = housemates[1];
        const profA = this.ensureProfile(a);
        const profB = this.ensureProfile(b);

        // If adult age categories match, establish marriage
        if (!profA.familyTree.spouseId && !profB.familyTree.spouseId) {
          profA.familyTree.spouseId = b.id;
          profB.familyTree.spouseId = a.id;
          const rel = this.ensureRelationship(a.id, b.id, 'married', 88);
          rel.affection = 90;
          rel.trust = 92;
          rel.attraction = 85;
          rel.anniversaryDay = Math.max(1, (day - 40) % 365);
          rel.memories.push(`Married happily and sharing a home at ${a.homeId}!`);
          rel.structuredMemories = rel.structuredMemories || [];
          rel.structuredMemories.push({
            id: `mem_wedding_${a.id}_${b.id}`,
            day: 1,
            timeStr: '12:00',
            kind: 'milestone',
            sentiment: 'positive',
            description: `Celebrated wedding with family & friends.`,
            otherCitizenId: b.id,
            otherCitizenName: b.name,
          });
        }

        // Parent / child ties if 3rd housemate exists
        if (housemates.length >= 3) {
          const child = housemates[2];
          const profC = this.ensureProfile(child);
          profC.familyTree.parentIds.push(a.id, b.id);
          profA.familyTree.childrenIds.push(child.id);
          profB.familyTree.childrenIds.push(child.id);

          const relChildA = this.ensureRelationship(a.id, child.id, 'parent', 95);
          relChildA.trust = 95;
          relChildA.affection = 95;

          const relChildB = this.ensureRelationship(b.id, child.id, 'parent', 95);
          relChildB.trust = 95;
          relChildB.affection = 95;
        }
      }
    }
  }

  /**
   * Main social cycle tick called during simulation substeps.
   * Processes proximity, autonomous dating, conversation, emotions, and life events.
   */
  public stepSocialCycle(
    citizens: CitizenRecord[],
    day: number,
    minuteOfDay: number,
    simDt: number,
    pushEvent?: (text: string, kind: string) => void,
    onSpendMoney?: (businessId: BuildingId, amountCents: number, note: string) => void
  ): void {
    if (citizens.length < 2) return;

    this.stepCooldownSec -= simDt;
    if (this.stepCooldownSec > 0) return;
    this.stepCooldownSec = 2.5 + Math.random() * 2.0; // Check every 2.5 - 4.5 sim seconds

    // Decay / update profiles emotions & emotes
    const nowSec = Date.now() / 1000;
    for (const c of citizens) {
      const prof = this.getProfile(c.id);
      if (prof) {
        if (prof.activeEmote && nowSec > prof.activeEmote.expiresAtSec) {
          prof.activeEmote = null;
        }
        prof.emotionTimer -= 3.0;
        if (prof.emotionTimer <= 0) {
          prof.emotionTimer = 180 + Math.random() * 120;
          // Re-evaluate baseline emotion from needs & personality
          if (c.needs) {
            if (c.needs.social < 30) prof.emotion = 'lonely';
            else if (c.needs.happiness > 80) prof.emotion = 'happy';
            else if (c.needs.energy < 25) prof.emotion = 'relaxed';
            else prof.emotion = 'neutral';
          }
        }
      }
    }

    // Spatial hash partitioning and venue grouping for O(N) candidate queries
    const candidates: Array<{ a: CitizenRecord; b: CitizenRecord; venue: string | null; dist: number }> = [];

    // 1. Group citizens inside same building
    const venueBuckets = new Map<string, CitizenRecord[]>();
    // 2. Spatial grid for citizens walking on streets (cell size 8m)
    const gridBuckets = new Map<string, CitizenRecord[]>();

    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.state === 'sleeping' || !c.activeInCity) continue;

      if (c.insideBuilding && c.targetBuildingId) {
        const bucket = venueBuckets.get(c.targetBuildingId);
        if (bucket) {
          bucket.push(c);
        } else {
          venueBuckets.set(c.targetBuildingId, [c]);
        }
      } else if (!c.insideBuilding) {
        const cx = Math.floor(c.x / 8);
        const cz = Math.floor(c.z / 8);
        const cellKey = `${cx}_${cz}`;
        const cell = gridBuckets.get(cellKey);
        if (cell) {
          cell.push(c);
        } else {
          gridBuckets.set(cellKey, [c]);
        }
      }
    }

    // Pair citizens inside the same building
    for (const [venueId, occupants] of venueBuckets.entries()) {
      if (occupants.length >= 2) {
        for (let i = 0; i < occupants.length - 1 && candidates.length < 16; i++) {
          candidates.push({ a: occupants[i], b: occupants[i + 1], venue: venueId, dist: 0 });
        }
      }
    }

    // Pair citizens in same or adjacent grid cells
    for (const [cellKey, occupants] of gridBuckets.entries()) {
      if (candidates.length >= 24) break;
      if (occupants.length >= 2) {
        for (let i = 0; i < occupants.length; i++) {
          for (let j = i + 1; j < occupants.length; j++) {
            const dx = occupants[i].x - occupants[j].x;
            const dz = occupants[i].z - occupants[j].z;
            const dSq = dx * dx + dz * dz;
            if (dSq < 16) {
              candidates.push({ a: occupants[i], b: occupants[j], venue: null, dist: Math.sqrt(dSq) });
              break;
            }
          }
        }
      }
    }

    if (candidates.length === 0) return;

    // Pick 1-3 candidates to interact this tick to keep simulation natural
    const sampleCount = Math.min(candidates.length, Math.floor(1 + Math.random() * 2));
    for (let s = 0; s < sampleCount; s++) {
      const idx = Math.floor(Math.random() * candidates.length);
      const { a, b, venue } = candidates[idx];
      this.executeAutonomousInteraction(a, b, venue, day, minuteOfDay, pushEvent, onSpendMoney);
    }
  }

  private executeAutonomousInteraction(
    a: CitizenRecord,
    b: CitizenRecord,
    venue: string | null,
    day: number,
    minuteOfDay: number,
    pushEvent?: (text: string, kind: string) => void,
    onSpendMoney?: (businessId: BuildingId, amountCents: number, note: string) => void
  ): void {
    const profA = this.ensureProfile(a);
    const profB = this.ensureProfile(b);
    const rel = this.ensureRelationship(a.id, b.id);

    const nowSec = Date.now() / 1000;
    const timeStr = `${Math.floor(minuteOfDay / 60).toString().padStart(2, '0')}:${Math.floor(minuteOfDay % 60).toString().padStart(2, '0')}`;

    // Compatibility check
    const compatBonus = Math.abs(profA.sociability - profB.sociability) < 30 ? 10 : -5;
    const isRomanticMatch =
      (rel.kind === 'romantic_interest' || rel.kind === 'dating' || rel.kind === 'exclusive_partner' || rel.kind === 'married') ||
      (rel.friendship > 60 && (profA.romanticism > 50 || profB.romanticism > 50) && !profA.familyTree.spouseId && !profB.familyTree.spouseId);

    // Determine interaction action
    if (rel.kind === 'married') {
      // Loving spouse interaction
      rel.affection = Math.min(100, rel.affection + 2);
      rel.trust = Math.min(100, rel.trust + 1);
      profA.emotion = 'in_love';
      profB.emotion = 'in_love';
      profA.activeEmote = { icon: '❤️', label: 'Sharing warm words with spouse', expiresAtSec: nowSec + 4.5 };
      profB.activeEmote = { icon: '❤️', label: 'Holding hands with spouse', expiresAtSec: nowSec + 4.5 };
      if (a.needs) a.needs.social = Math.min(100, a.needs.social + 15);
      if (b.needs) b.needs.social = Math.min(100, b.needs.social + 15);

      if (venue === 'cafe' || venue === 'restaurant') {
        const cost = 1600; // $16.00
        if (onSpendMoney) onSpendMoney(venue as BuildingId, cost, `Anniversary date: ${a.name} & ${b.name}`);
        rel.totalDates = (rel.totalDates ?? 0) + 1;
      }
    } else if (rel.kind === 'dating' || rel.kind === 'exclusive_partner') {
      // Dating interaction
      rel.affection = Math.min(100, rel.affection + 3);
      rel.trust = Math.min(100, rel.trust + 2);
      rel.friendship = Math.min(100, rel.friendship + 2);
      profA.emotion = 'in_love';
      profB.emotion = 'in_love';
      profA.activeEmote = { icon: '☕', label: 'Enjoying a romantic date', expiresAtSec: nowSec + 4.5 };
      profB.activeEmote = { icon: '✨', label: 'Smiling at romantic partner', expiresAtSec: nowSec + 4.5 };

      if (venue === 'cafe' || venue === 'market' || venue === 'park') {
        if (onSpendMoney && venue === 'cafe') onSpendMoney('cafe', 1200, `Date coffee & dessert: ${a.name} & ${b.name}`);
        rel.totalDates = (rel.totalDates ?? 0) + 1;
      }

      // Check for marriage proposal if trust and affection are high
      if (rel.affection > 82 && rel.trust > 80 && rel.friendship > 75 && Math.random() < 0.25) {
        rel.kind = 'married';
        rel.anniversaryDay = day;
        profA.familyTree.spouseId = b.id;
        profB.familyTree.spouseId = a.id;
        rel.memories.push(`Proposed and got married in the city on Day ${day}!`);
        rel.structuredMemories?.push({
          id: `mem_marry_${Date.now()}`,
          day,
          timeStr,
          kind: 'milestone',
          sentiment: 'positive',
          description: `Romantic proposal accepted! Officially married.`,
          otherCitizenId: b.id,
          otherCitizenName: b.name,
        });
        this.recordSocialEvent({
          id: `event_wedding_${Date.now()}`,
          day,
          minuteOfDay,
          title: `Wedding: ${a.name} & ${b.name}`,
          type: 'wedding',
          participantIds: [a.id, b.id],
          venueId: venue || 'park',
          description: `${a.name} and ${b.name} exchanged vows in a joyful city wedding!`,
          costCents: 25000,
          happinessBoost: 25,
        });
        if (pushEvent) pushEvent(`💍 Wedding Celebration! ${a.name} & ${b.name} are now married!`, 'social');
        profA.activeEmote = { icon: '💍', label: 'Happily Married!', expiresAtSec: nowSec + 8.0 };
        profB.activeEmote = { icon: '💍', label: 'Happily Married!', expiresAtSec: nowSec + 8.0 };
      }
    } else if (isRomanticMatch && rel.friendship > 55 && Math.random() < 0.3) {
      // Blossoming romance
      rel.kind = 'dating';
      rel.affection = Math.min(100, rel.affection + 12);
      rel.attraction = Math.min(100, rel.attraction + 15);
      profA.emotion = 'excited';
      profB.emotion = 'in_love';
      profA.activeEmote = { icon: '💌', label: 'Asked out on a date!', expiresAtSec: nowSec + 4.5 };
      profB.activeEmote = { icon: '💖', label: 'Said yes to the date!', expiresAtSec: nowSec + 4.5 };
      rel.memories.push(`Started dating on Day ${day} after a lovely time together.`);
      if (pushEvent) pushEvent(`💘 Sparks fly! ${a.name} & ${b.name} started dating!`, 'social');
    } else {
      // General friendship / coworker / social interaction
      const isPositive = Math.random() * 100 > 15 + (profA.jealousy + profB.jealousy) * 0.15;
      if (isPositive) {
        rel.friendship = Math.min(100, rel.friendship + 4 + compatBonus * 0.2);
        rel.trust = Math.min(100, rel.trust + 2);
        rel.satisfaction = Math.min(100, rel.satisfaction + 3);
        profA.emotion = 'happy';
        profB.emotion = 'happy';

        const emoteIcon = rel.kind === 'coworker' ? '🤝' : venue === 'cafe' ? '☕' : venue === 'arcade' ? '🎮' : '💬';
        const emoteLabel = rel.kind === 'coworker' ? 'Discussing work ideas' : 'Friendly conversation';
        profA.activeEmote = { icon: emoteIcon, label: emoteLabel, expiresAtSec: nowSec + 4.0 };
        profB.activeEmote = { icon: emoteIcon, label: emoteLabel, expiresAtSec: nowSec + 4.0 };

        if (a.needs) a.needs.social = Math.min(100, a.needs.social + 10);
        if (b.needs) b.needs.social = Math.min(100, b.needs.social + 10);

        if (rel.friendship > 80 && rel.kind === 'friend') {
          rel.kind = 'close_friend';
          rel.memories.push(`Became close friends on Day ${day}.`);
        } else if (rel.friendship > 92 && rel.kind === 'close_friend') {
          rel.kind = 'best_friend';
          rel.memories.push(`Became best friends on Day ${day}.`);
          if (pushEvent) pushEvent(`✨ Best Friends! ${a.name} & ${b.name} are now inseparable!`, 'social');
        }
      } else {
        // Mild debate or disagreement
        rel.friendship = Math.max(0, rel.friendship - 4);
        rel.trust = Math.max(0, rel.trust - 2);
        profA.emotion = 'angry';
        profB.emotion = 'shy';
        profA.activeEmote = { icon: '😤', label: 'Disagreed in a lively debate', expiresAtSec: nowSec + 4.0 };
        profB.activeEmote = { icon: '💬', label: 'Listening patiently to disagreement', expiresAtSec: nowSec + 4.0 };
      }
    }
  }

  public recordSocialEvent(evt: SocialEventRecord): void {
    this.events.unshift(evt);
    if (this.events.length > 100) this.events.pop();
  }

  public interact(aId: string, bId: string, day: number, positive = true): void {
    const rec = this.ensureRelationship(aId, bId);
    rec.lastInteractionDay = day;
    const delta = positive ? 6 : -8;
    rec.friendship = Math.max(0, Math.min(100, rec.friendship + delta));
    rec.trust = Math.max(0, Math.min(100, rec.trust + (positive ? 3 : -4)));
    rec.affection = Math.max(0, Math.min(100, rec.affection + (positive ? 4 : -5)));
    rec.satisfaction = Math.max(0, Math.min(100, rec.satisfaction + (positive ? 4 : -6)));

    const nowSec = Date.now() / 1000;
    const pA = this.profiles.get(aId);
    const pB = this.profiles.get(bId);
    if (pA) {
      pA.emotion = positive ? 'happy' : 'angry';
      pA.activeEmote = { icon: positive ? '✨' : '😤', label: positive ? 'Positive interaction' : 'Tense moment', expiresAtSec: nowSec + 4 };
    }
    if (pB) {
      pB.emotion = positive ? 'happy' : 'sad';
      pB.activeEmote = { icon: positive ? '✨' : '💭', label: positive ? 'Positive interaction' : 'Tense moment', expiresAtSec: nowSec + 4 };
    }

    if (positive && rec.friendship > 75 && rec.kind === 'friend') {
      rec.kind = 'close_friend';
      rec.memories.push(`Became close friends on Day ${day}.`);
    } else if (positive && rec.friendship > 90 && rec.kind === 'close_friend') {
      rec.kind = 'best_friend';
      rec.memories.push(`Became best friends on Day ${day}.`);
    } else if (!positive && rec.friendship < 20 && rec.kind !== 'enemy') {
      rec.kind = 'rival';
      rec.memories.push(`Developed a rivalry on Day ${day}.`);
    }
  }

  public triggerDate(aId: string, bId: string, day: number, venueId = 'cafe'): boolean {
    const rec = this.ensureRelationship(aId, bId);
    rec.lastInteractionDay = day;
    rec.totalDates = (rec.totalDates ?? 0) + 1;
    rec.affection = Math.min(100, rec.affection + 15);
    rec.attraction = Math.min(100, rec.attraction + 10);
    rec.friendship = Math.min(100, rec.friendship + 8);
    rec.kind = rec.affection > 70 ? 'exclusive_partner' : 'dating';
    rec.memories.push(`Went on a wonderful date at ${venueId} on Day ${day}.`);

    const nowSec = Date.now() / 1000;
    const pA = this.profiles.get(aId);
    const pB = this.profiles.get(bId);
    if (pA) {
      pA.emotion = 'in_love';
      pA.activeEmote = { icon: '☕', label: 'On a date!', expiresAtSec: nowSec + 6 };
    }
    if (pB) {
      pB.emotion = 'in_love';
      pB.activeEmote = { icon: '💖', label: 'On a date!', expiresAtSec: nowSec + 6 };
    }
    return true;
  }

  public proposeMarriage(aId: string, bId: string, day: number): boolean {
    const rec = this.ensureRelationship(aId, bId);
    rec.kind = 'married';
    rec.anniversaryDay = day;
    rec.affection = Math.max(85, rec.affection);
    rec.trust = Math.max(85, rec.trust);
    rec.friendship = Math.max(80, rec.friendship);
    rec.memories.push(`Got married on Day ${day}!`);

    const pA = this.profiles.get(aId);
    const pB = this.profiles.get(bId);
    if (pA) {
      pA.familyTree.spouseId = bId;
      pA.emotion = 'in_love';
      pA.activeEmote = { icon: '💍', label: 'Just Married!', expiresAtSec: Date.now() / 1000 + 8 };
    }
    if (pB) {
      pB.familyTree.spouseId = aId;
      pB.emotion = 'in_love';
      pB.activeEmote = { icon: '💍', label: 'Just Married!', expiresAtSec: Date.now() / 1000 + 8 };
    }
    return true;
  }

  public serialize(): PersistedSocialEngineState {
    return {
      relationships: Array.from(this.relationships.values()),
      profiles: Array.from(this.profiles.values()),
      circles: Array.from(this.circles.values()),
      events: this.events.slice(-50),
    };
  }
}
