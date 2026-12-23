-- Additive, run inside one transaction on the restored Talentra schema.
ALTER TABLE subscription_plan
 ADD COLUMN IF NOT EXISTS quarterly_price numeric(12,2) CHECK(quarterly_price>0),
 ADD COLUMN IF NOT EXISTS yearly_price numeric(12,2) CHECK(yearly_price>0),
 ADD COLUMN IF NOT EXISTS seat_limit integer NOT NULL DEFAULT 5 CHECK(seat_limit>0),
 ADD COLUMN IF NOT EXISTS download_limit integer NOT NULL DEFAULT 100 CHECK(download_limit>=0),
 ADD COLUMN IF NOT EXISTS job_limit integer NOT NULL DEFAULT 25 CHECK(job_limit>=0);

ALTER TABLE organisation_subscription
 ADD COLUMN IF NOT EXISTS selected_cycle varchar(10),
 ADD COLUMN IF NOT EXISTS organisation_licence_id bigint REFERENCES organisation_licence(id),
 ADD COLUMN IF NOT EXISTS renewal_cancelled boolean NOT NULL DEFAULT false;
-- Only enforce new managed terms. Legacy rows need review before adoption.
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='billing_period_guard'
                AND conrelid='organisation_subscription'::regclass) THEN
 ALTER TABLE organisation_subscription ADD CONSTRAINT billing_period_guard
 EXCLUDE USING gist (int8range(organisation_id,organisation_id,'[]') WITH &&,
                     tstzrange(start_at,end_at,'[)') WITH &&)
 WHERE (organisation_licence_id IS NOT NULL AND status <> 'cancelled');
 END IF;
END $$;

ALTER TABLE payment
 ADD COLUMN IF NOT EXISTS billing_user_id bigint REFERENCES app_user(id),
 ADD COLUMN IF NOT EXISTS billing_label varchar(160),
 ADD COLUMN IF NOT EXISTS simulated boolean NOT NULL DEFAULT false;
ALTER TABLE wallet_transaction ADD COLUMN IF NOT EXISTS payment_id bigint REFERENCES payment(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_payment_event ON wallet_transaction(payment_id,transaction_type)
 WHERE payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wallet_history ON wallet_transaction(wallet_id,created_at,id);
CREATE INDEX IF NOT EXISTS idx_billing_boost ON candidate_activity(candidate_id,created_at)
 WHERE activity_type='profile_boost';
CREATE INDEX IF NOT EXISTS idx_billing_user ON payment(billing_user_id,created_at);
CREATE INDEX IF NOT EXISTS idx_billing_sessions ON user_session(user_id,expires_at) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_billing_seats ON seat_assignment(organisation_licence_id,user_id) WHERE released_at IS NULL;

CREATE TABLE IF NOT EXISTS billing_download (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 subscription_id bigint NOT NULL REFERENCES organisation_subscription(id),
 user_id bigint NOT NULL REFERENCES app_user(id),
 candidate_id bigint NOT NULL REFERENCES candidate(id),
 credits integer NOT NULL CHECK(credits>0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_billing_download_term ON billing_download(subscription_id);
CREATE TABLE IF NOT EXISTS billing_command (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id bigint NOT NULL REFERENCES app_user(id),
 request_key uuid NOT NULL,
 fingerprint text NOT NULL,
 download_id bigint REFERENCES billing_download(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,request_key)
);
ALTER TABLE billing_command
 ADD COLUMN IF NOT EXISTS reviewed_refund_id bigint UNIQUE REFERENCES refund(id),
 ADD COLUMN IF NOT EXISTS decision varchar(10) CHECK(decision IN ('Approved','Rejected'));
CREATE OR REPLACE FUNCTION billing_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Recorded billing events are immutable' USING ERRCODE='23514'; END $$;
CREATE OR REPLACE TRIGGER protect_billing_command BEFORE UPDATE OR DELETE ON billing_command
 FOR EACH ROW EXECUTE FUNCTION billing_immutable();
CREATE OR REPLACE TRIGGER protect_billing_download BEFORE UPDATE OR DELETE ON billing_download
 FOR EACH ROW EXECUTE FUNCTION billing_immutable();
CREATE OR REPLACE TRIGGER protect_billing_wallet BEFORE UPDATE OR DELETE ON wallet_transaction
 FOR EACH ROW WHEN (OLD.payment_id IS NOT NULL OR OLD.reference LIKE 'billing:%') EXECUTE FUNCTION billing_immutable();
CREATE OR REPLACE TRIGGER protect_billing_payment BEFORE UPDATE OR DELETE ON payment
 FOR EACH ROW WHEN (OLD.simulated) EXECUTE FUNCTION billing_immutable();
