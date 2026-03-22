(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null);

  const origins = [...new Set(data.map(d => d.Origin))].sort();

  const binGen = d3.bin()
    .value(d => d.Horsepower)
    .thresholds(15);
  const allBins = binGen(data);

  const binsByOrigin = {};
  origins.forEach(origin => {
    const originData = data.filter(d => d.Origin === origin);
    binsByOrigin[origin] = binGen(originData);
  });

  const childWidth = 300;
  const childHeight = 300;
  const margin = { top: 20, right: 20, bottom: 50, left: 80 };
  const rowPadding = 20;

  const totalWidth = margin.left + childWidth + margin.right;
  const totalHeight = margin.top + origins.length * childHeight + (origins.length - 1) * rowPadding + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  const x = d3.scaleLinear()
    .domain([allBins[0].x0, allBins[allBins.length - 1].x1])
    .range([0, childWidth]);

  const maxCount = d3.max(origins, origin =>
    d3.max(binsByOrigin[origin], b => b.length)
  );
  const y = d3.scaleLinear()
    .domain([0, maxCount]).nice()
    .range([childHeight, 0]);

  svg.append("text")
    .attr("transform", `translate(${12},${margin.top + origins.length * (childHeight + rowPadding) / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Origin");

  origins.forEach((origin, i) => {
    const yOff = margin.top + i * (childHeight + rowPadding);
    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${yOff})`);

    g.append("rect")
      .attr("width", childWidth).attr("height", childHeight)
      .attr("fill", "none").attr("stroke", "#ddd");

    g.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)).tickSize(-childWidth).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    g.selectAll(".bar")
      .data(binsByOrigin[origin])
      .join("rect")
      .attr("x", d => x(d.x0) + 1)
      .attr("y", d => y(d.length))
      .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
      .attr("height", d => childHeight - y(d.length))
      .attr("fill", "#4c78a8");

    g.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)))
      .call(g => g.selectAll("text").style("font-size", "10px"));

    if (i === 0) {
      g.append("g")
        .call(d3.axisLeft(y).ticks(0))
        .append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -childHeight / 2).attr("y", -40)
        .attr("fill", "black").attr("text-anchor", "middle")
        .style("font-size", "11px").text("Count of Records");
    }

    svg.append("text")
      .attr("x", margin.left - 55)
      .attr("y", yOff + childHeight / 2)
      .attr("text-anchor", "middle")
      .attr("font-size", "11px")
      .text(origin);
  });

  const lastY = margin.top + (origins.length - 1) * (childHeight + rowPadding);
  svg.append("g")
    .attr("transform", `translate(${margin.left},${lastY + childHeight})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 10)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("x", childWidth / 2).attr("y", 35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Horsepower (binned)");
})();
