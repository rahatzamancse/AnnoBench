// Stacked horizontal bar chart: US population by state and age (static).
// Expects d3 to already be loaded by the HTML (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)
// Expects the CSV file to be available at: ./us-population-state-age.csv

(async function main() {
  const csvUrl = "us-population-state-age.csv";

  // ---- Load + reshape data (match Observable logic) ----
  const raw = await d3.csv(csvUrl, d3.autoType);

  // In the Observable, the state name column is d.name and the rest are age columns.
  // We'll assume the first column is the state name (often "name") and use that.
  const cols = raw.columns ?? Object.keys(raw[0] ?? {});
  if (!cols.length) throw new Error("CSV appears empty or missing headers.");

  const stateCol = cols[0]; // typically "name"
  const ageCols = cols.slice(1);

  const data = [];
  for (const row of raw) {
    const state = row[stateCol];
    for (const age of ageCols) {
      data.push({ state, age, population: row[age] });
    }
  }

  // ---- Chart constants ----
  const width = 928;
  const marginTop = 30;
  const marginRight = 10;
  const marginBottom = 0;
  const marginLeft = 30;

  // ---- Stack preparation (match Observable: stack(index(data, state, age))) ----
  const ages = Array.from(d3.union(data.map(d => d.age))); // distinct, in input order
  const indexed = d3.index(data, d => d.state, d => d.age); // Map(state -> Map(age -> datum))

  const series = d3.stack()
    .keys(ages)
    .value(([, byAge], key) => {
      const v = byAge.get(key);
      return v ? v.population : 0;
    })(indexed);

  const height = (series[0]?.length ?? 0) * 25 + marginTop + marginBottom;

  // ---- Scales ----
  const x = d3.scaleLinear()
    .domain([0, d3.max(series, s => d3.max(s, d => d[1])) || 0])
    .range([marginLeft, width - marginRight]);

  const y = d3.scaleBand()
    .domain(d3.groupSort(
      data,
      D => -d3.sum(D, d => d.population),
      d => d.state
    ))
    .range([marginTop, height - marginBottom])
    .padding(0.08);

  // Use Spectral if possible; otherwise fall back to a safe categorical set.
  const spectral = d3.schemeSpectral?.[series.length];
  const color = d3.scaleOrdinal()
    .domain(series.map(d => d.key))
    .range(spectral ?? d3.schemeTableau10)
    .unknown("#ccc");

  const formatValue = v => (Number.isFinite(v) ? v.toLocaleString("en-US") : "N/A");

  // ---- SVG ----
  const svg = d3.select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("style", "max-width: 100%; height: auto;");

  // ---- Bars ----
  svg.append("g")
    .selectAll("g")
    .data(series)
    .join("g")
      .attr("fill", d => color(d.key))
    .selectAll("rect")
    .data(S => S.map(d => (d.key = S.key, d)))
    .join("rect")
      .attr("x", d => x(d[0]))
      .attr("y", d => y(d.data[0]))
      .attr("height", y.bandwidth())
      .attr("width", d => x(d[1]) - x(d[0]))
    .append("title")
      .text(d => {
        const state = d.data[0];
        const byAge = d.data[1];
        const pop = byAge?.get(d.key)?.population;
        return `${state} ${d.key}\n${formatValue(pop)}`;
      });

  // ---- Axes ----
  svg.append("g")
    .attr("transform", `translate(0,${marginTop})`)
    .call(d3.axisTop(x).ticks(width / 100, "s"))
    .call(g => g.selectAll(".domain").remove());

  svg.append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).tickSizeOuter(0))
    .call(g => g.selectAll(".domain").remove());

  // ---- Static legend (replaces Observable color-legend import) ----
  // Simple swatch legend at top-right.
  const legendPadding = 10;
  const swatchSize = 10;
  const rowH = 14;

  const legend = svg.append("g")
    .attr("font-family", "sans-serif")
    .attr("font-size", 10)
    .attr("transform", `translate(${width - marginRight - 170},${legendPadding})`);

  const legendTitle = legend.append("text")
    .attr("x", 0)
    .attr("y", 10)
    .attr("font-weight", 600)
    .text("Age");

  const legendItems = legend.append("g")
    .attr("transform", `translate(0,${16})`)
    .selectAll("g")
    .data(color.domain())
    .join("g")
      .attr("transform", (_, i) => `translate(0,${i * rowH})`);

  legendItems.append("rect")
    .attr("width", swatchSize)
    .attr("height", swatchSize)
    .attr("y", -swatchSize + 10)
    .attr("fill", d => color(d));

  legendItems.append("text")
    .attr("x", swatchSize + 6)
    .attr("y", 10)
    .text(d => d);

  // Keep legend from overflowing the chart if there are many age bins.
  // (No interactivity; just clip.)
  const maxLegendHeight = marginTop - 2 * legendPadding;
  if (maxLegendHeight > 0) {
    legend.attr("clip-path", "url(#legend-clip)");
    svg.append("clipPath")
      .attr("id", "legend-clip")
      .append("rect")
      .attr("x", width - marginRight - 170)
      .attr("y", 0)
      .attr("width", 170)
      .attr("height", marginTop);
  }

})().catch(err => {
  console.error(err);
  d3.select("body")
    .append("pre")
    .style("color", "crimson")
    .text(String(err));
});
