// Threshold encoding (static) — D3.js version of the Observable example
// Assumes your HTML imports D3 (v6+) and this script, and that temperature.csv is reachable.

(async function () {
  const width = 928;
  const height = 500;
  const marginTop = 20;
  const marginRight = 30;
  const marginBottom = 30;
  const marginLeft = 40;

  // Load data (expects columns: date, temperature)
  const temperatures = await d3.csv("temperature.csv", d3.autoType);

  // Scales
  const x = d3
    .scaleUtc()
    .domain(d3.extent(temperatures, (d) => d.date))
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain(d3.extent(temperatures, (d) => d.temperature))
    .nice()
    .range([height - marginBottom, marginTop]);

  // Line generator (step curve, skip NaN temps)
  const line = d3
    .line()
    .curve(d3.curveStep)
    .defined((d) => !Number.isNaN(d.temperature))
    .x((d) => x(d.date))
    .y((d) => y(d.temperature));

  const threshold = d3.median(temperatures, (d) => d.temperature);

  // Create SVG
  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .style("max-width", "100%")
    .style("height", "auto");

  // Axes
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0))
    .call((g) => g.select(".domain").remove());

  const yAxis = svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y))
    .call((g) => g.select(".domain").remove());

  // Add y-axis label "°F" at last tick (as in Observable)
  yAxis
    .select(".tick:last-of-type text")
    .clone(true)
    .attr("x", 3)
    .attr("text-anchor", "start")
    .attr("font-weight", "bold")
    .text("°F");

  // Gradient (unique id)
  const gradientId = `threshold-gradient-${Math.random().toString(16).slice(2)}`;

  const t = y(threshold) / height; // position in [0,1] for the threshold
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const offset = clamp01(t);

  const defs = svg.append("defs");

  defs
    .append("linearGradient")
    .attr("id", gradientId)
    .attr("gradientUnits", "userSpaceOnUse")
    .attr("x1", 0)
    .attr("y1", 0)
    .attr("x2", 0)
    .attr("y2", height)
    .selectAll("stop")
    .data([
      { offset, color: "red" },
      { offset, color: "black" },
    ])
    .join("stop")
    .attr("offset", (d) => d.offset)
    .attr("stop-color", (d) => d.color);

  // Line path
  svg
    .append("path")
    .datum(temperatures)
    .attr("fill", "none")
    .attr("stroke", `url(#${gradientId})`)
    .attr("stroke-width", 1.5)
    .attr("stroke-linejoin", "round")
    .attr("stroke-linecap", "round")
    .attr("d", line);
})();
