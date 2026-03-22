const svg = d3.select("body").append("svg")
  .attr("width", 910)
  .attr("height", 510)
  .style("background", "white");

(async () => {
  const [us, flights, airports] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.csv("../../data/flights-airport.csv"),
    d3.csv("../../data/airports.csv")
  ]);

  const padding = 5, width = 900, height = 500;
  const g = svg.append("g").attr("transform", `translate(${padding},${padding})`);

  const states = topojson.feature(us, us.objects.states);

  const airportMap = new Map();
  airports.forEach(a => {
    airportMap.set(a.iata, { lat: +a.latitude, lon: +a.longitude, state: a.state });
  });

  const routeCounts = d3.rollups(flights, v => v.length, d => d.origin)
    .map(([origin, routes]) => ({ origin, routes }));

  const airportData = routeCounts.map(d => {
    const info = airportMap.get(d.origin);
    if (!info) return null;
    return { ...d, latitude: info.lat, longitude: info.lon, state: info.state };
  }).filter(d => d && d.state !== "PR" && d.state !== "VI" && isFinite(d.routes));

  const projection = d3.geoAlbersUsa().fitSize([width, height], states);
  const path = d3.geoPath().projection(projection);

  g.selectAll("path.state")
    .data(states.features)
    .join("path")
    .attr("class", "state")
    .attr("d", path)
    .attr("fill", "#ddd")
    .attr("stroke", "#fff")
    .attr("stroke-width", 1);

  const sizeScale = d3.scaleLinear().domain([0, d3.max(airportData, d => d.routes)]).range([4, 1000]);

  airportData.sort((a, b) => b.routes - a.routes);

  g.selectAll("circle.airport")
    .data(airportData)
    .join("circle")
    .attr("class", "airport")
    .attr("cx", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[0] : -100;
    })
    .attr("cy", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[1] : -100;
    })
    .attr("r", d => Math.sqrt(sizeScale(d.routes) / Math.PI))
    .attr("fill", "#4c78a8")
    .attr("opacity", 0.7);
})();
