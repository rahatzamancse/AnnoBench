// Inequality in American cities (static) — D3.js version
// Assumes D3 is already loaded on the page (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)
// and that "metros.csv" is available relative to the HTML file.

(async function main() {
  const width = 928;
  const height = 640;
  const marginTop = 24;
  const marginRight = 10;
  const marginBottom = 34;
  const marginLeft = 40;

  const startColor = d3.schemeCategory10[1];
  const endColor = d3.schemeCategory10[3];

  // Simple unique id helper (replacement for Observable DOM.uid)
  let _uid = 0;
  const uid = (prefix) => `${prefix}-${++_uid}`;

  function padLinear([x0, x1], k) {
    const dx = (x1 - x0) * k / 2;
    return [x0 - dx, x1 + dx];
  }

  function padLog(ext, k) {
    return padLinear(ext.map(Math.log), k).map(Math.exp);
  }

  function arc(x1, y1, x2, y2) {
    const r = Math.hypot(x1 - x2, y1 - y2) * 2;
    return `M${x1},${y1} A${r},${r} 0,0,1 ${x2},${y2}`;
  }

  // Load data
  const raw = await d3.csv("metros.csv", d3.autoType);

  // Normalize highlight field (some CSVs encode as 0/1 or "TRUE"/"FALSE")
  const data = raw.map((d) => ({
    ...d,
    highlight: !!d.highlight
  }));

  // Scales
  const x = d3
    .scaleLog()
    .domain(padLog(d3.extent(data.flatMap((d) => [d.POP_1980, d.POP_2015])), 0.1))
    .rangeRound([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain(padLinear(d3.extent(data.flatMap((d) => [d.R90_10_1980, d.R90_10_2015])), 0.1))
    .rangeRound([height - marginBottom, marginTop]);

  // Main SVG
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // Defs
  const defs = svg.append("defs");

  // Arrow marker
  const arrowId = uid("arrow");
  defs
    .append("marker")
    .attr("id", arrowId)
    .attr("markerHeight", 10)
    .attr("markerWidth", 10)
    .attr("refX", 5)
    .attr("refY", 2.5)
    .attr("orient", "auto")
    .append("path")
    .attr("fill", endColor)
    .attr("d", "M0,0v5l7,-2.5Z");

  // Per-row gradients
  const gradientIds = data.map(() => uid("gradient"));

  defs
    .selectAll("linearGradient")
    .data(data)
    .join("linearGradient")
    .attr("id", (d, i) => gradientIds[i])
    .attr("gradientUnits", "userSpaceOnUse")
    .attr("x1", (d) => x(d.POP_1980))
    .attr("x2", (d) => x(d.POP_2015))
    .attr("y1", (d) => y(d.R90_10_1980))
    .attr("y2", (d) => y(d.R90_10_2015))
    .call((g) => g.append("stop").attr("stop-color", startColor).attr("stop-opacity", 0.5))
    .call((g) => g.append("stop").attr("offset", "100%").attr("stop-color", endColor));

  // Gridlines
  svg
    .append("g")
    .attr("stroke", "currentColor")
    .attr("stroke-opacity", 0.1)
    .call((g) =>
      g
        .append("g")
        .selectAll("line")
        .data(x.ticks())
        .join("line")
        .attr("x1", (d) => 0.5 + x(d))
        .attr("x2", (d) => 0.5 + x(d))
        .attr("y1", marginTop)
        .attr("y2", height - marginBottom)
    )
    .call((g) =>
      g
        .append("g")
        .selectAll("line")
        .data(y.ticks())
        .join("line")
        .attr("y1", (d) => 0.5 + y(d))
        .attr("y2", (d) => 0.5 + y(d))
        .attr("x1", marginLeft)
        .attr("x2", width - marginRight)
    );

  // X axis
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80, ".1s"))
    .call((g) => g.select(".domain").remove())
    .call((g) =>
      g
        .append("text")
        .attr("x", width)
        .attr("y", marginBottom - 4)
        .attr("fill", "currentColor")
        .attr("text-anchor", "end")
        .text("Population →")
    );

  // Y axis
  svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y))
    .call((g) => g.select(".domain").remove())
    .call((g) =>
      g
        .append("text")
        .attr("x", -marginLeft)
        .attr("y", 10)
        .attr("fill", "currentColor")
        .attr("text-anchor", "start")
        .text("↑ Inequality")
    );

  // Curved arrows (1980 -> 2015)
  svg
    .append("g")
    .attr("fill", "none")
    .selectAll("path")
    .data(data)
    .join("path")
    .attr("stroke", (d, i) => `url(#${gradientIds[i]})`)
    .attr("marker-end", `url(#${arrowId})`)
    .attr("d", (d) => arc(x(d.POP_1980), y(d.R90_10_1980), x(d.POP_2015), y(d.R90_10_2015)));

  // 1980 dots
  svg
    .append("g")
    .attr("fill", "currentColor")
    .selectAll("circle")
    .data(data)
    .join("circle")
    .attr("r", 1.75)
    .attr("cx", (d) => x(d.POP_1980))
    .attr("cy", (d) => y(d.R90_10_1980));

  // Highlight labels (at 2015 endpoints)
  svg
    .append("g")
    .attr("fill", "currentColor")
    .attr("text-anchor", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 10)
    .attr("stroke", "white")
    .attr("stroke-linejoin", "round")
    .attr("stroke-width", 4)
    .attr("paint-order", "stroke fill")
    .selectAll("text")
    .data(data.filter((d) => d.highlight))
    .join("text")
    .attr("dy", (d) => (d.R90_10_1980 > d.R90_10_2015 ? "1.2em" : "-0.5em"))
    .attr("x", (d) => x(d.POP_2015))
    .attr("y", (d) => y(d.R90_10_2015))
    .text((d) => d.nyt_display);

  // Legend (separate small SVG below the chart)
  const legendW = 180;
  const legendH = 33;
  const legend = d3
    .select("body")
    .append("svg")
    .attr("width", legendW)
    .attr("height", legendH)
    .style("display", "block")
    .style("font", "10px sans-serif");

  const ldefs = legend.append("defs");

  const lArrowId = uid("legend-arrow");
  ldefs
    .append("marker")
    .attr("id", lArrowId)
    .attr("markerHeight", 10)
    .attr("markerWidth", 10)
    .attr("refX", 5)
    .attr("refY", 2.5)
    .attr("orient", "auto")
    .append("path")
    .attr("fill", endColor)
    .attr("d", "M0,0v5l7,-2.5Z");

  const lGradId = uid("legend-gradient");
  const lg = ldefs
    .append("linearGradient")
    .attr("id", lGradId)
    .attr("gradientUnits", "userSpaceOnUse")
    .attr("x1", 33)
    .attr("x2", 149);

  lg.append("stop").attr("stop-color", startColor).attr("stop-opacity", 0.5);
  lg.append("stop").attr("stop-color", endColor).attr("offset", "100%");

  legend
    .append("path")
    .attr("fill", "none")
    .attr("stroke", `url(#${lGradId})`)
    .attr("marker-end", `url(#${lArrowId})`)
    .attr("d", arc(33, 16.5, 149, 16.5));

  legend.append("circle").attr("cx", 33).attr("cy", 16.5).attr("r", 2.5);

  legend
    .append("text")
    .attr("x", 4)
    .attr("y", 16.5)
    .attr("dy", "0.36em")
    .attr("text-anchor", "start")
    .text("1980");

  legend
    .append("text")
    .attr("x", 176)
    .attr("y", 16.5)
    .attr("dy", "0.36em")
    .attr("text-anchor", "end")
    .text("2015");
})();
