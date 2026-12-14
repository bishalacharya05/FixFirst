"""Validate and clean uploaded photos before they leave our server."""

from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_SIDE = 1600  # px, longest side after resizing

# Refuse "decompression bombs": tiny files that expand to enormous images.
Image.MAX_IMAGE_PIXELS = 50_000_000


class InvalidImage(ValueError):
    """The upload is not an acceptable photo. The message is safe to show users."""


class ImageTooLarge(InvalidImage):
    pass


def clean_image(data: bytes) -> bytes:
    """Check the real file type from its bytes, then re-encode as JPEG.

    Re-encoding drops all metadata (EXIF), including the GPS position and phone
    model that phone cameras embed, so we never publish them.
    """
    if not data:
        raise InvalidImage("The photo is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ImageTooLarge("The photo is larger than 5 MB.")

    try:
        with Image.open(BytesIO(data)) as probe:
            fmt = probe.format
            probe.verify()  # detects truncated/corrupt files
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise InvalidImage("The file is not a valid image.") from exc

    if fmt not in ALLOWED_FORMATS:
        raise InvalidImage("Only JPEG, PNG or WebP photos are allowed.")

    try:
        with Image.open(BytesIO(data)) as img:
            img = ImageOps.exif_transpose(img)  # keep the photo the right way up
            img = img.convert("RGB")
            img.thumbnail((MAX_SIDE, MAX_SIDE))
            out = BytesIO()
            img.save(out, format="JPEG", quality=85, optimize=True)
    except (OSError, Image.DecompressionBombError) as exc:
        raise InvalidImage("The image could not be processed.") from exc
    return out.getvalue()
