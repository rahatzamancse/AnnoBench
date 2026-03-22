const width = 800;
const height = 500;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

(async () => {
  const [us, capitals] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.json("../../data/us-state-capitals.json")
  ]);

  const states = topojson.feature(us, us.objects.states);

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

  const capitalData = capitals.map(d => ({
    ...d,
    lon: +d.lon,
    lat: +d.lat
  })).filter(d => {
    const p = projection([d.lon, d.lat]);
    return p != null;
  });

  g.selectAll("circle.capital")
    .data(capitalData)
    .join("circle")
    .attr("class", "capital")
    .attr("cx", d => projection([d.lon, d.lat])[0])
    .attr("cy", d => projection([d.lon, d.lat])[1])
    .attr("r", 4)
    .attr("fill", "orange")
    .attr("opacity", 0.7);

  g.selectAll("text.capital-label")
    .data(capitalData)
    .join("text")
    .attr("class", "capital-label")
    .attr("x", d => projection([d.lon, d.lat])[0])
    .attr("y", d => projection([d.lon, d.lat])[1] - 10)
    .attr("text-anchor", "middle")
    .attr("font-size", "10px")
    .attr("fill", "black")
    .text(d => d.city);
})();
