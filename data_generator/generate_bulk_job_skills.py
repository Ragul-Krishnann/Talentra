
import random
import psycopg2
from psycopg2.extras import execute_values

DB_CONFIG = {
    "host": "localhost",
    "database": "postgres",
    "user": "postgres",
    "password": "Ragul12345",
    "port": 5432
}

TARGET_JOB_SKILLS = 8000
BATCH_SIZE = 1000

def main():
    connection = psycopg2.connect(**DB_CONFIG)
    cursor = connection.cursor()

    cursor.execute("SELECT id FROM job ORDER BY id")
    job_ids = [row[0] for row in cursor.fetchall()]

    cursor.execute("SELECT id FROM skill ORDER BY id")
    skill_ids = [row[0] for row in cursor.fetchall()]

    cursor.execute("SELECT job_id, skill_id FROM job_skill")
    existing = set(cursor.fetchall())

    print("Current job skills:", len(existing))

    remaining = TARGET_JOB_SKILLS - len(existing)

    if remaining <= 0:
        print("Target already reached.")
        return

    if remaining > len(job_ids) * len(skill_ids) - len(existing):
        raise ValueError("Not enough unique job-skill combinations.")

    new_records = []

    while len(new_records) < remaining:
        job_id = random.choice(job_ids)
        skill_id = random.choice(skill_ids)
        pair = (job_id, skill_id)

        if pair not in existing:
            existing.add(pair)
            is_required = random.choice([True, True, True, False])
            new_records.append((job_id, skill_id, is_required))

    for start in range(0, len(new_records), BATCH_SIZE):
        batch = new_records[start:start + BATCH_SIZE]

        execute_values(
            cursor,
            """
            INSERT INTO job_skill (job_id, skill_id, is_required)
            VALUES %s
            """,
            batch
        )

        connection.commit()
        print(
            f"Inserted {min(start + BATCH_SIZE, remaining)} "
            f"of {remaining}"
        )

    cursor.execute("SELECT COUNT(*) FROM job_skill")
    print("Final job_skill count:", cursor.fetchone()[0])

    cursor.close()
    connection.close()


if __name__ == "__main__":
    main()
