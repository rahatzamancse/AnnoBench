(async () => {
const width = 450;
const height = 450;
const padding = 10;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .append("g")
    .attr("transform", `translate(${padding},${padding})`);

const world = await d3.json("../../data/world-110m.json");
const countries = topojson.feature(world, world.objects.countries);
const earthquakes = await d3.json("../../data/earthquakes.json");

const projection = d3.geoOrthographic()
  .scale(225)
  .translate([width / 2, height / 2])
  .rotate([90, 5, 0]);

const path = d3.geoPath(projection);

const sizeScale = d3.scaleSqrt()
  .domain([0, 100])
  .range([0, 6]);

svg.append("path")
  .datum({ type: "Sphere" })
  .attr("d", path)
  .attr("fill", "aliceblue")
  .attr("stroke", "black")
  .attr("stroke-width", 1.5);

svg.append("g")
  .selectAll("path")
  .data(countries.features)
  .join("path")
    .attr("d", path)
    .attr("fill", "mintcream")
    .attr("stroke", "black")
    .attr("stroke-width", 0.35);

svg.append("g")
  .selectAll("circle")
  .data(earthquakes.features)
  .join("circle")
    .attr("cx", d => {
      const coords = projection(d.geometry.coordinates.slice(0, 2));
      return coords ? coords[0] : -9999;
    })
    .attr("cy", d => {
      const coords = projection(d.geometry.coordinates.slice(0, 2));
      return coords ? coords[1] : -9999;
    })
    .attr("r", d => sizeScale(Math.exp(d.properties.mag)))
    .attr("fill", "red")
    .attr("fill-opacity", 0.25)
    .attr("stroke", "none")
    .attr("display", d => {
      const coords = d.geometry.coordinates.slice(0, 2);
      const dist = d3.geoDistance(coords, projection.invert([width / 2, height / 2]));
      return dist > Math.PI / 2 ? "none" : null;
    });
})();
