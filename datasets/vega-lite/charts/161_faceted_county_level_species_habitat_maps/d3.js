const childWidth = 300;
const childHeight = 200;
const padding = 5;
const gapBetween = 20;
const columns = 2;
const legendWidth = 100;

const svg = d3.select("body").append("svg")
  .style("background", "white");

(async () => {
  const [us, speciesData] = await Promise.all([
    d3.json("../../data/us-10m.json"),
    d3.csv("../../data/species.csv")
  ]);

  const counties = topojson.feature(us, us.objects.counties);
  const countyById = new Map(counties.features.map(f => [String(f.id), f]));

  const dataWithGeo = speciesData
    .map(d => ({
      ...d,
      county_id: +d.county_id,
      habitat_yearround_pct: +d.habitat_yearround_pct,
      geo: countyById.get(String(+d.county_id))
    }))
    .filter(d => d.geo && isFinite(d.habitat_yearround_pct));

  const speciesNames = [...new Set(dataWithGeo.map(d => d.common_name))].sort();

  const rows = Math.ceil(speciesNames.length / columns);
  const totalWidth = columns * childWidth + (columns - 1) * gapBetween + legendWidth;
  const totalHeight = rows * (childHeight + 30) + (rows - 1) * gapBetween;

  svg
    .attr("width", totalWidth + padding * 2)
    .attr("height", totalHeight + padding * 2);

  const pctExtent = d3.extent(dataWithGeo, d => d.habitat_yearround_pct);
  const colorScale = d3.scaleSequential()
    .domain(pctExtent)
    .interpolator(d3.interpolateViridis);

  const geoCollection = {
    type: "FeatureCollection",
    features: dataWithGeo.map(d => d.geo)
  };

  const projection = d3.geoAlbers()
    .fitSize([childWidth, childHeight], geoCollection);

  const pathGen = d3.geoPath().projection(projection);

  speciesNames.forEach((name, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const xOffset = padding + col * (childWidth + gapBetween);
    const yOffset = padding + row * (childHeight + 30 + gapBetween);

    const group = svg.append("g")
      .attr("transform", `translate(${xOffset},${yOffset})`);

    group.append("text")
      .attr("x", childWidth / 2)
      .attr("y", 14)
      .attr("text-anchor", "middle")
      .attr("font-size", "14px")
      .text(name);

    const mapG = group.append("g")
      .attr("transform", "translate(0,20)");

    const facetData = dataWithGeo.filter(d => d.common_name === name);

    mapG.selectAll("path")
      .data(facetData)
      .join("path")
      .attr("d", d => pathGen(d.geo))
      .attr("fill", d => colorScale(d.habitat_yearround_pct));
  });

  const legendHeight = Math.min(200, Math.max(64, childHeight));
  const legendBarWidth = 16;
  const legendG = svg.append("g")
    .attr("transform", `translate(${padding + columns * childWidth + (columns - 1) * gapBetween + 30},${padding + 30})`);

  const legendScale = d3.scaleLinear()
    .domain(pctExtent)
    .range([legendHeight, 0]);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "species-grad")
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
    .attr("fill", "url(#species-grad)");

  legendG.append("g")
    .attr("transform", `translate(${legendBarWidth}, 0)`)
    .call(d3.axisRight(legendScale).ticks(5).tickFormat(d3.format(".0%")))
    .call(g => g.select(".domain").remove());

  legendG.append("text")
    .attr("x", 0).attr("y", -16)
    .attr("font-size", "10px")
    .text("Suitable Habitat");

  legendG.append("text")
    .attr("x", 0).attr("y", -6)
    .attr("font-size", "10px")
    .text("% of County");
})();
