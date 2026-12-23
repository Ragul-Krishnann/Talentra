"""Server-priced, role-scoped commands. Caller serializes each user and organisation."""

import re
from decimal import Decimal
from uuid import uuid4

from flask import current_app

from services.billing_snapshot import COST, CYCLES, Snapshot
from utils.errors import ApiError, Conflict, Forbidden, NotFound

FIELDS = {
    "device": "id",
    "others": "",
    "subscribe": "id cycle amount method",
    "cancel": "",
    "invite": "email",
    "assign": "id",
    "revoke": "id",
    "remove": "id",
    "download": "id",
    "refund": "id reason",
    "approve": "id",
    "reject": "id",
    "consume": "id",
    "recharge": "amount method",
    "plan": "name Monthly Quarterly Yearly enabled",
}
SCOPES = {
    "employer": {
        "subscribe",
        "cancel",
        "invite",
        "assign",
        "revoke",
        "remove",
        "download",
        "refund",
    },
    "candidate": {"recharge", "consume", "refund"},
    "recruiter": {"download"},
    "admin": {"approve", "reject", "plan"},
}


def check(condition, message="Invalid billing request."):
    if not condition:
        raise ApiError(message, 422)


def validate(scope, d):
    kind = d.get("type")
    check(isinstance(kind, str))
    if kind not in SCOPES[scope] | {"device", "others"}:
        raise Forbidden()
    expected = set(FIELDS[kind].split()) | {"type"}
    if kind == "plan" and "id" in d:
        expected.add("id")
    check(set(d) == expected)
    for field, v in d.items():
        if field == "amount":
            check(type(v) is int and 0 < v <= 1000000000)
        else:
            check(isinstance(v, str) and 0 < len(v) <= 255 and "\x00" not in v)
    if "id" in d and kind != "consume":
        check(re.fullmatch(r"[1-9][0-9]{0,18}", d["id"]) and int(d["id"]) < 2**63)
    if "method" in d:
        check(d["method"] in ("UPI", "Card", "Net banking"))
    if (
        kind
        in {"subscribe", "recharge", "consume", "approve", "reject", "refund", "cancel"}
        and not current_app.config["BILLING_SIMULATION"]
    ):
        raise Forbidden("Simulated checkout is disabled.")
    return kind


class Billing(Snapshot):
    def execute(self, d):
        kind = d["type"]
        if self.org:
            self.run("SELECT id FROM organisation WHERE id=%s FOR UPDATE", self.org)
        if kind == "plan":
            self.plan(d)
        elif kind in ("device", "others"):
            self.revoke(d)
        elif kind in ("consume", "recharge"):
            self.wallet(d)
        elif kind in ("refund", "approve", "reject"):
            self.refund(d)
        elif kind == "subscribe":
            self.subscribe(d)
        elif kind == "cancel":
            t = self.term()
            if not t or not t["active"] or t["renewal_cancelled"]:
                raise Conflict("No renewable term.")
            self.run(
                "UPDATE organisation_subscription SET renewal_cancelled=true WHERE id=%s",
                t["id"],
            )
        elif kind == "download":
            return self.download(d["id"])
        else:
            self.member(d)

    def revoke(self, d):
        if d["type"] == "device":
            changed = self.run(
                """UPDATE user_device SET is_active=false,revoked_at=now()
                WHERE id=%s AND user_id=%s AND is_active AND id<>(SELECT device_id FROM user_session
                WHERE session_token_hash=%s)""",
                d["id"],
                self.uid,
                self.token,
            )
            if not changed:
                raise Forbidden("Only another active device can be revoked.")
        self.run(
            """UPDATE user_session SET is_active=false,revoked_at=now(),revocation_reason=%s
            WHERE user_id=%s AND session_token_hash<>%s AND is_active AND (%s::bigint IS NULL OR device_id=%s)""",
            d["type"],
            self.uid,
            self.token,
            d.get("id"),
            d.get("id"),
        )

    def plan(self, d):
        name = d["name"].strip()
        check(0 < len(name) <= 40 and d["enabled"] in ("true", "false"))
        prices = []
        for cycle in CYCLES:
            check(re.fullmatch(r"[0-9]{1,8}(?:\.[0-9]{1,2})?", d[cycle]))
            price = Decimal(d[cycle])
            check(0 < price <= 10000000)
            prices.append(price)
        args = (name, *prices, d["enabled"] == "true")
        if "id" in d:
            if not self.run(
                """UPDATE subscription_plan SET plan_name=%s,price=%s,quarterly_price=%s,
                yearly_price=%s,is_active=%s,billing_cycle='monthly' WHERE id=%s AND currency='INR'""",
                *args,
                d["id"],
            ):
                raise NotFound()
        else:
            self.run(
                """INSERT INTO subscription_plan(plan_name,price,quarterly_price,yearly_price,is_active,billing_cycle)
                        VALUES(%s,%s,%s,%s,%s,'monthly')""",
                *args,
            )

    def charge(self, d, label, sub=None):
        amount = Decimal(d["amount"]) / 100
        pid = self.value(
            """INSERT INTO payment(organisation_subscription_id,billing_user_id,amount,payment_method,
            gateway_reference,billing_label,status,paid_at,simulated)
            VALUES(%s,%s,%s,%s,%s,%s,'successful',now(),true) RETURNING id""",
            sub,
            self.uid,
            amount,
            d["method"],
            "sim-" + uuid4().hex,
            label,
        )
        self.run(
            "INSERT INTO invoice(payment_id,invoice_number,total_amount) VALUES(%s,%s,%s)",
            pid,
            f"SIM-{pid}",
            amount,
        )
        return pid

    def ledger(self, wid, amount, label, pid=None, original=None):
        self.run("SELECT id FROM wallet WHERE id=%s AND currency='INR' FOR UPDATE", wid)
        if not self.cursor.rowcount:
            raise Conflict("Only INR wallets are supported.")
        balance = self.value(
            """SELECT coalesce(sum(CASE WHEN transaction_type='credit' THEN amount ELSE -amount END),0)
            FROM wallet_transaction WHERE wallet_id=%s""",
            wid,
        )
        if balance + amount < 0:
            raise Conflict("Insufficient wallet balance.")
        self.run(
            """INSERT INTO wallet_transaction(wallet_id,transaction_type,amount,description,payment_id,reference)
            VALUES(%s,%s,%s,%s,%s,%s)""",
            wid,
            "credit" if amount > 0 else "debit",
            abs(amount),
            label,
            pid,
            "billing:" + str(original or uuid4()),
        )

    def wallet(self, d):
        cid = self.value("SELECT id FROM candidate WHERE user_id=%s", self.uid)
        if not cid:
            raise Forbidden()
        self.run(
            "INSERT INTO wallet(candidate_id) VALUES(%s) ON CONFLICT(candidate_id) DO NOTHING",
            cid,
        )
        wid = self.value("SELECT id FROM wallet WHERE candidate_id=%s", cid)
        if d["type"] == "recharge":
            check(d["amount"] <= 5000000 and d["amount"] % 100 == 0)
            pid = self.charge(d, "Wallet recharge")
            self.ledger(wid, d["amount"] // 100, "Wallet recharge", pid)
        else:
            check(d["id"] == "profile-boost")
            if self.value(
                """SELECT EXISTS(SELECT FROM candidate_activity WHERE candidate_id=%s
                AND activity_type='profile_boost' AND created_at>now()-interval '24 hours')""",
                cid,
            ):
                raise Conflict("A 24-hour profile boost is already active.")
            self.ledger(wid, -20, "Profile boost")
            self.run(
                """INSERT INTO candidate_activity(candidate_id,activity_type)
                VALUES(%s,'profile_boost')""",
                cid,
            )

    def refund(self, d):
        if d["type"] == "refund":
            reason = d["reason"].strip()
            check(3 <= len(reason) <= 200)
            p = self.one(
                """SELECT * FROM payment WHERE id=%s AND billing_user_id=%s AND simulated
                AND status='successful' AND paid_at>now()-interval '30 days'""",
                d["id"],
                self.uid,
            )
            if not p:
                raise Forbidden(
                    "Only your successful simulated payments within 30 days are eligible."
                )
            if self.value(
                """SELECT count(*) FROM refund r LEFT JOIN billing_command b ON b.reviewed_refund_id=r.id
                   WHERE r.payment_id=%s AND r.status<>'failed' AND b.decision IS DISTINCT FROM 'Rejected'""",
                p["id"],
            ):
                raise Conflict("Refund already requested.")
            self.run(
                "INSERT INTO refund(payment_id,amount,reason) VALUES(%s,%s,%s)",
                p["id"],
                p["amount"],
                reason,
            )
            return
        r = self.one(
            """SELECT r.id,p.id AS pid,p.organisation_subscription_id AS sid,p.amount
            FROM refund r JOIN payment p ON p.id=r.payment_id WHERE r.id=%s AND r.status='pending'
            AND p.simulated AND p.status='successful' AND r.amount=p.amount
            AND NOT EXISTS(SELECT FROM billing_command WHERE reviewed_refund_id=r.id)""",
            d["id"],
        )
        if not r:
            raise Conflict("Refund unavailable or already reviewed.")
        approve = d["type"] == "approve"
        if approve and r["sid"]:
            org = self.value(
                "SELECT organisation_id FROM organisation_subscription WHERE id=%s",
                r["sid"],
            )
            self.run("SELECT id FROM organisation WHERE id=%s FOR UPDATE", org)
            t = self.one(
                """SELECT * FROM organisation_subscription WHERE id=%s AND status='active'
                AND end_at>now() FOR UPDATE""",
                r["sid"],
            )
            if not t or self.used(t):
                raise Conflict("Only unused current terms can be reversed.")
            self.close_term(t, "cancelled")
        elif approve:
            tx = self.one(
                "SELECT id,wallet_id FROM wallet_transaction WHERE payment_id=%s AND transaction_type='credit'",
                r["pid"],
            )
            if not tx:
                raise Conflict("Original credit unavailable.")
            self.ledger(
                tx["wallet_id"], -r["amount"], "Refund reversal", r["pid"], tx["id"]
            )
        # The command row records the decision in this same transaction.
        # Its unique refund reference makes competing reviews mutually exclusive.

    def close_term(self, t, status):
        self.run(
            """UPDATE organisation_subscription SET status=%s,end_at=least(end_at,clock_timestamp())
            WHERE id=%s""",
            status,
            t["id"],
        )
        lid = t["organisation_licence_id"]
        self.run(
            "UPDATE organisation_licence SET status=%s,end_at=least(end_at,clock_timestamp()) WHERE id=%s",
            status,
            lid,
        )
        self.run(
            """UPDATE seat_assignment SET released_at=clock_timestamp()
                    WHERE organisation_licence_id=%s AND released_at IS NULL""",
            lid,
        )

    def subscribe(self, d):
        check(d["cycle"] in CYCLES)
        self.run("SELECT id FROM subscription_plan WHERE id=%s FOR SHARE", d["id"])
        plan = next(
            (p for p in self.plans() if p["id"] == d["id"] and p["enabled"]), None
        )
        if not plan or plan["prices"][d["cycle"]] != d["amount"]:
            raise Conflict("Plan or price changed. Refresh the page.")
        if not self.org:
            if self.value(
                "SELECT count(*) FROM organisation_member WHERE user_id=%s", self.uid
            ):
                raise Forbidden("An organisation owner must subscribe.")
            self.org = self.value(
                """INSERT INTO organisation(organisation_name,organisation_type)
                SELECT company_name,'employer' FROM employer WHERE user_id=%s RETURNING id""",
                self.uid,
            )
            if not self.org:
                raise Forbidden()
            self.run(
                "INSERT INTO organisation_member(organisation_id,user_id,member_role) VALUES(%s,%s,'owner')",
                self.org,
                self.uid,
            )
        if self.value(
            """SELECT count(*) FROM organisation_subscription WHERE organisation_id=%s
            AND (organisation_licence_id IS NULL OR start_at>clock_timestamp())
            AND status IN ('active','suspended') AND (end_at IS NULL OR end_at>now())""",
            self.org,
        ):
            raise Conflict(
                "Existing unmanaged subscription. Contact the administrator before changing it."
            )
        t = self.term()
        seats = {self.uid}
        extension = None
        if t and t["status"] == "Suspended":
            raise Forbidden("Subscription suspended.")
        if t and t["active"]:
            seats.update(
                x["user_id"]
                for x in self.all(
                    """SELECT user_id FROM seat_assignment
                WHERE organisation_licence_id=%s AND released_at IS NULL""",
                    t["lid"],
                )
            )
            if len(seats) > plan["limits"]["Team seats"]:
                raise Conflict("Release extra seats before downgrading.")
            if t["plan"] == d["id"] and t["cycle"] == d["cycle"]:
                extension = t["end_at"]
            self.close_term(
                {"id": t["id"], "organisation_licence_id": t["lid"]}, "expired"
            )
        start = self.value("SELECT clock_timestamp()")
        end = self.value(
            "SELECT %s::timestamptz+make_interval(months=>%s)",
            extension or start,
            CYCLES[d["cycle"]],
        )
        lic = self.value(
            """INSERT INTO licence(licence_name,max_seats,max_devices_per_user) VALUES(%s,%s,3)
            RETURNING id""",
            "Team " + plan["name"][:50] + " " + uuid4().hex,
            plan["limits"]["Team seats"],
        )
        lid = self.value(
            """INSERT INTO organisation_licence(organisation_id,licence_id,start_at,end_at)
            VALUES(%s,%s,%s,%s) RETURNING id""",
            self.org,
            lic,
            start,
            end,
        )
        for uid in seats:
            self.run(
                "INSERT INTO seat_assignment(organisation_licence_id,user_id) VALUES(%s,%s)",
                lid,
                uid,
            )
        sub = self.value(
            """INSERT INTO organisation_subscription(organisation_id,subscription_plan_id,start_at,end_at,
            organisation_licence_id,selected_cycle) VALUES(%s,%s,%s,%s,%s,%s) RETURNING id""",
            self.org,
            d["id"],
            start,
            end,
            lid,
            d["cycle"].lower(),
        )
        self.charge(d, plan["name"] + " · " + d["cycle"], sub)

    def member(self, d):
        t = self.term()
        if not self.entitled(t):
            raise Forbidden("An active organisation licence is required.")
        if d["type"] == "invite":
            email = d["email"].strip().lower()
            if not self.run(
                """INSERT INTO organisation_member(organisation_id,user_id,member_role)
                SELECT r.organisation_id,u.id,'recruiter' FROM recruiter r JOIN app_user u ON u.id=r.user_id
                WHERE r.organisation_id=%s AND u.email=%s AND u.role='recruiter' AND u.is_active
                ON CONFLICT DO NOTHING""",
                self.org,
                email,
            ):
                raise Conflict(
                    "Use a recruiter already assigned to this organisation who is not yet a member."
                )
            return
        uid = self.value(
            """SELECT m.user_id FROM organisation_member m JOIN app_user u ON u.id=m.user_id
            WHERE m.organisation_id=%s AND m.id=%s AND u.role='recruiter' FOR UPDATE OF m""",
            self.org,
            d["id"],
        )
        if not uid:
            raise Forbidden()
        lid = t["lid"]
        if d["type"] == "assign":
            assigned = self.all(
                """SELECT user_id FROM seat_assignment WHERE organisation_licence_id=%s
                AND released_at IS NULL""",
                lid,
            )
            if len(assigned) >= t["max_seats"] or any(
                r["user_id"] == uid for r in assigned
            ):
                raise Conflict("Seat unavailable or already assigned.")
            self.run(
                "INSERT INTO seat_assignment(organisation_licence_id,user_id) VALUES(%s,%s)",
                lid,
                uid,
            )
        else:
            self.run(
                """UPDATE seat_assignment SET released_at=clock_timestamp()
                WHERE organisation_licence_id=%s AND user_id=%s AND released_at IS NULL""",
                lid,
                uid,
            )
            if d["type"] == "remove":
                self.run(
                    "DELETE FROM organisation_member WHERE organisation_id=%s AND id=%s",
                    self.org,
                    d["id"],
                )

    def download(self, candidate):
        t = self.term()
        if not self.entitled(t) or not self.profiles(candidate):
            raise Forbidden("No access to this profile.")
        if self.used(t) + COST > t["download_limit"]:
            raise Conflict("Insufficient organisation credits.")
        return self.value(
            """INSERT INTO billing_download(subscription_id,user_id,candidate_id,credits)
            VALUES(%s,%s,%s,%s) RETURNING id""",
            t["id"],
            self.uid,
            candidate,
            COST,
        )
