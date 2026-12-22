# Talentra – Database Technical Documentation

## 1. Project Overview

Talentra is a recruitment and job-management platform designed to connect candidates, employers, recruiters and consultants.

The database is developed using PostgreSQL 19 and stores information related to user accounts, candidate profiles, employers, job postings, applications, skills, education, experience, subscriptions, payments, notifications and other platform operations.

### 1.1 Database Information

| Property | Value |
|---|---|
| Project | Talentra |
| DBMS | PostgreSQL 19 |
| Active Database | postgres |
| Schema | public |
| Total Tables | 56 |
| Foreign Key Relationships | 73 |
| Database Size | Approximately 42 MB |
| Total Candidates | 10,000 |
| Total Employers | 500 |
| Total Jobs | 2,000 |
| Total Applications | 20,000 |

### 1.2 Project Objectives

- Maintain structured recruitment-related information.
- Manage candidate profiles and professional details.
- Store employer and job-posting information.
- Track job applications and their statuses.
- Maintain relationships using primary and foreign keys.
- Prevent invalid and duplicate records.
- Improve data retrieval through indexes.
- Evaluate database performance and integrity.

---

## 2. Database Table Structure

The Talentra database contains 56 tables organized into functional modules.

### 2.1 User and Account Management

1. `app_user`
2. `user_device`
3. `user_preference`
4. `user_session`

### 2.2 Candidate Management

1. `candidate`
2. `candidate_activity`
3. `candidate_block`
4. `candidate_skill`
5. `education`
6. `experience`
7. `language`
8. `profile_view`

### 2.3 Employer and Recruitment Management

1. `employer`
2. `recruiter`
3. `consultant`
4. `consultant_request`
5. `job`
6. `job_assignment`
7. `application`
8. `job_category`
9. `job_search_history`
10. `job_skill`
11. `skill`
12. `work_mode`
13. `sourced_candidate`
14. `sourcing_request`

### 2.4 Gig Management

1. `gig_application`
2. `gig_favourite`
3. `gig_fulfilment`
4. `gig_rating`
5. `gig_request`
6. `gig_worker_profile`

### 2.5 Organisation and Subscription Management

1. `organisation`
2. `organisation_licence`
3. `organisation_member`
4. `organisation_subscription`
5. `licence`
6. `subscription_plan`
7. `seat_assignment`

### 2.6 Financial Management

1. `invoice`
2. `payment`
3. `refund`
4. `wallet`
5. `wallet_transaction`

### 2.7 Community and Support

1. `community_post`
2. `community_comment`
3. `community_reaction`
4. `support_ticket`
5. `support_ticket_message`
6. `faq`

### 2.8 Notifications and System Management

1. `notification`
2. `notification_preference`
3. `audit_log`
4. `error_log`
5. `analytics_daily_summary`
6. `ui_translation`

**Total: 56 database tables.**

---

## 3. Database Relationships and Constraints

The Talentra database follows relational database principles to maintain consistency between tables.

### 3.1 Primary Keys

Primary keys uniquely identify records in each table.

Examples:

- `app_user.id`
- `candidate.id`
- `employer.id`
- `job.id`
- `application.id`

### 3.2 Foreign Keys

Foreign keys connect related tables and maintain referential integrity.

Examples:

- `candidate.user_id` references `app_user.id`.
- `employer.user_id` references `app_user.id`.
- `job.employer_id` references `employer.id`.
- `application.candidate_id` references `candidate.id`.
- `application.job_id` references `job.id`.
- `candidate_skill.candidate_id` references `candidate.id`.
- `candidate_skill.skill_id` references `skill.id`.

The database contains 73 foreign-key relationships.

### 3.3 Database Constraints

The database uses:

- PRIMARY KEY constraints to identify records.
- FOREIGN KEY constraints to maintain relationships.
- UNIQUE constraints to prevent duplicate records.
- NOT NULL constraints to enforce mandatory fields.
- CHECK constraints to validate permitted values and ranges.

Important examples include:

- Preventing duplicate applications from the same candidate for the same job.
- Preventing duplicate candidate-skill combinations.
- Preventing duplicate job-skill combinations.
- Ensuring salary ranges are valid.
- Ensuring education and experience date ranges are valid.
- Preventing negative years of skill experience.

### 3.4 Relationship Validation

| Validation | Invalid Records |
|---|---:|
| Candidates without users | 0 |
| Jobs without employers | 0 |
| Applications without candidates | 0 |
| Applications without jobs | 0 |

---

## 4. Data Generation and Dataset Statistics

### 4.1 Data Generation Methodology

Python-based scripts were developed to populate the database with synthetic data.

The following libraries were used:

- **Faker:** Generates synthetic names, companies, institutions and other sample information.
- **psycopg2:** Connects Python scripts to PostgreSQL and performs database operations.

The bulk generation process included:

1. Generating candidate and user accounts.
2. Generating employer records.
3. Generating candidate education and experience records.
4. Generating candidate-skill mappings.
5. Generating job postings.
6. Generating job applications.
7. Generating job-skill mappings.

Existing test records were retained while additional records were inserted.

### 4.2 Final Core Dataset Statistics

| Table | Total Records |
|---|---:|
| app_user | 10,506 |
| candidate | 10,000 |
| employer | 500 |
| job | 2,000 |
| application | 20,000 |
| candidate_skill | 50,038 |
| education | 13,730 |
| experience | 13,732 |
| job_skill | 8,000 |
| skill | 20 |

### 4.3 Dataset Characteristics

- 10,000 candidate profiles.
- 500 employer records.
- 2,000 job postings.
- 20,000 job applications.
- 50,038 candidate-skill mappings.
- 8,000 job-skill mappings.
- All 20 available skills used in job-skill mappings.
- 10,000 candidates have education records.
- 10,000 candidates have experience records.
- 10,000 candidates have skill records.

### 4.4 Application Status Distribution

| Application Status | Records |
|---|---:|
| submitted | 2,670 |
| reviewing | 2,546 |
| shortlisted | 2,525 |
| interview | 2,522 |
| offered | 2,481 |
| hired | 2,404 |
| rejected | 2,392 |
| withdrawn | 2,460 |
| **Total** | **20,000** |

### 4.5 Synthetic Data Disclaimer

The bulk-generated records are synthetic test data created for development, database validation and performance evaluation. They do not represent verified real-world candidates, qualifications, employers or employment histories.

---

## 5. Database Validation and Data Integrity

Several SQL queries were executed to verify the correctness and consistency of the database.

### 5.1 Referential Integrity Checks

The following checks were performed:

- Candidates without corresponding users.
- Jobs without valid employers.
- Applications without valid candidates.
- Applications without valid jobs.

All four checks returned zero invalid records.

### 5.2 Candidate Profile Completeness

| Validation | Result |
|---|---:|
| Total Candidates | 10,000 |
| Candidates with Education | 10,000 |
| Candidates with Experience | 10,000 |
| Candidates with Skills | 10,000 |

All candidate profiles have at least one education record, experience record and skill record.

### 5.3 Duplicate Record Checks

The following duplicate checks were performed:

| Check | Duplicate Records |
|---|---:|
| Duplicate candidate-job applications | 0 |
| Duplicate job-skill combinations | 0 |
| Duplicate candidate-skill combinations | 0 |

### 5.4 Data Consistency Checks

| Validation | Invalid Records |
|---|---:|
| Education date errors | 0 |
| Experience date errors | 0 |
| Negative skill experience | 0 |
| Invalid job salary ranges | 0 |

These checks confirmed that the tested records satisfied the corresponding validation rules.

---

## 6. Database Indexing

Indexes were inspected and evaluated to understand how PostgreSQL retrieves records efficiently.

### 6.1 Important Indexes

**Application Table**
- `idx_application_candidate_status`
- `idx_application_job`
- `idx_application_job_status`
- `idx_application_status`
- `unique_candidate_application`

**Candidate Table**
- `candidate_pkey`
- `candidate_user_id_key`

**Candidate Skill Table**
- `idx_candidate_skill_candidate`
- `idx_candidate_skill_lookup`
- `unique_candidate_skill`

**Job Table**
- `idx_job_employer`
- `idx_job_posted_at`
- `idx_job_status`
- `idx_job_status_location`
- `idx_job_type_work_mode`

**Education and Experience Tables**
- `idx_education_candidate`
- `idx_experience_candidate`

### 6.2 Index Evaluation

Index usage statistics were inspected using PostgreSQL system views.

Several indexes showed high usage, especially on candidate, candidate-skill, job, education and experience tables.

Some indexes had zero recorded scans during the observation period. This does not automatically mean that an index is unnecessary or defective.

No indexes were dropped or modified during the evaluation.

### 6.3 Database Statistics

The `ANALYZE` command was executed to refresh PostgreSQL statistics used by the query planner.

---

## 7. Query Performance Evaluation

Query performance was evaluated using PostgreSQL's:

`EXPLAIN (ANALYZE, BUFFERS)`

This command provides execution plans, actual execution times and buffer activity.

Eight representative queries were tested.

### 7.1 Applications by Job

Retrieved applications associated with a particular job, including candidate and job details.

- Used job and application indexes.
- Used candidate primary-key lookups.
- Returned 9 records.
- Execution time: 0.132 ms.

### 7.2 Candidate Application History

Retrieved a candidate's application history with job details.

- Used `idx_application_candidate_status`.
- Used job primary-key lookups.
- Returned 13 records.
- Execution time: 0.090 ms.

### 7.3 Job Search by Status and Location

Retrieved jobs matching a specified status and location.

- Used `idx_job_status_location`.
- Returned 4 records for the tested location.
- Execution time: 0.105 ms.

### 7.4 Applications by Status

Retrieved the latest 20 applications with a specified status.

- Used `idx_application_status`.
- Used a top-N heapsort operation.
- Returned 20 records.
- Execution time: 1.522 ms.

### 7.5 Applications by Candidate

Retrieved applications associated with a particular candidate.

- Used `idx_application_candidate_status`.
- Returned 13 records.
- Execution time: 2.420 ms.

### 7.6 Candidate Skill Lookup

Retrieved candidates associated with a particular skill and ordered by experience.

- Used `idx_candidate_skill_lookup`.
- Found 2,486 matching records.
- Returned the top 20 records.
- Execution time: 31.282 ms.

### 7.7 Employer Job Lookup

Retrieved job postings associated with a particular employer.

- Used `idx_job_employer`.
- Returned 2 records.
- Execution time: 1.123 ms.

### 7.8 Job Type and Work Mode Search

Retrieved jobs matching a particular job type and work mode.

- Used `idx_job_type_work_mode`.
- Returned 105 records.
- Execution time: 6.448 ms.

### 7.9 Performance Summary

| Query | Execution Time |
|---|---:|
| Applications by Job | 0.132 ms |
| Candidate Application History | 0.090 ms |
| Job Search by Status and Location | 0.105 ms |
| Applications by Status | 1.522 ms |
| Applications by Candidate | 2.420 ms |
| Candidate Skill Lookup | 31.282 ms |
| Employer Job Lookup | 1.123 ms |
| Job Type and Work Mode Search | 6.448 ms |

**Note:** These are individual execution measurements from the development environment. They are not formal benchmark results and may vary depending on caching, system load and database conditions.

---

## 8. Database Health and Final Verification

### 8.1 Database Health Check

PostgreSQL database activity statistics were inspected.

| Metric | Observed Value |
|---|---:|
| Active Connections | 2 |
| Committed Transactions | 5,542 |
| Rolled-back Transactions | 30 |
| Deadlocks | 0 |
| Conflicts | 0 |

No deadlocks or conflicts were recorded in the inspected statistics.

### 8.2 Final Database Verification

The following checks were completed:

| Verification | Result |
|---|---|
| Total public tables | 56 |
| Foreign-key relationships | 73 |
| Core table record counts | Verified |
| Candidate profile completeness | Verified |
| Referential integrity | Verified |
| Duplicate checks | Passed |
| Data consistency checks | Passed |
| Index inspection | Completed |
| Query performance evaluation | Completed |
| PostgreSQL statistics updated | Completed |

### 8.3 Database Size

The final observed database size was approximately **42 MB**.

---

## 9. Conclusion

The Talentra PostgreSQL database was populated with synthetic data and evaluated through a series of database validation and performance-testing activities.

The work included:

- Inspection of all 56 database tables.
- Examination of 73 foreign-key relationships.
- Bulk generation of candidate, employer, job and application records.
- Validation of candidate profile completeness.
- Verification of primary keys, foreign keys and uniqueness constraints.
- Detection checks for duplicate and inconsistent records.
- Inspection of database indexes.
- Execution-plan analysis using `EXPLAIN ANALYZE`.
- Database health and size verification.

The completed work provides a structured database environment for the Talentra project, with verified core dataset counts and documented validation and performance observations.

