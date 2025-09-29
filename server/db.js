const sqlite3 = require("sqlite3").verbose();
const crypto = require("crypto");
const path = require("path");

const dbPath = path.join(__dirname, "..", "data", "app.db");
const db = new sqlite3.Database(dbPath);

function run(sql, params) {
  return new Promise(function (resolve, reject) {
    db.run(sql, params || {}, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params) {
  return new Promise(function (resolve, reject) {
    db.get(sql, params || {}, function (err, row) {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params) {
  return new Promise(function (resolve, reject) {
    db.all(sql, params || {}, function (err, rows) {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function nowIso() {
  return new Date().toISOString();
}

function newId(prefix) {
  return prefix + "_" + crypto.randomUUID();
}

db.serialize(function () {
  db.run("PRAGMA journal_mode = WAL");

  db.run(
    "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL, created_at TEXT NOT NULL)"
  );

  db.run(
    "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id))"
  );

  db.run(
    "CREATE TABLE IF NOT EXISTS decks (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, title TEXT NOT NULL, tags_json TEXT DEFAULT '[]', is_public INTEGER DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY(owner_id) REFERENCES users(id))"
  );

  db.run(
    "CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, deck_id TEXT NOT NULL, front TEXT NOT NULL, back TEXT NOT NULL, media_json TEXT DEFAULT '{}', annotations_json TEXT DEFAULT '{\"strokes\":[]}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY(deck_id) REFERENCES decks(id))"
  );

  db.run(
    "CREATE TABLE IF NOT EXISTS sessions_quiz (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, deck_id TEXT NOT NULL, started_at TEXT NOT NULL, ended_at TEXT, score_json TEXT DEFAULT '{}', FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(deck_id) REFERENCES decks(id))"
  );

  db.run(
    "CREATE TABLE IF NOT EXISTS session_items (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, card_id TEXT NOT NULL, result TEXT CHECK(result IN ('known','unknown')) NOT NULL, time_ms INTEGER NOT NULL, FOREIGN KEY(session_id) REFERENCES sessions_quiz(id), FOREIGN KEY(card_id) REFERENCES cards(id))"
  );
});

module.exports = { db, run, get, all, nowIso, newId };
