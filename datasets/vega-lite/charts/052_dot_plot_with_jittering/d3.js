(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw
    .filter(d => d.Horsepower != null && isFinite(+d.Horsepower))
    .map(d => ({ ...d, random: Math.random() }));

  const width = 300;
  const padding = 5;
  const yStep = 50;
  const cylDomain = [...new Set(data.map(d => d.Cylinders))].sort((a, b) => a - b);
  const paddingInner = 0.2;
  const paddingOuter = 0.2;
  const height = (cylDomain.length - paddingInner + 2 * paddingOuter) * yStep;
  const margin = { top: 5, right: 5, bottom: 35, left: 70 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right + padding * 2)
    .attr("height", height + margin.top + margin.bottom + padding * 2)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left + padding},${margin.top + padding})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Horsepower)]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(cylDomain)
    .range([0, height])
    .paddingInner(paddingInner)
    .paddingOuter(paddingOuter);

  const randomExtent = d3.extent(data, d => d.random);
  const yOffset = d3.scaleLinear()
    .domain(randomExtent)
    .range([0, y.bandwidth()]);

  const tickCount = Math.ceil(width / 40);

  g.append("g")
    .call(d3.axisBottom(x).ticks(tickCount).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d.Horsepower))
    .attr("cy", d => y(d.Cylinders) + yOffset(d.random))
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", "#4c78a8")
    .attr("opacity", 0.7);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(tickCount))
    .append("text")
    .attr("x", width / 2).attr("y", 28)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Horsepower");

  g.append("g")
    .call(d3.axisLeft(y))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Cylinders");
})();
