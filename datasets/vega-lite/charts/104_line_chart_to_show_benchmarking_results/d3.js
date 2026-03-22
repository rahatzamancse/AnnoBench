const width = 400;
const height = 200;
const margin = {top: 10, right: 20, bottom: 35, left: 60};
const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const falcon = [16.82,19.76,16.08,19.58,16.42,16.2,16.02,15.94,16.28,16.12,16.16,16.12,16.14,16.1,16.2,16.26,19.36,19.7,15.94,19.14,16.2,16.12,19.52,19.7,16.2,20.98,16.3,16.42,16.82,16.5,16.56,16.18,16.08,16.24,16.04,16.3,19.4,15.7,16.24,15.92,16.26,16.22,16.52,16.46,16.36,15.72,16.06,15.96,16.48,16.6,16.24,16.94,16.22,15.96,15.9,16.48,16.32,15.76,16,16.18,16.22,15.8,16.14,16.3,16.36,16.26,15.96,15.94,16.54,16.14,16.26,16.2,15.9,16.08,16.08,15.7,15.66,16.14,23.1,16.6,16.42,16.02,15.62,16.36,15.72,15.92,15.56,16.34,22.82,15.66,15.56,16,16,15.82,16.4,16.46,16.06,16.24,15.8,16.16,16.36,19.7,16.1,16.14,15.82,16.44,16.14,16.02,15.86,16.06,16.02,15.92,15.82,16.58,15.88,16.58,15.7,19.38,19.24,16,15.98,15.96,16.2,15.98,16.34,16.32,16.26,15.92,15.54,16.14,16.46,16.34,15.82,19.72,15.76,16.5,15.72,16.08,16.44,16.2,15.96,16,16.1,19.32,16.1,16.18,15.96,22.64,15.9,16.28,16.1,15.92,16.08,16.26,15.9,15.82,15.7,15.98,16.38,16.04,19.42,15.94,16.16,15.96,16.26,15.78,15.88,15.98,16.06,16.12,23.02,15.62,15.92,16.06,14.78,16.26,19.52,16.32,16.6,16.22,19.74,19.46,15.94,15.84,16.1,16.46,16.18,16.1,15.94,16.06,15.86,15.82,16.04,16.18,15.82,17.3,15.94,15.74,15.72,15.68,15.62,15.6,16.04,15.5,15.6,19.44,15.96,16.24,16.04,16.24];
const square = [24.2,17.9,15.8,58.4,151,2523.1,245.3,136,72.3,55.7,42.4,37.7,30.1,30.1,21.8,20.6,21.8,17.6,18.2,21,941.7,177.4,2821.8,359.2,318,217.1,126,69,57.8,45.3,35.6,29.1,23.8,44.2,17.7,17.7,15.7,27.8,22.8,3853.6,91.6,181.4,476.3,265.9,254.6,2583.2,124.8,73.2,56.4,48.7,41.6,21.1,20.3,21.3,18.3,17.1,19.5,828.2,162.2,217.9,205.5,197.6,2249.8,103.1,71.7,57.6,41.4,34.5,22,20.5,21.7,18.3,17.3,19.4,666.8,214.9,212.3,125.8,67.7,56.1,45.8,38.3,33,35.4,22.7,19.4,19.9,24.1,19.3,21.3,3508.7,204.1,125.4,65.3,60.8,44.1,36.3,30.5,28.6,16.5,18.6,23.7,22.3,17.6,19.2,448.8,124.4,66.6,53.5,51,45.2,28.4,29.2,26.7,25.9,18.1,17.6,20.1,25.2,3332,67.5,53.6,56.6,39.9,27.6,29.6,33.5,17.2,18.8,25.2,16.7,16.9,240.2,52.4,42.1,33.9,28,28.6,17.3,20,21,22.8,16.7,19.2,175.4,43.5,34.7,29.7,34.9,25.8,17.3,22.6,17.6,17.2,19.2,111.8,35.4,27.6,25.4,21.9,18.6,18.1,21.2,17.9,17,80.6,29.8,30.1,16,26.8,17.5,22.3,16.8,22.4,77.4,31,29.7,28.7,26,16.9,15.8,19,52.6,25.2,16.7,17.9,21,19.8,18.8,46.5,17.5,16.8,18.3,18.3,14.9,41,18.3,17.3,17,17.5,32.3,22.6,16.6,17.9,25.6,17.5,20.3,25.2,18.6,17.7];

const falconData = falcon.map((v, i) => ({row: i + 1, fps: 1000 / v, system: "Falcon"}));
const squareData = square.map((v, i) => ({row: i + 1, fps: 1000 / v, system: "Square Crossfilter (3M)"}));
const data = [...falconData, ...squareData];

const systems = ["Falcon", "Square Crossfilter (3M)"];
const color = d3.scaleOrdinal().domain(systems).range(categoryColors);

const x = d3.scaleLinear()
  .domain(d3.extent(data, d => d.row))
  .range([0, width]);

const y = d3.scaleLog()
  .domain(d3.extent(data, d => d.fps)).nice()
  .range([height, 0]);

const line = d3.line()
  .defined(d => d.row != null && isFinite(d.fps) && d.fps > 0)
  .x(d => x(d.row))
  .y(d => y(d.fps));

const series = d3.groups(data, d => d.system);
series.forEach(([sys, values]) => {
  g.append("path")
    .datum(values.sort((a, b) => a.row - b.row))
    .attr("fill", "none")
    .attr("stroke", color(sys))
    .attr("stroke-width", 1)
    .attr("d", line);
});

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("x", width / 2).attr("y", 30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("Trial");

g.append("g")
  .call(d3.axisLeft(y).ticks(5, ".1f"))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -45)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("Frames Per Second (fps)");

const legend = g.append("g")
  .attr("transform", `translate(${width - 170},${height - 50})`);

legend.append("text").attr("y", -5).style("font-size", "10px").style("font-weight", "bold").text("System");
systems.forEach((s, i) => {
  const row = legend.append("g").attr("transform", `translate(0,${i * 16 + 8})`);
  row.append("line").attr("x1", 0).attr("x2", 12).attr("y1", 0).attr("y2", 0)
    .attr("stroke", color(s)).attr("stroke-width", 2);
  row.append("text").attr("x", 16).attr("y", 4).text(s).style("font-size", "10px");
});
