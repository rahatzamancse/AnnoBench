const width = 300;
const height = 300;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

(async () => {
  const [world, earthquakeData] = await Promise.all([
    d3.json("../../data/world-110m.json"),
    d3.json("../../data/earthquakes.json")
  ]);

  const countries = topojson.feature(world, world.objects.countries);
  const sphere = { type: "Sphere" };

  const projection = d3.geoOrthographic()
    .fitSize([width, height], sphere);

  const path = d3.geoPath().projection(projection);

  g.append("path")
    .datum(sphere)
    .attr("d", path)
    .attr("fill", "aliceblue");

  g.selectAll("path.country")
    .data(countries.features)
    .join("path")
    .attr("class", "country")
    .attr("d", path)
    .attr("fill", "mintcream")
    .attr("stroke", "black")
    .attr("stroke-width", 0.5);

  const earthquakeSize = 6;

  const sizeScale = d3.scaleSqrt()
    .domain([0, 100])
    .range([0, Math.pow(earthquakeSize, 3)]);

  const quakes = earthquakeData.features
    .map(d => ({
      longitude: d.geometry.coordinates[0],
      latitude: d.geometry.coordinates[1],
      magnitude: d.properties.mag
    }))
    .filter(d => isFinite(d.magnitude));

  g.selectAll("circle.quake")
    .data(quakes)
    .join("circle")
    .attr("class", "quake")
    .attr("cx", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[0] : -9999;
    })
    .attr("cy", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[1] : -9999;
    })
    .attr("r", d => Math.sqrt(sizeScale(d.magnitude) / Math.PI))
    .attr("fill", "red")
    .attr("opacity", 0.25)
    .filter(d => {
      const p = projection([d.longitude, d.latitude]);
      if (!p) return true;
      const dist = d3.geoDistance(
        [d.longitude, d.latitude],
        projection.invert([width / 2, height / 2])
      );
      return dist > Math.PI / 2;
    })
    .remove();
})();
