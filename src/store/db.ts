import Database from "better-sqlite3";
import { join } from "path";
import { mkdirSync, existsSync, chmodSync } from "fs";
import { loadConfig } from "../config.js";

let db: Database.Database | undefined;
let logInsertCount = 0;

export function getDb(): Database.Database {
  if (db) return db;
  const botHome = loadConfig().botHome;
  const dbPath = join(botHome, "db.sqlite");
  if (!existsSync(botHome)) mkdirSync(botHome, { recursive: true, mode: 0o700 });
  db = new Database(dbPath);
  // Restrict DB file to owner-only after creation
  chmodSync(dbPath, 0o600);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS max_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS conversation_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
      content TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'unknown',
      ts DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL CHECK(category IN ('preference','fact','project','person','routine')),
      content TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'user',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_accessed DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS token_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model TEXT NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  // Prune conversation log on startup (parameterized to prevent injection)
  const maxTurns = loadConfig().logMaxTurns;
  db.prepare(`DELETE FROM conversation_log WHERE id NOT IN (SELECT id FROM conversation_log ORDER BY id DESC LIMIT ?)`).run(maxTurns);
  return db;
}

export function getState(key: string): string | undefined {
  const row = getDb().prepare(`SELECT value FROM max_state WHERE key = ?`).get(key) as { value: string } | undefined;
  return row?.value;
}

export function setState(key: string, value: string): void {
  getDb().prepare(`INSERT OR REPLACE INTO max_state (key, value) VALUES (?, ?)`).run(key, value);
}

export function deleteState(key: string): void {
  getDb().prepare(`DELETE FROM max_state WHERE key = ?`).run(key);
}

export function logConversation(role: "user" | "assistant" | "system", content: string, source: string): void {
  getDb().prepare(`INSERT INTO conversation_log (role, content, source) VALUES (?, ?, ?)`).run(role, content, source);
  logInsertCount++;
  if (logInsertCount % 50 === 0) {
    const maxTurns = loadConfig().logMaxTurns;
    getDb().prepare(`DELETE FROM conversation_log WHERE id NOT IN (SELECT id FROM conversation_log ORDER BY id DESC LIMIT ?)`).run(maxTurns);
  }
}

export function getRecentConversation(limit = 20): string {
  const rows = getDb().prepare(
    `SELECT role, content, source FROM conversation_log ORDER BY id DESC LIMIT ?`
  ).all(limit) as { role: string; content: string; source: string }[];
  if (rows.length === 0) return "";
  rows.reverse();
  return rows.map(r => {
    const tag = r.role === "user" ? `[${r.source}] User` : r.role === "system" ? `[${r.source}] System` : "Assistant";
    const content = r.content.length > 500 ? r.content.slice(0, 500) + "…" : r.content;
    return `${tag}: ${content}`;
  }).join("\n\n");
}

export function addMemory(category: string, content: string, source: string = "user"): number {
  const result = getDb().prepare(
    `INSERT INTO memories (category, content, source) VALUES (?, ?, ?)`
  ).run(category, content, source);
  return result.lastInsertRowid as number;
}

export interface MemoryRow {
  id: number;
  category: string;
  content: string;
  source: string;
  created_at: string;
}

export function searchMemories(keyword?: string, category?: string, limit = 20): MemoryRow[] {
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  if (keyword) { conditions.push(`content LIKE ?`); params.push(`%${keyword}%`); }
  if (category) { conditions.push(`category = ?`); params.push(category); }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit);
  const rows = getDb().prepare(
    `SELECT id, category, content, source, created_at FROM memories ${where} ORDER BY last_accessed DESC LIMIT ?`
  ).all(...params) as MemoryRow[];
  if (rows.length > 0) {
    const placeholders = rows.map(() => "?").join(",");
    getDb().prepare(`UPDATE memories SET last_accessed = CURRENT_TIMESTAMP WHERE id IN (${placeholders})`).run(...rows.map(r => r.id));
  }
  return rows;
}

export function removeMemory(id: number): boolean {
  const result = getDb().prepare(`DELETE FROM memories WHERE id = ?`).run(id);
  return result.changes > 0;
}

export function getMemorySummary(): string {
  const rows = getDb().prepare(
    `SELECT id, category, content FROM memories ORDER BY category, last_accessed DESC`
  ).all() as { id: number; category: string; content: string }[];
  if (rows.length === 0) return "";
  const grouped: Record<string, { id: number; content: string }[]> = {};
  for (const r of rows) {
    if (!grouped[r.category]) grouped[r.category] = [];
    grouped[r.category].push({ id: r.id, content: r.content });
  }
  return Object.entries(grouped).map(([cat, items]) => {
    const lines = items.map(i => `  - [#${i.id}] ${i.content}`).join("\n");
    return `**${cat}**:\n${lines}`;
  }).join("\n");
}

export function closeDb(): void {
  if (db) { db.close(); db = undefined; }
}

// ── Usage / Stats ──────────────────────────────────────────────────────────

export function logTokenUsage(model: string, inputTokens: number, outputTokens: number): void {
  getDb().prepare(`INSERT INTO token_usage (model, input_tokens, output_tokens) VALUES (?, ?, ?)`)
    .run(model, inputTokens, outputTokens);
}

export interface TokenStats {
  allTimeInput: number;
  allTimeOutput: number;
  todayInput: number;
  todayOutput: number;
}

export function getTokenStats(): TokenStats {
  const all = getDb().prepare(
    `SELECT COALESCE(SUM(input_tokens),0) as i, COALESCE(SUM(output_tokens),0) as o FROM token_usage`
  ).get() as { i: number; o: number };
  const today = getDb().prepare(
    `SELECT COALESCE(SUM(input_tokens),0) as i, COALESCE(SUM(output_tokens),0) as o FROM token_usage WHERE date(created_at) = date('now')`
  ).get() as { i: number; o: number };
  return { allTimeInput: all.i, allTimeOutput: all.o, todayInput: today.i, todayOutput: today.o };
}

export interface ConversationStats {
  today: number;
  week: number;
  total: number;
}

export function getConversationStats(): ConversationStats {
  const total = (getDb().prepare(`SELECT COUNT(*) as c FROM conversation_log WHERE role = 'user'`).get() as { c: number }).c;
  const today = (getDb().prepare(`SELECT COUNT(*) as c FROM conversation_log WHERE role = 'user' AND date(ts) = date('now')`).get() as { c: number }).c;
  const week = (getDb().prepare(`SELECT COUNT(*) as c FROM conversation_log WHERE role = 'user' AND ts >= datetime('now', '-7 days')`).get() as { c: number }).c;
  return { today, week, total };
}

export interface MemoryStats {
  total: number;
  byCategory: Record<string, number>;
}

export function getMemoryStats(): MemoryStats {
  const total = (getDb().prepare(`SELECT COUNT(*) as c FROM memories`).get() as { c: number }).c;
  const rows = getDb().prepare(`SELECT category, COUNT(*) as c FROM memories GROUP BY category`).all() as { category: string; c: number }[];
  return { total, byCategory: Object.fromEntries(rows.map(r => [r.category, r.c])) };
}
