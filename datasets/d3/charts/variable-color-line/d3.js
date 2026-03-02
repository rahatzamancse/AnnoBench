// Variable-color line (static)
// Assumes D3 v6+ is loaded globally as `d3`.
// Assumes this script is loaded from a page where the CSV is reachable at the path below.

(() => {
  const width = 928;
  const height = 500;
  const marginTop = 20;
  const marginRight = 20;
  const marginBottom = 30;
  const marginLeft = 40;

  // Update this if your file lives elsewhere relative to the HTML page.
  const DATA_URL =
    "fcm.csv";

  const conditions = new Map([
    ["CLR", { label: "Clear", color: "deepskyblue" }],
    ["FEW", { label: "Few clouds", color: "lightskyblue" }],
    ["SCT", { label: "Scattered clouds", color: "lightblue" }],
    ["BKN", { label: "Broken clouds", color: "#aaaaaa" }],
    ["OVC", { label: "Overcast", color: "#666666" }],
    ["VV ", { label: "Indefinite ceiling (vertical visibility)", color: "#666666" }]
  ]);

  // Root SVG (the visualization)
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height + 52) // extra room for legend under chart
    .attr("viewBox", [0, 0, width, height + 52])
    .style("max-width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  // A group that holds the main chart in the top `height` pixels
  const gChart = svg.append("g");

  // Title (optional; matches Observable gallery style loosely)
  // Comment out if you want it totally bare.
  gChart
    .append("text")
    .attr("x", marginLeft)
    .attr("y", 14)
    .attr("font-size", 12)
    .attr("fill", "currentColor")
    .text("Variable-color line");

  // Load & render
  d3.csv(DATA_URL, d3.autoType).then((data) => {
    // Ensure date is a Date (autoType usually does this if ISO-ish; keep a fallback).
    for (const d of data) {
      if (!(d.date instanceof Date)) d.date = new Date(d.date);
    }

    // Sort by time to make step curve/gradient sensible
    data.sort((a, b) => a.date - b.date);

    // Scales
    const x = d3
      .scaleUtc()
      .domain(d3.extent(data, (d) => d.date))
      .rangeRound([marginLeft, width - marginRight]);

    const y = d3
      .scaleLinear()
      .domain(d3.extent(data, (d) => d.temperature))
      .nice()
      .rangeRound([height - marginBottom, marginTop]);

    const color = d3
      .scaleOrdinal(
        Array.from(conditions.keys()),
        Array.from(conditions.values(), (d) => d.color)
      )
      .unknown("black");

    // Line generator (step)
    const line = d3
      .line()
      .curve(d3.curveStep)
      .x((d) => x(d.date))
      .y((d) => y(d.temperature));

    // Axes
    gChart
      .append("g")
      .attr("transform", `translate(0,${height - marginBottom})`)
      .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0))
      .call((gg) => gg.select(".domain").remove());

    const yAxis = gChart
      .append("g")
      .attr("transform", `translate(${marginLeft},0)`)
      .call(d3.axisLeft(y))
      .call((gg) => gg.select(".domain").remove());

    // Y-axis label
    yAxis
      .append("text")
      .attr("x", -marginLeft)
      .attr("y", marginTop - 8)
      .attr("fill", "currentColor")
      .attr("text-anchor", "start")
      .attr("font-weight", "600")
      .text("Temperature (°F)");

    // Grid
    const gGrid = gChart
      .append("g")
      .attr("stroke", "currentColor")
      .attr("stroke-opacity", 0.1);

    gGrid
      .append("g")
      .selectAll("line")
      .data(x.ticks())
      .join("line")
      .attr("x1", (d) => 0.5 + x(d))
      .attr("x2", (d) => 0.5 + x(d))
      .attr("y1", marginTop)
      .attr("y2", height - marginBottom);

    gGrid
      .append("g")
      .selectAll("line")
      .data(y.ticks())
      .join("line")
      .attr("y1", (d) => 0.5 + y(d))
      .attr("y2", (d) => 0.5 + y(d))
      .attr("x1", marginLeft)
      .attr("x2", width - marginRight);

    // Gradient (id is stable since chart is static)
    const defs = gChart.append("defs");
    const gradientId = "color-gradient";

    const grad = defs
      .append("linearGradient")
      .attr("id", gradientId)
      .attr("gradientUnits", "userSpaceOnUse")
      .attr("x1", 0)
      .attr("x2", width)
      .attr("y1", 0)
      .attr("y2", 0);

    // One stop per row (matches the Observable example)
    grad
      .selectAll("stop")
      .data(data)
      .join("stop")
      .attr("offset", (d) => x(d.date) / width)
      .attr("stop-color", (d) => color(d.condition));

    // Path
    gChart
      .append("path")
      .datum(data)
      .attr("fill", "none")
      .attr("stroke", `url(#${gradientId})`)
      .attr("stroke-width", 2)
      .attr("stroke-linejoin", "round")
      .attr("stroke-linecap", "round")
      .attr("d", line);

    // Legend (rendered in-SVG, below the chart)
    const legendY = height + 18;
    const legend = svg.append("g").attr("transform", `translate(${marginLeft},${legendY})`);

    const entries = Array.from(conditions.entries()); // [code, {label,color}]
    const itemW = 78;
    const sw = 14;

    const item = legend
      .selectAll("g")
      .data(entries)
      .join("g")
      .attr("transform", (_, i) => `translate(${i * itemW},0)`);

    item
      .append("rect")
      .attr("x", 0)
      .attr("y", -sw + 2)
      .attr("width", sw)
      .attr("height", sw)
      .attr("fill", (d) => d[1].color)
      .attr("stroke", "rgba(0,0,0,0.25)");

    item
      .append("text")
      .attr("x", sw + 6)
      .attr("y", 0)
      .attr("dominant-baseline", "alphabetic")
      .attr("fill", "currentColor")
      .text((d) => d[0]);

    // Tooltip title on legend items (static, no interactivity)
    item.append("title").text((d) => d[1].label);
  });
})();
