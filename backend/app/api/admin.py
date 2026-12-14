from fastapi import APIRouter
from sqlalchemy import select

from app.core.deps import DB, AdminUser
from app.models import Role, User
from app.schemas.user import UserOut

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/users", response_model=list[UserOut])
def list_users(_: AdminUser, db: DB, role: Role | None = None) -> list[User]:
    """Admin only. Used later to pick a field worker when assigning a job."""
    q = select(User).order_by(User.id)
    if role:
        q = q.where(User.role == role)
    return list(db.scalars(q))
