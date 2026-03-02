// Scatterplot with shapes (Iris) — static D3.js version
// Assumptions:
// - Your HTML imports D3 (v6+ recommended) and this JS file.
// - iris.csv is available next to the HTML (or adjust IRIS_CSV_URL).

const IRIS_CSV_URL = "./iris.csv";

// ---- Chart constants ----
const width = 928;
const height = 600;
const marginTop = 25;
const marginRight = 20;
const marginBottom = 35;
const marginLeft = 40;

// ---- Build SVG ----
const svg = d3
  .select("body")
  .append("svg")
  .attr("viewBox", `0 0 ${width} ${height}`)
  .attr("width", width)
  .attr("height", height)
  .style("max-width", "100%")
  .style("height", "auto");

// ---- Load data and render ----
d3.csv(IRIS_CSV_URL, d3.autoType)
  .then((data) => {
    // Positional scales
    const x = d3
      .scaleLinear()
      .domain(d3.extent(data, (d) => d.sepalLength))
      .nice()
      .range([marginLeft, width - marginRight]);

    const y = d3
      .scaleLinear()
      .domain(d3.extent(data, (d) => d.sepalWidth))
      .nice()
      .range([height - marginBottom, marginTop]);

    // Categorical scales
    const speciesDomain = Array.from(new Set(data.map((d) => d.species)));
    const color = d3.scaleOrdinal(speciesDomain, d3.schemeCategory10);

    const symbolPaths = d3.symbols.map((s) => d3.symbol().type(s)()); // default size
    const shape = d3.scaleOrdinal(speciesDomain, symbolPaths);

    // Grid
    svg
      .append("g")
      .attr("stroke", "currentColor")
      .attr("stroke-opacity", 0.1)
      .call((g) =>
        g
          .append("g")
          .selectAll("line")
          .data(x.ticks(Math.max(2, Math.floor(width / 80))))
          .join("line")
          .attr("x1", (d) => 0.5 + x(d))
          .attr("x2", (d) => 0.5 + x(d))
          .attr("y1", marginTop)
          .attr("y2", height - marginBottom)
      )
      .call((g) =>
        g
          .append("g")
          .selectAll("line")
          .data(y.ticks())
          .join("line")
          .attr("y1", (d) => 0.5 + y(d))
          .attr("y2", (d) => 0.5 + y(d))
          .attr("x1", marginLeft)
          .attr("x2", width - marginRight)
      );

    // Axes
    svg
      .append("g")
      .attr("transform", `translate(0,${height - marginBottom})`)
      .call(d3.axisBottom(x).ticks(Math.max(2, Math.floor(width / 80))))
      .call((g) => g.select(".domain").remove())
      .call((g) =>
        g
          .append("text")
          .attr("x", width)
          .attr("y", marginBottom - 4)
          .attr("fill", "currentColor")
          .attr("text-anchor", "end")
          .text("Sepal length (cm) →")
      );

    svg
      .append("g")
      .attr("transform", `translate(${marginLeft},0)`)
      .call(d3.axisLeft(y))
      .call((g) => g.select(".domain").remove())
      .call((g) =>
        g
          .append("text")
          .attr("x", -marginLeft)
          .attr("y", 10)
          .attr("fill", "currentColor")
          .attr("text-anchor", "start")
          .text("↑ Sepal width (cm)")
      );

    // Points (symbols)
    svg
      .append("g")
      .attr("stroke-width", 1.5)
      .attr("font-family", "sans-serif")
      .attr("font-size", 10)
      .selectAll("path")
      .data(data)
      .join("path")
      .attr("transform", (d) => `translate(${x(d.sepalLength)},${y(d.sepalWidth)})`)
      .attr("fill", (d) => color(d.species))
      .attr("d", (d) => shape(d.species));

    // Legend (HTML, static)
    const legendId = `legend-${Math.random().toString(16).slice(2)}`;

    d3.select("body")
      .insert("style", ":first-child")
      .text(`
.${legendId} {
  display: flex;
  min-height: 33px;
  font: 10px sans-serif;
  margin-left: 20px;
  margin-bottom: 6px;
}
.${legendId}-item {
  display: flex;
  align-items: center;
  margin-right: 10px;
}
`);

    const legend = d3
      .select("body")
      .insert("div", "svg")
      .attr("class", legendId);

    const items = legend
      .selectAll("div")
      .data(speciesDomain)
      .join("div")
      .attr("class", `${legendId}-item`);

    items
      .append("svg")
      .attr("viewBox", "-10 -10 20 20")
      .attr("width", 20)
      .attr("height", 20)
      .style("margin-right", "3px")
      .append("path")
      .attr("fill", (d) => color(d))
      .attr("d", (d) => shape(d));

    items.append("div").text((d) => d);
  })
  .catch((err) => {
    console.error("Failed to load or render iris.csv:", err);
    d3.select("body")
      .append("pre")
      .style("color", "crimson")
      .text(`Error: ${err?.message ?? err}`);
  });
