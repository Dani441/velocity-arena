// Persistence: SQLite via Node's built-in node:sqlite (no native dependencies).
// Swap this module for Postgres later without touching the rest of the server.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export class Database {
  constructor(file) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE COLLATE NOCASE,
        display TEXT NOT NULL,
        pass TEXT,
        created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        created INTEGER NOT NULL,
        last INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id);
      CREATE TABLE IF NOT EXISTS profiles (
        account_id TEXT PRIMARY KEY,
        xp INTEGER NOT NULL DEFAULT 0,
        kills INTEGER NOT NULL DEFAULT 0,
        deaths INTEGER NOT NULL DEFAULT 0,
        best_streak INTEGER NOT NULL DEFAULT 0,
        data TEXT NOT NULL DEFAULT '{}',
        updated INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS profiles_xp ON profiles(xp DESC);
      CREATE INDEX IF NOT EXISTS profiles_kills ON profiles(kills DESC);
      CREATE INDEX IF NOT EXISTS profiles_streak ON profiles(best_streak DESC);
    `);
    const q = (sql) => this.db.prepare(sql);
    this.st = {
      insertAccount: q('INSERT INTO accounts (id, username, display, pass, created) VALUES (?, ?, ?, ?, ?)'),
      getAccount: q('SELECT * FROM accounts WHERE id = ?'),
      getAccountByName: q('SELECT * FROM accounts WHERE username = ?'),
      claimAccount: q('UPDATE accounts SET username = ?, pass = ?, display = ? WHERE id = ?'),
      setDisplay: q('UPDATE accounts SET display = ? WHERE id = ?'),
      insertSession: q('INSERT INTO sessions (token_hash, account_id, created, last) VALUES (?, ?, ?, ?)'),
      getSession: q('SELECT * FROM sessions WHERE token_hash = ?'),
      touchSession: q('UPDATE sessions SET last = ? WHERE token_hash = ?'),
      deleteSession: q('DELETE FROM sessions WHERE token_hash = ?'),
      getProfile: q('SELECT * FROM profiles WHERE account_id = ?'),
      upsertProfile: q(`INSERT INTO profiles (account_id, xp, kills, deaths, best_streak, data, updated) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(account_id) DO UPDATE SET xp=excluded.xp, kills=excluded.kills, deaths=excluded.deaths,
        best_streak=excluded.best_streak, data=excluded.data, updated=excluded.updated`),
      topXp: q(`SELECT p.account_id, a.display, p.xp, p.kills, p.deaths, p.best_streak, p.data FROM profiles p JOIN accounts a ON a.id = p.account_id ORDER BY p.xp DESC LIMIT ?`),
      topKills: q(`SELECT p.account_id, a.display, p.xp, p.kills, p.deaths, p.best_streak, p.data FROM profiles p JOIN accounts a ON a.id = p.account_id ORDER BY p.kills DESC LIMIT ?`),
      topStreak: q(`SELECT p.account_id, a.display, p.xp, p.kills, p.deaths, p.best_streak, p.data FROM profiles p JOIN accounts a ON a.id = p.account_id ORDER BY p.best_streak DESC, p.kills DESC LIMIT ?`),
      countProfiles: q('SELECT COUNT(*) AS n FROM profiles'),
    };
  }

  close() { this.db.close(); }
}
