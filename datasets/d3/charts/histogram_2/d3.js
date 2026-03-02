// Static D3 histogram (Observable -> plain JS)
// Expects d3 to be loaded globally (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>)
// Expects the CSV file to be available at ./unemployment-x.csv relative to the HTML file.

(async function main() {
  const width = 960;
  const height = 500;
  const marginTop = 20;
  const marginRight = 20;
  const marginBottom = 30;
  const marginLeft = 40;

  // Load data
  const unemployment = await d3.csv("unemployment-x.csv", d3.autoType);

  // Bin the data
  const bins = d3
    .bin()
    .thresholds(40)
    .value((d) => d.rate)(unemployment);

  // Scales
  const x = d3
    .scaleLinear()
    .domain([bins[0].x0, bins[bins.length - 1].x1])
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(bins, (d) => d.length)])
    .nice()
    .range([height - marginBottom, marginTop]);

  // SVG
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // Bars
  svg
    .append("g")
    .attr("fill", "steelblue")
    .selectAll("rect")
    .data(bins)
    .join("rect")
    .attr("x", (d) => x(d.x0) + 1)
    .attr("width", (d) => Math.max(0, x(d.x1) - x(d.x0) - 1))
    .attr("y", (d) => y(d.length))
    .attr("height", (d) => y(0) - y(d.length));

  // X axis + label
  const gx = svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0));

  gx.append("text")
    .attr("x", width)
    .attr("y", marginBottom - 4)
    .attr("fill", "currentColor")
    .attr("text-anchor", "end")
    .text("Unemployment rate (%) →");

  // Y axis + label (remove domain line)
  const gy = svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).ticks(height / 40));

  gy.select(".domain").remove();

  gy.append("text")
    .attr("x", -marginLeft)
    .attr("y", 10)
    .attr("fill", "currentColor")
    .attr("text-anchor", "start")
    .text("↑ Frequency (no. of counties)");
})();
