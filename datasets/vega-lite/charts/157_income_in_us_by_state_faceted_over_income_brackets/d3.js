const childWidth = 500;
const childHeight = 300;
const padding = 5;
const gapBetween = 20;
const legendWidth = 80;
const rowTitleWidth = 60;

const svg = d3.select("body").append("svg")
  .style("background", "white");

(async () => {
  const [us, incomeData] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.json("../../data/income.json")
  ]);

  const states = topojson.feature(us, us.objects.states);
  const stateById = new Map(states.features.map(f => [String(f.id), f]));

  const dataWithGeo = incomeData
    .map(d => ({ ...d, geo: stateById.get(String(d.id)) }))
    .filter(d => d.geo && d.pct != null && isFinite(+d.pct));

  const groups = [...new Set(dataWithGeo.map(d => d.group))].sort();

  const totalHeight = childHeight * groups.length + gapBetween * (groups.length - 1);

  svg
    .attr("width", rowTitleWidth + childWidth + padding * 2 + legendWidth)
    .attr("height", totalHeight + padding * 2);

  const pctExtent = d3.extent(dataWithGeo, d => +d.pct);
  const colorScale = d3.scaleSequential()
    .domain(pctExtent)
    .interpolator(t => d3.interpolateBlues(0.2 + t * 0.8));

  const projection = d3.geoAlbersUsa()
    .fitSize([childWidth, childHeight], {
      type: "FeatureCollection",
      features: dataWithGeo.map(d => d.geo)
    });

  const pathGen = d3.geoPath().projection(projection);

  svg.append("text")
    .attr("transform", `translate(${padding + 10},${padding + totalHeight / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("group");

  groups.forEach((grp, i) => {
    const yOffset = padding + i * (childHeight + gapBetween);
    const group = svg.append("g")
      .attr("transform", `translate(${padding + rowTitleWidth},${yOffset})`);

    svg.append("text")
      .attr("transform", `translate(${padding + rowTitleWidth - 5},${yOffset + childHeight / 2}) rotate(-90)`)
      .attr("text-anchor", "middle")
      .attr("font-size", "10px")
      .text(grp);

    const facetData = dataWithGeo.filter(d => d.group === grp);

    group.selectAll("path")
      .data(facetData)
      .join("path")
      .attr("d", d => pathGen(d.geo))
      .attr("fill", d => colorScale(+d.pct));
  });

  const legendHeight = Math.min(200, Math.max(64, childHeight));
  const legendBarWidth = 16;
  const legendG = svg.append("g")
    .attr("transform", `translate(${padding + rowTitleWidth + childWidth + 20},${padding + (childHeight - legendHeight) / 2})`);

  const legendScale = d3.scaleLinear()
    .domain(pctExtent)
    .range([legendHeight, 0]);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "legend-grad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  for (let s = 0; s <= 10; s++) {
    const t = s / 10;
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", colorScale(pctExtent[0] + t * (pctExtent[1] - pctExtent[0])));
  }

  legendG.append("rect")
    .attr("width", legendBarWidth)
    .attr("height", legendHeight)
    .attr("fill", "url(#legend-grad)");

  legendG.append("g")
    .attr("transform", `translate(${legendBarWidth}, 0)`)
    .call(d3.axisRight(legendScale).ticks(5))
    .call(g => g.select(".domain").remove());

  legendG.append("text")
    .attr("x", 0).attr("y", -8)
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("pct");
})();
