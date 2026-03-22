(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null && isFinite(+d.Horsepower));

  const width = 300;
  const padding = 5;
  const yStep = 20;
  const cylDomain = [...new Set(data.map(d => d.Cylinders))].sort((a, b) => a - b);
  const paddingInner = 0.25;
  const paddingOuter = 0.125;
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

  const tickCount = Math.ceil(width / 40);

  g.append("g")
    .call(d3.axisBottom(x).ticks(tickCount).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("line.tick-mark")
    .data(data)
    .join("line")
    .attr("x1", d => x(+d.Horsepower))
    .attr("x2", d => x(+d.Horsepower))
    .attr("y1", d => y(d.Cylinders))
    .attr("y2", d => y(d.Cylinders) + y.bandwidth())
    .attr("stroke", "#4c78a8")
    .attr("stroke-width", 1)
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
