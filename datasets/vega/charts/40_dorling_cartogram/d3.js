(async () => {
const width = 900;
const height = 520;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height);

const us = await d3.json("../../data/us-10m.json");
const states = topojson.feature(us, us.objects.states);
const obesity = await d3.json("../../data/obesity.json");

const projection = d3.geoAlbersUsa()
  .scale(1100)
  .translate([width / 2, height / 2]);

const stateMap = new Map(states.features.map(f => [f.id, f]));

const data = obesity
  .map(d => {
    const geo = stateMap.get(d.id);
    if (!geo) return null;
    const centroid = d3.geoCentroid(geo);
    const projected = projection(centroid);
    if (!projected) return null;
    return { ...d, cx: projected[0], cy: projected[1] };
  })
  .filter(d => d !== null);

const sizeScale = d3.scaleLinear()
  .domain(d3.extent(data, d => d.rate))
  .range([1000, 5000]);

const colorScale = d3.scaleLinear()
  .domain(d3.extent(data, d => d.rate))
  .range([d3.interpolateViridis(0), d3.interpolateViridis(1)])
  .interpolate(d3.interpolateRgb);

const radiusOf = d => Math.sqrt(sizeScale(d.rate) / Math.PI);

const simulation = d3.forceSimulation(data)
  .force("x", d3.forceX(d => d.cx).strength(0.3))
  .force("y", d3.forceY(d => d.cy).strength(0.3))
  .force("collide", d3.forceCollide(d => radiusOf(d) + 1).iterations(3))
  .stop();

for (let i = 0; i < 200; i++) simulation.tick();

svg.append("g")
  .selectAll("circle")
  .data(data)
  .join("circle")
    .attr("cx", d => d.x)
    .attr("cy", d => d.y)
    .attr("r", d => radiusOf(d))
    .attr("fill", d => d3.interpolateViridis((d.rate - d3.min(data, dd => dd.rate)) / (d3.max(data, dd => dd.rate) - d3.min(data, dd => dd.rate))))
    .attr("stroke", "white")
    .attr("stroke-width", 1.5);

svg.append("g")
  .selectAll("text")
  .data(data)
  .join("text")
    .attr("x", d => d.x)
    .attr("y", d => d.y)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "central")
    .attr("font-size", "13px")
    .attr("font-weight", "bold")
    .text(d => d.state);
})();
