const width = 500;
const childHeight = 300;
const padding = 5;
const gapBetween = 20;
const legendWidth = 80;

const measures = ["population", "engineers", "hurricanes"];
const totalHeight = childHeight * measures.length + gapBetween * (measures.length - 1);

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + legendWidth)
  .attr("height", totalHeight + padding * 2)
  .style("background", "white");

(async () => {
  const [us, csvData] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.csv("../../data/population_engineers_hurricanes.csv")
  ]);

  const states = topojson.feature(us, us.objects.states);
  const stateById = new Map(states.features.map(f => [String(f.id), f]));

  const dataWithGeo = csvData
    .map(d => ({ ...d, geo: stateById.get(String(d.id)) }))
    .filter(d => d.geo);

  const projection = d3.geoAlbersUsa()
    .fitSize([width, childHeight], states);

  const path = d3.geoPath().projection(projection);

  measures.forEach((measure, i) => {
    const filtered = dataWithGeo.filter(d => d[measure] != null && isFinite(+d[measure]));

    const values = filtered.map(d => +d[measure]);
    const extent = d3.extent(values);

    const colorScale = d3.scaleSequential()
      .domain(extent)
      .interpolator(t => d3.interpolateBlues(0.2 + t * 0.8));

    const yOffset = padding + i * (childHeight + gapBetween);
    const group = svg.append("g")
      .attr("transform", `translate(${padding},${yOffset})`);

    group.selectAll("path")
      .data(filtered)
      .join("path")
      .attr("d", d => path(d.geo))
      .attr("fill", d => colorScale(+d[measure]));

    const legendHeight = Math.min(200, Math.max(64, childHeight));
    const legendBarWidth = 16;
    const legendG = group.append("g")
      .attr("transform", `translate(${width + 20},${(childHeight - legendHeight) / 2})`);

    const legendScale = d3.scaleLinear()
      .domain(extent)
      .range([legendHeight, 0]);

    const defs = svg.append("defs");
    const gradId = `grad-${measure}`;
    const gradient = defs.append("linearGradient")
      .attr("id", gradId)
      .attr("x1", "0%").attr("y1", "100%")
      .attr("x2", "0%").attr("y2", "0%");

    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      gradient.append("stop")
        .attr("offset", `${t * 100}%`)
        .attr("stop-color", colorScale(extent[0] + t * (extent[1] - extent[0])));
    }

    legendG.append("rect")
      .attr("width", legendBarWidth)
      .attr("height", legendHeight)
      .attr("fill", `url(#${gradId})`);

    legendG.append("g")
      .attr("transform", `translate(${legendBarWidth}, 0)`)
      .call(d3.axisRight(legendScale).ticks(5))
      .call(g => g.select(".domain").remove());

    legendG.append("text")
      .attr("x", 0).attr("y", -8)
      .attr("font-size", "11px")
      .attr("font-weight", "bold")
      .text(measure);
  });
})();
