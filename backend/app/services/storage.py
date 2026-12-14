"""Photo storage. Cloudinary in production; tests swap in a fake via get_storage."""

import logging
from dataclasses import dataclass
from io import BytesIO
from typing import Protocol

import cloudinary
import cloudinary.exceptions
import cloudinary.uploader

from app.config import get_settings

log = logging.getLogger(__name__)


@dataclass
class StoredPhoto:
    url: str
    public_id: str


class StorageError(RuntimeError):
    pass


class PhotoStorage(Protocol):
    def upload(self, data: bytes, folder: str) -> StoredPhoto: ...
    def delete(self, public_id: str) -> None: ...


class CloudinaryStorage:
    def __init__(self, cloud_name: str, api_key: str, api_secret: str) -> None:
        cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)

    def upload(self, data: bytes, folder: str) -> StoredPhoto:
        try:
            res = cloudinary.uploader.upload(
                BytesIO(data),
                folder=folder,
                resource_type="image",
                unique_filename=True,
                overwrite=False,
            )
        except cloudinary.exceptions.Error as exc:
            log.warning("Cloudinary upload failed: %s", exc)
            raise StorageError("Photo upload failed") from exc
        return StoredPhoto(url=res["secure_url"], public_id=res["public_id"])

    def delete(self, public_id: str) -> None:
        try:
            cloudinary.uploader.destroy(public_id)
        except cloudinary.exceptions.Error as exc:  # best effort clean-up
            log.warning("Cloudinary delete failed for %s: %s", public_id, exc)


_storage: PhotoStorage | None = None


def get_storage() -> PhotoStorage:
    """FastAPI dependency."""
    global _storage
    if _storage is None:
        s = get_settings()
        if not (s.cloudinary_cloud_name and s.cloudinary_api_key and s.cloudinary_api_secret):
            raise StorageError("Photo storage is not configured (CLOUDINARY_* env vars)")
        _storage = CloudinaryStorage(s.cloudinary_cloud_name, s.cloudinary_api_key, s.cloudinary_api_secret)
    return _storage
