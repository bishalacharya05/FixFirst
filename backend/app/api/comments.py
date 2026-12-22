from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from sqlalchemy import select

from app.api.reports import get_report_or_404
from app.core.deps import DB, CurrentUser
from app.core.rate_limit import COMMENT_LIMIT, limiter, user_or_ip
from app.models import Comment, Role
from app.schemas.report import CommentIn, CommentOut

router = APIRouter(prefix="/api", tags=["comments"])


@router.get("/reports/{report_id}/comments", response_model=list[CommentOut])
def list_comments(
    report_id: int,
    db: DB,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Comment]:
    """Public, oldest first, like a conversation."""
    get_report_or_404(db, report_id)
    q = (
        select(Comment)
        .where(Comment.report_id == report_id)
        .order_by(Comment.created_at, Comment.id)
        .limit(limit)
        .offset(offset)
    )
    return list(db.scalars(q))


@router.post("/reports/{report_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
@limiter.limit(COMMENT_LIMIT, key_func=user_or_ip)
def add_comment(request: Request, report_id: int, body: CommentIn, user: CurrentUser, db: DB) -> Comment:
    """Any logged-in user. Replies from admins and field workers show as official in the UI."""
    report = get_report_or_404(db, report_id)
    if report.merged_into_id:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"This report was merged into #{report.merged_into_id}. Comment there instead."
        )
    c = Comment(report_id=report.id, user_id=user.id, body=body.body)
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


@router.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comment(comment_id: int, user: CurrentUser, db: DB) -> Response:
    """Authors can delete their own comments; admins can delete any (moderation)."""
    c = db.get(Comment, comment_id)
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comment not found")
    if c.user_id != user.id and user.role != Role.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only delete your own comments")
    db.delete(c)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
