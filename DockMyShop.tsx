import {
    const cur = settings.decorLayout[id];
    onUpdateSettings({
      ...settings,
      decorLayout: {
        ...settings.decorLayout,
        [id]: { ...cur, rotY: (cur.rotY + Math.PI / 2) % (Math.PI * 2) },
      },
    });
  };


  return (
    <div className="flex flex-col gap-3">
      {/* Top Business Status + Manual Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
        <div>
          <h3
            className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <Store className="h-4 w-4 text-sky-400" aria-hidden="true" />
            My Shop · CoinDrop Management
          </h3>
          <p className="text-[11px] text-slate-400 font-mono">
            City time {gameTimeLabel} ·{' '}
            <span className={shopIsOpen ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              {shopIsOpen ? 'OPEN FOR BUSINESS' : 'CLOSED'}
            </span>
            {settings.scheduleMode !== 'auto' ? ' (Manual Override)' : ' (Auto Schedule)'}
          </p>
        </div>


        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('manual_open')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold border ${
              settings.scheduleMode === 'manual_open'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-white/[0.05] hover:bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
            }`}
          >
            <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Open Shop
          </button>
          <button
            type="button"
            onClick={() => setMode('manual_close')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold border ${
              settings.scheduleMode === 'manual_close'
                ? 'bg-rose-500 text-white border-rose-400'
                : 'bg-white/[0.05] hover:bg-rose-500/20 text-rose-200 border-rose-400/35'
            }`}
          >
            <DoorClosed className="h-3.5 w-3.5" aria-hidden="true" />
            Close Shop
          </button>
          <button
            type="button"
            onClick={() => setMode('auto')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 rounded-xl text-xs font-semibold border ${
              settings.scheduleMode === 'auto'
                ? 'bg-sky-400 text-slate-950 border-sky-300'
                : 'bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border-white/[0.1]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Auto
          </button>
        </div>
      </div>


      {/* Opening Hours + Crew Controls Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Opening Hours (Auto Mode)
            </span>
            <span className="font-mono text-sky-300">
              {formatHour(settings.openHour)} – {formatHour(settings.closeHour)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
            <label className="flex flex-col gap-1 text-slate-400">
              Opens at
              <input
                type="range"
