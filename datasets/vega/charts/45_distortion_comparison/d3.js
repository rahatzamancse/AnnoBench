(async () => {
const width = 900;
const height = 500;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height);

const world = await d3.json("../../data/world-110m.json");
const countries = topojson.feature(world, world.objects.countries);

const baseProjection = d3.geoAzimuthalEqualArea()
  .scale(150)
  .rotate([0, 0, 0])
  .center([0, 0])
  .translate([width / 2, height / 2]);

const altProjection = d3.geoMercator()
  .scale(150)
  .rotate([0, 0, 0])
  .center([0, 0])
  .translate([width / 2, height / 2]);

const basePath = d3.geoPath(baseProjection);
const altPath = d3.geoPath(altProjection);

const graticule = d3.geoGraticule()();

svg.append("path")
  .datum(graticule)
  .attr("d", basePath)
  .attr("fill", "none")
  .attr("stroke", "#ddd")
  .attr("stroke-width", 1);

const scaleFactor = 1;
const opacity = 0.15;
const baseColor = "#bb8800";
const altColor = "#0088bb";

const countryData = countries.features.map(d => {
  const centroid = basePath.centroid(d);
  const area1 = basePath.area(d);
  const area2 = altPath.area(d);
  return { ...d, centroid, area1, area2 };
}).filter(d => !isNaN(d.centroid[0]) && !isNaN(d.centroid[1]));

svg.append("g")
  .selectAll("circle")
  .data(countryData)
  .join("circle")
    .attr("cx", d => d.centroid[0])
    .attr("cy", d => d.centroid[1])
    .attr("r", d => Math.sqrt(d.area2 * scaleFactor / Math.PI))
    .attr("fill", altColor)
    .attr("fill-opacity", opacity)
    .attr("stroke", "#bbb")
    .attr("stroke-width", 1);

svg.append("g")
  .selectAll("circle")
  .data(countryData)
  .join("circle")
    .attr("cx", d => d.centroid[0])
    .attr("cy", d => d.centroid[1])
    .attr("r", d => Math.sqrt(d.area1 * scaleFactor / Math.PI))
    .attr("fill", baseColor)
    .attr("fill-opacity", opacity)
    .attr("stroke", "#bbb")
    .attr("stroke-width", 1);
})();
