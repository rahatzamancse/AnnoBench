(async () => {
  const raw = await d3.json("../../data/barley.json");

  const agg = d3.rollup(raw,
    v => d3.sum(v, d => d.yield),
    d => d.year, d => d.variety, d => d.site
  );

  const years = [...new Set(raw.map(d => d.year))].sort();
  const varieties = [...new Set(raw.map(d => d.variety))].sort();
  const sites = [...new Set(raw.map(d => d.site))].sort();

  const tableData = [];
  years.forEach(year => {
    varieties.forEach(variety => {
      let cumStart = 0;
      sites.forEach(site => {
        const val = agg.get(year)?.get(variety)?.get(site) || 0;
        tableData.push({ year, variety, site, sum_yield: val, start: cumStart, end: cumStart + val });
        cumStart += val;
      });
    });
  });

  const childWidth = 300;
  const yStep = 20;
  const childHeight = d3.scaleBand().domain(varieties).paddingInner(0.1).paddingOuter(0.05)
    .range([0, varieties.length * yStep]).range()[1];
  const margin = { top: 40, right: 130, bottom: 50, left: 80 };
  const colPadding = 20;

  const totalWidth = margin.left + years.length * childWidth + (years.length - 1) * colPadding + margin.right;
  const totalHeight = margin.top + childHeight + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  const category10 = ["#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd","#8c564b","#e377c2","#7f7f7f","#bcbd22","#17becf"];

  const y = d3.scaleBand()
    .domain(varieties)
    .range([0, childHeight])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const x = d3.scaleLinear()
    .domain([0, d3.max(tableData, d => d.end)]).nice()
    .range([0, childWidth]);

  const color = d3.scaleOrdinal().domain(sites).range(category10);

  svg.append("text")
    .attr("x", margin.left + years.length * (childWidth + colPadding) / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("year");

  years.forEach((year, i) => {
    const xOff = margin.left + i * (childWidth + colPadding);
    const g = svg.append("g")
      .attr("transform", `translate(${xOff},${margin.top})`);

    g.append("rect")
      .attr("width", childWidth).attr("height", childHeight)
      .attr("fill", "none").attr("stroke", "#ddd");

    g.append("g")
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)).tickSize(-childHeight).tickFormat(() => ""))
      .attr("transform", `translate(0,${childHeight})`)
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd").attr("transform", `translate(0,${-childHeight})`));

    svg.append("text")
      .attr("x", xOff + childWidth / 2).attr("y", margin.top - 6)
      .attr("text-anchor", "middle").attr("font-size", "11px").text(year);

    const facetData = tableData.filter(d => d.year === year);
    g.selectAll(".bar")
      .data(facetData)
      .join("rect")
      .attr("x", d => x(d.start))
      .attr("y", d => y(d.variety))
      .attr("width", d => x(d.end) - x(d.start))
      .attr("height", y.bandwidth())
      .attr("fill", d => color(d.site));

    g.append("g")
      .attr("transform", `translate(0,${childHeight})`)
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)))
      .call(g => g.selectAll("text").style("font-size", "10px"))
      .append("text")
      .attr("x", childWidth / 2).attr("y", 35)
      .attr("fill", "black").attr("text-anchor", "middle")
      .style("font-size", "11px").text("Sum of yield");
  });

  svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`)
    .call(d3.axisLeft(y))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -childHeight / 2).attr("y", -60)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("variety");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + years.length * (childWidth + colPadding) + 5},${margin.top})`);
  legend.append("text").attr("font-weight", "bold").attr("font-size", "11px").text("site");
  sites.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${18 + i * 18})`);
    row.append("rect").attr("width", 15).attr("height", 15).attr("fill", color(s));
    row.append("text").attr("x", 20).attr("y", 12).attr("font-size", "10px").text(s);
  });
})();
