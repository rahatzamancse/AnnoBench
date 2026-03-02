// Inline labels (static) — converted from Observable to plain D3.
// Assumptions:
// - D3 v6+ is loaded globally (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)
// - fruit.csv is available next to your HTML/JS (same origin), at "./fruit.csv"

(async function main() {
  // ---- Load + reshape data (wide -> long) ----
  const parseDate = d3.utcParse("%Y-%m-%d");

  const wide = await d3.csv("./fruit.csv", (row) => {
    const out = { ...row };
    out.date = row.date instanceof Date ? row.date : parseDate(row.date);
    // keep other columns as numbers when possible
    for (const k of Object.keys(out)) {
      if (k !== "date" && k !== "Date" && k !== "fruit") {
        const v = out[k];
        const num = v === "" || v == null ? NaN : +v;
        if (!Number.isNaN(num)) out[k] = num;
      }
    }
    return out;
  });

  const columns = wide.columns || (wide.length ? Object.keys(wide[0]) : []);
  const fruitCols = columns.filter((c) => c !== "date" && c !== "Date");

  const fruit = wide.flatMap((d) =>
    fruitCols.map((f) => ({
      date: d.date,
      fruit: f,
      value: d[f]
    }))
  );

  // ---- Chart dimensions ----
  const width = 928;
  const height = 500;
  const marginTop = 30;
  const marginRight = 50;
  const marginBottom = 30;
  const marginLeft = 30;

  // ---- Scales ----
  const x = d3
    .scaleUtc()
    .domain(d3.extent(fruit, (d) => d.date))
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(fruit, (d) => d.value) || 0])
    .nice()
    .range([height - marginBottom, marginTop]);

  const color = d3
    .scaleOrdinal()
    .domain(Array.from(new Set(fruit.map((d) => d.fruit))))
    .range(d3.schemeCategory10);

  // ---- SVG container ----
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  // ---- X axis ----
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0));

  // ---- Series groups ----
  const grouped = d3.group(fruit, (d) => d.fruit);

  const serie = svg
    .append("g")
    .selectAll("g")
    .data(grouped, (d) => d[0])
    .join("g");

  // ---- Lines ----
  const line = d3
    .line()
    .x((d) => x(d.date))
    .y((d) => y(d.value));

  serie
    .append("path")
    .attr("fill", "none")
    .attr("stroke", (d) => color(d[0]))
    .attr("stroke-width", 1.5)
    .attr("d", (d) => line(d[1]));

  // ---- Inline labels with halo + last label includes fruit name ----
  const labels = serie
    .append("g")
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("text-anchor", "middle")
    .selectAll("text.value")
    .data((d) => d[1])
    .join("text")
    .attr("class", "value")
    .attr("dy", "0.35em")
    .attr("x", (d) => x(d.date))
    .attr("y", (d) => y(d.value))
    .text((d) => d.value);

  // Add fruit name on the last label in each series
  serie.each(function (seriesEntry) {
    const seriesName = seriesEntry[0];
    const seriesValues = seriesEntry[1];
    if (!seriesValues || !seriesValues.length) return;

    const last = seriesValues[seriesValues.length - 1];
    d3.select(this)
      .selectAll("text.value")
      .filter((d) => d === last)
      .append("tspan")
      .attr("font-weight", "bold")
      .text(() => ` ${seriesName}`);
  });

  // Halo behind text: clone, send behind, stroke white
  labels
    .clone(true)
    .lower()
    .attr("fill", "none")
    .attr("stroke", "white")
    .attr("stroke-width", 6);
})();
