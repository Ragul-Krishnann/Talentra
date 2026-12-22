
import psycopg2
from faker import Faker
from datetime import datetime, timezone, timedelta
import random

fake = Faker("en_IN")

DB_CONFIG = {
    "host": "localhost",
    "database": "postgres",
    "user": "postgres",
    "password": "Ragul12345",
    "port": "5432"
}

def generate_jobs(count=100):
    connection = psycopg2.connect(**DB_CONFIG)
    cursor = connection.cursor()

    try:
        cursor.execute("SELECT id FROM public.employer")
        employer_ids = [row[0] for row in cursor.fetchall()]

        if not employer_ids:
            print("No employers found!")
            return

        job_types = [
            "permanent", "contract", "apprentice",
            "campus", "consultant", "gig"
        ]

        work_modes = ["onsite", "remote", "hybrid"]

        job_titles = [
            "Python Developer",
            "Java Developer",
            "Frontend Developer",
            "Backend Developer",
            "Data Analyst",
            "Machine Learning Engineer",
            "Software Engineer",
            "Cloud Engineer",
            "DevOps Engineer",
            "Database Administrator"
        ]

        for _ in range(count):
            now = datetime.now(timezone.utc)
            min_salary = random.randint(200000, 800000)
            max_salary = min_salary + random.randint(50000, 400000)

            posted_at = now - timedelta(days=random.randint(0, 30))
            closing_at = posted_at + timedelta(days=30)

            cursor.execute("""
                INSERT INTO public.job
                (employer_id, title, description, job_type,
                 location, work_mode, min_salary, max_salary,
                 currency, posted_at, closing_at, status)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s,
                        'INR', %s, %s, 'open');
            """, (
                random.choice(employer_ids),
                random.choice(job_titles),
                fake.paragraph(nb_sentences=5),
                random.choice(job_types),
                fake.city(),
                random.choice(work_modes),
                min_salary,
                max_salary,
                posted_at,
                closing_at
            ))

        connection.commit()
        print(f"Successfully created {count} synthetic jobs!")

    except Exception as error:
        connection.rollback()
        print("Error:", error)

    finally:
        cursor.close()
        connection.close()


if __name__ == "__main__":
    generate_jobs(100)
