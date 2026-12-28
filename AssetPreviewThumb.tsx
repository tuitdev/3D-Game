import { WorldAssetDefinition } from '../types/vending';

function hexNumToCss(n: number): string {
  return `#${(n >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

export function AssetPreviewThumb({
  asset,
  compact = false,
}: {
  asset: WorldAssetDefinition;
  compact?: boolean;
}) {
  const base = hexNumToCss(asset.defaultColor);
  const accent = hexNumToCss(asset.accentColor);
  const topShade = shadeHex(base, 1.15);
  const leftShade = shadeHex(base, 0.92);
  const rightShade = shadeHex(base, 0.72);
  const sizeClass = compact ? 'w-14 h-12' : 'w-full h-24';

  return (
    <div
      className={`${sizeClass} relative flex items-center justify-center rounded-md bg-[#131926] border border-white/[0.06] overflow-hidden select-none shrink-0`}
    >
      <svg viewBox="0 0 100 84" className="w-full h-full" aria-hidden="true">
        {/* Subtle isometric ground diamond */}
        <polygon
          points="50,74 16,58 50,42 84,58"
          fill="#1b2334"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="0.9"
        />

        {asset.category === 'buildings' && (
          <>
            {/* Main isometric architectural mass */}
            <polygon points="24,52 50,65 50,30 24,18" fill={leftShade} />
            <polygon points="50,65 76,52 76,18 50,30" fill={rightShade} />
            {asset.roofStyle === 'dome' ? (
              <>
                <polygon points="24,18 50,30 76,18 50,7" fill={topShade} />
                <ellipse cx="50" cy="17" rx="14" ry="8" fill={accent} />
                <circle cx="50" cy="12" r="7" fill={topShade} />
              </>
            ) : asset.roofStyle === 'pitched' ? (
              <>
                <polygon points="22,19 50,7 50,30" fill={accent} />
                <polygon points="50,7 78,19 50,30" fill={shadeHex(accent, 0.8)} />
              </>
            ) : (
              <>
                <polygon points="24,18 50,30 76,18 50,7" fill={topShade} />
                <polygon points="30,18 50,27 70,18 50,10" fill={accent} opacity="0.7" />
              </>
            )}
            {/* Window strips */}
            <line x1="29" y1="30" x2="45" y2="38" stroke="#bae6fd" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="29" y1="39" x2="45" y2="47" stroke="#bae6fd" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="55" y1="38" x2="71" y2="30" stroke="#93c5fd" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="55" y1="47" x2="71" y2="39" stroke="#93c5fd" strokeWidth="2.2" strokeLinecap="round" />
            {/* Front doorway */}
            <polygon points="43,61 48,63.5 48,51 43,48.5" fill={accent} />
          </>
        )}

        {asset.category === 'vehicles' && (
          <>
            {/* Chassis isometric box */}
            <polygon points="22,50 48,63 78,48 52,36" fill={topShade} />
            <polygon points="22,50 48,63 48,53 22,41" fill={leftShade} />
            <polygon points="48,63 78,48 78,39 48,53" fill={rightShade} />
            {/* Cabin */}
            <polygon points="33,43 52,52 67,44 48,35" fill={accent} />
            <polygon points="33,43 52,52 52,44 33,36" fill={shadeHex(accent, 0.9)} />
            <polygon points="52,52 67,44 67,37 52,44" fill="#38bdf8" opacity="0.85" />
            {/* Wheels */}
            <circle cx="32" cy="55" r="4.2" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
            <circle cx="62" cy="54" r="4.2" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
            {asset.vehicleKind === 'police' && (
              <rect x="46" y="34" width="8" height="3" rx="1" fill="#ef4444" />
            )}
            {asset.vehicleKind === 'taxi' && (
              <rect x="46" y="33" width="7" height="3.2" rx="1" fill="#fef08a" />
            )}
          </>
        )}

        {asset.category === 'vegetation' && (
          asset.id === 'veg_grass_pad' ? (
            <>
              <polygon points="18,56 50,72 82,56 50,40" fill={topShade} />
              <polygon points="18,56 50,72 50,75 18,59" fill={leftShade} />
              <polygon points="50,72 82,56 82,59 50,75" fill={rightShade} />
            </>
          ) : asset.id === 'veg_hedge_row' ? (
            <>
              <polygon points="22,52 64,71 76,65 34,46" fill={topShade} />
              <polygon points="22,52 64,71 64,57 22,38" fill={leftShade} />
              <polygon points="64,71 76,65 76,51 64,57" fill={rightShade} />
              <polygon points="22,38 64,57 76,51 34,32" fill={topShade} />
            </>
          ) : asset.id === 'veg_flower_planter' ? (
            <>
              <polygon points="28,53 50,64 72,53 50,42" fill={accent} />
              <polygon points="28,53 50,64 50,55 28,44" fill={shadeHex(accent, 0.85)} />
              <polygon points="50,64 72,53 72,44 50,55" fill={shadeHex(accent, 0.7)} />
              <circle cx="42" cy="45" r="4" fill={base} />
              <circle cx="51" cy="43" r="4.5" fill="#fbbf24" />
              <circle cx="59" cy="46" r="4" fill={base} />
            </>
          ) : asset.id === 'veg_cypress_pine' ? (
            <>
              <rect x="47" y="45" width="6" height="16" fill={accent} />
              <polygon points="50,10 35,48 65,48" fill={leftShade} />
              <polygon points="50,10 50,48 65,48" fill={rightShade} />
            </>
          ) : (
            <>
              <rect x="46.5" y="42" width="7" height="19" rx="1.5" fill={accent} />
              <circle cx="50" cy="30" r="15" fill={rightShade} />
              <circle cx="46" cy="27" r="13" fill={leftShade} />
              <circle cx="52" cy="22" r="10" fill={topShade} />
            </>
          )
        )}

        {asset.category === 'infrastructure' && (
          asset.id.includes('lamp') || asset.id.includes('signal') ? (
            <>
              <rect x="48" y="16" width="4" height="44" rx="1" fill={leftShade} />
              <rect x="34" y="16" width="32" height="3.5" rx="1" fill={rightShade} />
              <circle cx="35" cy="21" r="4.5" fill={accent} />
              <circle cx="65" cy="21" r="4.5" fill={accent} />
            </>
          ) : asset.id.includes('fence') || asset.id.includes('barrier') ? (
            <>
              <polygon points="22,52 68,69 76,65 30,48" fill={topShade} />
              <polygon points="22,52 68,69 68,54 22,37" fill={leftShade} />
              <polygon points="68,69 76,65 76,50 68,54" fill={rightShade} />
              <line x1="25" y1="42" x2="66" y2="57" stroke={accent} strokeWidth="2.5" />
            </>
          ) : (
            <>
              {/* Road / Crosswalk / Sidewalk tile */}
              <polygon points="18,56 50,72 82,56 50,40" fill={topShade} />
              <polygon points="18,56 50,72 50,76 18,60" fill={leftShade} />
              <polygon points="50,72 82,56 82,60 50,76" fill={rightShade} />
              <line x1="34" y1="48" x2="66" y2="64" stroke={accent} strokeWidth="2.5" strokeDasharray="5 4" />
            </>
          )
        )}

        {asset.category === 'decorations' && (
          asset.id === 'dec_stone_fountain' ? (
            <>
              <ellipse cx="50" cy="56" rx="22" ry="11" fill={rightShade} stroke={topShade} strokeWidth="1.5" />
              <ellipse cx="50" cy="54" rx="17" ry="8" fill={accent} />
              <rect x="47" y="34" width="6" height="19" fill={leftShade} />
              <ellipse cx="50" cy="34" rx="11" ry="5.5" fill={topShade} />
              <ellipse cx="50" cy="33" rx="8" ry="3.5" fill={accent} />
              <circle cx="50" cy="24" r="3" fill="#bae6fd" />
            </>
          ) : asset.id === 'dec_park_bench' ? (
            <>
              <polygon points="28,48 58,61 68,56 38,43" fill={topShade} />
              <polygon points="28,48 58,61 58,57 28,44" fill={leftShade} />
              <polygon points="33,38 63,51 63,45 33,32" fill={leftShade} />
              <rect x="31" y="50" width="3" height="10" fill={accent} />
              <rect x="57" y="59" width="3" height="10" fill={accent} />
            </>
          ) : (
            <>
              <polygon points="34,54 50,62 66,54 50,46" fill={topShade} />
              <polygon points="34,54 50,62 50,34 34,26" fill={leftShade} />
              <polygon points="50,62 66,54 66,26 50,34" fill={rightShade} />
              <polygon points="34,26 50,34 66,26 50,18" fill={accent} />
            </>
          )
        )}

        {asset.category === 'furniture' && (
          <>
            <polygon points="29,51 50,62 71,51 50,40" fill={topShade} />
            <polygon points="29,51 50,62 50,46 29,35" fill={leftShade} />
            <polygon points="50,62 71,51 71,35 50,46" fill={rightShade} />
            <polygon points="29,35 50,46 71,35 50,24" fill={accent} />
          </>
        )}
      </svg>
    </div>
  );
}
