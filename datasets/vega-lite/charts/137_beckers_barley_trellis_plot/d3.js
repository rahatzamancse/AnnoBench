(async () => {
  const raw = await d3.json("../../data/barley.json");

  const medByVariety = d3.rollup(raw,
    v => d3.median(v, d => d.yield),
    d => d.variety
  );
  const varieties = [...medByVariety.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(d => d[0]);

  const medBySite = d3.rollup(raw,
    v => d3.median(v, d => d.yield),
    d => d.site
  );
  const sites = [...medBySite.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(d => d[0]);

  const years = [...new Set(raw.map(d => d.year))].sort();

  const agg = d3.rollup(raw,
    v => d3.median(v, d => d.yield),
    d => d.site, d => d.variety, d => d.year
  );

  const plotData = [];
  sites.forEach(site => {
    varieties.forEach(variety => {
      years.forEach(year => {
        const val = agg.get(site)?.get(variety)?.get(year);
        if (val != null && isFinite(val)) {
          plotData.push({ site, variety, year, median_yield: val });
        }
      });
    });
  });

  const columns = 2;
  const nRows = Math.ceil(sites.length / columns);
  const childWidth = 300;
  const yStep = 12;
  const childHeight = (varieties.length - 1 + 1) * yStep;
  const margin = { top: 40, right: 130, bottom: 50, left: 80 };
  const cellPadding = 20;

  const totalWidth = margin.left + columns * childWidth + (columns - 1) * cellPadding + margin.right;
  const totalHeight = margin.top + nRows * childHeight + (nRows - 1) * cellPadding + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  const category10 = ["#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd","#8c564b","#e377c2","#7f7f7f","#bcbd22","#17becf"];

  const x = d3.scaleLinear()
    .domain(d3.extent(plotData, d => d.median_yield)).nice()
    .range([0, childWidth]);

  const yScale = d3.scalePoint()
    .domain(varieties)
    .range([0, childHeight])
    .padding(0.5);

  const color = d3.scaleOrdinal().domain(years).range(category10);

  svg.append("text")
    .attr("x", margin.left + (columns * (childWidth + cellPadding) - cellPadding) / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("site");

  sites.forEach((site, idx) => {
    const col = idx % columns;
    const row = Math.floor(idx / columns);
    const xOff = margin.left + col * (childWidth + cellPadding);
    const yOff = margin.top + row * (childHeight + cellPadding);

    const g = svg.append("g")
      .attr("transform", `translate(${xOff},${yOff})`);

    g.append("g")
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)).tickSize(-childHeight).tickFormat(() => ""))
      .attr("transform", `translate(0,${childHeight})`)
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd").attr("transform", `translate(0,${-childHeight})`));

    g.append("text")
      .attr("x", childWidth / 2).attr("y", -6)
      .attr("text-anchor", "middle").attr("font-size", "11px")
      .text(site);

    const facetData = plotData.filter(d => d.site === site);
    g.selectAll("circle")
      .data(facetData)
      .join("circle")
      .attr("cx", d => x(d.median_yield))
      .attr("cy", d => yScale(d.variety))
      .attr("r", 3)
      .attr("fill", "transparent")
      .attr("stroke", d => color(d.year));

    if (col === 0) {
      g.append("g")
        .call(d3.axisLeft(yScale))
        .call(g => g.selectAll("text").style("font-size", "9px"));
    }

    if (row === nRows - 1) {
      g.append("g")
        .attr("transform", `translate(0,${childHeight})`)
        .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)))
        .call(g => g.selectAll("text").style("font-size", "10px"))
        .append("text")
        .attr("x", childWidth / 2).attr("y", 35)
        .attr("fill", "black").attr("text-anchor", "middle")
        .style("font-size", "11px").text("Median of yield");
    }
  });

  svg.append("text")
    .attr("transform", `translate(15,${margin.top + nRows * (childHeight + cellPadding) / 2}) rotate(-90)`)
    .attr("text-anchor", "middle").attr("font-size", "11px").text("variety");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + columns * (childWidth + cellPadding) + 5},${margin.top})`);
  legend.append("text").attr("font-weight", "bold").attr("font-size", "11px").text("year");
  years.forEach((yr, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${18 + i * 18})`);
    row.append("circle").attr("r", 5).attr("fill", "transparent").attr("stroke", color(yr));
    row.append("text").attr("x", 12).attr("y", 4).attr("font-size", "10px").text(yr);
  });
})();
