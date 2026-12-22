import psycopg2
import random
from faker import Faker
from psycopg2.extras import execute_values
from datetime import date

fake = Faker("en_IN")

DB_CONFIG = {
    "host": "localhost",
    "database": "postgres",
    "user": "postgres",
    "password": "Ragul12345",
    "port": 5432
}

TARGET_EDUCATION = 10000
TARGET_EXPERIENCE = 10000
TARGET_SKILLS = 50000

BATCH_SIZE = 1000


def insert_batches(cursor, connection, query, records):
    for i in range(0, len(records), BATCH_SIZE):
        batch = records[i:i + BATCH_SIZE]
        execute_values(cursor, query, batch)
        connection.commit()
        print(f"Inserted {min(i + BATCH_SIZE, len(records))}/{len(records)}")


def generate_education(cursor, connection, candidates):
    cursor.execute("SELECT COUNT(*) FROM education")
    current = cursor.fetchone()[0]

    remaining = max(0, TARGET_EDUCATION - current)

    print(f"\nEducation records to generate: {remaining}")

    records = []

    degrees = [
        "Bachelor's Degree",
        "Master's Degree",
        "Diploma",
        "PhD",
        "Associate Degree"
    ]

    for _ in range(remaining):
        start = fake.date_between(start_date="-15y", end_date="-2y")
        end = fake.date_between(
            start_date=start,
            end_date="today"
        )

        records.append((
            random.choice(candidates),
            fake.company() + " University",
            random.choice(degrees),
            random.choice([
                "Computer Science",
                "Information Technology",
                "Electronics",
                "Data Science",
                "Business Administration"
            ]),
            start,
            end,
            random.choice(["A", "B", "A+", "B+", "85%", "90%"])
        ))

    insert_batches(
        cursor,
        connection,
        """
        INSERT INTO education
        (candidate_id, institution_name, degree, field_of_study,
         start_date, end_date, grade)
        VALUES %s
        """,
        records
    )


def generate_experience(cursor, connection, candidates):
    cursor.execute("SELECT COUNT(*) FROM experience")
    current = cursor.fetchone()[0]

    remaining = max(0, TARGET_EXPERIENCE - current)

    print(f"\nExperience records to generate: {remaining}")

    records = []

    employment_types = [
        "full_time",
        "part_time",
        "contract",
        "internship"
    ]

    for _ in range(remaining):
        start = fake.date_between(start_date="-10y", end_date="-1y")

        end = (
            fake.date_between(start_date=start, end_date="today")
            if random.random() > 0.2
            else None
        )

        records.append((
            random.choice(candidates),
            fake.company(),
            fake.job(),
            random.choice(employment_types),
            start,
            end,
            fake.text(max_nb_chars=150)
        ))

    insert_batches(
        cursor,
        connection,
        """
        INSERT INTO experience
        (candidate_id, company_name, job_title, employment_type,
         start_date, end_date, description)
        VALUES %s
        """,
        records
    )


def generate_candidate_skills(cursor, connection, candidates, skills):
    cursor.execute("SELECT COUNT(*) FROM candidate_skill")
    current = cursor.fetchone()[0]

    remaining = max(0, TARGET_SKILLS - current)

    print(f"\nCandidate skills to generate: {remaining}")

    cursor.execute("""
        SELECT candidate_id, skill_id
        FROM candidate_skill
    """)

    existing = set(cursor.fetchall())

    available = [
        (candidate_id, skill_id)
        for candidate_id in candidates
        for skill_id in skills
        if (candidate_id, skill_id) not in existing
    ]

    if remaining > len(available):
        raise ValueError("Not enough unique candidate-skill combinations.")

    selected = random.sample(available, remaining)

    records = [
        (
            candidate_id,
            skill_id,
            random.choice([
                "beginner",
                "intermediate",
                "advanced",
                "expert"
            ]),
            round(random.uniform(0, 15), 1)
        )
        for candidate_id, skill_id in selected
    ]

    insert_batches(
        cursor,
        connection,
        """
        INSERT INTO candidate_skill
        (candidate_id, skill_id, proficiency_level, years_of_experience)
        VALUES %s
        ON CONFLICT DO NOTHING
        """,
        records
    )


def main():
    connection = psycopg2.connect(**DB_CONFIG)

    try:
        cursor = connection.cursor()

        cursor.execute("SELECT id FROM candidate")
        candidates = [row[0] for row in cursor.fetchall()]

        cursor.execute("SELECT id FROM skill")
        skills = [row[0] for row in cursor.fetchall()]

        print("Starting candidate detail generation...")

        generate_education(cursor, connection, candidates)
        generate_experience(cursor, connection, candidates)
        generate_candidate_skills(
            cursor, connection, candidates, skills
        )

        print("\nAll candidate details generated successfully!")

        cursor.close()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


if __name__ == "__main__":
    main()