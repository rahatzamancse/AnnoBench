import io

from PIL import Image

from annobench.models.base import opaque_image_bytes


def _png(img: Image.Image, path):
    img.save(path, format="PNG")
    return path


def test_transparent_pixels_become_white(tmp_path):
    img = Image.new("RGBA", (4, 4), (0, 0, 0, 0))
    img.putpixel((0, 0), (10, 20, 30, 255))
    out = Image.open(io.BytesIO(opaque_image_bytes(_png(img, tmp_path / "a.png"))))
    assert out.mode == "RGB"
    assert out.getpixel((0, 0)) == (10, 20, 30)
    assert out.getpixel((3, 3)) == (255, 255, 255)


def test_opaque_images_are_passed_through(tmp_path):
    for name, img in (("rgb.png", Image.new("RGB", (2, 2), "red")),
                      ("rgba.png", Image.new("RGBA", (2, 2), (255, 0, 0, 255)))):
        path = _png(img, tmp_path / name)
        assert opaque_image_bytes(path) == path.read_bytes()
