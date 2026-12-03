-- Datenbank des B&B Baustellenordners (Cloudflare D1)
-- app_records: aktueller Stand je Datensatz (Stammdaten, je Baustelle ein Datensatz)
-- app_record_history: jede gespeicherte Version, unveränderbar (Suva-Nachweis)
CREATE TABLE IF NOT EXISTS app_records (key TEXT PRIMARY KEY, value TEXT NOT NULL, version INTEGER NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS app_record_history (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, version INTEGER NOT NULL, value TEXT NOT NULL, changed_by TEXT NOT NULL, changed_at TEXT NOT NULL, request_id TEXT NOT NULL, UNIQUE (key, version));
CREATE TABLE IF NOT EXISTS write_receipts (request_id TEXT PRIMARY KEY, email TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS benutzer (email TEXT PRIMARY KEY, name TEXT, rolle TEXT NOT NULL CHECK (rolle IN ('admin','vorarbeiter')), aktiv INTEGER NOT NULL DEFAULT 1, erstellt TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pruefung (ok INTEGER NOT NULL CHECK (ok = 1));
CREATE TRIGGER IF NOT EXISTS historie_unveraenderbar BEFORE UPDATE ON app_record_history BEGIN SELECT RAISE(ABORT, 'IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS historie_unloeschbar BEFORE DELETE ON app_record_history BEGIN SELECT RAISE(ABORT, 'IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS daten_unloeschbar BEFORE DELETE ON app_records BEGIN SELECT RAISE(ABORT, 'IMMUTABLE'); END;
