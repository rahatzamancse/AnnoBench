// Static D3 bar chart (letter frequency) converted from Observable
// Assumptions:
// - Your HTML imports D3 (v6+ or v7+) before this script.
// - alphabet.csv is served next to the HTML (same origin), e.g. ./alphabet.csv

const width = 928;
const height = 500;
const marginTop = 30;
const marginRight = 0;
const marginBottom = 30;
const marginLeft = 40;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .attr("viewBox", `0 0 ${width} ${height}`)
  .style("max-width", "100%")
  .style("height", "auto");

d3.csv("alphabet.csv", d3.autoType).then((data) => {
  // Defensive: ensure expected fields exist and are usable
  data = data
    .filter((d) => d && d.letter != null && d.frequency != null && isFinite(d.frequency))
    .map((d) => ({ letter: String(d.letter), frequency: +d.frequency }));

  // Sort by descending frequency (matches Observable domain order via groupSort)
  const lettersSorted = data
    .slice()
    .sort((a, b) => d3.descending(a.frequency, b.frequency))
    .map((d) => d.letter);

  const x = d3
    .scaleBand()
    .domain(lettersSorted)
    .range([marginLeft, width - marginRight])
    .padding(0.1);

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(data, (d) => d.frequency) || 0])
    .nice()
    .range([height - marginBottom, marginTop]);

  // Bars
  svg
    .append("g")
    .attr("fill", "steelblue")
    .selectAll("rect")
    .data(data)
    .join("rect")
    .attr("x", (d) => x(d.letter))
    .attr("y", (d) => y(d.frequency))
    .attr("width", x.bandwidth())
    .attr("height", (d) => y(0) - y(d.frequency));

  // X axis
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).tickSizeOuter(0));

  // Y axis + label, percent formatting like Observable: (y * 100).toFixed()
  const yAxis = svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).tickFormat((v) => (v * 100).toFixed()));

  yAxis.select(".domain").remove();

  yAxis
    .append("text")
    .attr("x", -marginLeft)
    .attr("y", 10)
    .attr("fill", "currentColor")
    .attr("text-anchor", "start")
    .text("↑ Frequency (%)");
});
