import { Link } from "react-router-dom";
import { ACTS, VIEWS, viewByN } from "../views/registry.js";
import { Badge } from "./ui.jsx";

/**
 * Every view uses the same reading order so the eye never hunts:
 *   1. header (number, act, title, badges, one-sentence purpose)
 *   2. workspace: the visual on the left, its controls on the right
 *   3. formula strip directly under the visual
 *   4. "Behind this view": data used | parameters shaping the graph | how to read it
 *   5. the one idea to remember, then prev/next
 */
export default function ViewLayout({ n, lead, stage, controls, formula, data, params, howTo, remember, extra }) {
  const v = viewByN(n);
  const act = ACTS.find((a) => a.key === v.act);
  const i = VIEWS.indexOf(v);
  const prev = VIEWS[i - 1];
  const next = VIEWS[i + 1];
  return (
    <div className="page">
      <section className="view-head">
        <div className="view-num" aria-hidden="true">{String(n).padStart(2, "0")}</div>
        <div>
          <div className="eyebrow">
            <span>View {n} of {VIEWS.length} · {act.label}</span>
            {v.badges.map((b) => <Badge key={b} kind={b} />)}
          </div>
          <h1 className="view-title">{v.title}</h1>
          <p className="lead">{lead}</p>
        </div>
      </section>

      <section className="workspace">
        <div className="stage">
          {stage}
          {formula}
        </div>
        <aside className="panel" aria-label="Controls">{controls}</aside>
      </section>

      {extra}

      <section className="explain" aria-labelledby={`explain-${n}`}>
        <div className="explain-head">
          <h2 id={`explain-${n}`}>Behind this view</h2>
          <div className="line" />
        </div>
        <div className="explain-grid">
          <div className="explain-card">
            <h3><span className="dot" />Data being used</h3>
            {data}
          </div>
          <div className="explain-card">
            <h3><span className="dot" style={{ background: "var(--amber)" }} />Parameters shaping the graphs</h3>
            <table className="ptable">
              <thead>
                <tr><th>Parameter</th><th>Symbol</th><th>Now</th><th>What it changes</th></tr>
              </thead>
              <tbody>
                {params.map((p) => (
                  <tr key={p.name}>
                    <td>{p.name}</td>
                    <td className="sym">{p.sym}</td>
                    <td className="val">{p.value}</td>
                    <td>{p.effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="explain-card">
            <h3><span className="dot" style={{ background: "var(--third)" }} />How to read it</h3>
            {howTo}
          </div>
        </div>
        <div className="remember">
          <span className="tag">Remember</span>
          <p>{remember}</p>
        </div>
      </section>

      <nav className="pager" aria-label="Story navigation">
        {prev ? (
          <Link to={prev.path}>
            <div className="dir">← View {prev.n}</div>
            <div className="t">{prev.short}</div>
          </Link>
        ) : (
          <Link to="/">
            <div className="dir">← Start</div>
            <div className="t">Overview</div>
          </Link>
        )}
        {next ? (
          <Link to={next.path} className="next">
            <div className="dir">View {next.n} →</div>
            <div className="t">{next.short}</div>
          </Link>
        ) : (
          <Link to="/methods" className="next">
            <div className="dir">Appendix →</div>
            <div className="t">Data &amp; Methods</div>
          </Link>
        )}
      </nav>
    </div>
  );
}
