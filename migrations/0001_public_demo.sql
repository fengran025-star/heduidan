CREATE TABLE guard_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  privacy_key TEXT NOT NULL,
  spent_micro INTEGER NOT NULL DEFAULT 0 CHECK (spent_micro >= 0),
  cap_micro INTEGER NOT NULL CHECK (cap_micro > 0),
  warn_micro INTEGER NOT NULL CHECK (warn_micro > 0 AND warn_micro <= cap_micro)
);
INSERT INTO guard_config(id,privacy_key,cap_micro,warn_micro) VALUES (1, lower(hex(randomblob(32))), 8000000, 6400000);

CREATE TABLE api_hits (id TEXT PRIMARY KEY, ip_tag TEXT NOT NULL, at_ms INTEGER NOT NULL);
CREATE INDEX ip_window ON api_hits(ip_tag, at_ms);
CREATE INDEX hit_cleanup ON api_hits(at_ms);

CREATE TABLE calls (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('model','search')),
  actor TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  at_ms INTEGER NOT NULL,
  lease_until INTEGER NOT NULL,
  settled_ms INTEGER,
  ok INTEGER NOT NULL DEFAULT 0,
  held_micro INTEGER NOT NULL CHECK (held_micro >= 0),
  reported INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER reserve_spend AFTER INSERT ON calls WHEN NEW.held_micro>0 BEGIN
  UPDATE guard_config SET spent_micro=spent_micro+NEW.held_micro WHERE id=1;
END;
CREATE TRIGGER settle_spend AFTER UPDATE OF held_micro ON calls WHEN OLD.held_micro<>NEW.held_micro BEGIN
  UPDATE guard_config SET spent_micro=spent_micro+NEW.held_micro-OLD.held_micro WHERE id=1;
END;
CREATE INDEX browser_window ON calls(actor, kind, at_ms);
CREATE INDEX browser_active ON calls(actor, lease_until);
CREATE INDEX repeated_request ON calls(kind, fingerprint, at_ms);
CREATE TABLE topic_cache (topic TEXT PRIMARY KEY, value TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE daily_opens (day TEXT PRIMARY KEY, opens INTEGER NOT NULL, last_at TEXT NOT NULL);
CREATE TABLE budget_notices (kind TEXT PRIMARY KEY, at_ms INTEGER NOT NULL, held_micro INTEGER NOT NULL);
CREATE VIEW demo_budget_status AS
  SELECT ROUND(g.cap_micro/1000000.0, 2) AS budget_yuan,
         ROUND(g.warn_micro/1000000.0, 2) AS warning_yuan,
         ROUND(g.spent_micro/1000000.0, 5) AS conservative_yuan,
         (SELECT COUNT(*) FROM calls WHERE kind='model') AS model_requests,
         (SELECT COUNT(*) FROM calls WHERE kind='search') AS search_requests,
         (SELECT COUNT(*) FROM calls WHERE kind='model' AND ok=1) AS model_http_ok,
         (SELECT COUNT(*) FROM calls WHERE kind='model' AND reported=0) AS model_without_reported_usage,
         (SELECT MAX(at_ms) FROM calls WHERE kind='model') AS last_model_at_ms,
         (SELECT MAX(at_ms) FROM budget_notices) AS last_warning_at_ms
  FROM guard_config AS g WHERE id=1;
