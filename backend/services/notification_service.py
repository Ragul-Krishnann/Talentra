import db
from utils.validation import paginated, parse_page


def notify(cur, user_id, title, message, ntype):
    cur.execute("INSERT INTO notification (user_id, title, message, notification_type) VALUES (%s,%s,%s,%s)",
                (user_id, title[:200], message, ntype))


def list_for(user_id, args):
    page, size, offset = parse_page(args, 15, 50)
    total = db.fetch_value("SELECT COUNT(*) FROM notification WHERE user_id = %s", (user_id,))
    rows = db.fetch_all(
        "SELECT id, title, message, notification_type, is_read, created_at FROM notification "
        "WHERE user_id = %s ORDER BY created_at DESC, id DESC LIMIT %s OFFSET %s", (user_id, size, offset))
    out = paginated(rows, total, page, size, key="notifications")
    out["unread"] = db.fetch_value("SELECT COUNT(*) FROM notification WHERE user_id = %s AND NOT is_read", (user_id,))
    return out


def mark_read(user_id, notification_id=None):
    if notification_id:
        return db.execute("UPDATE notification SET is_read = TRUE WHERE id = %s AND user_id = %s",
                          (notification_id, user_id))
    return db.execute("UPDATE notification SET is_read = TRUE WHERE user_id = %s AND NOT is_read", (user_id,))
