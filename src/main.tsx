import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PomodoroApp } from "@/components/pomodoro-app";
import "@fontsource/outfit/latin-400.css";
import "@fontsource/outfit/latin-500.css";
import "@fontsource/outfit/latin-600.css";
import "@fontsource/newsreader/latin-500.css";
import "@fontsource/newsreader/latin-600.css";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");

createRoot(root).render(
  <StrictMode>
    <PomodoroApp />
  </StrictMode>,
);
