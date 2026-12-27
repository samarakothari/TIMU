-- Which version of the example content this database already has, so the server loads each one once.
CREATE TABLE IF NOT EXISTS content_loads (
  version text PRIMARY KEY,
  status text NOT NULL DEFAULT 'working' CHECK (status IN ('working','done','failed')),
  attempts int NOT NULL DEFAULT 1,
  error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
