(async () => {
const width = 960;
const height = 500;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height + 30)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", "translate(0,30)");

const unemployment = new Map();
await d3.tsv("../../data/unemployment.tsv", d => {
  unemployment.set(d.id, +d.rate);
});

const us = await d3.json("../../data/us-10m.json");
const counties = topojson.feature(us, us.objects.counties);

const projection = d3.geoMercator()
  .scale(900)
  .center([-95, 38])
  .translate([width / 2, height / 2]);

const path = d3.geoPath(projection);

const color = d3.scaleQuantize()
  .domain([0, 0.15])
  .range(d3.schemeBlues[7]);

g.append("g")
  .selectAll("path")
  .data(counties.features.filter(d => unemployment.has(d.id.toString())))
  .join("path")
    .attr("d", path)
    .attr("fill", d => color(unemployment.get(d.id.toString())))
    .attr("stroke", "none");

const legend = g.append("g")
  .attr("transform", `translate(${width - 200}, ${height - 130})`);

const legendScale = d3.scaleLinear()
  .domain([0, 0.15])
  .range([0, 150]);

const legendAxis = d3.axisBottom(legendScale)
  .tickSize(13)
  .tickValues(color.thresholds())
  .tickFormat(d3.format(".0%"));

const thresholds = color.thresholds();
const legendColors = color.range();

legend.selectAll("rect")
  .data(legendColors.map((c, i) => {
    const d0 = i === 0 ? 0 : thresholds[i - 1];
    const d1 = i === legendColors.length - 1 ? 0.15 : thresholds[i];
    return { color: c, x0: legendScale(d0), x1: legendScale(d1) };
  }))
  .join("rect")
    .attr("x", d => d.x0)
    .attr("width", d => d.x1 - d.x0)
    .attr("height", 13)
    .attr("fill", d => d.color);

legend.append("g")
  .call(legendAxis)
  .select(".domain").remove();

legend.append("text")
  .attr("x", 0)
  .attr("y", -6)
  .attr("font-size", "12px")
  .attr("font-weight", "bold")
  .text("Unemployment");
})();
