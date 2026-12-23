"""Seed demo data around Kathmandu. Safe to run more than once.

    python -m scripts.seed            # demo logins + demo reports (skips reports if already seeded)
    python -m scripts.seed --reset    # delete demo reports and admin-created workers, then recreate the reports
    python -m scripts.seed --users-only

Every demo account uses an @fixfirst.demo email and the password "demo1234".
--reset only deletes data created by demo accounts: their reports, and the field-worker
accounts the demo admin created.
"""

import argparse
import random
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from io import BytesIO

from geoalchemy2 import WKTElement
from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.security import DEMO_EMAIL_DOMAIN, hash_password
from app.db import SessionLocal
from app.models import Assignment, Category, Comment, Photo, PhotoKind, Report, Role, Status, StatusHistory, Support, User
from app.services.images import clean_image
from app.services.storage import PhotoStorage, get_storage

DEMO_DOMAIN = DEMO_EMAIL_DOMAIN
DEMO_PASSWORD = "demo1234"

DEMO_USERS = [
    ("resident@fixfirst.demo", "Demo Resident", Role.resident),
    ("admin@fixfirst.demo", "Demo Admin", Role.admin),
    # Each field worker has their own login and sees only their own jobs (fictional names).
    ("worker1@fixfirst.demo", "Hari Bhandari", Role.worker),
    ("worker2@fixfirst.demo", "Sunita Magar", Role.worker),
    ("worker3@fixfirst.demo", "Prakash Joshi", Role.worker),
]
WORKER_EMAILS = [e for e, _, role in DEMO_USERS if role == Role.worker]
# Before there were several workers, the single demo worker was "worker@"; it becomes worker1.
LEGACY_WORKER_EMAIL = "worker@fixfirst.demo"
# Extra residents so reports can have several supporters (fictional names).
NEIGHBOURS = [
    "Sita Shrestha", "Ram Thapa", "Anita Gurung", "Bikash Tamang", "Pooja Maharjan", "Suresh Karki",
    "Kabita Rai", "Nabin Adhikari", "Asmita Lama", "Rajesh Basnet", "Mina Shakya", "Dipesh KC",
]


@dataclass
class Demo:
    title: str
    category: Category
    severity: int
    lat: float
    lng: float
    place: str
    status: Status
    days_old: int
    supporters: int
    note: str = ""


R, V, P, F = Status.reported, Status.verified, Status.in_progress, Status.fixed
C = Category

REPORTS = [
    # Open: one at each stage, highest priority first
    Demo("Deep pothole in the bus lane", C.pothole, 5, 27.70410, 85.31452, "Ratna Park bus stop, Kathmandu", V, 18, 11,
         "Buses swerve into the next lane to avoid it."),
    Demo("Burst water main flooding the road", C.water_leak, 5, 27.70065, 85.31215, "New Road gate", P, 3, 9,
         "Water has been running since morning."),
    Demo("Streetlights out along the whole stretch", C.streetlight, 4, 27.71530, 85.31160, "Thamel Chowk", R, 12, 8,
         "Very dark at night, tourists walking in the road."),
    Demo("Overflowing community bins", C.garbage, 3, 27.72150, 85.36190, "Boudha, north side of the stupa", P, 6, 6),
    Demo("Fallen tree branch on footpath", C.other, 3, 27.72230, 85.32040, "Lazimpat", P, 5, 4),
    # Fixed (with proof photos)
    Demo("Pothole outside the temple", C.pothole, 4, 27.67300, 85.32540, "Patan Durbar Square", F, 45, 8),
    Demo("Garbage collection missed for a week", C.garbage, 3, 27.70800, 85.31700, "Durbar Marg", F, 21, 6),
]
# A duplicate of the first report, already merged into it (shows the merge feature).
MERGED_DUPLICATE = Demo("Huge hole in the road at Ratna Park", C.pothole, 4, 27.70418, 85.31460,
                        "Ratna Park", R, 10, 2)

COLORS = {
    C.pothole: ((92, 92, 92), (30, 28, 26)),
    C.streetlight: ((30, 40, 70), (250, 220, 120)),
    C.water_leak: ((80, 90, 95), (90, 160, 210)),
    C.garbage: ((120, 110, 90), (70, 120, 60)),
    C.other: ((110, 105, 100), (190, 120, 60)),
}


def demo_image(category: Category, proof: bool = False) -> bytes:
    """A simple drawn image clearly labelled as a demo photo (no real people or places)."""
    bg, fg = COLORS.get(category, COLORS[C.other])
    if proof:
        bg, fg = (70, 110, 80), (230, 240, 230)
    img = Image.new("RGB", (1200, 900), bg)
    d = ImageDraw.Draw(img)
    rnd = random.Random(category.value + str(proof))
    for _ in range(2500):  # texture
        x, y = rnd.randrange(1200), rnd.randrange(900)
        shade = rnd.randint(-18, 18)
        d.point((x, y), fill=tuple(max(0, min(255, c + shade)) for c in bg))
    if proof:
        d.rounded_rectangle((350, 300, 850, 600), 40, fill=fg)
        d.line((470, 450, 570, 540, 740, 360), fill=(40, 130, 70), width=34)
    elif category == C.pothole:
        d.ellipse((380, 380, 820, 640), fill=fg)
        d.line((0, 260, 1200, 260), fill=(230, 230, 230), width=14)
    elif category == C.streetlight:
        d.rectangle((580, 200, 620, 820), fill=(70, 70, 80))
        d.rectangle((520, 170, 720, 220), fill=(70, 70, 80))
        d.ellipse((660, 210, 740, 260), fill=(40, 40, 40))
    elif category == C.water_leak:
        d.rectangle((0, 560, 1200, 620), fill=(70, 70, 75))
        for i in range(12):
            d.ellipse((450 + i * 25, 420 - i * 18, 520 + i * 25, 480 - i * 18), fill=fg)
        d.ellipse((250, 640, 1000, 820), fill=fg)
    elif category == C.garbage:
        for i in range(14):
            x, y = 300 + rnd.randrange(600), 420 + rnd.randrange(280)
            d.rounded_rectangle((x, y, x + 140, y + 110), 30, fill=(fg[0] + i * 6, fg[1], fg[2] + i * 4))
    else:
        d.polygon([(600, 250), (850, 700), (350, 700)], fill=fg)
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", 54)
    except OSError:
        font = ImageFont.load_default(size=54)
    label = "DEMO PHOTO · " + ("PROOF OF FIX" if proof else category.value.replace("_", " ").upper())
    d.rectangle((0, 820, 1200, 900), fill=(0, 0, 0))
    d.text((40, 832), label, fill=(255, 255, 255), font=font)
    buf = BytesIO()
    img.save(buf, "JPEG", quality=85)
    return buf.getvalue()


def seed_users(db: Session) -> dict[str, User]:
    users: dict[str, User] = {}
    pw = hash_password(DEMO_PASSWORD)
    legacy = db.scalar(select(User).where(User.email == LEGACY_WORKER_EMAIL))
    if legacy is not None and db.scalar(select(User.id).where(User.email == WORKER_EMAILS[0])) is None:
        legacy.email, legacy.full_name = WORKER_EMAILS[0], DEMO_USERS[2][1]
        db.flush()  # the session doesn't autoflush; the lookups below must see the new email
        print(f"  renamed {LEGACY_WORKER_EMAIL} to {WORKER_EMAILS[0]}")
    entries = list(DEMO_USERS) + [
        (f"{name.lower().replace(' ', '.')}{DEMO_DOMAIN}", name, Role.resident) for name in NEIGHBOURS
    ]
    for email, name, role in entries:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(email=email, full_name=name, role=role, password_hash=pw)
            db.add(user)
            print(f"  created {email} ({role.value})")
        users[email] = user
    db.commit()
    return users


def demo_reports_exist(db: Session) -> bool:
    return db.scalar(
        select(Report.id).join(User, User.id == Report.reporter_id).where(User.email.endswith(DEMO_DOMAIN)).limit(1)
    ) is not None


def delete_demo_reports(db: Session) -> int:
    ids = list(db.scalars(select(Report.id).join(User, User.id == Report.reporter_id).where(User.email.endswith(DEMO_DOMAIN))))
    if ids:
        # Comments by demo users on other people's reports go too.
        db.execute(delete(Comment).where(Comment.user_id.in_(select(User.id).where(User.email.endswith(DEMO_DOMAIN)))))
        # Unlink first: merged duplicates point at other demo reports.
        db.execute(Report.__table__.update().where(Report.id.in_(ids)).values(merged_into_id=None))
        db.execute(delete(Report).where(Report.id.in_(ids)))
        db.commit()
    return len(ids)


def delete_admin_created_workers(db: Session) -> int:
    """Field-worker accounts that visitors created while logged in as the shared demo admin.

    Deleting a worker also deletes their assignments and the proof photos they uploaded
    (foreign keys cascade), so this only ever touches accounts a demo admin created.
    """
    demo_admins = select(User.id).where(User.role == Role.admin, User.email.endswith(DEMO_DOMAIN))
    ids = list(db.scalars(
        select(User.id).where(
            User.role == Role.worker, User.created_by.in_(demo_admins), ~User.email.endswith(DEMO_DOMAIN)
        )
    ))
    if ids:
        db.execute(delete(User).where(User.id.in_(ids)))
        db.commit()
    return len(ids)


def upload_demo_photos(storage: PhotoStorage) -> dict[tuple[Category, bool], tuple[str, str]]:
    """One image per category the demo reports use, plus one proof image, uploaded once and reused."""
    out = {}
    used = sorted({d.category for d in [*REPORTS, MERGED_DUPLICATE]}, key=list(Category).index)
    for cat in used:
        stored = storage.upload(clean_image(demo_image(cat)), folder="fixfirst/demo")
        out[(cat, False)] = (stored.url, stored.public_id)
    stored = storage.upload(clean_image(demo_image(C.other, proof=True)), folder="fixfirst/demo")
    for cat in used:
        out[(cat, True)] = (stored.url, stored.public_id)
    return out


def _add_report(db, d: Demo, reporter, admin, worker, neighbours, photos, now, rnd) -> Report:
    created = now - timedelta(days=d.days_old, hours=rnd.randint(1, 10))
    r = Report(
        reporter_id=reporter.id, title=d.title, description=d.note, category=d.category, severity=d.severity,
        status=d.status, location=WKTElement(f"POINT({d.lng} {d.lat})", srid=4326), address_hint=d.place,
        created_at=created,
    )
    url, pid = photos[(d.category, False)]
    r.photos.append(Photo(uploaded_by=reporter.id, kind=PhotoKind.report, url=url, cloudinary_public_id=pid,
                          created_at=created))
    r.history.append(StatusHistory(from_status=None, to_status=R, changed_by=reporter.id, note="", created_at=created))

    # Timeline: verified ~1 day later, in progress ~2 days after that, fixed at the end.
    span = max(d.days_old, 1)
    t_ver = created + timedelta(days=min(1, span * 0.2))
    t_prog = created + timedelta(days=min(3, span * 0.4))
    t_fix = created + timedelta(days=max(span * 0.8, 0.5))
    order = [R, V, P, F]
    reached = order.index(d.status)
    if reached >= 1:
        r.history.append(StatusHistory(from_status=R, to_status=V, changed_by=admin.id, note="Checked and confirmed",
                                       created_at=t_ver))
    db.add(r)
    db.flush()
    if reached >= 2:
        job = Assignment(report_id=r.id, worker_id=worker.id, assigned_by=admin.id, note="Please fix this week",
                         assigned_at=t_prog)
        db.add(job)
        r.history.append(StatusHistory(from_status=V, to_status=P, changed_by=admin.id,
                                       note=f"Assigned to {worker.full_name}", created_at=t_prog))
        if reached == 3:
            job.completed_at = t_fix
            r.fixed_at = t_fix
            purl, ppid = photos[(d.category, True)]
            r.photos.append(Photo(uploaded_by=worker.id, kind=PhotoKind.proof, url=purl, cloudinary_public_id=ppid,
                                  created_at=t_fix))
            r.history.append(StatusHistory(from_status=P, to_status=F, changed_by=worker.id,
                                           note="Repaired, proof photo uploaded", created_at=t_fix))

    backers = rnd.sample(neighbours, min(d.supporters, len(neighbours)))
    for u in backers:
        db.add(Support(user_id=u.id, report_id=r.id, created_at=created + timedelta(hours=rnd.randint(1, 48))))
    r.supporter_count = len(backers)

    # A short, made-up conversation so the feed has comments.
    talk: list[tuple[User, str, float]] = []  # (author, text, fraction of the report's age)
    if neighbours and d.status in (R, V) and d.days_old >= 3:
        talk.append((rnd.choice(neighbours), rnd.choice(OPEN_COMMENTS), 0.5))
    if d.status == V:
        talk.append((admin, "Verified. We'll assign a crew as soon as one is free.", 0.7))
    if d.status == P:
        talk.append((worker, "Crew is scheduled. We'll post a photo when it's done.", 0.9))
    if d.status == F and neighbours:
        talk.append((rnd.choice(neighbours), rnd.choice(FIXED_COMMENTS), 0.95))
    for author, text, frac in talk:
        db.add(Comment(report_id=r.id, user_id=author.id, body=text,
                       created_at=min(now, created + timedelta(days=span * frac))))
    return r


OPEN_COMMENTS = [
    "Still not fixed. It got worse after last night's rain.",
    "I nearly fell off my scooter here this morning.",
    "Same problem near my house, please check this soon.",
    "Kids walk past here every day on the way to school.",
]
FIXED_COMMENTS = [
    "Thank you, it looks good now!",
    "Fixed this week, great work.",
    "Finally! Thanks to the crew.",
]


def seed_reports(db: Session, users: dict[str, User], storage: PhotoStorage, now: datetime | None = None) -> int:
    now = now or datetime.now(UTC)
    rnd = random.Random(42)
    admin = users["admin@fixfirst.demo"]
    workers = [users[e] for e in WORKER_EMAILS]
    resident = users["resident@fixfirst.demo"]
    neighbours = [u for e, u in users.items() if u.role == Role.resident and e != "resident@fixfirst.demo"]
    photos = upload_demo_photos(storage)

    created = []
    jobs = 0
    for i, d in enumerate(REPORTS):
        # The main demo resident owns a couple of reports so "My reports" isn't empty.
        reporter = resident if i in (2, 6) else neighbours[i % len(neighbours)]
        # Hand out jobs (in progress or fixed) in turn, so every worker gets their own.
        worker = workers[jobs % len(workers)]
        jobs += d.status in (P, F)
        created.append(_add_report(db, d, reporter, admin, worker, [n for n in neighbours if n is not reporter],
                                   photos, now, rnd))

    dup = _add_report(db, MERGED_DUPLICATE, neighbours[-1], admin, workers[0], [], photos, now, rnd)
    target = created[0]
    dup.merged_into_id = target.id
    for rep, note in ((dup, f"Merged into report #{target.id} as a duplicate"),
                      (target, f"Report #{dup.id} merged into this one")):
        rep.history.append(StatusHistory(from_status=rep.status, to_status=rep.status, changed_by=admin.id, note=note,
                                         created_at=now - timedelta(days=9)))
    db.commit()
    return len(created) + 1


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--reset", action="store_true", help="delete demo reports and admin-created workers, recreate reports")
    ap.add_argument("--users-only", action="store_true", help="only create the demo logins")
    args = ap.parse_args()

    with SessionLocal() as db:
        print(f"Demo users (password: {DEMO_PASSWORD})")
        users = seed_users(db)
        if args.users_only:
            return
        if args.reset:
            print(f"Deleted {delete_admin_created_workers(db)} field-worker accounts created by the demo admin")
            print(f"Deleted {delete_demo_reports(db)} demo reports")
        elif demo_reports_exist(db):
            print("Demo reports already exist; use --reset to recreate them.")
            return
        print("Uploading demo photos and creating reports…")
        n = seed_reports(db, users, get_storage())
        print(f"Created {n} demo reports around Kathmandu.")


if __name__ == "__main__":
    main()
