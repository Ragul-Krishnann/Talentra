
"""Read-only database explorer APIs for Talentra administrators."""

from flask import Blueprint, jsonify
from utils.auth import ADMIN_ROLES, roles_required
import db

database_explorer_bp = Blueprint(
    "database_explorer",
    __name__,
    url_prefix="/api/admin/database"
)

only_admin = roles_required(*ADMIN_ROLES)


@database_explorer_bp.get("/overview")
@only_admin
def overview():
    result = db.fetch_one("""
        SELECT
            current_database() AS database_name,
            current_setting('server_version') AS server_version,
            pg_size_pretty(pg_database_size(current_database())) AS database_size,
            (
                SELECT COUNT(*)
                FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_type = 'BASE TABLE'
            ) AS table_count,
            (
                SELECT COALESCE(SUM(GREATEST(c.reltuples, 0)), 0)::bigint
                FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public'
                  AND c.relkind IN ('r', 'p')
            ) AS estimated_total_rows
    """)

    return jsonify(success=True, overview=dict(result))


@database_explorer_bp.get("/tables")
@only_admin
def tables():
    result = db.fetch_all("""
        SELECT
            c.relname AS table_name,
            GREATEST(c.reltuples, 0)::bigint AS estimated_rows,
            (
                SELECT COUNT(*)
                FROM information_schema.columns col
                WHERE col.table_schema = n.nspname
                  AND col.table_name = c.relname
            ) AS column_count,
            pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
        ORDER BY c.relname
    """)

    return jsonify(
        success=True,
        tables=[dict(row) for row in result]
    )


@database_explorer_bp.get("/relationships")
@only_admin
def relationships():
    result = db.fetch_all("""
        SELECT
            source_table.relname AS source_table,
            source_column.attname AS source_column,
            target_table.relname AS target_table,
            target_column.attname AS target_column,
            constraint_info.conname AS constraint_name
        FROM pg_constraint constraint_info
        JOIN pg_class source_table
            ON source_table.oid = constraint_info.conrelid
        JOIN pg_namespace source_schema
            ON source_schema.oid = source_table.relnamespace
        JOIN pg_class target_table
            ON target_table.oid = constraint_info.confrelid
        JOIN LATERAL unnest(constraint_info.conkey)
            WITH ORDINALITY AS source_keys(attnum, position)
            ON TRUE
        JOIN LATERAL unnest(constraint_info.confkey)
            WITH ORDINALITY AS target_keys(attnum, position)
            ON target_keys.position = source_keys.position
        JOIN pg_attribute source_column
            ON source_column.attrelid = source_table.oid
           AND source_column.attnum = source_keys.attnum
        JOIN pg_attribute target_column
            ON target_column.attrelid = target_table.oid
           AND target_column.attnum = target_keys.attnum
        WHERE constraint_info.contype = 'f'
          AND source_schema.nspname = 'public'
        ORDER BY source_table.relname, constraint_info.conname,
                 source_keys.position
    """)

    return jsonify(
        success=True,
        relationships=[dict(row) for row in result]
    )


@database_explorer_bp.get("/tables/<string:table_name>")
@only_admin
def table_details(table_name):
    table_exists = db.fetch_one("""
        SELECT c.oid
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = %s
          AND c.relkind IN ('r', 'p')
    """, (table_name,))

    if not table_exists:
        return jsonify(success=False, message="Table not found."), 404

    columns = db.fetch_all("""
        SELECT
            column_name,
            data_type,
            udt_name,
            is_nullable,
            column_default,
            ordinal_position
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = %s
        ORDER BY ordinal_position
    """, (table_name,))

    constraints = db.fetch_all("""
        SELECT
            constraint_info.conname AS constraint_name,
            constraint_info.contype AS constraint_type,
            pg_get_constraintdef(constraint_info.oid) AS definition
        FROM pg_constraint constraint_info
        JOIN pg_class table_info
            ON table_info.oid = constraint_info.conrelid
        JOIN pg_namespace schema_info
            ON schema_info.oid = table_info.relnamespace
        WHERE schema_info.nspname = 'public'
          AND table_info.relname = %s
        ORDER BY constraint_info.contype, constraint_info.conname
    """, (table_name,))

    return jsonify(
        success=True,
        table_name=table_name,
        columns=[dict(row) for row in columns],
        constraints=[dict(row) for row in constraints]
    )
