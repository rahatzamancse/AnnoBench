// Density contours (Old Faithful) — static D3 version of the Observable example
// Assumptions:
// - Your HTML imports D3 (v6+). Example: <script src="https://d3js.org/d3.v7.min.js"></script>
// - The file "faithful.tsv" is served in the same directory as this JS file.

(async function main() {
  const width = 928;
  const height = 600;
  const marginTop = 20;
  const marginRight = 30;
  const marginBottom = 45;
  const marginLeft = 55;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  // Load data
  let faithful;
  try {
    faithful = await d3.tsv("faithful.tsv", d3.autoType);
  } catch (err) {
    svg
      .append("text")
      .attr("x", marginLeft)
      .attr("y", marginTop + 20)
      .attr("fill", "crimson")
      .style("font", "12px sans-serif")
      .text("Failed to load faithful.tsv. Make sure it is served next to this JS file.");
    // eslint-disable-next-line no-console
    console.error(err);
    return;
  }

  // Scales
  const x = d3
    .scaleLinear()
    .domain(d3.extent(faithful, (d) => d.waiting))
    .nice()
    .rangeRound([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain(d3.extent(faithful, (d) => d.eruptions))
    .nice()
    .rangeRound([height - marginBottom, marginTop]);

  // Density contours (in pixel space)
  const contours = d3
    .contourDensity()
    .x((d) => x(d.waiting))
    .y((d) => y(d.eruptions))
    .size([width, height])
    .bandwidth(30)
    .thresholds(30)(faithful);

  // Axes
  const xAxis = d3.axisBottom(x).tickSizeOuter(0);
  const yAxis = d3.axisLeft(y).tickSizeOuter(0);

  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(xAxis)
    .call((g) => g.select(".domain").remove());

  svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(yAxis)
    .call((g) => g.select(".domain").remove());

  // Axis titles
  svg
    .append("text")
    .attr("x", (marginLeft + (width - marginRight)) / 2)
    .attr("y", height - 10)
    .attr("text-anchor", "middle")
    .attr("font-weight", "bold")
    .text("Idle (min.)");

  svg
    .append("text")
    .attr("x", 14)
    .attr("y", (marginTop + (height - marginBottom)) / 2)
    .attr("text-anchor", "middle")
    .attr("font-weight", "bold")
    .attr("transform", `rotate(-90 14 ${(marginTop + (height - marginBottom)) / 2})`)
    .text("Erupting (min.)");

  // Contours
  svg
    .append("g")
    .attr("fill", "none")
    .attr("stroke", "steelblue")
    .attr("stroke-linejoin", "round")
    .selectAll("path")
    .data(contours)
    .join("path")
    .attr("stroke-width", (d, i) => (i % 5 ? 0.25 : 1))
    .attr("d", d3.geoPath());

  // Points
  svg
    .append("g")
    .attr("stroke", "white")
    .selectAll("circle")
    .data(faithful)
    .join("circle")
    .attr("cx", (d) => x(d.waiting))
    .attr("cy", (d) => y(d.eruptions))
    .attr("r", 2);
})();
