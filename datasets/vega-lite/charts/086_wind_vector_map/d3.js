const width = 615;
const height = 560;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

g.append("rect")
  .attr("width", width)
  .attr("height", height)
  .attr("fill", "black");

(async () => {
  const raw = await d3.csv("../../data/windvectors.csv", d => ({
    longitude: +d.longitude,
    latitude: +d.latitude,
    dir: +d.dir,
    speed: +d.speed
  }));

  const data = raw.filter(d => isFinite(d.dir) && isFinite(d.speed));

  const projection = d3.geoEqualEarth()
    .fitSize([width, height], {
      type: "FeatureCollection",
      features: data.map(d => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [d.longitude, d.latitude] }
      }))
    });

  const colorScale = d3.scaleSequential()
    .domain([0, 360])
    .interpolator(d3.interpolateRainbow);

  const sizeScale = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.speed)])
    .range([4, 500]);

  const angleScale = d3.scaleLinear()
    .domain([0, 360])
    .range([180, 540]);

  const wedge = d3.symbol().type(d3.symbolTriangle);

  g.selectAll("path.wind")
    .data(data)
    .join("path")
    .attr("class", "wind")
    .attr("d", d => wedge.size(sizeScale(d.speed))())
    .attr("transform", d => {
      const [x, y] = projection([d.longitude, d.latitude]);
      const angle = angleScale(d.dir);
      return `translate(${x},${y}) rotate(${angle})`;
    })
    .attr("fill", d => colorScale(d.dir))
    .attr("opacity", 0.7);

  const legendG = svg.append("g")
    .attr("transform", `translate(${width - 60},${padding + 20})`);

  legendG.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .attr("fill", "white")
    .text("speed");

  const speedExtent = d3.extent(data, d => d.speed);
  const legendValues = d3.ticks(0, speedExtent[1], 4);
  legendValues.forEach((v, i) => {
    const r = Math.sqrt(sizeScale(v) / Math.PI);
    legendG.append("path")
      .attr("d", wedge.size(sizeScale(v))())
      .attr("transform", `translate(10,${25 + i * 25})`)
      .attr("fill", "black")
      .attr("opacity", 0.7);

    legendG.append("text")
      .attr("x", 25)
      .attr("y", 25 + i * 25 + 4)
      .attr("font-size", "10px")
      .attr("fill", "white")
      .text(v);
  });
})();
