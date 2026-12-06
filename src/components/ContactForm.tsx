import { useEffect, useRef, useState } from "preact/hooks";

type Status = "idle" | "submitting" | "success" | "error";
const BUDGETS = ["Under ₹5L / $6k", "₹5L–15L / $6k–18k", "₹15L+ / $18k+", "Not sure yet"];
const TIMELINES = ["This month", "This quarter", "Exploring"];
const MAIL_SUBJECT = encodeURIComponent("Project enquiry — Agentik");

declare global { interface Window { trackAgentik?: (e: string, p?: Record<string, string | number | boolean>) => void; turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; getResponse: (id?: string) => string | undefined; reset: (id?: string) => void } } }

export default function ContactForm({ bookingUrl, email, accessKey, turnstileSiteKey }: { bookingUrl: string; email: string; accessKey?: string; turnstileSiteKey?: string }) {
  // Web3Forms access keys and Turnstile site keys are public by design; env vars override the site.json defaults.
  const key = (import.meta.env.PUBLIC_WEB3FORMS_KEY as string | undefined) || accessKey;
  // Sheet/CRM sync is configured server-side in the Web3Forms dashboard (Google Sheets integration),
  // so no writable webhook URL is shipped to the browser.
  const tsKey = (import.meta.env.PUBLIC_TURNSTILE_SITE_KEY as string | undefined) || turnstileSiteKey;

  const [status, setStatus] = useState<Status>("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [budget, setBudget] = useState("");
  const [timeline, setTimeline] = useState("");
  const [devMode, setDevMode] = useState(false);
  const started = useRef(false);
  const tsEl = useRef<HTMLDivElement>(null);
  const tsId = useRef<string | undefined>(undefined);
  const btnW = useRef<number | undefined>(undefined);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!tsKey || !tsEl.current) return;
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => { if (window.turnstile && tsEl.current) tsId.current = window.turnstile.render(tsEl.current, { sitekey: tsKey, size: "invisible" }); };
    document.head.appendChild(s);
  }, []);

  const onStart = () => {
    if (started.current) return;
    started.current = true;
    window.trackAgentik?.("form_start");
  };

  const validate = (fd: FormData) => {
    const e: Record<string, string> = {};
    const name = String(fd.get("name") ?? "").trim();
    const em = String(fd.get("email") ?? "").trim();
    const msg = String(fd.get("message") ?? "").trim();
    if (!name) e.name = "Please tell us your name.";
    if (!em) e.email = "We need an email to reply to.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) e.email = "That email does not look right.";
    if (!msg) e.message = "A sentence or two is enough to start.";
    else if (msg.length < 20) e.message = "A little more detail helps us scope the call.";
    return e;
  };

  const onSubmit = async (ev: Event) => {
    ev.preventDefault();
    const form = ev.currentTarget as HTMLFormElement;
    const fd = new FormData(form);
    if (fd.get("botcheck")) return; // honeypot
    const e = validate(fd);
    setErrors(e);
    if (Object.keys(e).length) {
      (form.querySelector(`[name="${Object.keys(e)[0]}"]`) as HTMLElement | null)?.focus();
      return;
    }
    btnW.current = btn.current?.offsetWidth ?? undefined;
    setStatus("submitting");

    const payload: Record<string, string> = {
      access_key: key ?? "",
      subject: `Agentik enquiry from ${String(fd.get("name"))}`,
      from_name: "agentik.co.in",
      name: String(fd.get("name")),
      email: String(fd.get("email")),
      company: String(fd.get("company") ?? ""),
      message: String(fd.get("message")),
      budget: budget || "not specified",
      timeline: timeline || "not specified",
      page: location.pathname,
    };
    const ts = window.turnstile?.getResponse(tsId.current);
    if (ts) payload["cf-turnstile-response"] = ts;

    if (!key) {
      await new Promise((r) => setTimeout(r, 600));
      setDevMode(true);
      setStatus("success");
      window.trackAgentik?.("form_submit", { mode: "dev" });
      return;
    }
    try {
      // multipart/form-data keeps this a simple CORS request (no preflight), which is what Web3Forms expects.
      const body = new FormData();
      for (const [k, v] of Object.entries(payload)) body.append(k, v);
      const res = await fetch("https://api.web3forms.com/submit", { method: "POST", headers: { Accept: "application/json" }, body });
      const data = await res.json().catch(() => ({ success: res.ok }));
      if (!res.ok || data.success === false) throw new Error(data.message || "Submission failed");
      setStatus("success");
      window.trackAgentik?.("form_submit");
    } catch {
      setStatus("error");
      window.turnstile?.reset(tsId.current);
    }
  };

  if (status === "success") {
    return (
      <div class="cf-success" role="status" aria-live="polite">
        <span class="cf-mark" aria-hidden="true" />
        <p class="label ok">Enquiry received</p>
        <h2 class="h3">Enquiry received. You will hear from Sanath Shetty within one working day.</h2>
        <p class="muted">If you would rather talk sooner, pick a slot now.</p>
        <a href={bookingUrl} class="btn btn-primary btn-lg" target="_blank" rel="noopener" onClick={() => window.trackAgentik?.("booking_click", { location: "form_success" })}>
          Book a discovery call
          <svg class="arrow" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </a>
        {devMode && <p class="cf-dev mono">dev mode · PUBLIC_WEB3FORMS_KEY is not set, so nothing was sent. The form validated and this is the real success state.</p>}
        <style>{`
          .cf-success{position:relative;display:grid;gap:var(--s-4);padding:var(--s-6);background:var(--surface-2);border:1px solid var(--border);border-radius:var(--radius-cell);justify-items:start}
          .cf-mark{width:10px;height:10px;border-radius:50%;background:var(--success);box-shadow:0 0 0 3px rgba(61,214,140,.18)}
          .ok{color:var(--success)}
          .cf-dev{font-size:11px;color:var(--text-faint);border-top:1px solid var(--border);padding-top:var(--s-3);width:100%}
        `}</style>
      </div>
    );
  }

  const err = (k: string) => (errors[k] ? <p id={`${k}-err`} class="err" role="alert">{errors[k]}</p> : null);

  return (
    <form class="cf" onSubmit={onSubmit} onFocusCapture={onStart} noValidate>
      <div class="cf-row">
        <div class="field">
          <label for="cf-name">Name</label>
          <input id="cf-name" name="name" class="input" autocomplete="name" required aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-err" : undefined} />
          {err("name")}
        </div>
        <div class="field">
          <label for="cf-email">Work email</label>
          <input id="cf-email" name="email" type="email" inputMode="email" class="input" autocomplete="email" required aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} />
          {err("email")}
        </div>
      </div>
      <div class="field">
        <label for="cf-company">Company <span class="faint">(optional)</span></label>
        <input id="cf-company" name="company" class="input" autocomplete="organization" />
      </div>
      <div class="field">
        <label for="cf-message">What are you building or fixing?</label>
        <textarea id="cf-message" name="message" class="input" required placeholder="The product or workflow, what is not working or not built yet, and what a good outcome looks like." aria-invalid={!!errors.message} aria-describedby={errors.message ? "message-err" : "message-hint"} />
        <p id="message-hint" class="hint">Plain-language context or technical specs work equally well. Include stack, data sources or constraints if you have them.</p>
        {err("message")}
      </div>
      <fieldset class="field cf-fs">
        <legend>Approximate budget <span class="faint">(optional)</span></legend>
        <p class="hint">Helps us scope the first call</p>
        <div class="chipgroup" role="group" aria-label="Approximate budget">
          {BUDGETS.map((b) => <button type="button" class="chipbtn" aria-pressed={budget === b} onClick={() => setBudget(budget === b ? "" : b)}>{b}</button>)}
        </div>
      </fieldset>
      <fieldset class="field cf-fs">
        <legend>Timeline <span class="faint">(optional)</span></legend>
        <div class="chipgroup" role="group" aria-label="Timeline">
          {TIMELINES.map((t) => <button type="button" class="chipbtn" aria-pressed={timeline === t} onClick={() => setTimeline(timeline === t ? "" : t)}>{t}</button>)}
        </div>
      </fieldset>
      <div class="cf-hp" aria-hidden="true">
        <label for="cf-botcheck">Leave this empty</label>
        <input id="cf-botcheck" type="checkbox" name="botcheck" tabIndex={-1} autocomplete="off" />
      </div>
      {tsKey && <div ref={tsEl} class="cf-ts" />}
      <div class="cf-actions">
        <button ref={btn} type="submit" class="btn btn-primary btn-lg" disabled={status === "submitting"} aria-disabled={status === "submitting"} style={status === "submitting" && btnW.current ? { width: `${btnW.current}px` } : undefined}>
          {status === "submitting" ? (
            <svg class="spin" width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="7" stroke="rgba(255,255,255,.3)" stroke-width="2" /><path d="M16 9a7 7 0 0 0-7-7" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
          ) : (
            <>Send enquiry<svg class="arrow" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg></>
          )}
          {status === "submitting" && <span class="vh">Sending</span>}
        </button>
        <p class="hint">Or email <a class="link-accent" href={`mailto:${email}?subject=${MAIL_SUBJECT}`}>{email}</a> directly.</p>
      </div>
      {status === "error" && <p class="err" role="alert">Something went wrong sending this. Please try again, or email {email}.</p>}
      <style>{`
        .cf{display:grid;gap:var(--s-5)}
        .cf-row{display:grid;gap:var(--s-5)}
        @media (min-width:640px){.cf-row{grid-template-columns:1fr 1fr}}
        .cf-fs{border:0;padding:0;margin:0;min-width:0}
        .cf-fs legend{padding:0;font-size:.875rem;font-weight:500;color:var(--text);margin-bottom:var(--s-2)}
        .cf-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
        .cf-actions{display:grid;gap:var(--s-3);justify-items:start}
        .spin{animation:spin .8s linear infinite}
        @keyframes spin{to{transform:rotate(360deg)}}
      `}</style>
    </form>
  );
}
