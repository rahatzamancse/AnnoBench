// mirrored-beeswarm.js
// Assumes d3 is already loaded globally (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>)

(async function () {
  // Data (same dataset used in the D3/Observable beeswarm examples)
  const dataUrl =
    "https://raw.githubusercontent.com/vega/vega-datasets/master/data/cars.json";

  const carsRaw = await d3.json(dataUrl);

  // Keep rows that have the fields we need.
  // Map to the field names expected by the Observable snippet.
  const cars = carsRaw
    .filter(
      (d) =>
        d != null &&
        d.Name != null &&
        Number.isFinite(+d.Weight_in_lbs)
    )
    .map((d) => ({
      name: d.Name,
      "weight (lb)": +d.Weight_in_lbs,
    }));

  // --- Dodge transform (ported from Observable) ---
  function dodge(data, { radius, x }) {
    const radius2 = radius ** 2;
    const circles = data
      .map((d) => ({ x: x(d), data: d }))
      .sort((a, b) => a.x - b.x);

    const epsilon = 1e-3;
    let head = null,
      tail = null;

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
      // Remove circles from the queue that can’t intersect the new circle b.
      while (head && head.x < b.x - radius2) head = head.next;

      // Choose the minimum non-intersecting tangent.
      if (intersects(b.x, (b.y = 0))) {
        let a = head;
        b.y = Infinity;
        do {
          const dx2 = (a.x - b.x) ** 2;
          const dy = Math.sqrt(Math.max(0, radius2 - dx2));
          const y1 = a.y + dy;
          const y2 = a.y - dy;

          if (Math.abs(y1) < Math.abs(b.y) && !intersects(b.x, y1)) b.y = y1;
          if (Math.abs(y2) < Math.abs(b.y) && !intersects(b.x, y2)) b.y = y2;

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

  // --- Chart ---
  const width = 928;
  const height = 160;
  const marginRight = 20;
  const marginLeft = 20;
  const marginBottom = 20;

  const radius = 3;
  const padding = 1.5;

  const x = d3
    .scaleLinear()
    .domain(d3.extent(cars, (d) => d["weight (lb)"]))
    .nice()
    .range([marginLeft, width - marginRight]);

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto")
    .style("font-family", "sans-serif");

  // X axis
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).tickSizeOuter(0));

  // Dots (mirrored around center)
  const dodged = dodge(cars, {
    radius: radius * 2 + padding,
    x: (d) => x(d["weight (lb)"]),
  });

  svg
    .append("g")
    .selectAll("circle")
    .data(dodged)
    .join("circle")
    .attr("cx", (d) => d.x)
    .attr("cy", (d) => height / 2 - radius - padding - d.y)
    .attr("r", radius)
    .append("title")
    .text((d) => d.data.name);
})();
