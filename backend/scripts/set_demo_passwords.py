"""OPTIONAL helper: give the seeded demo accounts a real, loginable password.

The seeded accounts (admin@talentra.com, recruiter1@talentra.com, ...) carry placeholder
hashes such as 'demo_hash_13' so nobody can sign in to them. This script UPDATES
password_hash for ONLY the accounts listed below (nothing is deleted or inserted).

    python scripts/set_demo_passwords.py --yes            # prompts for a password
    python scripts/set_demo_passwords.py --yes --password "Choose-Something-Strong1"
    python scripts/set_demo_passwords.py --list           # show what would change

It will not run without --yes. Use a password you choose; do not reuse a real one.
"""
import argparse
import getpass
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import db  # noqa: E402
from utils.validation import validate_password  # noqa: E402
from werkzeug.security import generate_password_hash  # noqa: E402

DEMO_EMAILS = [
    "admin@talentra.com", "superadmin@talentra.com",
    "recruiter1@talentra.com", "recruiter2@talentra.com",
    "hr@techcorp.com",   # employer
    "arun@gmail.com",    # candidate
]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--yes", action="store_true", help="confirm you want to update these accounts")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--password")
    args = ap.parse_args()

    rows = db.fetch_all("SELECT id, email, role FROM app_user WHERE email = ANY(%s) ORDER BY id", (DEMO_EMAILS,))
    for r in rows:
        print(f"  #{r['id']:<6} {r['role']:<12} {r['email']}")
    if args.list or not args.yes:
        print("\nNothing changed. Re-run with --yes to set a password for the accounts above.")
        return
    pw = args.password or getpass.getpass("New password for these demo accounts: ")
    err = validate_password(pw)
    if err:
        sys.exit(err)
    hashed = generate_password_hash(pw)
    n = db.execute("UPDATE app_user SET password_hash = %s, updated_at = NOW() WHERE email = ANY(%s)", (hashed, DEMO_EMAILS))
    print(f"\nUpdated {n} account(s). You can now sign in with the emails above.")


if __name__ == "__main__":
    main()
