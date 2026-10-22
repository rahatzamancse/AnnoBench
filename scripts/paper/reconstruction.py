"""Side-by-side sheets and a coarse layout similarity for professional-chart reconstructions.

    uv run --group paper python scripts/paper/reconstruction.py --originals DIR --out DIR

Each sheet pairs the published chart (left, with its annotations) with the
benchmark's unannotated reconstruction (right). The similarity is the
correlation of 48x48 grayscale thumbnails, the check `bench.py
validate-datasets --compare-raster` uses; annotations and styling lower it, so
it only flags gross layout differences.
"""

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parents[2]
CHARTS = REPO / "datasets" / "professional-charts"
PAIR_HEIGHT = 300
PER_SHEET = 4


def _thumbnail_vector(image: Image.Image) -> np.ndarray:
    canvas = Image.new("RGBA", image.size, "white")
    canvas.alpha_composite(image.convert("RGBA"))
    v = np.asarray(canvas.convert("L").resize((48, 48), Image.BILINEAR), dtype=float).ravel()
    v -= v.mean()
    norm = np.linalg.norm(v)
    return v / norm if norm else v


def _fit(image: Image.Image) -> Image.Image:
    image = image.convert("RGB")
    return image.resize((max(1, round(image.width * PAIR_HEIGHT / image.height)), PAIR_HEIGHT))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--originals", required=True, help="directory of published chart images named <chart_id>.png")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    charts = sorted(p.name for p in (CHARTS / "tasks").iterdir() if p.is_dir())
    rows, pairs = [], []
    for chart in charts:
        original = Image.open(Path(args.originals) / f"{chart}.png")
        rebuilt = Image.open(CHARTS / "charts" / chart / "render.png")
        similarity = float(_thumbnail_vector(original) @ _thumbnail_vector(rebuilt))
        meta = json.loads((CHARTS / "charts" / chart / "metadata.json").read_text())
        rows.append({"chart": chart, "chart_type": meta.get("chart_type"), "layout_similarity": round(similarity, 3)})
        pairs.append((chart, _fit(original), _fit(rebuilt)))

    for start in range(0, len(pairs), PER_SHEET):
        group = pairs[start:start + PER_SHEET]
        width = max(o.width + r.width for _, o, r in group) + 30
        sheet = Image.new("RGB", (width, len(group) * (PAIR_HEIGHT + 28)), "white")
        draw = ImageDraw.Draw(sheet)
        for i, (chart, original, rebuilt) in enumerate(group):
            y = i * (PAIR_HEIGHT + 28)
            draw.text((4, y + 4), f"{chart}: published (left) / reconstruction (right)", fill="black")
            sheet.paste(original, (0, y + 22))
            sheet.paste(rebuilt, (original.width + 30, y + 22))
        sheet.save(out / f"sheet-{start // PER_SHEET + 1:02d}.png")

    with (out / "layout_similarity.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    sims = np.array([r["layout_similarity"] for r in rows])
    print(f"{len(rows)} charts, layout similarity median {np.median(sims):.2f}, "
          f"IQR [{np.percentile(sims, 25):.2f}, {np.percentile(sims, 75):.2f}], min {sims.min():.2f}")


if __name__ == "__main__":
    main()
