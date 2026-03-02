// Global temperature trends (static)
// Assumes D3 (v6+) is loaded globally and temperatures.csv is served next to this JS file.

(async function () {
  const width = 928;
  const height = 600;
  const marginTop = 20;
  const marginRight = 30;
  const marginBottom = 30;
  const marginLeft = 40;

  // ---- Load + pivot data (Year row -> 12 monthly rows) ----
  const csvText = await d3.text("temperatures.csv");
  const rows = d3.csvParse(csvText);
  const columns = rows.columns;

  const data = [];
  for (const r of rows) {
    const year = +r.Year;
    for (let i = 1; i < 13; i++) {
      const v = +r[columns[i]];
      if (!Number.isFinite(year) || !Number.isFinite(v)) continue; // skip missing
      data.push({ date: new Date(Date.UTC(year, i - 1, 1)), value: v });
    }
  }

  // ---- Scales ----
  const x = d3
    .scaleUtc()
    .domain(d3.extent(data, (d) => d.date))
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain(d3.extent(data, (d) => d.value))
    .nice()
    .range([height - marginBottom, marginTop]);

  const maxAbs = d3.max(data, (d) => Math.abs(d.value)) ?? 0;

  // Symmetric diverging color scale.
  const color = d3
    .scaleSequential()
    .domain([maxAbs, -maxAbs])
    .interpolator(d3.interpolateRdBu);

  // ---- SVG ----
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // ---- Axes ----
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80))
    .call((g) => g.select(".domain").remove());

  const yAxisG = svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).ticks(null, "+"))
    .call((g) => g.select(".domain").remove());

  // gridlines (clone tick lines)
  yAxisG
    .selectAll(".tick line")
    .clone()
    .attr("x2", width - marginRight - marginLeft)
    .attr("stroke-opacity", (d) => (d === 0 ? 1 : 0.1));

  // y-axis label
  yAxisG
    .append("text")
    .attr("fill", "#000")
    .attr("x", 5)
    .attr("y", marginTop)
    .attr("dy", "0.32em")
    .attr("text-anchor", "start")
    .attr("font-weight", "bold")
    .text("Anomaly (°C)");

  // ---- Marks ----
  svg
    .append("g")
    .attr("stroke", "#000")
    .attr("stroke-opacity", 0.2)
    .selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", (d) => x(d.date))
    .attr("cy", (d) => y(d.value))
    .attr("fill", (d) => color(d.value))
    .attr("r", 2.5);
})();
