(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Origin != null);

  const fields = ["Horsepower", "Miles_per_Gallon", "Acceleration", "Displacement"];
  const category10 = ["#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd","#8c564b"];
  const origins = [...new Set(data.map(d => d.Origin))].sort();
  const color = d3.scaleOrdinal().domain(origins).range(category10);

  const childWidth = 300;
  const childHeight = 300;
  const margin = { top: 10, right: 130, bottom: 40, left: 60 };
  const cellPadding = 20;
  const columns = 2;
  const nRows = Math.ceil(fields.length / columns);

  const totalWidth = margin.left + columns * childWidth + (columns - 1) * cellPadding + margin.right;
  const totalHeight = margin.top + nRows * childHeight + (nRows - 1) * cellPadding + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  fields.forEach((field, idx) => {
    const col = idx % columns;
    const row = Math.floor(idx / columns);
    const xOff = margin.left + col * (childWidth + cellPadding);
    const yOff = margin.top + row * (childHeight + cellPadding);

    const fieldData = data.filter(d => d[field] != null);

    const binGen = d3.bin()
      .value(d => d[field])
      .thresholds(10);
    const allBins = binGen(fieldData);

    const stackData = allBins.map(b => {
      const row = { x0: b.x0, x1: b.x1 };
      const counts = d3.rollup(b, v => v.length, d => d.Origin);
      origins.forEach(o => { row[o] = counts.get(o) || 0; });
      return row;
    });

    const stacked = d3.stack()
      .keys([...origins].reverse())
      .order(d3.stackOrderNone)
      .offset(d3.stackOffsetNone)(stackData);

    const xScale = d3.scaleLinear()
      .domain([allBins[0].x0, allBins[allBins.length - 1].x1])
      .range([0, childWidth]);

    const yScale = d3.scaleLinear()
      .domain([0, d3.max(stacked, layer => d3.max(layer, d => d[1]))]).nice()
      .range([childHeight, 0]);

    const g = svg.append("g")
      .attr("transform", `translate(${xOff},${yOff})`);

    g.append("rect")
      .attr("width", childWidth).attr("height", childHeight)
      .attr("fill", "none").attr("stroke", "#ddd");

    g.append("g")
      .call(d3.axisLeft(yScale).ticks(Math.ceil(childHeight / 40)).tickSize(-childWidth).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    stacked.forEach(layer => {
      g.selectAll(`.bar-${layer.key}`)
        .data(layer)
        .join("rect")
        .attr("x", d => xScale(d.data.x0) + 1)
        .attr("y", d => yScale(d[1]))
        .attr("width", d => Math.max(0, xScale(d.data.x1) - xScale(d.data.x0) - 1))
        .attr("height", d => yScale(d[0]) - yScale(d[1]))
        .attr("fill", color(layer.key));
    });

    g.append("g")
      .attr("transform", `translate(0,${childHeight})`)
      .call(d3.axisBottom(xScale).ticks(Math.ceil(childWidth / 10)))
      .call(g => g.selectAll("text").style("font-size", "10px"))
      .append("text")
      .attr("x", childWidth / 2).attr("y", 30)
      .attr("fill", "black").attr("text-anchor", "middle")
      .style("font-size", "11px").text(`${field} (binned)`);

    g.append("g")
      .call(d3.axisLeft(yScale).ticks(Math.ceil(childHeight / 40)))
      .call(g => g.selectAll("text").style("font-size", "10px"))
      .append("text")
      .attr("transform", "rotate(-90)")
      .attr("x", -childHeight / 2).attr("y", -40)
      .attr("fill", "black").attr("text-anchor", "middle")
      .style("font-size", "11px").text("Count of Records");
  });

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + columns * (childWidth + cellPadding) + 5},${margin.top})`);
  legend.append("text").attr("font-weight", "bold").attr("font-size", "11px").text("Origin");
  origins.forEach((o, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${18 + i * 18})`);
    row.append("rect").attr("width", 15).attr("height", 15).attr("fill", color(o));
    row.append("text").attr("x", 20).attr("y", 12).attr("font-size", "10px").text(o);
  });
})();
