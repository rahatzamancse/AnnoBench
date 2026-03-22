const xStep = 20;
const yStep = 20;
const facetPadding = 20;
const margin = {top: 40, right: 200, bottom: 60, left: 80};

const svg = d3.select("body").append("svg")
  .style("background", "white");

(async () => {
  const raw = await d3.json("../../data/barley.json");

  const pivoted = d3.rollups(raw, v => {
    const obj = {variety: v[0].variety, site: v[0].site};
    v.forEach(d => { obj[d.year] = d.yield; });
    return obj;
  }, d => d.variety + "|" + d.site).map(([, v]) => v);

  const data = [];
  pivoted.forEach(p => {
    const delta = (p[1932] || 0) - (p[1931] || 0);
    [1931, 1932].forEach(yr => {
      if (p[yr] != null) {
        data.push({variety: p.variety, site: p.site, year: yr, yield: p[yr], delta});
      }
    });
  });

  const sites = [...new Set(data.map(d => d.site))].sort();
  const varieties = [...new Set(data.map(d => d.variety))].sort();
  const years = [1931, 1932];

  const childWidth = years.length * xStep;
  const childHeight = varieties.length * yStep;
  const totalWidth = sites.length * (childWidth + facetPadding) - facetPadding;
  const totalHeight = childHeight;

  svg.attr("width", totalWidth + margin.left + margin.right)
    .attr("height", totalHeight + margin.top + margin.bottom);

  const root = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const xScale = d3.scalePoint().domain(years.map(String)).range([0, childWidth]).padding(0.5);
  const yScale = d3.scalePoint().domain(varieties).range([0, childHeight]).padding(0.5);

  const deltaExtent = d3.extent(data, d => d.delta);
  const colorScale = d3.scaleDiverging()
    .domain([deltaExtent[0], 0, deltaExtent[1]])
    .interpolator(d3.interpolateRdBu);

  const yieldExtent = [0, d3.max(data, d => d.yield)];
  const sizeScale = d3.scaleLinear().domain(yieldExtent).range([1, 12]);

  root.append("text")
    .attr("x", totalWidth / 2).attr("y", -25)
    .attr("text-anchor", "middle").style("font-size", "13px").style("font-weight", "bold")
    .text("Barley Yield comparison between 1932 and 1931");

  root.append("text")
    .attr("x", totalWidth / 2).attr("y", -10)
    .attr("text-anchor", "middle").style("font-size", "11px").text("Site");

  sites.forEach((site, i) => {
    const xOff = i * (childWidth + facetPadding);
    const cellG = root.append("g").attr("transform", `translate(${xOff},0)`);

    cellG.append("text")
      .attr("x", childWidth / 2).attr("y", -2)
      .attr("text-anchor", "middle").style("font-size", "10px").text(site);

    const siteData = data.filter(d => d.site === site);
    const grouped = d3.groups(siteData, d => d.variety);

    grouped.forEach(([variety, points]) => {
      const sorted = points.sort((a, b) => a.year - b.year);
      if (sorted.length === 2) {
        const x1 = xScale(String(sorted[0].year));
        const x2 = xScale(String(sorted[1].year));
        const yPos = yScale(variety);
        const w1 = sizeScale(sorted[0].yield);
        const w2 = sizeScale(sorted[1].yield);

        const path = d3.path();
        path.moveTo(x1, yPos - w1 / 2);
        path.lineTo(x2, yPos - w2 / 2);
        path.lineTo(x2, yPos + w2 / 2);
        path.lineTo(x1, yPos + w1 / 2);
        path.closePath();

        cellG.append("path")
          .attr("d", path.toString())
          .attr("fill", colorScale(sorted[0].delta))
          .attr("opacity", 0.8);
      }
    });

    if (i === 0) {
      cellG.append("g")
        .call(d3.axisLeft(yScale))
        .call(g => g.select(".domain").remove())
        .call(g => g.selectAll("text").style("font-size", "9px"));

      cellG.select("g").append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -childHeight / 2).attr("y", -60)
        .attr("fill", "black").attr("text-anchor", "middle")
        .style("font-size", "11px").text("Variety");
    }

    cellG.append("g")
      .attr("transform", `translate(0,${childHeight})`)
      .call(d3.axisBottom(xScale))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll("text")
        .style("font-size", "9px")
        .attr("text-anchor", "end")
        .attr("transform", "rotate(-90)")
        .attr("dx", "-0.5em").attr("dy", "-0.5em"));
  });

  const legendG = root.append("g")
    .attr("transform", `translate(${totalWidth + 20},0)`);

  legendG.append("text").attr("y", 0).style("font-size", "10px").style("font-weight", "bold").text("Yield Delta (%)");

  const gradientId = "delta-gradient";
  const defs = svg.append("defs");
  const linearGrad = defs.append("linearGradient").attr("id", gradientId).attr("x1", "0%").attr("x2", "0%").attr("y1", "0%").attr("y2", "100%");
  linearGrad.append("stop").attr("offset", "0%").attr("stop-color", colorScale(deltaExtent[1]));
  linearGrad.append("stop").attr("offset", "50%").attr("stop-color", colorScale(0));
  linearGrad.append("stop").attr("offset", "100%").attr("stop-color", colorScale(deltaExtent[0]));

  legendG.append("rect").attr("x", 0).attr("y", 15).attr("width", 15).attr("height", 100).attr("fill", `url(#${gradientId})`);
  legendG.append("text").attr("x", 20).attr("y", 25).style("font-size", "9px").text(d3.format(".1f")(deltaExtent[1]));
  legendG.append("text").attr("x", 20).attr("y", 70).style("font-size", "9px").text("0");
  legendG.append("text").attr("x", 20).attr("y", 115).style("font-size", "9px").text(d3.format(".1f")(deltaExtent[0]));

  legendG.append("text").attr("y", 140).style("font-size", "10px").style("font-weight", "bold").text("Barley Yield");
  [20, 60].forEach((val, i) => {
    const lw = sizeScale(val);
    legendG.append("line")
      .attr("x1", 0).attr("x2", 15)
      .attr("y1", 155 + i * 20).attr("y2", 155 + i * 20)
      .attr("stroke", "#888").attr("stroke-width", lw);
    legendG.append("text")
      .attr("x", 20).attr("y", 159 + i * 20)
      .style("font-size", "9px").text(val);
  });
})();
