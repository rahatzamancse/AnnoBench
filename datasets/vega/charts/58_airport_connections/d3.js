(async () => {
const width = 900;
const height = 560;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height + 25)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", "translate(0,25)");

const us = await d3.json("../../data/us-10m.json");
const states = topojson.feature(us, us.objects.states);
const airports = await d3.csv("../../data/airports.csv", d3.autoType);
const flights = await d3.csv("../../data/flights-airport.csv", d3.autoType);

const projection = d3.geoAlbersUsa()
  .scale(1200)
  .translate([450, 260]);

const path = d3.geoPath(projection);

const traffic = d3.rollup(flights, v => d3.sum(v, d => d.count), d => d.origin);

const airportsWithTraffic = airports
  .filter(d => traffic.has(d.iata))
  .map(d => {
    const projected = projection([d.longitude, d.latitude]);
    if (!projected) return null;
    return { ...d, x: projected[0], y: projected[1], flights: traffic.get(d.iata) };
  })
  .filter(d => d !== null)
  .sort((a, b) => b.flights - a.flights);

const sizeScale = d3.scaleLinear()
  .domain(d3.extent(airportsWithTraffic, d => d.flights))
  .range([16, 1000]);

g.append("g")
  .selectAll("path")
  .data(states.features)
  .join("path")
    .attr("d", path)
    .attr("fill", "#dedede")
    .attr("stroke", "white");

g.append("g")
  .selectAll("circle")
  .data(airportsWithTraffic)
  .join("circle")
    .attr("cx", d => d.x)
    .attr("cy", d => d.y)
    .attr("r", d => Math.sqrt(sizeScale(d.flights) / Math.PI))
    .attr("fill", "steelblue")
    .attr("fill-opacity", 0.8)
    .attr("stroke", "white")
    .attr("stroke-width", 1.5);

svg.append("text")
  .attr("x", 895)
  .attr("y", 20)
  .attr("text-anchor", "end")
  .attr("font-size", "20px")
  .attr("fill", "black")
  .text("U.S. Airports, 2008");
})();
