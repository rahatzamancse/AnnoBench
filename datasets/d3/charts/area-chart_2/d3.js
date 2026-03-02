// Area chart (static) — D3.js version of the Observable example.
//
// Assumptions:
// - Your HTML imports D3 (v7+) and then imports this file.
// - The HTML body is empty.
// - The CSV is available at "./aapl.csv" (same folder as your HTML / this JS),
//   with columns including: date, close (and possibly others). Date should be parseable.
//
// If your CSV has a different path/format, update CSV_URL and/or the row parser.

const CSV_URL = "./aapl.csv";

// Match Observable's defaults.
const width = 928;
const height = 500;
const marginTop = 20;
const marginRight = 30;
const marginBottom = 30;
const marginLeft = 40;

// Create the SVG container (append to body per your requirement).
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .attr("viewBox", `0 0 ${width} ${height}`)
  .style("max-width", "100%")
  .style("height", "auto")
  .style("display", "block");

// Load data and render.
d3.csv(
  CSV_URL,
  (d) => {
    // Try to be robust to common CSV formats.
    // Observable's aapl.csv typically has date + OHLC; date is ISO-like.
    const date =
      d.date instanceof Date
        ? d.date
        : d3.utcParse("%Y-%m-%d")(d.date) ||
          d3.utcParse("%Y-%m-%dT%H:%M:%S.%LZ")(d.date) ||
          d3.isoParse(d.date);

    return {
      date,
      close: d.close !== undefined && d.close !== "" ? +d.close : NaN,
    };
  }
).then((aaplRaw) => {
  // Filter out bad rows.
  const aapl = aaplRaw
    .filter((d) => d.date instanceof Date && !isNaN(d.date) && isFinite(d.close))
    .sort((a, b) => a.date - b.date);

  // Scales
  const x = d3
    .scaleUtc()
    .domain(d3.extent(aapl, (d) => d.date))
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(aapl, (d) => d.close) || 0])
    .range([height - marginBottom, marginTop]);

  // Area generator
  const area = d3
    .area()
    .x((d) => x(d.date))
    .y0(y(0))
    .y1((d) => y(d.close));

  // Area path (under axes)
  svg
    .append("path")
    .datum(aapl)
    .attr("fill", "steelblue")
    .attr("d", area);

  // X axis
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0));

  // Y axis (with gridlines and label)
  const yAxisG = svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).ticks(height / 40));

  // Remove domain line
  yAxisG.select(".domain").remove();

  // Grid lines: clone tick lines across plot width
  yAxisG
    .selectAll(".tick line")
    .clone()
    .attr("x2", width - marginLeft - marginRight)
    .attr("stroke-opacity", 0.1);

  // Y-axis label (same placement as Observable)
  yAxisG
    .append("text")
    .attr("x", -marginLeft)
    .attr("y", 10)
    .attr("fill", "currentColor")
    .attr("text-anchor", "start")
    .text("↑ Daily close ($)");
}).catch((err) => {
  // Fail loud in console for debugging.
  console.error("Failed to load or render area chart:", err);

  // Minimal user-visible hint.
  d3.select("body")
    .append("pre")
    .style("white-space", "pre-wrap")
    .style("font", "12px/1.4 sans-serif")
    .text(
      `Error loading/rendering chart.\n` +
        `Check that "${CSV_URL}" is reachable and includes "date" and "close" columns.\n\n` +
        String(err)
    );
});
