from flask import Blueprint, request
from flask_login import current_user, login_required
import db
from utils.errors import ApiError, NotFound, Conflict
from services.notification_service import notify

bp = Blueprint("interactions", __name__, url_prefix="/api")


def payload():
    data = request.get_json()
    if not isinstance(data, dict):
        raise ApiError("Invalid request.")
    return data


@bp.post("/spotlight/<int:pid>/requests")
@login_required
def send(pid):
    data = payload()
    kind, message = data.get("kind"), data.get("message")
    if kind not in ("Hire", "Collaborate") or not isinstance(message, str) or not 0 < len(message.strip()) <= 1500:
        raise ApiError("Write a message of up to 1,500 characters.")
    uid = current_user.id
    with db.transaction() as cur:
        cur.execute("""SELECT p.* FROM (SELECT owner_id,title,hire,collab FROM spotlight_project
                     WHERE id=%s FOR SHARE) p JOIN app_user u ON u.id=p.owner_id AND u.is_active""", (pid,))
        p = cur.fetchone()
        if not p or p["owner_id"] == uid or not p["hire" if kind == "Hire" else "collab"]:
            raise ApiError("This project is unavailable for this request.", 403)
        cur.execute("""INSERT INTO spotlight_request(sender,project_id,kind,message)
                       VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id""",
                    (uid,pid,kind,message.strip()))
        if not cur.fetchone():
            raise Conflict("Already sent. Check Sent for the response.")
        cur.execute("DELETE FROM spotlight_draft WHERE viewer=%s AND project_id=%s AND kind=%s",
                    (uid,pid,kind))
        notify(cur,p["owner_id"],"New Spotlight request",p["title"]+" · Open Spotlight → Inbox.","spotlight")
    return {"success": True}, 201


@bp.get("/spotlight/requests")
@login_required
def requests():
    uid = current_user.id
    rows = db.fetch_all("""SELECT r.id,r.project_id,r.kind,r.message,r.status,r.created_at,r.responded_at,
        p.title, u.id AS peer_id, r.sender=%(uid)s AS sent,
        coalesce(e.company_name,nullif(trim(concat_ws(' ',c.first_name,c.last_name)), ''),
          nullif(trim(concat_ws(' ',a.first_name,a.last_name)),''),u.role::text) AS name,
        u.role
        FROM spotlight_request r JOIN spotlight_project p ON p.id=r.project_id
        JOIN app_user u ON u.id=CASE WHEN r.sender=%(uid)s THEN p.owner_id ELSE r.sender END
        LEFT JOIN candidate c ON c.user_id=u.id LEFT JOIN employer e ON e.user_id=u.id
        LEFT JOIN recruiter a ON a.user_id=u.id
        WHERE r.sender=%(uid)s OR p.owner_id=%(uid)s ORDER BY r.id DESC""",{"uid":uid})
    return {"requests":rows}


@bp.post("/spotlight/requests/<int:rid>")
@login_required
def respond(rid):
    status = payload().get("status")
    if status not in ("accepted","rejected"):
        raise ApiError("Choose Accept or Reject.")
    with db.transaction() as cur:
        cur.execute("""UPDATE spotlight_request r SET status=%s,responded_at=now()
            FROM spotlight_project p WHERE r.id=%s AND r.project_id=p.id
            AND p.owner_id=%s AND r.status='pending' RETURNING r.sender,p.title""",
            (status,rid,current_user.id))
        result = cur.fetchone()
        if not result:
            raise NotFound("Request unavailable or already answered.")
        notify(cur,result["sender"],"Spotlight request "+status,result["title"]+" · Open Spotlight → Sent.","spotlight")
    return {"success":True}


@bp.route("/discovery/<kind>", methods=["GET","POST"])
@login_required
def choices(kind):
    uid = current_user.id
    if kind not in ("job","candidate","application") or (
        kind == "candidate" and current_user.role != "recruiter" or
        kind == "application" and current_user.role != "employer"):
        raise ApiError("Invalid card type.",403)
    if request.method == "GET":
        ids = request.args.getlist("id",type=int)
        if len(ids)>100:
            raise ApiError("Too many cards.")
        return {"decisions":db.fetch_all("""SELECT target_id,choice FROM discovery_decision
            WHERE viewer=%s AND kind=%s AND target_id=ANY(%s) ORDER BY updated_at""",(uid,kind,ids))}
    data = payload()
    target, choice = data.get("id"),data.get("choice")
    if type(target) is not int or choice not in ("pass","pick","later","clear"):
        raise ApiError("Invalid decision.")
    if kind=="application":
        visible=db.fetch_value("""SELECT 1 FROM application a JOIN job j ON j.id=a.job_id
            JOIN employer e ON e.id=j.employer_id WHERE a.id=%s AND e.user_id=%s""",(target,uid))
    elif kind=="candidate":
        visible=db.fetch_value("SELECT 1 FROM candidate WHERE id=%s",(target,))
    else:
        visible=db.fetch_value("SELECT 1 FROM job WHERE id=%s AND status='open'",(target,))
    if not visible:
        raise NotFound()
    if choice=="clear":
        db.execute("DELETE FROM discovery_decision WHERE viewer=%s AND kind=%s AND target_id=%s",(uid,kind,target))
    else:
        db.execute("""INSERT INTO discovery_decision(viewer,kind,target_id,choice) VALUES(%s,%s,%s,%s)
            ON CONFLICT(viewer,kind,target_id) DO UPDATE SET choice=excluded.choice,updated_at=now()""",
            (uid,kind,target,choice))
    return {"success":True}
