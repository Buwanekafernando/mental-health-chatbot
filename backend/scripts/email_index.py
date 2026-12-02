"""Read-only duplicate preflight and opt-in unique email index migration.

Run `python -m scripts.email_index` to inspect duplicate normalized emails.
Run `python -m scripts.email_index --apply` only after reviewing a clean preflight
and arranging a brief registration write freeze. No account documents are changed.
"""

import argparse
import os
from pathlib import Path

from dotenv import load_dotenv
from pymongo import MongoClient


BACKEND_DIR = Path(__file__).resolve().parents[1]

DUPLICATE_GROUPS_PIPELINE = [
    {"$match": {"email": {"$type": "string", "$ne": ""}}},
    {"$project": {"normalized": {"$toLower": {"$trim": {"input": "$email"}}}}},
    {"$group": {"_id": "$normalized", "count": {"$sum": 1}}},
    {"$match": {"count": {"$gt": 1}}},
    {"$count": "duplicate_groups"},
]


def duplicate_group_count(users_collection) -> int:
    result = list(users_collection.aggregate(DUPLICATE_GROUPS_PIPELINE))
    return result[0]["duplicate_groups"] if result else 0


def ensure_unique_email_index(users_collection, apply: bool = False) -> bool:
    """Return true if preflight is clean; create an exact email index only on apply."""
    duplicates = duplicate_group_count(users_collection)
    if duplicates:
        print(f"Preflight blocked: {duplicates} duplicate normalized email group(s) found; no account values displayed.")
        return False
    print("Preflight passed: no duplicate normalized email groups found.")
    if not apply:
        print("No database changes made. Re-run with --apply during a registration write freeze to create the unique index.")
        return True
    users_collection.create_index("email", unique=True, name="uniq_users_email")
    print("Unique email index created.")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="create the index after a clean duplicate preflight")
    args = parser.parse_args()

    load_dotenv(BACKEND_DIR / ".env")
    mongodb_url = os.getenv("MONGODB_URL")
    database_name = os.getenv("DATABASE_NAME", "mental_health_db")
    if not mongodb_url:
        parser.error("MONGODB_URL is required in backend/.env")

    client = MongoClient(mongodb_url, serverSelectionTimeoutMS=5000, connectTimeoutMS=5000)
    try:
        client.admin.command("ping")
        return 0 if ensure_unique_email_index(client[database_name]["users"], apply=args.apply) else 1
    except Exception:
        print("MongoDB operation failed. Check connectivity, permissions, and duplicate-index compatibility.")
        return 1
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
