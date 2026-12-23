"""One private thread per pair of active Talentra accounts."""
from flask import Blueprint, request
from flask_login import current_user, login_required

import db
from utils.errors import ApiError, NotFound

bp = Blueprint("messaging", __name__, url_prefix="/api/messages")

PEOPLE = """
    SELECT u.id, u.role, coalesce(nullif(trim(e.company_name),''),
        nullif(trim(concat_ws(' ',c.first_name,c.last_name)), ''),
        nullif(trim(concat_ws(' ',r.first_name,r.last_name)), ''),
        concat(initcap(u.role::text),' #',u.id)) AS name
    FROM app_user u
    LEFT JOIN candidate c ON c.user_id=u.id
    LEFT JOIN employer e ON e.user_id=u.id
    LEFT JOIN recruiter r ON r.user_id=u.id
    WHERE u.is_active AND u.id<>%(me)s
"""


@bp.get("")
@login_required
def inbox():
    args = {"me": current_user.id, "q": request.args.get("q","").strip()[:100]}
    if args["q"]:
        rows = db.fetch_all(f"""SELECT * FROM ({PEOPLE}) people
            WHERE strpos(lower(name),lower(%(q)s))>0
            ORDER BY name,id LIMIT 30""", args)
    else:
        rows = db.fetch_all(f"""
            WITH mine AS (
                SELECT id, sent_at, sender_id, recipient_id, left(body,100) AS preview,
                    read_at, CASE WHEN sender_id=%(me)s THEN recipient_id ELSE sender_id END AS peer
                FROM talentra_direct_message
                WHERE sender_id=%(me)s OR recipient_id=%(me)s
            ), recent AS (
                SELECT DISTINCT ON(peer) peer, sent_at, preview,
                    count(*) FILTER(WHERE recipient_id=%(me)s AND read_at IS NULL)
                    OVER (PARTITION BY peer) AS unread
                FROM mine ORDER BY peer,id DESC
            ), accepted AS (
                SELECT CASE WHEN s.sender=%(me)s THEN p.owner_id ELSE s.sender END AS peer,
                       max(s.responded_at) AS accepted_at
                FROM spotlight_request s JOIN spotlight_project p ON p.id=s.project_id
                WHERE s.status='accepted' AND (s.sender=%(me)s OR p.owner_id=%(me)s)
                GROUP BY 1
            )
            SELECT person.*,recent.preview,coalesce(unread,0) AS unread,
                   greatest(sent_at,accepted_at) AS updated
            FROM recent FULL JOIN accepted USING(peer)
            JOIN ({PEOPLE}) person ON person.id=coalesce(recent.peer,accepted.peer)
            ORDER BY updated DESC,person.id""", args)
    return {"people": rows}


@bp.route("/<int:peer>", methods=["GET","POST"])
@login_required
def thread(peer):
    uid = current_user.id
    args = {"me": uid, "peer": peer}
    person = db.fetch_one(PEOPLE+" AND u.id=%(peer)s", args)
    if not person:
        raise NotFound("This account is unavailable.")
    if request.method == "POST":
        data = request.get_json()
        body = data.get("body") if isinstance(data, dict) else None
        if not isinstance(body,str) or not 0 < len(body.strip()) <= 4000 or chr(0) in body:
            raise ApiError("Enter a message of up to 4,000 characters.")
        mid = db.fetch_value("""INSERT INTO talentra_direct_message(sender_id,recipient_id,body)
                               VALUES (%s,%s,%s) RETURNING id""", (uid,peer,body.strip()))
        return {"id":mid},201
    args["before"] = request.args.get("before",type=int)
    rows = db.fetch_all("""
        SELECT id,body,sent_at,read_at,sender_id=%(me)s AS mine
        FROM talentra_direct_message
        WHERE ((sender_id=%(me)s AND recipient_id=%(peer)s)
            OR (recipient_id=%(me)s AND sender_id=%(peer)s))
          AND (%(before)s IS NULL OR id < %(before)s)
        ORDER BY id DESC LIMIT 51""", args)
    return {"person":person,"messages":rows[:50][::-1],"more":len(rows)>50}


@bp.post("/<int:peer>/read")
@login_required
def read(peer):
    body = request.get_json()
    through = body.get("through") if isinstance(body,dict) else None
    if type(through) is not int:
        raise ApiError("Missing message ID.")
    db.execute("""UPDATE talentra_direct_message SET read_at=now()
                  WHERE recipient_id=%s AND sender_id=%s AND id<=%s AND read_at IS NULL""",
               (current_user.id,peer,through))
    return {"success":True}
