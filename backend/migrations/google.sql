CREATE TABLE IF NOT EXISTS google_identity (
    subject varchar(255) PRIMARY KEY,
    user_id bigint NOT NULL UNIQUE REFERENCES app_user(id) ON DELETE CASCADE,
    linked_at timestamptz NOT NULL DEFAULT now()
);
