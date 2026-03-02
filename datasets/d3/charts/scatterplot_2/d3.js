// Scatterplot (static) — loads mtcars.csv from the same directory as this script.
// Requires D3 to be loaded globally (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>).

(async function main() {
  const width = 928;
  const height = 600;
  const marginTop = 25;
  const marginRight = 20;
  const marginBottom = 35;
  const marginLeft = 40;

  // Load data (expects columns: mpg, hp, name; plus any extras are fine)
  const cars = await d3.csv("mtcars.csv", d3.autoType);

  // Scales
  const x = d3
    .scaleLinear()
    .domain(d3.extent(cars, (d) => d.mpg))
    .nice()
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain(d3.extent(cars, (d) => d.hp))
    .nice()
    .range([height - marginBottom, marginTop]);

  // SVG
  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  // Grid
  const grid = svg
    .append("g")
    .attr("stroke", "currentColor")
    .attr("stroke-opacity", 0.1);

  grid
    .append("g")
    .selectAll("line")
    .data(x.ticks(Math.max(2, Math.floor(width / 80))))
    .join("line")
    .attr("x1", (d) => 0.5 + x(d))
    .attr("x2", (d) => 0.5 + x(d))
    .attr("y1", marginTop)
    .attr("y2", height - marginBottom);

  grid
    .append("g")
    .selectAll("line")
    .data(y.ticks())
    .join("line")
    .attr("y1", (d) => 0.5 + y(d))
    .attr("y2", (d) => 0.5 + y(d))
    .attr("x1", marginLeft)
    .attr("x2", width - marginRight);

  // Axes
  const xAxis = d3.axisBottom(x).ticks(Math.max(2, Math.floor(width / 80)));
  const yAxis = d3.axisLeft(y);

  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(xAxis)
    .call((g) => g.select(".domain").remove())
    .call((g) =>
      g
        .append("text")
        .attr("x", width - marginRight)
        .attr("y", marginBottom - 4)
        .attr("fill", "currentColor")
        .attr("text-anchor", "end")
        .text("Miles per gallon →")
    );

  svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(yAxis)
    .call((g) => g.select(".domain").remove())
    .call((g) =>
      g
        .append("text")
        .attr("x", -marginLeft)
        .attr("y", 10)
        .attr("fill", "currentColor")
        .attr("text-anchor", "start")
        .text("↑ Horsepower")
    );

  // Dots
  svg
    .append("g")
    .attr("stroke", "steelblue")
    .attr("stroke-width", 1.5)
    .attr("fill", "none")
    .selectAll("circle")
    .data(cars)
    .join("circle")
    .attr("cx", (d) => x(d.mpg))
    .attr("cy", (d) => y(d.hp))
    .attr("r", 3);

  // Labels
  svg
    .append("g")
    .attr("font-family", "sans-serif")
    .attr("font-size", 10)
    .selectAll("text")
    .data(cars)
    .join("text")
    .attr("dy", "0.35em")
    .attr("x", (d) => x(d.mpg) + 7)
    .attr("y", (d) => y(d.hp))
    .text((d) => d.name ?? "");
})();
