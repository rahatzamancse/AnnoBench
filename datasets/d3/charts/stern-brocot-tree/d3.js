/* Stern–Brocot Tree (Observable -> plain D3)
 *
 * Assumptions:
 * - Your HTML already loads D3 (v5+), e.g. via <script src="https://d3js.org/d3.v5.min.js"></script>
 * - The <body> is empty and imports this JS file.
 */

(function () {
  // ---- params (same as Observable) ----
  const width = 954;
  const height = 600;
  const margin = 20;

  // ---- data (same generation as Observable _data) ----
  function makeData() {
    const root = { value: [0, 1] };
    const queue = [root];
    let p,
      size = 0,
      n = 1 << 6; // 64 nodes worth of expansion (Observable uses 1<<6)
    while (++size < n && (p = queue.shift())) {
      const k = p.value.length - 1;
      const a = { value: p.value.slice(0, k).concat(p.value[k] + 1) };
      const b = { value: p.value.slice(0, k).concat(p.value[k] - 1, 2) };
      p.children = k & 1 ? [a, b] : [b, a];
      queue.push(a, b);
    }
    return root;
  }

  // ---- collapse continued fraction to numerator/denominator (Observable _collapse) ----
  function collapse(f) {
    let n = 1,
      d = 0,
      i = f.length;
    while (--i >= 0) {
      const ni = f[i] * n + d;
      d = n;
      n = ni;
    }
    return [n, d];
  }

  // ---- layout (Observable _tree) ----
  function layoutTree(data) {
    return d3
      .tree()
      .size([width, height - margin * 2])
      .separation(() => 1)(d3.hierarchy(data));
  }

  const data = makeData();
  const root = layoutTree(data);

  // ---- svg ----
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 ${-margin} ${width} ${height}`)
    .style("width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  // ---- links ----
  const linkGen = d3
    .linkVertical()
    .source((d) => [d.source.x, d.source.y + 12])
    .target((d) => [d.target.x, d.target.y - 12]);

  svg
    .append("g")
    .attr("fill", "none")
    .attr("stroke", "#555")
    .selectAll("path")
    .data(root.links())
    .enter()
    .append("path")
    .attr("d", linkGen);

  // ---- labels ----
  const label = svg
    .append("g")
    .attr("text-anchor", "middle")
    .selectAll("g")
    .data(root.descendants())
    .enter()
    .append("g")
    .attr("transform", (d) => `translate(${Math.round(d.x)},${Math.round(d.y)})`);

  label
    .append("line")
    .attr("x1", -5)
    .attr("x2", 5)
    .attr("stroke", "black");

  // Each node shows numerator on first line and denominator on second line
  const text = label.append("text").datum((d) => collapse(d.data.value));

  text.append("tspan").attr("y", -2.5).text((d) => d[0]);
  text.append("tspan").attr("x", 0).attr("y", 9.5).text((d) => d[1]);
})();
