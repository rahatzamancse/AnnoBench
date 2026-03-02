// Voronoi labels (static) — Observable → plain D3
// Assumes D3 is already loaded globally as `d3` and this file is imported by an empty HTML body.

(function () {
  const width = 928;
  const height = 600;

  // --- Data (same logic as Observable) ---
  const randomX = d3.randomNormal(width / 2, 80);
  const randomY = d3.randomNormal(height / 2, 80);

  const data = d3
    .range(200)
    .map(() => [randomX(), randomY()])
    .filter((d) => 0 <= d[0] && d[0] <= width && 0 <= d[1] && d[1] <= height);

  const delaunay = d3.Delaunay.from(data);
  const voronoi = delaunay.voronoi([-1, -1, width + 1, height + 1]);

  const orient = {
    top: (text) => text.attr("text-anchor", "middle").attr("y", -6),
    right: (text) => text.attr("text-anchor", "start").attr("dy", "0.35em").attr("x", 6),
    bottom: (text) => text.attr("text-anchor", "middle").attr("dy", "0.71em").attr("y", 6),
    left: (text) => text.attr("text-anchor", "end").attr("dy", "0.35em").attr("x", -6),
  };

  // --- SVG root ---
  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .style("max-width", "100%")
    .style("height", "auto");

  // Each cell: [point, polygon]
  const cells = data.map((pt, i) => [pt, voronoi.cellPolygon(i)]);

  // Orange vector from cell centroid to point
  svg
    .append("g")
    .attr("stroke", "orange")
    .selectAll("path")
    .data(cells.filter(([, cell]) => Array.isArray(cell) && cell.length))
    .join("path")
    .attr("d", ([pt, cell]) => {
      const [cx, cy] = d3.polygonCentroid(cell);
      const [x, y] = pt;
      return `M${cx},${cy}L${x},${y}`;
    });

  // Voronoi edges
  svg
    .append("path")
    .attr("fill", "none")
    .attr("stroke", "#ccc")
    .attr("d", voronoi.render());

  // Points
  svg.append("path").attr("fill", "currentColor").attr("d", delaunay.renderPoints(null, 2));

  // Labels (shown only if the cell area is large enough)
  svg
    .append("g")
    .style("font", "10px sans-serif")
    .selectAll("text")
    .data(cells)
    .join("text")
    .each(function ([pt, cell]) {
      if (!Array.isArray(cell) || cell.length === 0) return;

      const [x, y] = pt;
      const [cx, cy] = d3.polygonCentroid(cell);

      // Quantize angle to {right, bottom, left, top} like Observable
      const angle = (Math.round((Math.atan2(cy - y, cx - x) / Math.PI) * 2) + 4) % 4;

      const t = d3.select(this);
      (angle === 0 ? orient.right : angle === 3 ? orient.top : angle === 1 ? orient.bottom : orient.left)(t);
    })
    .attr("transform", ([pt]) => `translate(${pt[0]},${pt[1]})`)
    .attr("display", ([, cell]) => {
      if (!Array.isArray(cell) || cell.length === 0) return "none";
      // polygonArea is signed; keep Observable’s threshold check
      return -d3.polygonArea(cell) > 2000 ? null : "none";
    })
    .text((_, i) => i);
})();
