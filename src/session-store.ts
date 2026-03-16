import { getState, setState, deleteState } from "./store/db.js";

const SESSION_KEY = "copilot_session_id";

export function loadSessionId(): string | null {
  try {
    return getState(SESSION_KEY) ?? null;
  } catch {
    return null;
  }
}

export function saveSessionId(id: string): void {
  try {
    setState(SESSION_KEY, id);
  } catch (err) {
    console.error("[session-store] Failed to save session ID:", err);
  }
}

export function clearSessionId(): void {
  try {
    deleteState(SESSION_KEY);
  } catch {
    // best-effort
  }
}
