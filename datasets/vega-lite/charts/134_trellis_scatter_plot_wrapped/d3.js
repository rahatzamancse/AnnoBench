(async () => {
  const raw = await d3.json("../../data/movies.json");
  const data = raw.filter(d =>
    d["Worldwide Gross"] != null && isFinite(+d["Worldwide Gross"]) &&
    d["US DVD Sales"] != null && isFinite(+d["US DVD Sales"])
  );

  const ratings = [...new Set(data.map(d => d["MPAA Rating"]))].sort();
  const columns = 2;

  const childWidth = 300;
  const childHeight = 300;
  const margin = { top: 40, right: 20, bottom: 50, left: 80 };
  const cellPadding = 20;

  const nRows = Math.ceil(ratings.length / columns);
  const totalWidth = margin.left + columns * childWidth + (columns - 1) * cellPadding + margin.right;
  const totalHeight = margin.top + nRows * childHeight + (nRows - 1) * cellPadding + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d["Worldwide Gross"])]).nice()
    .range([0, childWidth]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d["US DVD Sales"])]).nice()
    .range([childHeight, 0]);

  svg.append("text")
    .attr("x", margin.left + (columns * (childWidth + cellPadding) - cellPadding) / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("MPAA Rating");

  ratings.forEach((rating, idx) => {
    const col = idx % columns;
    const row = Math.floor(idx / columns);
    const xOff = margin.left + col * (childWidth + cellPadding);
    const yOff = margin.top + row * (childHeight + cellPadding);

    const g = svg.append("g")
      .attr("transform", `translate(${xOff},${yOff})`);

    g.append("rect")
      .attr("width", childWidth).attr("height", childHeight)
      .attr("fill", "none").attr("stroke", "#ddd");

    g.append("g")
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)).tickSize(-childHeight).tickFormat(() => ""))
      .attr("transform", `translate(0,${childHeight})`)
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd").attr("transform", `translate(0,${-childHeight})`));

    g.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)).tickSize(-childWidth).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    g.append("text")
      .attr("x", childWidth / 2).attr("y", -6)
      .attr("text-anchor", "middle").attr("font-size", "11px")
      .text(rating);

    const facetData = data.filter(d => d["MPAA Rating"] === rating);
    g.selectAll("circle")
      .data(facetData)
      .join("circle")
      .attr("cx", d => x(+d["Worldwide Gross"]))
      .attr("cy", d => y(+d["US DVD Sales"]))
      .attr("r", 3)
      .attr("fill", "transparent")
      .attr("stroke", "#4c78a8")
      .attr("opacity", 0.7);

    if (col === 0) {
      g.append("g")
        .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)))
        .call(g => g.selectAll("text").style("font-size", "10px"));
    }

    if (row === nRows - 1) {
      g.append("g")
        .attr("transform", `translate(0,${childHeight})`)
        .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)))
        .call(g => g.selectAll("text").style("font-size", "10px"));
    }
  });

  svg.append("text")
    .attr("x", margin.left + (columns * (childWidth + cellPadding) - cellPadding) / 2)
    .attr("y", totalHeight - 5)
    .attr("text-anchor", "middle").attr("font-size", "11px").text("Worldwide Gross");

  svg.append("text")
    .attr("transform", `translate(15,${margin.top + nRows * (childHeight + cellPadding) / 2}) rotate(-90)`)
    .attr("text-anchor", "middle").attr("font-size", "11px").text("US DVD Sales");
})();
