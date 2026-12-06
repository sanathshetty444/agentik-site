import { useEffect, useRef, useState } from "preact/hooks";

type Link = { href: string; label: string };

export default function MobileDrawer({ links, current }: { links: Link[]; current: string }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const root = panel.current!;
    const focusables = () => Array.from(root.querySelectorAll<HTMLElement>("a[href],button:not([disabled])"));
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); return; }
      if (e.key !== "Tab") return;
      const f = focusables();
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      opener.current?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        ref={opener}
        type="button"
        class="burger"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-drawer"
        onClick={() => setOpen((o) => !o)}
      >
        <span class="bar" /><span class="bar" />
      </button>
      <div class={`backdrop${open ? " show" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <div id="mobile-drawer" ref={panel} class={`drawer${open ? " show" : ""}`} role="dialog" aria-modal="true" aria-label="Site menu" hidden={!open}>
        <div class="drawer-head">
          <span class="label">Menu</span>
          <button type="button" class="btn btn-ghost" onClick={() => setOpen(false)}>Close</button>
        </div>
        <nav aria-label="Mobile">
          {links.map((l) => {
            const active = current === l.href || current.startsWith(l.href + "/");
            return (
              <a href={l.href} class={`drawer-link${active ? " active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}>
                <span>{l.label}</span>
                <span class="mono faint">{active ? "●" : "→"}</span>
              </a>
            );
          })}
        </nav>
        <a href="/contact" class="btn btn-primary btn-lg" data-track="cta_click" data-location="drawer">Discuss your project</a>
      </div>
      <style>{`
        .burger{display:inline-flex;flex-direction:column;justify-content:center;gap:6px;width:44px;height:44px;background:none;border:0;cursor:pointer;padding:0;align-items:center}
        .burger .bar{width:20px;height:1.5px;background:var(--text);transition:transform var(--dur-base) var(--ease-in-out),opacity var(--dur-fast)}
        .burger[aria-expanded="true"] .bar:first-child{transform:translateY(3.75px) rotate(45deg)}
        .burger[aria-expanded="true"] .bar:last-child{transform:translateY(-3.75px) rotate(-45deg)}
        .backdrop{position:fixed;inset:0;background:rgba(10,11,14,.6);opacity:0;pointer-events:none;transition:opacity var(--dur-base) var(--ease-in-out);z-index:60}
        .backdrop.show{opacity:1;pointer-events:auto}
        .drawer{position:fixed;top:0;right:0;bottom:0;width:min(86vw,360px);background:var(--surface-1);border-left:1px solid var(--border);z-index:70;display:grid;grid-template-rows:auto 1fr auto;padding:var(--s-4) var(--s-5) var(--s-6);transform:translateX(100%);transition:transform var(--dur-base) var(--ease-in-out)}
        .drawer.show{transform:none}
        .drawer[hidden]{display:none}
        .drawer-head{display:flex;justify-content:space-between;align-items:center;height:32px;margin-bottom:var(--s-6)}
        .drawer nav{display:grid;align-content:start}
        .drawer-link{display:flex;justify-content:space-between;align-items:center;padding:var(--s-4) 0;border-top:1px solid var(--border);font-size:1.25rem;color:var(--text)}
        .drawer-link:last-child{border-bottom:1px solid var(--border)}
        .drawer-link.active{color:var(--accent)}
      `}</style>
    </>
  );
}
