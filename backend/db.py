"""PostgreSQL access layer: a small connection pool plus query helpers.

All SQL in this project is parameterised (psycopg2 %s placeholders). Values are never
interpolated into SQL strings; the only f-string SQL fragments are column/ORDER BY
names chosen from hard-coded whitelists.
"""
from contextlib import contextmanager

import psycopg2
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool

from config import Config

_pool = None


def _get_pool():
    global _pool
    if _pool is None:
        _pool = ThreadedConnectionPool(
            1, Config.DB_POOL_MAX,
            host=Config.DB_HOST, port=Config.DB_PORT, dbname=Config.DB_NAME,
            user=Config.DB_USER, password=Config.DB_PASSWORD,
            connect_timeout=5, options="-c statement_timeout=15000",
        )
    return _pool


def close_pool():
    global _pool
    if _pool is not None:
        _pool.closeall()
        _pool = None


@contextmanager
def transaction():
    """Yield a dict cursor inside a transaction. Commits on success, rolls back on error."""
    pool = _get_pool()
    conn = pool.getconn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            yield cur
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        pool.putconn(conn)


def fetch_all(sql, params=None):
    with transaction() as cur:
        cur.execute(sql, params or ())
        return cur.fetchall()


def fetch_one(sql, params=None):
    with transaction() as cur:
        cur.execute(sql, params or ())
        return cur.fetchone()


def fetch_value(sql, params=None):
    row = fetch_one(sql, params)
    return next(iter(row.values())) if row else None


def execute(sql, params=None):
    with transaction() as cur:
        cur.execute(sql, params or ())
        return cur.rowcount


def check_connection():
    row = fetch_one("SELECT version() AS version")
    return row["version"]


# Re-export so services can catch DB integrity errors without importing psycopg2.
IntegrityError = psycopg2.IntegrityError
DatabaseError = psycopg2.DatabaseError
