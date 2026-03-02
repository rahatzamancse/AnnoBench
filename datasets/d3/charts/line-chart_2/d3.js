// Static D3 line chart (Apple daily close) adapted from Observable’s “Line chart” example.
// Assumes your HTML already loads D3 (v7+) and that aapl.csv is reachable at "./aapl.csv".

(function () {
  const width = 928;
  const height = 500;
  const marginTop = 20;
  const marginRight = 30;
  const marginBottom = 30;
  const marginLeft = 40;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // Robust date parsing: try ISO first, then fall back to Date.parse.
  const parseISO = d3.utcParse("%Y-%m-%d");
  function parseDate(s) {
    const d1 = parseISO(s);
    if (d1) return d1;
    const t = Date.parse(s);
    return Number.isFinite(t) ? new Date(t) : null;
  }

  d3.csv(
    "aapl.csv",
    (d) => {
      const date = parseDate(d.date);
      const close = d.close == null || d.close === "" ? NaN : +d.close;
      if (!date || !Number.isFinite(close)) return null;
      return { date, close };
    }
  )
    .then((raw) => {
      const aapl = raw.filter((d) => d !== null).sort((a, b) => a.date - b.date);

      // Scales
      const x = d3
        .scaleUtc()
        .domain(d3.extent(aapl, (d) => d.date))
        .range([marginLeft, width - marginRight]);

      const y = d3
        .scaleLinear()
        .domain([0, d3.max(aapl, (d) => d.close) || 0])
        .nice()
        .range([height - marginBottom, marginTop]);

      // Line generator
      const line = d3
        .line()
        .x((d) => x(d.date))
        .y((d) => y(d.close));

      // X axis
      svg
        .append("g")
        .attr("transform", `translate(0,${height - marginBottom})`)
        .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0));

      // Y axis with gridlines and label
      const yAxisG = svg
        .append("g")
        .attr("transform", `translate(${marginLeft},0)`)
        .call(d3.axisLeft(y).ticks(height / 40));

      yAxisG.select(".domain").remove();

      yAxisG
        .selectAll(".tick line")
        .clone()
        .attr("x2", width - marginLeft - marginRight)
        .attr("stroke-opacity", 0.1);

      yAxisG
        .append("text")
        .attr("x", -marginLeft)
        .attr("y", 10)
        .attr("fill", "currentColor")
        .attr("text-anchor", "start")
        .text("↑ Daily close ($)");

      // Line path
      svg
        .append("path")
        .datum(aapl)
        .attr("fill", "none")
        .attr("stroke", "steelblue")
        .attr("stroke-width", 1.5)
        .attr("d", line);
    })
    .catch((err) => {
      console.error("Failed to load or render aapl.csv:", err);
      svg
        .append("text")
        .attr("x", 12)
        .attr("y", 24)
        .attr("fill", "currentColor")
        .style("font", "12px sans-serif")
        .text("Error: could not load aapl.csv (see console).");
    });
})();
