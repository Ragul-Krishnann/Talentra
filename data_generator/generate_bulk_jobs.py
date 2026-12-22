import psycopg2
import random
from faker import Faker
from datetime import timedelta

fake = Faker("en_IN")

DB_CONFIG = {
    "host": "localhost",
    "database": "postgres",
    "user": "postgres",
    "password": "Ragul12345",
    "port": 5432
}

TARGET_JOBS = 2000
BATCH_SIZE = 500

JOB_TYPES = [
    "gig", "permanent", "contract",
    "apprentice", "campus", "consultant"
]

WORK_MODES = ["onsite", "remote", "hybrid"]

STATUSES = ["draft", "open", "closed", "paused", "filled"]

CURRENCIES = ["INR", "USD", "EUR"]


def main():
    connection = psycopg2.connect(**DB_CONFIG)

    try:
        cursor = connection.cursor()

        cursor.execute("SELECT COUNT(*) FROM job")
        current = cursor.fetchone()[0]

        remaining = max(0, TARGET_JOBS - current)

        print(f"Existing jobs: {current}")
        print(f"New jobs to generate: {remaining}")

        if remaining == 0:
            print("Job target already reached.")
            return

        cursor.execute("SELECT id FROM employer")
        employers = [row[0] for row in cursor.fetchall()]

        records = []

        for _ in range(remaining):
            posted_at = fake.date_time_between(
                start_date="-2y",
                end_date="now"
            )

            closing_at = posted_at + timedelta(
                days=random.randint(15, 120)
            )

            min_salary = random.randint(20000, 100000)
            max_salary = min_salary + random.randint(10000, 100000)

            records.append((
                random.choice(employers),
                fake.job(),
                fake.text(max_nb_chars=500),
                random.choice(JOB_TYPES),
                fake.city(),
                random.choice(WORK_MODES),
                min_salary,
                max_salary,
                random.choice(CURRENCIES),
                posted_at,
                closing_at,
                random.choice(STATUSES)
            ))

        insert_query = """
            INSERT INTO job (
                employer_id, title, description, job_type,
                location, work_mode, min_salary, max_salary,
                currency, posted_at, closing_at, status
            )
            VALUES %s
        """

        from psycopg2.extras import execute_values

        for i in range(0, len(records), BATCH_SIZE):
            batch = records[i:i + BATCH_SIZE]

            execute_values(cursor, insert_query, batch)
            connection.commit()

            print(
                f"Inserted {min(i + BATCH_SIZE, len(records))}"
                f"/{remaining} jobs"
            )

        print("Job generation completed successfully!")

        cursor.close()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


if __name__ == "__main__":
    main()