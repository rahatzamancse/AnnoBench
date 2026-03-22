(async () => {
const width = 600;
const height = 600;
const padding = 5;
const globeScale = 225;
const circleSize = 1.8;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2 + 60)
  .style("background", "#000000");

const titleG = svg.append("g")
  .attr("transform", `translate(${padding}, 30)`);

titleG.append("text")
  .attr("fill", "#dddddd")
  .attr("font-family", "Tahoma, sans-serif")
  .attr("font-size", "18px")
  .attr("font-weight", "lighter")
  .text("Earthquakes with magnitude 2.5+, last 30 days (live feed)");

titleG.append("text")
  .attr("y", 20)
  .attr("fill", "#888888")
  .attr("font-family", "Tahoma, sans-serif")
  .attr("font-size", "12px")
  .text("Click anywhere to pause/resume rotation");

const g = svg.append("g")
  .attr("transform", `translate(${padding}, ${padding + 55})`);

const world = await d3.json("../../data/world-110m.json");
const countries = topojson.feature(world, world.objects.countries);
const earthquakes = await d3.json("../../data/earthquakes.json");

const projection = d3.geoOrthographic()
  .scale(globeScale)
  .translate([width / 2, height / 2])
  .rotate([0, 0, 0]);

const path = d3.geoPath(projection);

const colorDomain = [1.9, 2.9, 3.9, 4.9, 5.9, 6.9, 7.9, 8.9, 9.9];
const colorRange = ["#afeeee", "#98fb98", "#adff2f", "#ffff00", "#ffd700", "#ff8c00", "#ff0000", "#800000"];

const scaleColor = d3.scaleLinear()
  .domain(colorDomain)
  .range(colorRange);

const scaleSize = d3.scaleSqrt()
  .domain([0, 100])
  .range([0, circleSize]);

const rng = d3.randomLcg(42);
const stars = d3.range(200).map(() => ({
  x: Math.ceil(rng() * width),
  y: Math.ceil(rng() * height),
  size: Math.ceil(rng() * 1.5)
}));
stars.forEach(s => {
  if (s.x < 60 && s.y < 200) s.size = 0;
});

g.selectAll("circle.star")
  .data(stars)
  .join("circle")
    .attr("class", "star")
    .attr("cx", d => d.x)
    .attr("cy", d => d.y)
    .attr("r", d => d.size * 0.5)
    .attr("fill", "white");

const defs = g.append("defs");
const gradient = defs.append("linearGradient")
  .attr("id", "globe-stroke-gradient")
  .attr("x1", "100%").attr("y1", "100%")
  .attr("x2", "0%").attr("y2", "0%");
gradient.append("stop").attr("offset", "0%").attr("stop-color", "#6666FF");
gradient.append("stop").attr("offset", "100%").attr("stop-color", "#0000FF");

g.append("path")
  .datum({ type: "Sphere" })
  .attr("d", path)
  .attr("fill", "#000022")
  .attr("stroke", "url(#globe-stroke-gradient)")
  .attr("stroke-width", 8)
  .attr("stroke-opacity", 0.3);

g.append("g")
  .selectAll("path")
  .data(countries.features)
  .join("path")
    .attr("d", path)
    .attr("fill", "white")
    .attr("fill-opacity", 0.1)
    .attr("stroke", "white")
    .attr("stroke-width", 0.2);

const center = projection.invert([width / 2, height / 2]);

earthquakes.features.forEach(d => {
  const coords = d.geometry.coordinates.slice(0, 2);
  const dist = d3.geoDistance(coords, center);
  if (dist > Math.PI / 2) return;

  const mag = d.properties.mag;
  const r = scaleSize(Math.exp(mag));
  const projected = projection(coords);
  if (!projected) return;

  g.append("circle")
    .attr("cx", projected[0])
    .attr("cy", projected[1])
    .attr("r", r)
    .attr("fill", "none")
    .attr("stroke", scaleColor(mag))
    .attr("stroke-width", 1 + r * 0.15)
    .attr("stroke-opacity", 1);
});

const legendG = svg.append("g")
  .attr("transform", `translate(20, ${padding + 100})`);

legendG.append("text")
  .attr("fill", "#dddddd")
  .attr("font-family", "Tahoma, sans-serif")
  .attr("font-size", "14px")
  .attr("font-weight", "lighter")
  .attr("text-anchor", "middle")
  .attr("x", 30)
  .text("Magnitude");

const magValues = [2, 3, 4, 5, 6, 7, 8, 9];
magValues.forEach((mag, i) => {
  const r = scaleSize(Math.exp(mag));
  const y = 25 + i * 30;
  legendG.append("circle")
    .attr("cx", 30)
    .attr("cy", y)
    .attr("r", Math.max(r, 2))
    .attr("fill", "none")
    .attr("stroke", scaleColor(mag))
    .attr("stroke-width", 1 + r * 0.15);
  legendG.append("text")
    .attr("x", 60)
    .attr("y", y)
    .attr("fill", "#dddddd")
    .attr("font-size", "13px")
    .attr("dominant-baseline", "central")
    .text(mag.toFixed(1));
});
})();
