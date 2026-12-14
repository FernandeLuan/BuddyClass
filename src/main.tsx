import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { AppErrorBoundary } from "./components/feedback/AppErrorBoundary";
import { initializeErrorMonitoring } from "./lib/errorMonitoring";
import { FeedbackProvider } from "./components/feedback/FeedbackProvider";
import "./styles/index.css";
import "./platform/mobile/styles/index.css";

initializeErrorMonitoring();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <FeedbackProvider>
        <App />
      </FeedbackProvider>
    </AppErrorBoundary>
  </React.StrictMode>,
);
