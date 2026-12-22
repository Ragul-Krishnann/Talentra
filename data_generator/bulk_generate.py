import psycopg2
from faker import Faker
import random

fake = Faker("en_IN")

DB_CONFIG = {
    "host": "localhost",
    "database": "postgres",
    "user": "postgres",
    "password": "Ragul12345",
    "port": 5432
}

TARGET_CANDIDATES = 10000
TARGET_EMPLOYERS = 500

def generate_candidates(cursor, connection):
    cursor.execute("SELECT COUNT(*) FROM candidate")
    current = cursor.fetchone()[0]

    remaining = max(0, TARGET_CANDIDATES - current)
    print(f"Existing candidates: {current}")
    print(f"New candidates to generate: {remaining}")

    for _ in range(remaining):
        email = fake.unique.email()

        cursor.execute("""
            INSERT INTO app_user
                (email, password_hash, role, is_active)
            VALUES (%s, %s, 'candidate', TRUE)
            RETURNING id
        """, (email, "SYNTHETIC_NOT_A_REAL_PASSWORD_HASH"))

        user_id = cursor.fetchone()[0]

        cursor.execute("""
            INSERT INTO candidate
                (user_id, first_name, last_name, phone, summary, location)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            user_id,
            fake.first_name(),
            fake.last_name(),
            fake.phone_number()[:20],
            fake.text(max_nb_chars=200),
            fake.city()
        ))

        if _ % 500 == 0:
            connection.commit()
            print(f"Candidates processed: {_}")

    connection.commit()
    print("Candidate generation completed.")


def generate_employers(cursor, connection):
    cursor.execute("SELECT COUNT(*) FROM employer")
    current = cursor.fetchone()[0]

    remaining = max(0, TARGET_EMPLOYERS - current)
    print(f"Existing employers: {current}")
    print(f"New employers to generate: {remaining}")

    for i in range(remaining):
        email = fake.unique.company_email()

        cursor.execute("""
            INSERT INTO app_user
                (email, password_hash, role, is_active)
            VALUES (%s, %s, 'employer', TRUE)
            RETURNING id
        """, (email, "SYNTHETIC_NOT_A_REAL_PASSWORD_HASH"))

        user_id = cursor.fetchone()[0]

        cursor.execute("""
            INSERT INTO employer
                (user_id, company_name, industry, website,
                 location, verification_status)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            user_id,
            fake.company(),
            random.choice([
                "IT", "Finance", "Healthcare",
                "Education", "Manufacturing"
            ]),
            fake.url(),
            fake.city(),
            "verified"
        ))

        if i % 100 == 0:
            connection.commit()
            print(f"Employers processed: {i}")

    connection.commit()
    print("Employer generation completed.")


def main():
    connection = psycopg2.connect(**DB_CONFIG)

    try:
        cursor = connection.cursor()

        generate_candidates(cursor, connection)
        generate_employers(cursor, connection)

        cursor.close()
        print("Bulk generation completed successfully.")

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


if __name__ == "__main__":
    main()