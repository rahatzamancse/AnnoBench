// Beeswarm (static) — D3.js
// Assumes D3 is already loaded on the page (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>).

(async function main() {
  // --- Data ---
  // Observable’s original example uses 1974 Motor Trend car weights.
  // A convenient public proxy is Vega’s cars dataset (Weight_in_lbs, Name).
  const DATA_URL = "https://raw.githubusercontent.com/vega/vega-datasets/master/data/cars.json";

  const raw = await d3.json(DATA_URL);

  // Map to the fields used by the Observable snippet.
  // Filter out missing/invalid weights.
  const cars = raw
    .map(d => ({
      name: d.Name,
      "weight (lb)": d.Weight_in_lbs
    }))
    .filter(d => Number.isFinite(+d["weight (lb)"]));

  // --- Layout ---
  const width = 928;
  const height = 160;
  const marginTop = 20;
  const marginRight = 20;
  const marginBottom = 20;
  const marginLeft = 20;
  const radius = 3;
  const padding = 1.5;

  const x = d3.scaleLinear()
    .domain(d3.extent(cars, d => d["weight (lb)"]))
    .nice()
    .range([marginLeft, width - marginRight]);

  const svg = d3.select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // --- Axis ---
  svg.append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).tickSizeOuter(0));

  // --- Beeswarm circles ---
  const placed = dodge(cars, {
    radius: radius * 2 + padding,
    x: d => x(d["weight (lb)"])
  });

  svg.append("g")
    .selectAll("circle")
    .data(placed)
    .join("circle")
    .attr("cx", d => d.x)
    .attr("cy", d => height - marginBottom - radius - padding - d.y)
    .attr("r", radius)
    .append("title")
    .text(d => d.data.name);

  // -------------------------
  // Dodge transform (same logic as Observable example)
  function dodge(data, { radius = 1, x = d => d } = {}) {
    const radius2 = radius ** 2;
    const circles = data
      .map((d, i, arr) => ({ x: +x(d, i, arr), data: d }))
      .sort((a, b) => a.x - b.x);

    const epsilon = 1e-3;
    let head = null, tail = null;

    // Returns true if circle ⟨x,y⟩ intersects with any circle in the queue.
    function intersects(x0, y0) {
      let a = head;
      while (a) {
        if (radius2 - epsilon > (a.x - x0) ** 2 + (a.y - y0) ** 2) return true;
        a = a.next;
      }
      return false;
    }

    for (const b of circles) {
      // Remove circles that can’t intersect the new circle b.
      while (head && head.x < b.x - radius2) head = head.next;

      // Choose the minimum non-intersecting tangent.
      if (intersects(b.x, (b.y = 0))) {
        let a = head;
        b.y = Infinity;
        do {
          const dx = a.x - b.x;
          const dy = Math.sqrt(Math.max(0, radius2 - dx * dx));
          const y = a.y + dy;
          if (y < b.y && !intersects(b.x, y)) b.y = y;
          a = a.next;
        } while (a);
      }

      // Add b to the queue.
      b.next = null;
      if (head === null) head = tail = b;
      else tail = tail.next = b;
    }

    return circles;
  }
})();
