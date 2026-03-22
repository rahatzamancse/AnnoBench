(async () => {
  const raw = await d3.json("../../data/anscombe.json");
  const data = raw.filter(d => d.X != null && isFinite(+d.X) && d.Y != null && isFinite(+d.Y));

  const series = [...new Set(data.map(d => d.Series))].sort();

  const childWidth = 300;
  const childHeight = 300;
  const margin = { top: 40, right: 20, bottom: 50, left: 60 };
  const colPadding = 20;

  const totalWidth = margin.left + series.length * childWidth + (series.length - 1) * colPadding + margin.right;
  const totalHeight = margin.top + childHeight + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  const x = d3.scaleLinear()
    .domain(d3.extent(data, d => +d.X)).nice()
    .range([0, childWidth]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => +d.Y)).nice()
    .range([childHeight, 0]);

  svg.append("text")
    .attr("x", margin.left + (series.length * (childWidth + colPadding) - colPadding) / 2)
    .attr("y", 14)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Series");

  series.forEach((s, i) => {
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

    g.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)).tickSize(-childWidth).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    svg.append("text")
      .attr("x", xOff + childWidth / 2).attr("y", margin.top - 6)
      .attr("text-anchor", "middle").attr("font-size", "11px").text(s);

    const facetData = data.filter(d => d.Series === s);
    g.selectAll("circle")
      .data(facetData)
      .join("circle")
      .attr("cx", d => x(+d.X))
      .attr("cy", d => y(+d.Y))
      .attr("r", 3)
      .attr("fill", "#4c78a8")
      .attr("opacity", 1);

    g.append("g")
      .attr("transform", `translate(0,${childHeight})`)
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)))
      .call(g => g.selectAll("text").style("font-size", "10px"))
      .append("text")
      .attr("x", childWidth / 2).attr("y", 35)
      .attr("fill", "black").attr("text-anchor", "middle")
      .style("font-size", "11px").text("X");
  });

  svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`)
    .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -childHeight / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Y");
})();
