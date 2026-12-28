import { useState } from 'react';
import { Box, Check, Palette, Plus, Sparkles, UserCheck, X } from 'lucide-react';
import { ALIEN_SUMMON_GEM_COST, CHARACTER_ROSTER } from '../data/inventory';
import { DEFAULT_MY_CHARACTER } from '../three/customAvatar';
import { VoxelArchetype } from '../three/voxelCharacters';
import {
  CharacterArchetype,
  CustomFaceId,
  CustomHairStyle,
  CustomHatId,
  CustomHeldId,
  PersistedShopState,
  PlayerAvatarConfig,
} from '../types/vending';

interface DockCharactersProps {
  state: PersistedShopState;
  customAvatar: PlayerAvatarConfig;
  onUpdateCustomAvatar: (config: PlayerAvatarConfig) => void;
  onSelectAvatar: (archetype: CharacterArchetype) => void;
  onSummonAlien: () => void;
  onInviteVoxel: (archetype: VoxelArchetype | CharacterArchetype) => void;
}

type CharFilter = 'all' | 'smooth' | 'voxel' | 'city';
type SexFilter = 'all' | 'f' | 'm';

const SKIN_SWATCHES = ['#fde2c4', '#f2b48b', '#d99a6c', '#a86b42', '#6b4226', '#7ed957'];
const HAIR_SWATCHES = ['#1f2937', '#6b3e26', '#d97706', '#facc15', '#dc2626', '#7c3aed', '#38bdf8', '#f8fafc'];
const OUTFIT_SWATCHES = ['#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#1e293b', '#f8fafc'];

const HAIR_STYLES: [CustomHairStyle, string][] = [
  ['short', 'Short'],
  ['spiky', 'Spiky'],
  ['bun', 'Bun'],
  ['long', 'Long'],
  ['slick', 'Slick'],
  ['buzz', 'Buzz'],
];

const HAT_OPTIONS: [CustomHatId, string][] = [
  ['none', 'None'],
  ['cap', 'Cap'],
  ['crown', 'Crown'],
  ['top_hat', 'Top Hat'],
  ['headphones', 'Phones'],
  ['hard_hat', 'Hard Hat'],
  ['antennae', 'Alien'],
];

const FACE_OPTIONS: [CustomFaceId, string][] = [
  ['normal', 'Classic'],
  ['sunglasses', 'Shades'],
  ['glasses', 'Glasses'],
  ['blush', 'Blush'],
];

const HELD_OPTIONS: [CustomHeldId, string][] = [
  ['none', 'None'],
  ['mic', 'Mic'],
  ['trophy', 'Trophy'],
  ['guitar', 'Guitar'],
  ['wand', 'Wand'],
  ['coffee', 'Coffee'],
];

function SwatchRow({
  label,
  swatches,
  value,
  onChange,
}: {
  label: string;
  swatches: string[];
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-11 text-[10px] font-semibold uppercase tracking-wide text-slate-400 shrink-0">
        {label}
      </span>
      <div className="flex flex-wrap gap-1">
        {swatches.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            className={`h-5 w-5 rounded-md border transition-transform ${
              value.toLowerCase() === hex.toLowerCase()
                ? 'border-white scale-110 ring-1 ring-sky-400'
                : 'border-white/20 hover:scale-105'
            }`}
            style={{ backgroundColor: hex }}
            aria-label={`${label} ${hex}`}
          />
        ))}
      </div>
    </div>
  );
}

export function DockCharacters({
  state,
  customAvatar,
  onUpdateCustomAvatar,
  onSelectAvatar,
  onSummonAlien,
  onInviteVoxel,
}: DockCharactersProps) {
  const canSummonAlien = state.gems >= ALIEN_SUMMON_GEM_COST;
  const [showVoxelHd, setShowVoxelHd] = useState(false);
  const [showSmoothHd, setShowSmoothHd] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [filter, setFilter] = useState<CharFilter>('all');
  const [sexFilter, setSexFilter] = useState<SexFilter>('all');

  const cfg: PlayerAvatarConfig = { ...DEFAULT_MY_CHARACTER, ...customAvatar };
  const patchAvatar = (partial: Partial<PlayerAvatarConfig>) => {
    onUpdateCustomAvatar({ ...cfg, ...partial });
  };

  const filtered = CHARACTER_ROSTER.filter((ch) => {
    if (filter !== 'all' && (ch.group ?? 'city') !== filter) return false;
    if (filter === 'smooth' && sexFilter !== 'all' && ch.sex !== sexFilter) return false;
    return true;
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
        <div>
          <h3
            className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <UserCheck className="h-4 w-4 text-sky-400" aria-hidden="true" />
            {CHARACTER_ROSTER.length} Characters · My Character + 14 City + 14 HD Voxel + 54 Smooth
          </h3>
          <p className="text-[11px] text-slate-400">
            Customize your own playable 3D owner avatar, wear any character, or invite them into the city.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-white/[0.1] bg-white/[0.04] p-0.5 text-[10.5px] font-semibold">
            {([
              ['all', `All (${CHARACTER_ROSTER.length})`],
              ['smooth', 'Smooth (54)'],
              ['voxel', 'HD Voxel (14)'],
              ['city', 'City (15)'],
            ] as [CharFilter, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-2 py-1 rounded-md whitespace-nowrap ${
                  filter === id ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filter === 'smooth' && (
            <div className="inline-flex rounded-lg border border-emerald-400/25 bg-emerald-500/[0.06] p-0.5 text-[10.5px] font-semibold">
              {([
                ['all', 'All'],
                ['f', 'Women'],
                ['m', 'Men'],
              ] as [SexFilter, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSexFilter(id)}
                  className={`px-2 py-1 rounded-md whitespace-nowrap ${
                    sexFilter === id ? 'bg-emerald-400 text-slate-950' : 'text-emerald-200 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setShowVoxelHd(false);
              setShowSmoothHd(false);
              setShowEditor((v) => !v);
            }}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap ${
              showEditor
                ? 'bg-sky-400 text-slate-950 border-sky-300'
                : 'bg-white/[0.06] hover:bg-white/[0.12] text-sky-200 border-sky-400/35'
            }`}
          >
            {showEditor ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <Palette className="h-3.5 w-3.5" aria-hidden="true" />}
            {showEditor ? 'Close Editor' : 'My Character'}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEditor(false);
              setShowVoxelHd(false);
              setShowSmoothHd((v) => !v);
            }}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap ${
              showSmoothHd
                ? 'bg-emerald-500 text-white border-emerald-400'
                : 'bg-white/[0.06] hover:bg-white/[0.12] text-emerald-200 border-emerald-400/35'
            }`}
          >
            {showSmoothHd ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <Box className="h-3.5 w-3.5" aria-hidden="true" />}
            {showSmoothHd ? 'Close Smooth' : '54 Smooth 3D'}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEditor(false);
              setShowSmoothHd(false);
              setShowVoxelHd((v) => !v);
            }}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap ${
              showVoxelHd
                ? 'bg-violet-500 text-white border-violet-400'
                : 'bg-white/[0.06] hover:bg-white/[0.12] text-violet-200 border-violet-400/35'
            }`}
          >
            {showVoxelHd ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <Box className="h-3.5 w-3.5" aria-hidden="true" />}
            {showVoxelHd ? 'Close Preview' : 'HD Voxel 3D'}
          </button>

          <button
            type="button"
            disabled={!canSummonAlien}
            onClick={onSummonAlien}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:bg-white/[0.06] disabled:text-slate-500 text-slate-950 font-mono text-xs font-bold whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Summon Alien ({ALIEN_SUMMON_GEM_COST}◆)
          </button>
        </div>
      </div>

      {showEditor ? (
        <div className="rounded-xl border border-sky-400/35 bg-sky-500/[0.07] p-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 rounded-lg border border-white/15 bg-slate-950/60 flex flex-col items-center justify-center">
                <span
                  className={`h-3.5 w-3.5 ${cfg.bodyStyle === 'voxel' ? 'rounded-xs' : 'rounded-full'} border border-black/30`}
                  style={{ backgroundColor: cfg.skinHex }}
                />
                <span
                  className={`mt-0.5 h-3.5 w-5 ${cfg.bodyStyle === 'voxel' ? 'rounded-xs' : 'rounded-t-md'} border border-white/20`}
                  style={{ backgroundColor: cfg.shirtHex }}
                />
              </div>
              <div>
                <label htmlFor="my-char-name" className="sr-only">
                  Character Name
                </label>
                <input
                  id="my-char-name"
                  type="text"
                  maxLength={14}
                  value={cfg.displayName}
                  onChange={(e) => patchAvatar({ displayName: e.target.value })}
                  placeholder="Your Name"
                  className="bg-slate-950/70 border border-white/15 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-100 w-36 focus:outline-none focus:border-sky-400"
                />
                <div className="text-[10px] text-slate-400 mt-0.5">
                  Shown above your head in Follow &amp; Shop views
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-white/15 bg-slate-950/60 p-0.5 text-[11px] font-semibold">
                {(['voxel', 'chibi'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => patchAvatar({ bodyStyle: style })}
                    className={`px-2.5 py-1 rounded-md ${
                      cfg.bodyStyle === style ? 'bg-violet-500 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {style === 'voxel' ? 'HD Voxel' : 'Smooth Chibi'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onSelectAvatar('my_character')}
                className="min-h-[32px] px-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
              >
                <Check className="h-3.5 w-3.5" />
                {state.playerArchetype === 'my_character' ? 'Equipped' : 'Equip'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1.5">
              <SwatchRow label="Skin" swatches={SKIN_SWATCHES} value={cfg.skinHex} onChange={(skinHex) => patchAvatar({ skinHex })} />
              <SwatchRow label="Hair" swatches={HAIR_SWATCHES} value={cfg.hairHex} onChange={(hairHex) => patchAvatar({ hairHex })} />
              <SwatchRow label="Shirt" swatches={OUTFIT_SWATCHES} value={cfg.shirtHex} onChange={(shirtHex) => patchAvatar({ shirtHex })} />
              <SwatchRow label="Pants" swatches={OUTFIT_SWATCHES} value={cfg.pantsHex} onChange={(pantsHex) => patchAvatar({ pantsHex })} />
              <SwatchRow label="Shoes" swatches={OUTFIT_SWATCHES} value={cfg.shoesHex} onChange={(shoesHex) => patchAvatar({ shoesHex })} />
            </div>

            <div className="flex flex-col gap-1.5 text-[10.5px]">
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 text-[10px] font-semibold uppercase text-slate-400">Hair</span>
                {HAIR_STYLES.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patchAvatar({ hairStyle: id })}
                    className={`px-2 py-0.5 rounded-md border font-semibold ${
                      cfg.hairStyle === id
                        ? 'bg-sky-400 text-slate-950 border-sky-300'
                        : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 text-[10px] font-semibold uppercase text-slate-400">Hat</span>
                {HAT_OPTIONS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patchAvatar({ hat: id })}
                    className={`px-2 py-0.5 rounded-md border font-semibold ${
                      cfg.hat === id
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 text-[10px] font-semibold uppercase text-slate-400">Face</span>
                {FACE_OPTIONS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patchAvatar({ face: id })}
                    className={`px-2 py-0.5 rounded-md border font-semibold ${
                      cfg.face === id
                        ? 'bg-lime-400 text-slate-950 border-lime-300'
                        : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 text-[10px] font-semibold uppercase text-slate-400">Item</span>
                {HELD_OPTIONS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patchAvatar({ held: id })}
                    className={`px-2 py-0.5 rounded-md border font-semibold ${
                      cfg.held === id
                        ? 'bg-violet-400 text-slate-950 border-violet-300'
                        : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : showSmoothHd ? (
        <div className="relative w-full h-[290px] rounded-xl overflow-hidden border border-emerald-400/35 bg-[#eceef2]">
          <iframe
            src="/assets/aistudio/smooth_characters_54_b8e8b417.html"
            title="54 Smooth 3D Characters Turnaround"
            className="w-full h-full border-0"
          />
        </div>
      ) : showVoxelHd ? (
        <div className="relative w-full h-[260px] rounded-xl overflow-hidden border border-violet-400/35 bg-[#eceef2]">
          <iframe
            src="/assets/aistudio/voxel_turnaround_hd_029a8b06.html"
            title="HD Voxel Characters Turnaround"
            className="w-full h-full border-0"
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {filtered.map((ch) => {
            const active = state.playerArchetype === ch.id;
            const isVoxel = ch.group === 'voxel';
            const isSmooth = ch.group === 'smooth';
            const isMine = ch.id === 'my_character';
            return (
              <div
                key={ch.id}
                className={`relative rounded-xl border p-2 flex flex-col items-center text-center gap-1 transition-all ${
                  active
                    ? 'bg-sky-400/18 border-sky-400/80'
                    : isMine
                    ? 'bg-sky-500/[0.12] hover:bg-sky-500/[0.2] border-sky-400/45'
                    : isSmooth
                    ? 'bg-emerald-500/[0.06] hover:bg-emerald-500/[0.13] border-emerald-400/25'
                    : isVoxel
                    ? 'bg-violet-500/[0.07] hover:bg-violet-500/[0.14] border-violet-400/25'
                    : 'bg-white/[0.035] hover:bg-white/[0.08] border-white/[0.08]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectAvatar(ch.id)}
                  className="flex flex-col items-center gap-1 w-full"
                >
                  <div className="relative h-10 w-10 flex flex-col items-center justify-center">
                    <span
                      className={`h-4 w-4 ${
                        isVoxel || (isMine && cfg.bodyStyle === 'voxel') ? 'rounded-xs' : 'rounded-full'
                      } border border-black/30`}
                      style={{
                        backgroundColor: isMine
                          ? cfg.skinHex
                          : ch.id === 'alien'
                          ? '#7ed957'
                          : '#f2b48b',
                      }}
                    />
                    <span
                      className={`mt-0.5 h-4 w-6 ${
                        isVoxel || (isMine && cfg.bodyStyle === 'voxel') ? 'rounded-xs' : 'rounded-t-md'
                      } border border-white/15 relative overflow-hidden`}
                      style={{ backgroundColor: isMine ? cfg.shirtHex : ch.bodyHex }}
                    >
                      <span
                        className="absolute inset-x-1 top-1 h-2 rounded-xs"
                        style={{ backgroundColor: isMine ? cfg.pantsHex : ch.detailHex }}
                      />
                    </span>
                    {active && (
                      <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-sky-400 text-slate-950 inline-flex items-center justify-center">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] font-semibold text-slate-100 leading-tight truncate w-full">
                    {isMine ? cfg.displayName || 'My Character' : ch.name}
                  </span>
                  <span
                    className="text-[9.5px] font-mono leading-none truncate w-full"
                    style={{ color: ch.accentHex }}
                  >
                    {ch.role}
                  </span>
                  <span className="text-[9.5px] text-slate-500 leading-none truncate w-full">
                    {ch.homeLabel}
                  </span>
                </button>

                {isMine && (
                  <button
                    type="button"
                    onClick={() => setShowEditor(true)}
                    className="mt-0.5 w-full inline-flex items-center justify-center gap-1 py-0.5 rounded-md bg-sky-400/25 hover:bg-sky-400/45 text-sky-100 text-[9.5px] font-semibold border border-sky-400/40"
                  >
                    <Palette className="h-2.5 w-2.5" aria-hidden="true" />
                    Customize
                  </button>
                )}

                {(isVoxel || isSmooth) && (
                  <button
                    type="button"
                    onClick={() => onInviteVoxel(ch.id)}
                    className={`mt-0.5 w-full inline-flex items-center justify-center gap-1 py-0.5 rounded-md text-[9.5px] font-semibold border ${
                      isSmooth
                        ? 'bg-emerald-500/20 hover:bg-emerald-500/40 text-emerald-100 border-emerald-400/35'
                        : 'bg-violet-500/25 hover:bg-violet-500/45 text-violet-100 border-violet-400/35'
                    }`}
                    title={`Invite ${ch.name} to the city & shop`}
                  >
                    <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                    Invite to City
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
