import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ACTS, VIEWS, QUESTION } from "../views/registry.js";
import { useStore } from "../store.js";
import { stopAudio } from "../audio/player.js";
import { REPO_URL } from "../config.js";


function DroneMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
      <g stroke="var(--accent)" strokeWidth="3.5" fill="none">
        <circle cx="16" cy="16" r="9" />
        <circle cx="48" cy="16" r="9" />
        <circle cx="16" cy="48" r="9" />
        <circle cx="48" cy="48" r="9" />
        <path d="M22 22l20 20M42 22L22 42" />
      </g>
      <rect x="26" y="26" width="12" height="12" rx="3" fill="var(--amber)" />
    </svg>
  );
}

function Nav() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const reduceMotion = useStore((s) => s.reduceMotion);
  const set = useStore((s) => s.set);
  const resetAll = useStore((s) => s.resetAll);
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <header className="nav">
      <div className="nav-inner">
        <Link to="/" className="brand" aria-label="Drone, Unseen 2.0 home, by Gustavo Garcia-Vargas and Angel Bello Acatitlan">
          <DroneMark />
          <span className="brand-text">
            <span className="brand-title">
              Drone, Unseen <span className="v2">2.0</span>
            </span>
            <span className="brand-team">Gustavo Garcia-Vargas &amp; Angel Bello Acatitlan</span>
          </span>
        </Link>
        <nav className="nav-acts" aria-label="Story views">
          {ACTS.map((act, ai) => (
            <div className="nav-act" key={act.key}>
              {ai > 0 && <span className="nav-sep" aria-hidden="true" />}
              <span className="nav-act-label">{act.label}</span>
              {VIEWS.filter((v) => v.act === act.key).map((v) => (
                <NavLink key={v.n} to={v.path} className={({ isActive }) => "nav-step" + (isActive ? " active" : "")} aria-label={`View ${v.n}: ${v.short}`}>
                  {v.n}
                  <span className="tip">{v.short}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="nav-right">
          <NavLink to="/methods" className={({ isActive }) => "nav-link" + (isActive ? " active" : "")}>
            Data &amp; Methods
          </NavLink>
          <button className="icon-btn" aria-pressed={reduceMotion} onClick={() => set({ reduceMotion: !reduceMotion })} title="Reduce motion: animations become still frames with step buttons">
            {reduceMotion ? "Motion off" : "Motion on"}
          </button>
          <button className="icon-btn" title="Restore every default in every view" onClick={() => { stopAudio(); resetAll(); }}>
            Reset all
          </button>
          <button className="icon-btn nav-burger" aria-expanded={open} onClick={() => setOpen(!open)} aria-label="Open view menu">
            ☰ Views
          </button>
        </div>
      </div>
      <div className={"nav-mobile" + (open ? " open" : "")}>
        {ACTS.map((act) => (
          <div key={act.key}>
            <div className="act">{act.label}</div>
            {VIEWS.filter((v) => v.act === act.key).map((v) => (
              <NavLink key={v.n} to={v.path} className={({ isActive }) => (isActive ? "active" : "")}>
                <span className="mono">{String(v.n).padStart(2, "0")}</span> {v.short}
              </NavLink>
            ))}
          </div>
        ))}
      </div>
    </header>
  );
}

function QuestionBar() {
  const loc = useLocation();
  const idx = VIEWS.findIndex((v) => v.path === loc.pathname);
  const pct = idx >= 0 ? ((idx + 1) / VIEWS.length) * 100 : 0;
  return (
    <>
      <div className="question-bar">
        <div className="inner">
          <span className="tag">THE QUESTION</span>
          <span className="q">{QUESTION}</span>
        </div>
      </div>
      <div className="progress" aria-hidden="true">
        <div style={{ width: `${pct}%` }} />
      </div>
    </>
  );
}

export default function Layout() {
  const loc = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    stopAudio();
  }, [loc.pathname]);
  return (
    <>
      <Nav />
      <QuestionBar />
      <main>
        <Suspense fallback={<div className="loading">Loading view…</div>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="footer">
        <div className="inner">
          <span>
            Drone, Unseen 2.0 · Gustavo Garcia-Vargas &amp; Angel Bello Acatitlan · CPS 5745, Kean University, Fall 2026
          </span>
          <span>
            <Link to="/methods">Data, model &amp; references</Link>
            {REPO_URL && (<> · <a href={REPO_URL} target="_blank" rel="noreferrer">Source code</a></>)}
          </span>
        </div>
      </footer>
    </>
  );
}
