BEGIN;
CREATE TABLE IF NOT EXISTS spotlight_project (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 owner_id bigint NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 title varchar(90) NOT NULL, skills varchar(180) NOT NULL,
 description varchar(700) NOT NULL, url varchar(2048) NOT NULL,
 hire boolean NOT NULL, collab boolean NOT NULL,
 mime varchar(20) NOT NULL CHECK (mime IN ('video/mp4','video/webm')),
 clip bytea NOT NULL CHECK (octet_length(clip) BETWEEN 1 AND 52428800),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS spotlight_owner ON spotlight_project(owner_id,id DESC);
CREATE TABLE IF NOT EXISTS spotlight_follow (
 viewer bigint REFERENCES app_user(id) ON DELETE CASCADE,
 creator bigint REFERENCES app_user(id) ON DELETE CASCADE,
 PRIMARY KEY(viewer,creator), CHECK(viewer<>creator)
);
CREATE TABLE IF NOT EXISTS spotlight_save (
 viewer bigint REFERENCES app_user(id) ON DELETE CASCADE,
 project_id bigint REFERENCES spotlight_project(id) ON DELETE CASCADE,
 PRIMARY KEY(viewer,project_id)
);
CREATE TABLE IF NOT EXISTS spotlight_draft (
 viewer bigint REFERENCES app_user(id) ON DELETE CASCADE,
 project_id bigint REFERENCES spotlight_project(id) ON DELETE CASCADE,
 kind text CHECK(kind IN ('Hire','Collaborate')),
 message varchar(1500) NOT NULL, PRIMARY KEY(viewer,project_id,kind)
);
CREATE TABLE IF NOT EXISTS spotlight_request (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sender bigint NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 project_id bigint NOT NULL REFERENCES spotlight_project(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('Hire','Collaborate')),
 message varchar(1500) NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(), responded_at timestamptz,
 UNIQUE(sender,project_id,kind)
);
CREATE INDEX IF NOT EXISTS spotlight_request_project ON spotlight_request(project_id,id DESC);
CREATE TABLE IF NOT EXISTS discovery_decision (
 viewer bigint NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('job','candidate','application')),
 target_id bigint NOT NULL,
 choice text NOT NULL CHECK(choice IN ('later','pass','pick')),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(viewer,kind,target_id)
);
CREATE TABLE IF NOT EXISTS talentra_direct_message (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sender_id bigint NOT NULL REFERENCES app_user(id),
 recipient_id bigint NOT NULL REFERENCES app_user(id),
 body varchar(4000) NOT NULL CHECK (length(trim(body)) > 0),
 sent_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS talentra_dm_sent ON talentra_direct_message(sender_id,recipient_id,id DESC);
CREATE INDEX IF NOT EXISTS talentra_dm_inbox ON talentra_direct_message(recipient_id,id DESC);
COMMIT;
