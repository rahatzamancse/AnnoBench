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
  const [us, airports] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.csv("../../data/airports.csv")
  ]);

  const states = topojson.feature(us, us.objects.states);

  const itinerary = [
    { airport: "SEA", order: 1 },
    { airport: "SFO", order: 2 },
    { airport: "LAX", order: 3 },
    { airport: "LAS", order: 4 },
    { airport: "DFW", order: 5 },
    { airport: "DEN", order: 6 },
    { airport: "ORD", order: 7 },
    { airport: "JFK", order: 8 }
  ];

  const airportByIata = new Map(airports.map(d => [d.iata, { latitude: +d.latitude, longitude: +d.longitude }]));

  const routeData = itinerary
    .map(d => {
      const ap = airportByIata.get(d.airport);
      return ap ? { ...d, latitude: ap.latitude, longitude: ap.longitude } : null;
    })
    .filter(d => d != null)
    .sort((a, b) => a.order - b.order);

  const projection = d3.geoAlbersUsa()
    .fitSize([width, height], states);

  const path = d3.geoPath().projection(projection);

  g.selectAll("path.state")
    .data(states.features)
    .join("path")
    .attr("class", "state")
    .attr("d", path)
    .attr("fill", "#eee")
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

  const lineGen = d3.line()
    .x(d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[0] : 0;
    })
    .y(d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[1] : 0;
    });

  g.append("path")
    .datum(routeData)
    .attr("d", lineGen)
    .attr("fill", "none")
    .attr("stroke", "#4c78a8")
    .attr("stroke-width", 1.5);
})();
