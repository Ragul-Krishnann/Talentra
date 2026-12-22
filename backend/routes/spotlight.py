"""Opt-in project publishing for existing Talentra accounts."""
from io import BytesIO
from urllib.parse import urlsplit

from flask import Blueprint, request, send_file
from flask_login import current_user, login_required

import db
from utils.auth import audit, roles_required
from utils.errors import ApiError, NotFound

bp = Blueprint("spotlight", __name__, url_prefix="/api/spotlight")
LIMIT = 50 * 1024 * 1024


@bp.get("")
@login_required
def feed():
    uid = current_user.id
    page = max(0, request.args.get("page", 0, type=int))
    term = request.args.get("q", "").strip()[:150]
    tab = request.args.get("tab", "Explore")
    projects = db.fetch_all("""
        WITH visible AS (
          SELECT p.id,p.owner_id,p.title,p.skills,p.description,p.url,p.hire,p.collab,
                 p.owner_id=%(uid)s AS mine,
                 COALESCE(e.company_name, NULLIF(trim(concat_ws(' ',c.first_name,c.last_name)),''),'Creator') AS name,
                 f.viewer IS NOT NULL AS following, s.viewer IS NOT NULL AS saved,
                 (SELECT json_object_agg(kind,message) FROM spotlight_draft d
                  WHERE d.viewer=%(uid)s AND d.project_id=p.id) AS drafts
          FROM spotlight_project p JOIN app_user u ON u.id=p.owner_id AND u.is_active
          LEFT JOIN candidate c ON c.user_id=u.id
          LEFT JOIN employer e ON e.user_id=u.id
          LEFT JOIN spotlight_follow f ON f.viewer=%(uid)s AND f.creator=p.owner_id
          LEFT JOIN spotlight_save s ON s.viewer=%(uid)s AND s.project_id=p.id
        )
        SELECT * FROM visible WHERE
          CASE %(tab)s WHEN 'Following' THEN following WHEN 'Saved' THEN saved
          WHEN 'My projects' THEN mine ELSE true END
          AND strpos(lower(concat_ws(' ',title,skills,name)),lower(%(term)s))>0
        ORDER BY id DESC LIMIT 13 OFFSET %(offset)s
    """, dict(uid=uid,tab=tab,term=term,offset=page*12))
    return dict(projects=projects[:12], more=len(projects)>12)


@bp.get("/<int:pid>/video")
@login_required
def video(pid):
    row = db.fetch_one("""SELECT mime,clip FROM spotlight_project p
        JOIN app_user u ON u.id=p.owner_id AND u.is_active WHERE p.id=%s""", (pid,))
    if not row:
        raise NotFound()
    return send_file(BytesIO(bytes(row["clip"])), mimetype=row["mime"], conditional=True)


@bp.post("")
@roles_required("candidate", "employer")
def publish():
    data = request.form
    values = []
    for field, limit in (("title",90),("skills",180),("description",700),("url",2048)):
        value = data.get(field, "").strip()
        if len(value)>limit or (field in ("title","skills") and not value):
            raise ApiError("Check the " + field + " field.")
        values.append(value)
    if values[-1]:
        try:
            url = urlsplit(values[-1])
            if url.scheme not in ("https","http") or not url.hostname:
                raise ValueError()
        except ValueError:
            raise ApiError("Use an HTTP or HTTPS portfolio link.")
    file = request.files.get("file")
    clip = file.read(LIMIT+1) if file else b""
    if len(clip)>LIMIT:
        raise ApiError("Maximum video size is 50 MB.",413)
    if clip[4:8]==b"ftyp":
        mime = "video/mp4"
    elif clip.startswith(bytes.fromhex("1a45dfa3")) and b"webm" in clip[:128]:
        mime = "video/webm"
    else:
        raise ApiError("Upload MP4 or WebM video.")
    pid = db.fetch_value("""INSERT INTO spotlight_project
        (owner_id,title,skills,description,url,hire,collab,mime,clip)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
        (current_user.id,*values,"hire" in data,"collab" in data,mime,clip))
    audit("CREATE","spotlight_project",pid)
    return dict(id=pid),201


@bp.delete("/<int:pid>")
@login_required
def remove(pid):
    if not db.execute("DELETE FROM spotlight_project WHERE id=%s AND owner_id=%s",
                      (pid,current_user.id)):
        raise NotFound()
    audit("DELETE","spotlight_project",pid)
    return dict(success=True)


@bp.post("/<int:pid>/activity")
@login_required
def activity(pid):
    body = request.get_json()
    if not isinstance(body,dict):
        raise ApiError("Expected an action.")
    action, value = body.get("action"), body.get("value")
    uid = current_user.id
    with db.transaction() as cur:
        cur.execute("""SELECT owner_id,hire,collab FROM spotlight_project p
          JOIN app_user u ON u.id=p.owner_id AND u.is_active WHERE p.id=%s FOR SHARE OF p""",(pid,))
        p = cur.fetchone()
        if not p:
            raise NotFound()
        if action=="save" and isinstance(value,bool):
            cur.execute("INSERT INTO spotlight_save VALUES (%s,%s) ON CONFLICT DO NOTHING" if value
                        else "DELETE FROM spotlight_save WHERE viewer=%s AND project_id=%s",(uid,pid))
        elif action=="follow" and isinstance(value,bool) and uid!=p["owner_id"]:
            cur.execute("INSERT INTO spotlight_follow VALUES (%s,%s) ON CONFLICT DO NOTHING" if value
                        else "DELETE FROM spotlight_follow WHERE viewer=%s AND creator=%s",(uid,p["owner_id"]))
        elif (action in ("Hire","Collaborate") and uid!=p["owner_id"]
              and p["hire" if action=="Hire" else "collab"] and isinstance(value,str)
              and 0<len(value.strip())<=1500):
            cur.execute("""INSERT INTO spotlight_draft VALUES (%s,%s,%s,%s)
                ON CONFLICT (viewer,project_id,kind) DO UPDATE SET message=excluded.message""",
                (uid,pid,action,value.strip()))
        else:
            raise ApiError("Action unavailable.")
    return dict(success=True)
