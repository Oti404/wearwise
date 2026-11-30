"""Image decoding guards in service.py (no models are loaded)."""

from io import BytesIO

import pytest
from fastapi import HTTPException
from PIL import Image

import service


def _encode(image: Image.Image, fmt: str) -> bytes:
    buffer = BytesIO()
    image.save(buffer, fmt)
    return buffer.getvalue()


def test_rejects_decompression_bomb_with_413():
    # ~10 KB on disk, ~240 MB once decoded to RGB.
    bomb = _encode(Image.new("1", (9000, 9000)), "PNG")
    with pytest.raises(HTTPException) as exc:
        service._load_image_from_bytes(bomb)
    assert exc.value.status_code == 413


def test_rejects_canvas_just_above_the_pixel_limit_with_413():
    oversized = _encode(Image.new("1", (8000, 5001)), "PNG")
    with pytest.raises(HTTPException) as exc:
        service._load_image_from_bytes(oversized)
    assert exc.value.status_code == 413


def test_rejects_non_image_bytes_with_400():
    with pytest.raises(HTTPException) as exc:
        service._load_image_from_bytes(b"not an image")
    assert exc.value.status_code == 400


def test_decodes_large_jpeg_at_reduced_scale():
    photo = _encode(Image.new("RGB", (4000, 3000), (10, 200, 10)), "JPEG")
    image = service._load_image_from_bytes(photo)
    assert image.mode == "RGB"
    assert min(image.size) >= 448 and image.size[0] < 4000


def test_interactive_docs_are_disabled():
    paths = {route.path for route in service.app.routes}
    assert not {"/docs", "/redoc", "/openapi.json"} & paths
