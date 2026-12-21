import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { AppErrorBoundary } from "./components/feedback/AppErrorBoundary";
import { initializeErrorMonitoring } from "./lib/errorMonitoring";
import { installChunkLoadRecovery } from "./lib/chunkLoadRecovery";
import { FeedbackProvider } from "./components/feedback/FeedbackProvider";
import { LanguageProvider } from "./i18n/LanguageProvider";
import "./styles/index.css";
import "./platform/mobile/styles/index.css";

installChunkLoadRecovery();
initializeErrorMonitoring();

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/service-worker.js", { scope: "/" }).catch(() => {
      // Push and offline enhancements remain optional; app navigation still works without a worker.
    });
  }, { once: true });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <LanguageProvider>
        <FeedbackProvider>
          <App />
        </FeedbackProvider>
      </LanguageProvider>
    </AppErrorBoundary>
  </React.StrictMode>,
);
