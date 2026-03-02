// Area chart with missing data (static D3.js version)
// Assumes D3 is available globally (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>)
// and that a file named "aapl.csv" is reachable relative to the HTML page.

(async function () {
  // --- Load & normalize data ---
  const raw = await d3.csv("aapl.csv", d3.autoType);

  // Try to robustly pick date + close columns from common Yahoo Finance headers.
  const cols = raw.columns || Object.keys(raw[0] || {});
  const pickCol = (candidates) => {
    const lower = new Map(cols.map((c) => [String(c).toLowerCase(), c]));
    for (const cand of candidates) {
      const hit = lower.get(cand.toLowerCase());
      if (hit) return hit;
    }
    return null;
  };

  const dateCol = pickCol(["date", "timestamp", "time"]);
  const closeCol = pickCol(["close", "adj close", "adjclose", "closing price", "price"]);

  if (!dateCol || !closeCol) {
    throw new Error(
      `Could not find required columns in aapl.csv. Found columns: ${cols.join(", ")}`
    );
  }

  const aapl = raw
    .map((d) => ({
      date: d[dateCol] instanceof Date ? d[dateCol] : new Date(d[dateCol]),
      close: +d[closeCol],
    }))
    .filter((d) => d.date instanceof Date && !Number.isNaN(d.date.valueOf()));

  // Create missing-data variant: first 3 months (UTC) are NaN, like the Observable example.
  const aaplMissing = aapl.map((d) => ({
    ...d,
    close: d.date.getUTCMonth() < 3 ? NaN : d.close,
  }));

  // --- Chart dimensions ---
  const width = 928;
  const height = 500;
  const marginTop = 20;
  const marginRight = 30;
  const marginBottom = 30;
  const marginLeft = 40;

  // --- Scales ---
  const x = d3
    .scaleUtc()
    .domain(d3.extent(aapl, (d) => d.date))
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(aapl, (d) => d.close)])
    .nice()
    .range([height - marginBottom, marginTop]);

  // --- Area generator with gaps for missing values ---
  const area = d3
    .area()
    .defined((d) => !Number.isNaN(d.close))
    .x((d) => x(d.date))
    .y0(y(0))
    .y1((d) => y(d.close));

  // --- SVG container ---
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // --- Areas (under axes) ---
  // Grey: only the defined segments (no gaps), drawn first.
  svg
    .append("path")
    .attr("fill", "#ccc")
    .attr("d", area(aaplMissing.filter((d) => !Number.isNaN(d.close))));

  // Blue: includes gaps (area.defined will break the path).
  svg.append("path").attr("fill", "steelblue").attr("d", area(aaplMissing));

  // --- X axis ---
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0));

  // --- Y axis + gridlines + label ---
  const yAxisG = svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).ticks(height / 40));

  yAxisG.select(".domain").remove();

  // Gridlines
  yAxisG
    .selectAll(".tick line")
    .clone()
    .attr("x2", width - marginLeft - marginRight)
    .attr("stroke-opacity", 0.1);

  // Label
  yAxisG
    .append("text")
    .attr("x", -marginLeft)
    .attr("y", 10)
    .attr("fill", "currentColor")
    .attr("text-anchor", "start")
    .text("↑ Daily close ($)");
})();
