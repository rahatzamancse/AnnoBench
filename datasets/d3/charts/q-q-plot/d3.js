// QQ Plot (static) — converted from Observable to plain D3.
// Assumptions:
// - Your HTML imports D3 (v7+) before this script.
// - The ceramics.csv file is available next to the HTML (same directory) at: "./ceramics.csv"

(async function main() {
  const width = 640;
  const height = 640;
  const marginTop = 20;
  const marginRight = 40;
  const marginBottom = 30;
  const marginLeft = 40;

  // Create SVG
  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", `${width}px`)
    .style("height", "auto");

  // Load + prep data
  const data = await d3.csv("./ceramics.csv", d3.autoType);

  // Group into batches and sort
  const batches = d3.rollup(
    data,
    (v) => Float64Array.from(v, (d) => d.value).sort(d3.ascending),
    (d) => d.batch
  );

  const qx = batches.get(2) || new Float64Array();
  const qy = batches.get(1) || new Float64Array();

  const n = Math.min(qx.length, qy.length);

  if (n < 2) {
    svg
      .append("text")
      .attr("x", marginLeft)
      .attr("y", marginTop + 16)
      .attr("fill", "currentColor")
      .style("font", "12px sans-serif")
      .text("Not enough data to draw Q–Q plot (need at least 2 points per batch).");
    return;
  }

  const qmin = Math.min(qx[0], qy[0]);
  const qmax = Math.max(qx[qx.length - 1], qy[qy.length - 1]);

  // NIST-style quantile interpolation when lengths differ
  function quantileAt(Q, i) {
    if (Q.length === n) return Q[i];
    const j = (i / (n - 1)) * (Q.length - 1);
    const j0 = Math.floor(j);
    const t = j - j0;
    return t ? Q[j0] * (1 - t) + Q[j0 + 1] * t : Q[j0];
  }

  // Scales
  const x = d3
    .scaleLinear()
    .domain([qmin, qmax])
    .nice()
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain([qmin, qmax])
    .nice()
    .range([height - marginBottom, marginTop]);

  // X axis
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom + 6})`)
    .call(d3.axisBottom(x.copy().interpolate(d3.interpolateRound)))
    .call((g) => g.select(".domain").remove())
    .call((g) =>
      g
        .selectAll(".tick line")
        .clone()
        .attr("stroke-opacity", 0.1)
        .attr("y1", -height)
    )
    .call((g) =>
      g
        .append("text")
        .attr("x", width - marginRight)
        .attr("y", -3)
        .attr("fill", "currentColor")
        .attr("font-weight", "bold")
        .attr("text-anchor", "end")
        .text("Batch 2")
    );

  // Y axis
  svg
    .append("g")
    .attr("transform", `translate(${marginLeft - 6},0)`)
    .call(d3.axisLeft(y.copy().interpolate(d3.interpolateRound)))
    .call((g) => g.select(".domain").remove())
    .call((g) =>
      g
        .selectAll(".tick line")
        .clone()
        .attr("stroke-opacity", 0.1)
        .attr("x1", width)
    )
    .call((g) =>
      g
        .select(".tick:last-of-type text")
        .clone()
        .attr("x", 3)
        .attr("text-anchor", "start")
        .attr("font-weight", "bold")
        .text("Batch 1")
    );

  // Diagonal reference line
  svg
    .append("line")
    .attr("stroke", "currentColor")
    .attr("stroke-opacity", 0.3)
    .attr("x1", x(qmin))
    .attr("x2", x(qmax))
    .attr("y1", y(qmin))
    .attr("y2", y(qmax));

  // Points
  svg
    .append("g")
    .attr("fill", "none")
    .attr("stroke", "steelblue")
    .attr("stroke-width", 1.5)
    .selectAll("circle")
    .data(d3.range(n))
    .join("circle")
    .attr("cx", (i) => x(quantileAt(qx, i)))
    .attr("cy", (i) => y(quantileAt(qy, i)))
    .attr("r", 3);
})();
