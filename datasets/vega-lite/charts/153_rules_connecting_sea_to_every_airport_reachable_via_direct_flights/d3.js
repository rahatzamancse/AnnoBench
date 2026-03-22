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
  const [us, airports, flights] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.csv("../../data/airports.csv"),
    d3.csv("../../data/flights-airport.csv")
  ]);

  const states = topojson.feature(us, us.objects.states);

  const airportByIata = new Map(airports.map(d => [d.iata, { latitude: +d.latitude, longitude: +d.longitude }]));

  const seaFlights = flights.filter(d => d.origin === "SEA").map(d => {
    const orig = airportByIata.get(d.origin);
    const dest = airportByIata.get(d.destination);
    return { origin: d.origin, destination: d.destination, orig, dest };
  }).filter(d => d.orig && d.dest);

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

  const airportData = airports.map(d => ({
    ...d,
    longitude: +d.longitude,
    latitude: +d.latitude
  }));

  g.selectAll("circle")
    .data(airportData)
    .join("circle")
    .attr("cx", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[0] : -9999;
    })
    .attr("cy", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[1] : -9999;
    })
    .attr("r", Math.sqrt(5 / Math.PI))
    .attr("fill", "gray")
    .attr("opacity", 0.7);

  g.selectAll("line.flight")
    .data(seaFlights)
    .join("line")
    .attr("class", "flight")
    .attr("x1", d => {
      const p = projection([d.orig.longitude, d.orig.latitude]);
      return p ? p[0] : 0;
    })
    .attr("y1", d => {
      const p = projection([d.orig.longitude, d.orig.latitude]);
      return p ? p[1] : 0;
    })
    .attr("x2", d => {
      const p = projection([d.dest.longitude, d.dest.latitude]);
      return p ? p[0] : 0;
    })
    .attr("y2", d => {
      const p = projection([d.dest.longitude, d.dest.latitude]);
      return p ? p[1] : 0;
    })
    .attr("stroke", "black")
    .attr("stroke-width", 1);
})();
