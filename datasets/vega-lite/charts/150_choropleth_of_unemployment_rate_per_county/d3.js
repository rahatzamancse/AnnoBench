const width = 500;
const height = 300;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 80)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

(async () => {
  const [us, unemployment] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.tsv("../../data/unemployment.tsv")
  ]);

  const rateById = new Map(unemployment.map(d => [d.id, +d.rate]));
  const counties = topojson.feature(us, us.objects.counties);

  counties.features = counties.features.filter(d => {
    const rate = rateById.get(String(d.id));
    return rate != null && isFinite(rate);
  });

  const projection = d3.geoAlbersUsa()
    .fitSize([width, height], counties);

  const path = d3.geoPath().projection(projection);

  const rates = counties.features.map(d => rateById.get(String(d.id))).filter(v => v != null);
  const rateExtent = d3.extent(rates);

  const colorScale = d3.scaleSequential()
    .domain(rateExtent)
    .interpolator(t => d3.interpolateBlues(0.2 + t * 0.8));

  g.selectAll("path")
    .data(counties.features)
    .join("path")
    .attr("d", path)
    .attr("fill", d => {
      const rate = rateById.get(String(d.id));
      return rate != null ? colorScale(rate) : "#ccc";
    })
    .attr("stroke", "none");

  const legendHeight = Math.min(200, Math.max(64, height));
  const legendWidth = 16;
  const legendG = svg.append("g")
    .attr("transform", `translate(${width + padding + 20},${padding + (height - legendHeight) / 2})`);

  const legendScale = d3.scaleLinear()
    .domain(rateExtent)
    .range([legendHeight, 0]);

  const defs = svg.append("defs");
  const gradientId = "legend-gradient";
  const gradient = defs.append("linearGradient")
    .attr("id", gradientId)
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  const nStops = 10;
  for (let i = 0; i <= nStops; i++) {
    const t = i / nStops;
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", colorScale(rateExtent[0] + t * (rateExtent[1] - rateExtent[0])));
  }

  legendG.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .attr("fill", `url(#${gradientId})`);

  legendG.append("g")
    .attr("transform", `translate(${legendWidth}, 0)`)
    .call(d3.axisRight(legendScale).ticks(5))
    .call(g => g.select(".domain").remove());

  legendG.append("text")
    .attr("x", 0).attr("y", -8)
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("rate");
})();
