import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';

export interface ProjectedBalanceLabel {
  id: string;
  name: string;
  balanceText: string;
  roleShort: string;
  x: number;
  y: number;
  alpha: number;
  selected: boolean;
  isLow: boolean;
  isAlien: boolean;
  emoteIcon?: string;
  emoteLabel?: string;
  emotion?: string;
}

export interface CitizenBalanceOverlayHandle {
  updateLabels: (labels: ProjectedBalanceLabel[]) => void;
}

interface CitizenBalanceOverlayProps {
  visible: boolean;
  onSelectCitizen: (id: string) => void;
}

const MAX_POOLED_LABELS = 36;

/**
 * High-performance imperative DOM overlay for floating citizen balance labels.
 * Zero React re-renders per frame — updates pooled node transforms directly.
 */
export const CitizenBalanceOverlay = forwardRef<CitizenBalanceOverlayHandle, CitizenBalanceOverlayProps>(
  function CitizenBalanceOverlay({ visible, onSelectCitizen }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const nodesRef = useRef<HTMLButtonElement[]>([]);
    const idsRef = useRef<string[]>(new Array(MAX_POOLED_LABELS).fill(''));
    const onSelectRef = useRef(onSelectCitizen);
    onSelectRef.current = onSelectCitizen;

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;
      container.innerHTML = '';
      const pool: HTMLButtonElement[] = [];

      for (let i = 0; i < MAX_POOLED_LABELS; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'balance-label-chip pointer-events-auto select-none cursor-pointer transition-opacity duration-75 flex items-center';
        btn.style.position = 'absolute';
        btn.style.left = '0';
        btn.style.top = '0';
        btn.style.display = 'none';
        btn.style.willChange = 'transform, opacity';
        btn.style.transform = 'translate3d(-999px, -999px, 0)';
        const emote = document.createElement('span');
        emote.className = 'bal-emote text-[12px] mr-1 select-none animate-bounce';
        emote.style.display = 'none';
        btn.appendChild(emote);
        const bal = document.createElement('span');
        bal.className = 'bal-amt font-mono font-bold tabular-nums';
        const sub = document.createElement('span');
        sub.className = 'bal-sub';
        btn.appendChild(bal);
        btn.appendChild(sub);

        const idx = i;
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
        });
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = idsRef.current[idx];
          if (id) onSelectRef.current(id);
        });
        container.appendChild(btn);
        pool.push(btn);
      }

      nodesRef.current = pool;
      return () => {
        container.innerHTML = '';
        nodesRef.current = [];
      };
    }, []);

    useImperativeHandle(ref, () => ({
      updateLabels(labels: ProjectedBalanceLabel[]) {
        const pool = nodesRef.current;
        if (!pool.length) return;
        const count = Math.min(pool.length, labels.length);
        for (let i = 0; i < count; i++) {
          const item = labels[i];
          const el = pool[i];
          idsRef.current[i] = item.id;
          el.style.display = 'inline-flex';
          el.style.opacity = String(item.alpha.toFixed(2));
          el.style.transform = `translate3d(${Math.round(item.x)}px, ${Math.round(item.y)}px, 0) translate(-50%, -100%)`;
          el.dataset.selected = item.selected ? '1' : '0';
          el.dataset.low = item.isLow ? '1' : '0';
          el.dataset.alien = item.isAlien ? '1' : '0';
          const emoteEl = el.children[0] as HTMLSpanElement;
          const amtEl = el.children[1] as HTMLSpanElement;
          const subEl = el.children[2] as HTMLSpanElement;
          if (item.emoteIcon) {
            emoteEl.style.display = 'inline-block';
            if (emoteEl.textContent !== item.emoteIcon) emoteEl.textContent = item.emoteIcon;
          } else {
            emoteEl.style.display = 'none';
          }
          if (amtEl && amtEl.textContent !== item.balanceText) amtEl.textContent = item.balanceText;
          const subTxt = item.emoteLabel && item.selected
            ? `${item.name} (${item.emoteLabel})`
            : item.selected
            ? `${item.name} · ${item.roleShort}`
            : item.roleShort;
          if (subEl && subEl.textContent !== subTxt) subEl.textContent = subTxt;
          subEl.style.display = item.alpha > 0.58 || item.selected ? 'inline' : 'none';
        }
        for (let i = count; i < pool.length; i++) {
          pool[i].style.display = 'none';
          idsRef.current[i] = '';
        }
      },
    }));

    return (
      <div
        ref={containerRef}
        className={`absolute inset-0 pointer-events-none z-10 overflow-hidden ${visible ? '' : 'hidden'}`}
        aria-hidden={!visible}
      />
    );
  }
);
