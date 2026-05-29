\c history_db;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS history_logs (
  id                    UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id             UUID          NOT NULL,
  room_id               UUID          NOT NULL,
  room_number           VARCHAR(50)   NOT NULL,
  booking_id            UUID          NOT NULL,
  action                VARCHAR(20)   NOT NULL CHECK (action IN ('check_in', 'check_out')),
  performed_by          UUID          NOT NULL,
  performed_by_username VARCHAR(100)  NOT NULL,
  created_at            TIMESTAMPTZ   DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_history_logs_branch_id ON history_logs(branch_id);
CREATE INDEX IF NOT EXISTS idx_history_logs_created_at ON history_logs(created_at DESC);
