-- VISION AI API platform schema. Apply to the Neon application database.
CREATE TABLE IF NOT EXISTS vision_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id text NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_user_id, name)
);
CREATE INDEX IF NOT EXISTS vision_projects_owner_idx ON vision_projects(owner_user_id);

CREATE TABLE IF NOT EXISTS vision_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id text NOT NULL,
  project_id uuid NULL REFERENCES vision_projects(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  key_prefix text NOT NULL,
  key_hash char(64) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NULL,
  revoked_at timestamptz NULL
);
CREATE INDEX IF NOT EXISTS vision_api_keys_owner_idx ON vision_api_keys(owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS vision_api_keys_project_idx ON vision_api_keys(project_id);

CREATE TABLE IF NOT EXISTS vision_api_requests (
  id bigserial PRIMARY KEY,
  api_key_id uuid NULL REFERENCES vision_api_keys(id) ON DELETE SET NULL,
  owner_user_id text NULL,
  route text NOT NULL,
  method text NOT NULL,
  status_code integer NOT NULL,
  duration_ms integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vision_api_requests_owner_time_idx ON vision_api_requests(owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS vision_api_requests_key_time_idx ON vision_api_requests(api_key_id, created_at DESC);

CREATE TABLE IF NOT EXISTS vision_api_rate_buckets (
  api_key_id uuid NOT NULL REFERENCES vision_api_keys(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (api_key_id, window_start)
);

CREATE INDEX IF NOT EXISTS idx_vision_api_rate_buckets_window ON vision_api_rate_buckets(window_start);
CREATE INDEX IF NOT EXISTS idx_vision_api_requests_created_at ON vision_api_requests(created_at);
