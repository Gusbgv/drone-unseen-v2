import { lazy, Suspense } from "react";
import { Routes, Route, Link } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import { VIEWS } from "./views/registry.js";

// Each page is its own chunk, so a nav click loads only that section.
const pages = {
  1: lazy(() => import("./views/View1.jsx")),
  2: lazy(() => import("./views/View2.jsx")),
  3: lazy(() => import("./views/View3.jsx")),
  4: lazy(() => import("./views/View4.jsx")),
  5: lazy(() => import("./views/View5.jsx")),
  6: lazy(() => import("./views/View6.jsx")),
  7: lazy(() => import("./views/View7.jsx")),
  8: lazy(() => import("./views/View8.jsx")),
  9: lazy(() => import("./views/View9.jsx")),
  10: lazy(() => import("./views/View10.jsx")),
};
const Home = lazy(() => import("./views/Home.jsx"));
const Methods = lazy(() => import("./views/Methods.jsx"));

function NotFound() {
  return (
    <div className="page">
      <h1 className="view-title">Page not found</h1>
      <p className="lead">
        <Link to="/">Back to the start</Link>
      </p>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<div className="loading">Loading view…</div>}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          {VIEWS.map((v) => {
            const P = pages[v.n];
            return <Route key={v.n} path={v.path} element={<P />} />;
          })}
          <Route path="/methods" element={<Methods />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
