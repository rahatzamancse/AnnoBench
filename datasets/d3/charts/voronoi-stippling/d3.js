// voronoi-stippling.js
// Static (no worker, no animation, no interaction) Voronoi stippling using weighted Lloyd relaxation.
// Expects the hosting HTML to load D3 (v6+; needs d3.Delaunay) and to serve "obama.png" next to this JS file.

(async function () {
  const WIDTH = 960;          // fixed default width (you can change)
  const ITERATIONS = 80;      // relaxation steps
  const RADIUS = 1.5;         // dot radius
  const BG = "#ffffff";
  const FG = "#000000";

  // ---- Load image ----
  const img = await loadImage("obama.png");
  const height = Math.round((WIDTH * img.height) / img.width);

  // ---- Build luminance/weight field (like Observable notebook) ----
  // data[i] ~ probability mass; higher means "darker" -> more points
  const { data, width, h } = imageToWeightField(img, WIDTH, height);

  // number of points (same heuristic as notebook)
  const n = Math.round(width * h / 40);

  // ---- Compute stipple points ----
  const points = weightedLloydStippling({
    data,
    width,
    height: h,
    n,
    iterations: ITERATIONS
  });

  // ---- Render to SVG ----
  const svg = d3
    .select("body")
    .style("margin", "0")
    .append("svg")
    .attr("width", width)
    .attr("height", h)
    .attr("viewBox", `0 0 ${width} ${h}`)
    .style("display", "block")
    .style("background", BG);

  // Draw circles (static)
  const circles = new Array(n);
  for (let i = 0; i < n; i++) {
    circles[i] = { x: points[i * 2], y: points[i * 2 + 1] };
  }

  svg
    .append("g")
    .attr("fill", FG)
    .selectAll("circle")
    .data(circles)
    .join("circle")
    .attr("cx", (d) => d.x)
    .attr("cy", (d) => d.y)
    .attr("r", RADIUS);

  // ---------------- helpers ----------------

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => resolve(im);
      im.onerror = (e) => reject(new Error(`Failed to load image: ${src}`));
      im.src = src;
    });
  }

  function imageToWeightField(image, width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    // Draw scaled
    ctx.drawImage(image, 0, 0, image.width, image.height, 0, 0, width, height);

    const rgba = ctx.getImageData(0, 0, width, height).data;
    const data = new Float64Array(width * height);

    // Match notebook: w = max(0, 1 - red/254)
    // (Obama.png in the notebook is already grayscale-ish; using red channel matches.)
    for (let i = 0, n = rgba.length / 4; i < n; i++) {
      const r = rgba[i * 4];
      data[i] = Math.max(0, 1 - r / 254);
    }

    return { data, width, h: height };
  }

  function weightedLloydStippling({ data, width, height, n, iterations }) {
    const points = new Float64Array(n * 2);
    const c = new Float64Array(n * 2); // centroid accumulators
    const s = new Float64Array(n);     // weight sums per site

    // Initialize points via rejection sampling (same structure as notebook)
    for (let i = 0; i < n; ++i) {
      for (let j = 0; j < 30; ++j) {
        const x = (points[i * 2] = Math.floor(Math.random() * width));
        const y = (points[i * 2 + 1] = Math.floor(Math.random() * height));
        if (Math.random() < data[y * width + x]) break;
      }
    }

    const delaunay = new d3.Delaunay(points);

    for (let k = 0; k < iterations; ++k) {
      // Weighted centroids
      c.fill(0);
      s.fill(0);

      // Iterate pixels; assign each pixel to nearest site
      // Use a moving seed `i` for faster delaunay.find() traversal
      for (let y = 0, i = 0; y < height; ++y) {
        const row = y * width;
        for (let x = 0; x < width; ++x) {
          const w = data[row + x];
          if (w === 0) continue;
          i = delaunay.find(x + 0.5, y + 0.5, i);
          s[i] += w;
          c[i * 2] += w * (x + 0.5);
          c[i * 2 + 1] += w * (y + 0.5);
        }
      }

      // Relax: move towards weighted centroid + small wiggle
      const wiggle = Math.pow(k + 1, -0.8) * 10;

      for (let i = 0; i < n; ++i) {
        const x0 = points[i * 2];
        const y0 = points[i * 2 + 1];

        const hasMass = s[i] > 0;
        const x1 = hasMass ? c[i * 2] / s[i] : x0;
        const y1 = hasMass ? c[i * 2 + 1] / s[i] : y0;

        let nx = x0 + (x1 - x0) * 1.8 + (Math.random() - 0.5) * wiggle;
        let ny = y0 + (y1 - y0) * 1.8 + (Math.random() - 0.5) * wiggle;

        // Keep in bounds
        nx = Math.max(0, Math.min(width, nx));
        ny = Math.max(0, Math.min(height, ny));

        points[i * 2] = nx;
        points[i * 2 + 1] = ny;
      }

      delaunay.update(); // update internal triangulation for next iteration
    }

    return points;
  }
})();
