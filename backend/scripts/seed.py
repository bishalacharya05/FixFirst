"""Seed demo data. Safe to run more than once.

    python -m scripts.seed

Phase 1: one demo login per role. Demo reports around Kathmandu are added in a later phase.
"""

from sqlalchemy import select

from app.core.security import hash_password
from app.db import SessionLocal
from app.models import Role, User

DEMO_PASSWORD = "demo1234"
DEMO_USERS = [
    ("resident@fixfirst.demo", "Demo Resident", Role.resident),
    ("admin@fixfirst.demo", "Demo Admin", Role.admin),
    ("worker@fixfirst.demo", "Demo Field Worker", Role.worker),
]


def seed_users(db) -> None:
    for email, name, role in DEMO_USERS:
        if db.scalar(select(User).where(User.email == email)):
            print(f"  exists  {email}")
            continue
        db.add(User(email=email, full_name=name, role=role, password_hash=hash_password(DEMO_PASSWORD)))
        print(f"  created {email} ({role.value})")
    db.commit()


def main() -> None:
    with SessionLocal() as db:
        print("Seeding demo users (password: demo1234)")
        seed_users(db)
    print("Done.")


if __name__ == "__main__":
    main()
