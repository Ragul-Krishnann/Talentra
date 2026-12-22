
import random
import psycopg2
from psycopg2.extras import execute_values
from faker import Faker

fake = Faker()

DB_CONFIG = {
    "host": "localhost",
    "database": "postgres",
    "user": "postgres",
    "password": "Ragul12345",
    "port": 5432
}

TARGET_APPLICATIONS = 20000
BATCH_SIZE = 1000

STATUSES = [
    "submitted",
    "reviewing",
    "shortlisted",
    "interview",
    "offered",
    "hired",
    "rejected",
    "withdrawn"
]

def main():
    connection = psycopg2.connect(**DB_CONFIG)
    cursor = connection.cursor()

    try:
        cursor.execute("SELECT COUNT(*) FROM application")
        current_count = cursor.fetchone()[0]

        remaining = max(0, TARGET_APPLICATIONS - current_count)

        print(f"Current applications: {current_count}")
        print(f"Applications to generate: {remaining}")

        if remaining == 0:
            print("Target already reached.")
            return

        cursor.execute("SELECT id FROM candidate")
        candidate_ids = [row[0] for row in cursor.fetchall()]

        cursor.execute("SELECT id FROM job")
        job_ids = [row[0] for row in cursor.fetchall()]

        cursor.execute(
            "SELECT candidate_id, job_id FROM application"
        )
        existing_pairs = set(cursor.fetchall())

        total_possible = len(candidate_ids) * len(job_ids)

        if total_possible - len(existing_pairs) < remaining:
            raise ValueError("Not enough unique candidate-job combinations.")

        applications = []

        while len(applications) < remaining:
            candidate_id = random.choice(candidate_ids)
            job_id = random.choice(job_ids)

            pair = (candidate_id, job_id)

            if pair in existing_pairs:
                continue

            existing_pairs.add(pair)

            applications.append((
                candidate_id,
                job_id,
                fake.date_time_between(
                    start_date="-2y",
                    end_date="now"
                ),
                random.choice(STATUSES),
                fake.text(max_nb_chars=200)
            ))

        insert_query = """
            INSERT INTO application
            (candidate_id, job_id, applied_at, status, cover_letter)
            VALUES %s
        """

        for start in range(0, len(applications), BATCH_SIZE):
            batch = applications[start:start + BATCH_SIZE]

            execute_values(
                cursor,
                insert_query,
                batch
            )

            connection.commit()
            print(
                f"Inserted {min(start + BATCH_SIZE, remaining)} "
                f"of {remaining}"
            )

        cursor.execute("SELECT COUNT(*) FROM application")
        final_count = cursor.fetchone()[0]

        print(f"\nFinal application count: {final_count}")

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


if __name__ == "__main__":
    main()
