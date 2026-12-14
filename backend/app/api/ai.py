import logging
from typing import Annotated

from fastapi import APIRouter, Depends, File, Request, UploadFile
from pydantic import BaseModel

from app.api.reports import read_photo
from app.core.deps import ResidentUser
from app.core.rate_limit import AI_LIMIT, limiter, user_or_ip
from app.services.ai import AISuggestion, AIUnavailable, PhotoAnalyzer, get_analyzer

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ai", tags=["ai"])


class AnalyzeOut(BaseModel):
    suggestion: AISuggestion | None
    # Shown to the user when there is no suggestion.
    message: str | None = None


@router.post("/analyze", response_model=AnalyzeOut)
@limiter.limit(AI_LIMIT, key_func=user_or_ip)
def analyze_photo(
    request: Request,
    user: ResidentUser,
    analyzer: Annotated[PhotoAnalyzer | None, Depends(get_analyzer)],
    photo: Annotated[UploadFile, File(description="JPEG, PNG or WebP, max 5 MB")],
) -> AnalyzeOut:
    """Suggest category, severity and title from a photo.

    Always answers 200 for a valid photo: if the AI is off or fails, `suggestion`
    is null and the user fills the form in by hand.
    """
    image = read_photo(photo)  # same checks as report upload (400/413 on bad files)
    if analyzer is None:
        return AnalyzeOut(suggestion=None, message="AI suggestions are turned off. Please fill in the details.")
    try:
        return AnalyzeOut(suggestion=analyzer.analyze(image))
    except AIUnavailable as exc:
        log.warning("AI analysis failed for user %s: %s", user.id, exc)
        return AnalyzeOut(suggestion=None, message="Couldn't get an AI suggestion this time. Please fill in the details.")
