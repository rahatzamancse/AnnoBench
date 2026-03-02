// Line chart with missing data (static) — Observable → plain D3.js
// Assumes your HTML already loads d3 v7+ globally as `d3`.
// Assumes aapl.csv is available relative to the HTML (same folder unless you change the path).

(() => {
  const width = 928;
  const height = 500;
  const marginTop = 20;
  const marginRight = 30;
  const marginBottom = 30;
  const marginLeft = 40;

  // Create the SVG container (append directly to body as requested).
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // Load data and render.
  d3.csv("aapl.csv", d3.autoType)
    .then((aapl) => {
      // Create missing-data variant: Jan–Mar (UTC months 0,1,2) set to NaN.
      const aaplMissing = aapl.map((d) => ({
        ...d,
        close: d.date.getUTCMonth() < 3 ? NaN : d.close
      }));

      // Scales.
      const x = d3
        .scaleUtc()
        .domain(d3.extent(aapl, (d) => d.date))
        .range([marginLeft, width - marginRight]);

      const y = d3
        .scaleLinear()
        .domain([0, d3.max(aapl, (d) => d.close)])
        .nice()
        .range([height - marginBottom, marginTop]);

      // Line generator with gaps for missing data.
      const line = d3
        .line()
        .defined((d) => !Number.isNaN(d.close))
        .x((d) => x(d.date))
        .y((d) => y(d.close));

      // X axis.
      svg
        .append("g")
        .attr("transform", `translate(0,${height - marginBottom})`)
        .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0));

      // Y axis + grid + label.
      const gy = svg
        .append("g")
        .attr("transform", `translate(${marginLeft},0)`)
        .call(d3.axisLeft(y).ticks(height / 40));

      gy.select(".domain").remove();

      gy.selectAll(".tick line")
        .clone()
        .attr("x2", width - marginLeft - marginRight)
        .attr("stroke-opacity", 0.1);

      gy.append("text")
        .attr("x", -marginLeft)
        .attr("y", 10)
        .attr("fill", "currentColor")
        .attr("text-anchor", "start")
        .text("↑ Daily close ($)");

      // Interpolated (no-gap) line in gray:
      // Use only defined points, then connect continuously by removing the `.defined` constraint
      // for this specific path.
      const interpLine = d3
        .line()
        .x((d) => x(d.date))
        .y((d) => y(d.close));

      svg
        .append("path")
        .attr("fill", "none")
        .attr("stroke", "#ccc")
        .attr("stroke-width", 1.5)
        .attr("d", interpLine(aaplMissing.filter((d) => !Number.isNaN(d.close))));

      // Missing-data line with gaps in steelblue.
      svg
        .append("path")
        .attr("fill", "none")
        .attr("stroke", "steelblue")
        .attr("stroke-width", 1.5)
        .attr("d", line(aaplMissing));
    })
    .catch((err) => {
      console.error("Failed to load or render aapl.csv:", err);
      d3.select("body")
        .append("pre")
        .style("color", "crimson")
        .text(String(err));
    });
})();
