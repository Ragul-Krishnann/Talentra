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
COMMIT;
