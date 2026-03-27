import { useEffect, useMemo, useState } from "react";

import StitchBuilderPage from "./pages/StitchBuilderPage";
import StitchDashboardPage from "./pages/StitchDashboardPage";
import StitchResultsPage from "./pages/StitchResultsPage";
import StitchLabPage from "./pages/StitchLabPage";
import { createInitialBuilderState } from "./lib/reportBuilder";

function getPageFromPath(pathname) {
  if (pathname === "/builder") return "builder";
  if (pathname === "/results") return "results";
  if (pathname === "/lab") return "lab";
  return "dashboard";
}

export default function App() {
  const [page, setPage] = useState(() => getPageFromPath(window.location.pathname));
  const [builderState, setBuilderState] = useState(createInitialBuilderState);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const handlePopstate = () => setPage(getPageFromPath(window.location.pathname));
    window.addEventListener("popstate", handlePopstate);
    return () => window.removeEventListener("popstate", handlePopstate);
  }, []);

  const navigate = useMemo(
    () => (nextPage) => {
      const path = nextPage === "dashboard" ? "/" : `/${nextPage}`;
      window.history.pushState({}, "", path);
      setPage(nextPage);
    },
    [],
  );

  if (page === "builder") {
    return (
      <StitchBuilderPage
        builderState={builderState}
        setBuilderState={setBuilderState}
        preview={preview}
        setPreview={setPreview}
        onNavigate={navigate}
        onExecutionComplete={(executionResult, payload) => {
          setResult(executionResult);
          setBuilderState((current) => ({ ...current, page: payload.page, pageSize: payload.page_size }));
        }}
      />
    );
  }

  if (page === "results") {
    return (
      <StitchResultsPage
        onNavigate={navigate}
        result={result}
        builderState={builderState}
        setBuilderState={setBuilderState}
        setResult={setResult}
      />
    );
  }

  if (page === "lab") {
    return <StitchLabPage onNavigate={navigate} />;
  }

  return <StitchDashboardPage onNavigate={navigate} onOpenBuilder={() => navigate("builder")} />;
}
