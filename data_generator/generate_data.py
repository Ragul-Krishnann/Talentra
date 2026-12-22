
import psycopg2
from faker import Faker
from datetime import datetime, timezone
import uuid

fake = Faker("en_IN")

DB_CONFIG = {
    "host": "localhost",
    "database": "postgres",
    "user": "postgres",
    "password": "Ragul12345",
    "port": "5432"
}

def generate_candidates(count=100):
    connection = psycopg2.connect(**DB_CONFIG)
    cursor = connection.cursor()

    try:
        for _ in range(count):
            now = datetime.now(timezone.utc)

            email = f"candidate_{uuid.uuid4().hex}@talentra-demo.com"

            cursor.execute("""
                INSERT INTO public.app_user
                (email, password_hash, role, is_active,
                 created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id;
            """, (
                email,
                "SYNTHETIC_NOT_A_REAL_PASSWORD_HASH",
                "candidate",
                True,
                now,
                now
            ))

            user_id = cursor.fetchone()[0]

            cursor.execute("""
                INSERT INTO public.candidate
                (user_id, first_name, last_name, phone,
                 summary, location, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s);
            """, (
                user_id,
                fake.first_name(),
                fake.last_name(),
                fake.numerify("+919#########"),
                fake.sentence(),
                fake.city(),
                now,
                now
            ))

        connection.commit()
        print(f"Successfully created {count} synthetic candidates!")

    except Exception as error:
        connection.rollback()
        print("Error:", error)

    finally:
        cursor.close()
        connection.close()


if __name__ == "__main__":
    generate_candidates(100)
