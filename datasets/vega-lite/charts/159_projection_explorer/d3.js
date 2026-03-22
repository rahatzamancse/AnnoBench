const width = 500;
const height = 300;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

(async () => {
  const world = await d3.json("../../data/world-110m.json");
  const countries = topojson.feature(world, world.objects.countries);

  const projection = d3.geoEqualEarth()
    .fitSize([width, height], countries);

  const path = d3.geoPath().projection(projection);

  g.selectAll("path")
    .data(countries.features)
    .join("path")
    .attr("d", path)
    .attr("fill", "lightgray")
    .attr("stroke", "gray")
    .attr("stroke-width", 0.5);
})();
