// Band chart (area between daily low/high temperatures)
// Assumes D3 is loaded globally (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)
// and that temp.csv is served next to this JS file (or adjust the path below).

(async function () {
  const width = 928;
  const height = 600;
  const marginTop = 20;
  const marginRight = 30;
  const marginBottom = 30;
  const marginLeft = 40;

  // Try common date formats found in D3 examples; fall back to autoType if needed.
  const parseDateISO = d3.utcParse("%Y-%m-%d");
  const parseDateMDY = d3.utcParse("%m/%d/%Y");

  const sftemp = await d3.csv("temp.csv", (d) => {
    const dateStr = (d.date ?? d.Date ?? d.DATE ?? "").trim();
    const date =
      parseDateISO(dateStr) ||
      parseDateMDY(dateStr) ||
      (dateStr ? new Date(dateStr) : null);

    const low = d.low ?? d.Low ?? d.LOW;
    const high = d.high ?? d.High ?? d.HIGH;

    return {
      date,
      low: low == null || low === "" ? NaN : +low,
      high: high == null || high === "" ? NaN : +high
    };
  });

  // Filter any malformed rows.
  const data = sftemp.filter(
    (d) => d.date instanceof Date && !isNaN(+d.date) && isFinite(d.low) && isFinite(d.high)
  );

  const x = d3
    .scaleUtc()
    .domain(d3.extent(data, (d) => d.date))
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain([d3.min(data, (d) => d.low), d3.max(data, (d) => d.high)])
    .nice(10)
    .range([height - marginBottom, marginTop]);

  const area = d3
    .area()
    .curve(d3.curveStep)
    .x((d) => x(d.date))
    .y0((d) => y(d.low))
    .y1((d) => y(d.high));

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // Area band
  svg
    .append("path")
    .datum(data)
    .attr("fill", "steelblue")
    .attr("d", area);

  // X axis
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0))
    .call((g) => g.select(".domain").remove());

  // Y axis + grid + label
  const yAxisG = svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y))
    .call((g) => g.select(".domain").remove());

  // Gridlines
  yAxisG
    .selectAll(".tick line")
    .clone()
    .attr("x2", width - marginLeft - marginRight)
    .attr("stroke-opacity", 0.1);

  // Y label
  yAxisG
    .append("text")
    .attr("x", -marginLeft)
    .attr("y", 10)
    .attr("fill", "currentColor")
    .attr("text-anchor", "start")
    .text("↑ Temperature (°F)");
})();
