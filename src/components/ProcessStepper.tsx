import { useEffect, useRef, useState } from "preact/hooks";

export type Stage = {
  id: string;
  index: string;
  name: string;
  duration: string;
  does: string[];
  clientGets: string[];
  exitGate: string;
};

export default function ProcessStepper({ stages, idPrefix = "ps" }: { stages: Stage[]; idPrefix?: string }) {
  const [active, setActive] = useState(0);
  const [fade, setFade] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const go = (i: number, focus = true) => {
    const n = (i + stages.length) % stages.length;
    if (n !== active) { setFade(true); setActive(n); }
    if (focus) tabs.current[n]?.focus();
  };
  useEffect(() => { if (fade) { const t = setTimeout(() => setFade(false), 200); return () => clearTimeout(t); } }, [fade, active]);

  const onKey = (e: KeyboardEvent, i: number) => {
    const map: Record<string, () => void> = {
      ArrowRight: () => go(i + 1), ArrowDown: () => go(i + 1),
      ArrowLeft: () => go(i - 1), ArrowUp: () => go(i - 1),
      Home: () => go(0), End: () => go(stages.length - 1),
    };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };

  const s = stages[active];
  const fill = stages.length > 1 ? (active / (stages.length - 1)) * 100 : 100;

  return (
    <div class="ps">
      <div class="ps-tabs" role="tablist" aria-label="Engineering process stages" aria-orientation="horizontal">
        <span class="ps-rail" aria-hidden="true"><span class="ps-fill" style={{ width: `${fill}%` }} /></span>
        {stages.map((st, i) => (
          <button
            ref={(el: HTMLButtonElement | null) => { tabs.current[i] = el; }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${st.id}`}
            aria-selected={i === active}
            aria-controls={`${idPrefix}-panel-${st.id}`}
            tabIndex={i === active ? 0 : -1}
            class={`ps-tab${i === active ? " on" : ""}${i < active ? " done" : ""}`}
            onClick={() => go(i, false)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span class="ps-dot" aria-hidden="true" />
            <span class="ps-idx mono">{st.index}</span>
            <span class="ps-name">{st.name}</span>
            <span class="ps-dur">{st.duration}</span>
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`${idPrefix}-panel-${s.id}`}
        aria-labelledby={`${idPrefix}-tab-${s.id}`}
        class={`ps-panel${fade ? " fade" : ""}`}
        tabIndex={0}
      >
        <div class="ps-panel-head">
          <span class="label">{s.index} · {s.name}</span>
          <span class="label">{s.duration}</span>
        </div>
        <div class="ps-cols">
          <div class="ps-col">
            <p class="ps-h">What Agentik engineers</p>
            <ul class="list">{s.does.map((d) => <li>{d}</li>)}</ul>
          </div>
          <div class="ps-col">
            <p class="ps-h">What your team gets</p>
            <ul class="list">{s.clientGets.map((d) => <li>{d}</li>)}</ul>
          </div>
          <div class="ps-col">
            <p class="ps-h">Typical duration and exit criteria</p>
            <p class="ps-dur-big mono">{s.duration}</p>
            <p class="muted ps-exit"><span class="faint mono">exit → </span>{s.exitGate}</p>
          </div>
        </div>
      </div>

      <style>{`
        .ps{border:1px solid var(--border);background:var(--surface-1);border-radius:var(--radius-cell)}
        .ps-tabs{position:relative;display:grid;border-bottom:1px solid var(--border)}
        .ps-rail{display:none}
        .ps-tab{display:grid;grid-template-columns:auto auto 1fr auto;align-items:center;gap:var(--s-3);text-align:left;padding:var(--s-4) var(--s-5);background:none;border:0;border-top:1px solid var(--border);cursor:pointer;color:var(--text-muted);transition:color var(--dur-fast) var(--ease-out),background var(--dur-fast) var(--ease-out)}
        .ps-tab:first-child{border-top:0}
        .ps-tab:hover{color:var(--text);background:var(--surface-2)}
        .ps-tab.on{color:var(--text);background:var(--surface-2)}
        .ps-tab:focus-visible{outline-offset:-2px}
        .ps-dot{width:8px;height:8px;border-radius:50%;border:1.5px solid var(--border-strong);transition:background var(--dur-base) var(--ease-out),border-color var(--dur-base) var(--ease-out)}
        .ps-tab.on .ps-dot,.ps-tab.done .ps-dot{background:var(--accent);border-color:var(--accent)}
        .ps-idx{font-size:11px;color:var(--text-faint);letter-spacing:.08em}
        .ps-name{font-weight:500}
        .ps-dur{font-family:var(--font-mono);font-size:11px;color:var(--text-faint);white-space:nowrap}
        .ps-panel{padding:var(--s-6);background:var(--surface-3);transition:opacity var(--dur-base) var(--ease-out)}
        .ps-panel.fade{opacity:.25}
        .ps-panel:focus-visible{outline-offset:-2px}
        .ps-panel-head{display:flex;justify-content:space-between;gap:var(--s-4);margin-bottom:var(--s-5)}
        .ps-cols{display:grid;gap:var(--s-6)}
        .ps-h{font-weight:500;color:var(--text);margin-bottom:var(--s-3);font-size:.9375rem}
        .ps-dur-big{font-size:1.5rem;color:var(--text);letter-spacing:-.01em;margin-bottom:var(--s-3)}
        .ps-exit{font-size:.9375rem}
        @media (min-width:768px){.ps-cols{grid-template-columns:1fr 1fr 1fr}}
        @media (min-width:1024px){
          .ps-tabs{grid-template-columns:repeat(5,1fr);padding-top:14px}
          .ps-rail{display:block;position:absolute;left:0;right:0;top:0;height:2px;background:var(--border)}
          .ps-fill{display:block;height:100%;background:var(--accent);transition:width var(--dur-slow) var(--ease-in-out)}
          .ps-tab{grid-template-columns:auto 1fr;grid-template-rows:auto auto;row-gap:2px;border-top:0;border-left:1px solid var(--border);padding:var(--s-4) var(--s-5) var(--s-5)}
          .ps-tab:first-child{border-left:0}
          .ps-dot{position:absolute;top:-5px;left:calc(50% - 4px);background:var(--surface-1)}
          .ps-tab{position:relative}
          .ps-idx{grid-column:1}
          .ps-name{grid-column:2;grid-row:1}
          .ps-dur{grid-column:1/3;grid-row:2}
        }
      `}</style>
    </div>
  );
}
