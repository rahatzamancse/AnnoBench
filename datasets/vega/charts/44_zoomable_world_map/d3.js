(async () => {
const width = 900;
const height = 500;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height);

const world = await d3.json("../../data/world-110m.json");
const countries = topojson.feature(world, world.objects.countries);

const projection = d3.geoMercator()
  .scale(150)
  .translate([width / 2, height / 2]);

const path = d3.geoPath(projection);

const graticule = d3.geoGraticule().step([15, 15])();

svg.append("path")
  .datum(graticule)
  .attr("d", path)
  .attr("fill", "none")
  .attr("stroke", "#ddd")
  .attr("stroke-width", 1);

svg.append("g")
  .selectAll("path")
  .data(countries.features)
  .join("path")
    .attr("d", path)
    .attr("fill", "#e5e8d3")
    .attr("stroke", "#bbb")
    .attr("stroke-width", 0.5);
})();
