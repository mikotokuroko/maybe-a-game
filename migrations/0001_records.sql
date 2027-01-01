CREATE TABLE scores (
  player_hash TEXT NOT NULL,
  run_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar INTEGER NOT NULL CHECK (avatar BETWEEN 0 AND 5),
  stats TEXT NOT NULL,
  bloom INTEGER NOT NULL CHECK (bloom BETWEEN 0 AND 1000),
  elapsed INTEGER NOT NULL CHECK (elapsed > 0),
  replay INTEGER NOT NULL CHECK (replay IN (0, 1)),
  performance INTEGER,
  ending TEXT NOT NULL CHECK (ending IN ('01','02','03','04','05')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_hash, run_id)
);
CREATE INDEX scores_player_ending ON scores (player_hash, ending);
CREATE TABLE flowers (
  player_hash TEXT NOT NULL,
  run_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  flower TEXT NOT NULL CHECK (flower IN ('moonflower','waterlily','bellflower','starbloom')),
  message TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_hash, run_id)
);
CREATE INDEX flowers_recent ON flowers (created_at DESC);
CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  hour INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, hour)
);
CREATE INDEX rate_limits_hour ON rate_limits (hour);
