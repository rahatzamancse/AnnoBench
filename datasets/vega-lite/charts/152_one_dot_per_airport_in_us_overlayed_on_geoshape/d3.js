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
  const [us, airports] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.csv("../../data/airports.csv")
  ]);

  const states = topojson.feature(us, us.objects.states);

  const airportPoints = airports.map(d => ({
    ...d,
    longitude: +d.longitude,
    latitude: +d.latitude
  })).filter(d => isFinite(d.longitude) && isFinite(d.latitude));

  const projection = d3.geoAlbersUsa()
    .fitSize([width, height], states);

  const path = d3.geoPath().projection(projection);

  g.selectAll("path.state")
    .data(states.features)
    .join("path")
    .attr("class", "state")
    .attr("d", path)
    .attr("fill", "lightgray")
    .attr("stroke", "white");

  g.selectAll("circle")
    .data(airportPoints)
    .join("circle")
    .attr("cx", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[0] : null;
    })
    .attr("cy", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[1] : null;
    })
    .attr("r", Math.sqrt(10 / Math.PI))
    .attr("fill", "steelblue")
    .attr("opacity", 0.7)
    .filter(d => projection([d.longitude, d.latitude]) == null)
    .remove();
})();
