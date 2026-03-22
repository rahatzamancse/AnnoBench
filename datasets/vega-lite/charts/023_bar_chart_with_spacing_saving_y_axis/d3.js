const padding = 5;
const width = 300;
const yStep = 50;
const margin = { top: 20, right: 10, bottom: 40, left: 10 };

(async () => {
  const raw = await d3.json("../../data/cars.json");

  const rolled = d3.rollups(raw, v => v.length, d => d.Origin);
  const data = rolled.map(([origin, count]) => ({ Origin: origin, count }));

  const originDomain = data.map(d => d.Origin).sort();
  const height = originDomain.length * yStep;

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.count)]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(originDomain)
    .range([0, height])
    .padding(0);

  originDomain.forEach(origin => {
    const yPos = y(origin);
    g.append("line")
      .attr("x1", 0).attr("x2", width)
      .attr("y1", yPos).attr("y2", yPos)
      .attr("stroke", "#ddd");
  });

  g.selectAll(".bar")
    .data(data)
    .join("rect")
    .attr("class", "bar")
    .attr("x", 0)
    .attr("width", d => x(d.count))
    .attr("y", d => y(d.Origin) + 5 + y.bandwidth() * 0.25)
    .attr("height", y.bandwidth() * 0.5)
    .attr("fill", "#4c78a8")
    .attr("rx", 2)
    .attr("ry", 2);

  originDomain.forEach(origin => {
    g.append("text")
      .attr("x", 5)
      .attr("y", y(origin))
      .attr("dy", "-0.3em")
      .attr("fill", "black")
      .attr("text-anchor", "left")
      .style("font-size", "11px")
      .text(origin);
  });

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Number of Cars");

  g.append("text")
    .attr("x", 5)
    .attr("y", -5)
    .attr("fill", "black")
    .attr("text-anchor", "start")
    .style("font-size", "11px")
    .text("Origin");
})();
