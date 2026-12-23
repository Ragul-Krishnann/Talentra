"""Billing read models. All queries use the request transaction."""

from utils.errors import Conflict

CYCLES = {"Monthly": 1, "Quarterly": 3, "Yearly": 12}
COST = 5


class Snapshot:
    def __init__(self, cursor, uid, scope, token):
        self.cursor, self.uid, self.scope, self.token = cursor, uid, scope, token
        self.run("SET LOCAL TIME ZONE 'UTC'")
        self.org = None
        if scope == "employer":
            orgs = self.all(
                """SELECT organisation_id FROM organisation_member
                WHERE user_id=%s AND lower(member_role) IN ('owner','employer','account_admin')""",
                uid,
            )
            if len(orgs) > 1:
                raise Conflict(
                    "Multiple billing organisations. Ask an administrator to select one."
                )
            if orgs:
                self.org = orgs[0]["organisation_id"]
        if scope == "recruiter":
            self.org = self.value(
                """SELECT r.organisation_id FROM recruiter r JOIN organisation_member m
                USING(organisation_id,user_id) WHERE r.user_id=%s""",
                uid,
            )

    def run(self, sql, *args):
        self.cursor.execute(sql, args)
        return self.cursor.rowcount

    def all(self, sql, *args):
        self.run(sql, *args)
        return self.cursor.fetchall()

    def one(self, sql, *args):
        self.run(sql, *args)
        return self.cursor.fetchone()

    def value(self, sql, *args):
        row = self.one(sql, *args)
        return next(iter(row.values())) if row else None

    def devices(self):
        uid = self.uid
        current = self.value(
            "SELECT device_id FROM user_session WHERE user_id=%s AND session_token_hash=%s",
            uid,
            self.token,
        )
        return {
            "limit": self.value(
                """SELECT coalesce(min(l.max_devices_per_user),3)
                FROM seat_assignment a JOIN organisation_licence o ON o.id=a.organisation_licence_id
                JOIN licence l ON l.id=o.licence_id WHERE a.user_id=%s AND a.released_at IS NULL
                AND o.status='active' AND o.start_at<=now() AND (o.end_at IS NULL OR o.end_at>now())""",
                uid,
            ),
            "devices": self.all(
                """SELECT id::text, device_name AS name, 'Not collected' AS location,
                coalesce(last_seen_at,registered_at) AS at, id=%s AS current FROM user_device
                WHERE user_id=%s AND is_active ORDER BY registered_at DESC""",
                current,
                uid,
            ),
            "sessions": self.all(
                """SELECT s.id::text, d.id::text AS device,d.device_name AS name,
                coalesce(s.last_activity_at,s.login_at) AS at,s.session_token_hash=%s AS current
                FROM user_session s JOIN user_device d ON d.id=s.device_id
                WHERE s.user_id=%s AND s.is_active AND s.expires_at>now() ORDER BY s.login_at DESC""",
                self.token,
                uid,
            ),
            "logins": self.all(
                """SELECT s.id::text, d.device_name AS name,s.login_at AS at,
                'Not collected' AS location,'Successful' AS status FROM user_session s
                JOIN user_device d ON d.id=s.device_id WHERE s.user_id=%s
                UNION ALL SELECT 'deny-'||id,'Sign-in attempt',created_at,'Not collected','Denied'
                FROM audit_log WHERE user_id=%s AND action='BILLING_LOGIN_DENIED' ORDER BY at DESC LIMIT 100""",
                uid,
                uid,
            ),
        }

    def plans(self):
        rows = self.all("""SELECT id::text,plan_name AS name,is_active AS enabled,price,
            billing_cycle,quarterly_price,yearly_price,seat_limit,job_limit,download_limit
            FROM subscription_plan WHERE currency='INR' ORDER BY price,id""")
        plans = []
        for row in rows:
            cycle = row["billing_cycle"].title()
            monthly = round(row["price"] * 100 / CYCLES[cycle])
            prices = {
                "Monthly": monthly,
                "Quarterly": int(row["quarterly_price"] * 100)
                if row["quarterly_price"]
                else monthly * 3,
                "Yearly": int(row["yearly_price"] * 100)
                if row["yearly_price"]
                else monthly * 12,
            }
            prices[cycle] = int(row["price"] * 100)
            plans.append(
                {
                    "id": row["id"],
                    "name": row["name"],
                    "rank": monthly,
                    "enabled": row["enabled"],
                    "prices": prices,
                    "features": ["Team licence"],
                    "limits": {
                        "Job postings": row["job_limit"],
                        "Team seats": row["seat_limit"],
                        "Profile downloads": row["download_limit"],
                    },
                }
            )
        return plans

    def term(self):
        return self.one(
            """SELECT s.id,s.subscription_plan_id::text AS plan,s.start_at,s.end_at,
            s.organisation_licence_id AS lid,s.renewal_cancelled,initcap(s.selected_cycle) AS cycle,
            s.status='active' AND s.end_at>now() AND o.status='active' AND o.end_at>now() AS active,
            CASE WHEN s.status='cancelled' THEN 'Cancelled' WHEN s.end_at<=now() THEN 'Expired'
                 WHEN s.renewal_cancelled THEN 'Cancelled' ELSE initcap(s.status) END AS status,
            p.download_limit,l.max_seats,l.max_devices_per_user,l.licence_name
            FROM organisation_subscription s JOIN subscription_plan p ON p.id=s.subscription_plan_id
            JOIN organisation_licence o ON o.id=s.organisation_licence_id AND o.organisation_id=s.organisation_id
            JOIN licence l ON l.id=o.licence_id WHERE s.organisation_id=%s AND s.start_at<=clock_timestamp()
            ORDER BY s.start_at DESC,s.id DESC LIMIT 1""",
            self.org,
        )

    def entitled(self, t):
        return bool(
            t
            and t["active"]
            and self.value(
                """SELECT EXISTS(SELECT FROM seat_assignment
            WHERE organisation_licence_id=%s AND user_id=%s AND released_at IS NULL)""",
                t["lid"],
                self.uid,
            )
        )

    def used(self, t):
        return (
            self.value(
                "SELECT coalesce(sum(credits),0) FROM billing_download WHERE subscription_id=%s",
                t["id"],
            )
            if t
            else 0
        )

    def profiles(self, candidate=None, history=False):
        # Limit access to actual, non-withdrawn applications. Never export contact information.
        fields = """concat_ws(' ',c.first_name,c.last_name) name,coalesce(c.location,'Undisclosed') location,
            coalesce((SELECT job_title FROM experience WHERE candidate_id=c.id ORDER BY start_date DESC LIMIT 1),'Applicant') AS role,
            ARRAY(SELECT s.skill_name FROM candidate_skill cs JOIN skill s ON s.id=cs.skill_id
                  WHERE cs.candidate_id=c.id ORDER BY s.skill_name) skills,
            (SELECT count(*)||' experience records' FROM experience WHERE candidate_id=c.id) experience"""
        select = (
            "d.id::text,d.created_at AS at,d.credits cost"
            if history
            else f"c.id::text,{COST} cost"
        )
        join = (
            "JOIN billing_download d ON d.candidate_id=c.id AND d.user_id=%s"
            if history
            else ""
        )
        order = "d.created_at DESC" if history else "c.id DESC"
        args = [self.uid] if history else []
        args.extend([self.uid, self.uid])
        access = (
            "e.user_id=%s"
            if self.scope == "employer"
            else """EXISTS(SELECT FROM job_assignment ja
            JOIN recruiter r ON r.id=ja.recruiter_id WHERE ja.job_id=j.id AND r.user_id=%s)"""
        )
        extra = ""
        if candidate:
            extra = "AND c.id=%s"
            args.append(candidate)
        return self.all(
            f"""SELECT {select},{fields} FROM candidate c JOIN app_user u ON u.id=c.user_id {join}
            WHERE u.is_active AND NOT EXISTS(SELECT FROM candidate_block WHERE candidate_id=c.id AND blocked_user_id=%s)
            AND EXISTS(SELECT FROM application a JOIN job j ON a.job_id=j.id JOIN employer e ON e.id=j.employer_id
                       WHERE a.candidate_id=c.id AND a.status NOT IN ('withdrawn','rejected') AND {access})
            {extra} ORDER BY {order} LIMIT 100""",
            *args,
        )

    def business(self):
        t = self.term()
        allowed = self.entitled(t)
        used = self.used(t)
        result = {
            "allowance": max(0, t["download_limit"] - used) if allowed else 0,
            "profiles": self.profiles() if allowed else [],
            "downloads": self.profiles(history=True) if allowed else [],
        }
        if self.scope == "recruiter":
            return result
        lid = t["lid"] if t else None
        members = self.all(
            """SELECT m.id::text,u.email,split_part(u.email,'@',1) AS name,m.member_role AS role,
            (u.id=%s OR u.role<>'recruiter') AS locked, EXISTS(SELECT FROM seat_assignment
            WHERE user_id=u.id AND organisation_licence_id=%s AND released_at IS NULL) AS seat
            FROM organisation_member m JOIN app_user u ON u.id=m.user_id WHERE organisation_id=%s ORDER BY m.id""",
            self.uid,
            lid,
            self.org,
        )
        jobs = self.value(
            """SELECT count(*) FROM job j JOIN employer e ON e.id=j.employer_id
                             WHERE e.user_id=%s AND j.status='open'""",
            self.uid,
        )
        result.update(
            asOf=self.value("SELECT now()"),
            members=members,
            plans=self.plans(),
            subscription={
                "plan": t["plan"],
                "cycle": t["cycle"],
                "status": t["status"],
                "until": t["end_at"],
                "usage": {
                    "Job postings": jobs,
                    "Team seats": sum(r["seat"] for r in members),
                    "Profile downloads": used,
                },
            }
            if t
            else None,
            licence={
                "name": t["licence_name"],
                "start": t["start_at"],
                "until": t["end_at"],
                "status": "Active" if t["active"] else "Inactive",
                "max": t["max_seats"],
                "devices": t["max_devices_per_user"],
            }
            if t
            else None,
            history=self.all(
                """SELECT s.id::text,s.start_at AS at,p.plan_name AS name,
                initcap(coalesce(s.selected_cycle,p.billing_cycle)) AS cycle,
                CASE WHEN s.renewal_cancelled THEN 'Cancelled' WHEN s.end_at<=now() THEN 'Expired'
                ELSE initcap(s.status) END AS status FROM organisation_subscription s
                JOIN subscription_plan p ON p.id=s.subscription_plan_id WHERE organisation_id=%s ORDER BY s.start_at DESC""",
                self.org,
            ),
        )
        return result

    def finance(self):
        admin = self.scope == "admin"
        cond = "p.currency='INR'"
        args = []
        if not admin:
            cond += " AND p.billing_user_id=%s AND p.simulated"
            args.append(self.uid)
        result = {
            "payments": self.all(
                f"""SELECT p.id::text,'Account '||coalesce(p.billing_user_id::text,'legacy') account,
            p.created_at AS at,coalesce(p.billing_label,'Payment') AS name,(p.amount*100)::bigint AS amount,
            p.payment_method AS method, p.simulated,
            CASE WHEN EXISTS(SELECT FROM refund r LEFT JOIN billing_command b ON b.reviewed_refund_id=r.id
                WHERE r.payment_id=p.id AND (r.status='successful' OR b.decision='Approved'))
            THEN 'Refunded' ELSE initcap(p.status) END AS status FROM payment p WHERE {cond} ORDER BY p.created_at DESC""",
                *args,
            ),
            "refunds": self.all(
                f"""SELECT r.id::text,p.id::text AS payment,r.created_at AS at,
                (r.amount*100)::bigint AS amount,r.reason,coalesce(b.decision,initcap(r.status)) AS status,
                p.simulated FROM refund r JOIN payment p ON p.id=r.payment_id
                LEFT JOIN billing_command b ON b.reviewed_refund_id=r.id WHERE {cond} ORDER BY r.created_at DESC""",
                *args,
            ),
        }
        if not admin:
            result["invoices"] = self.all(
                f"""SELECT i.invoice_number AS id,p.id::text AS payment,
                'Account '||p.billing_user_id AS customer,i.invoice_date AS at,p.billing_label AS name,
                (i.total_amount*100)::bigint AS amount,0 AS tax,'Simulation only · No tax invoice' AS notice
                FROM invoice i JOIN payment p ON p.id=i.payment_id WHERE {cond} ORDER BY i.id DESC""",
                *args,
            )
        if admin or self.scope == "candidate":
            where = "" if admin else "AND c.user_id=%s"
            result["transactions"] = self.all(
                f"""SELECT t.id::text,w.id::text AS wallet,t.created_at AS at,
                coalesce(t.description,initcap(t.transaction_type)) AS name,initcap(t.transaction_type) AS status,
                CASE WHEN t.transaction_type='credit' THEN t.amount ELSE -t.amount END AS delta,
                sum(CASE WHEN t.transaction_type='credit' THEN t.amount ELSE -t.amount END)
                    OVER(PARTITION BY w.id ORDER BY t.created_at,t.id) AS balance FROM wallet_transaction t
                JOIN wallet w ON w.id=t.wallet_id JOIN candidate c ON c.id=w.candidate_id
                WHERE w.currency='INR' {where} ORDER BY t.created_at DESC,t.id DESC""",
                *args,
            )
            if not admin:
                tx = result["transactions"]
                result["wallet"] = {
                    "balance": tx[0]["balance"] if tx else 0,
                    "used": sum(
                        -r["delta"]
                        for r in tx
                        if r["delta"] < 0 and r["name"] != "Refund reversal"
                    ),
                    "unit": 100,
                    "offer": "profile-boost",
                    "benefit": "24-hour profile boost",
                    "cost": 20,
                }
        if admin:
            result.update(
                plans=self.plans(),
                months=[
                    x["month"]
                    for x in self.all("""SELECT to_char(now()-i*interval '1 month','YYYY-MM') AS month
                         FROM generate_series(11,0,-1)i""")
                ],
                subscriptions=self.all("""SELECT s.id::text,o.organisation_name AS name,p.plan_name AS plan,
                    s.end_at AS until,CASE WHEN s.end_at<=now() THEN 'Expired' WHEN s.renewal_cancelled THEN 'Cancelled'
                    ELSE initcap(s.status) END AS status FROM organisation_subscription s
                    JOIN organisation o ON o.id=s.organisation_id JOIN subscription_plan p ON p.id=s.subscription_plan_id
                    ORDER BY s.start_at DESC"""),
                licences=self.all("""SELECT a.id::text,o.organisation_name AS name,l.max_seats AS max,
                    (SELECT count(*) FROM seat_assignment WHERE organisation_licence_id=a.id AND released_at IS NULL) AS used,
                    a.end_at AS until,CASE WHEN a.end_at<=now() THEN 'Expired' ELSE initcap(a.status) END AS status
                    FROM organisation_licence a JOIN organisation o ON o.id=a.organisation_id
                    JOIN licence l ON l.id=a.licence_id ORDER BY a.start_at DESC"""),
            )
        return result

    def read(self):
        data = self.devices()
        if self.scope in ("employer", "recruiter"):
            data.update(self.business())
        if self.scope != "recruiter":
            data.update(self.finance())
        return data
