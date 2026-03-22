const width = 900;
const height = 400;
const margin = {top: 10, right: 10, bottom: 30, left: 40};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const [wheat, monarchs] = await Promise.all([
    d3.json("../../data/wheat.json"),
    d3.json("../../data/monarchs.json")
  ]);

  wheat.forEach(d => {
    d.year = +d.year;
    d.year_end = d.year + 5;
    d.wheat = +d.wheat;
    d.wages = d.wages != null ? +d.wages : null;
  });

  monarchs.forEach((d, i) => {
    d.index = i;
    d.start = +d.start;
    d.end = +d.end;
    d.offset = ((!d.commonwealth && d.index % 2) ? -1 : 1) * 2 + 95;
    d.y = 95;
    d.off2 = ((!d.commonwealth && d.index % 2) ? -1 : 1) + 95;
    d.mid = d.start + (d.end - d.start) / 2;
  });

  const allXVals = [
    ...wheat.flatMap(d => [d.year, d.year_end]),
    ...monarchs.flatMap(d => [d.start, d.end, d.mid])
  ];

  const allYVals = [
    ...wheat.map(d => d.wheat),
    ...wheat.filter(d => d.wages != null).map(d => d.wages),
    ...monarchs.flatMap(d => [d.y, d.offset, d.off2]),
    0
  ];

  const x = d3.scaleLinear()
    .domain(d3.extent(allXVals)).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(allYVals)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line")
      .attr("stroke", "white").attr("stroke-opacity", 0.25));

  g.selectAll(".wheat-bar")
    .data(wheat)
    .join("rect")
    .attr("x", d => x(d.year))
    .attr("y", d => y(d.wheat))
    .attr("width", d => Math.max(0.5, x(d.year_end) - x(d.year)))
    .attr("height", d => y(0) - y(d.wheat))
    .attr("fill", "#aaa")
    .attr("stroke", "#999");

  const centuryMarks = [1600, 1650, 1700, 1750, 1800];
  g.selectAll(".century-rule")
    .data(centuryMarks)
    .join("line")
    .attr("x1", d => x(d)).attr("x2", d => x(d))
    .attr("y1", 0).attr("y2", height)
    .attr("stroke", "#000")
    .attr("stroke-width", 0.6)
    .attr("opacity", 0.5);

  const wagesData = wheat.filter(d => d.wages != null);

  const areaGen = d3.area()
    .defined(d => d.wages != null)
    .x(d => x(d.year))
    .y0(y(0))
    .y1(d => y(d.wages));

  g.append("path")
    .datum(wagesData)
    .attr("d", areaGen)
    .attr("fill", "#a4cedb")
    .attr("opacity", 0.7);

  const lineGen = d3.line()
    .defined(d => d.wages != null)
    .x(d => x(d.year))
    .y(d => y(d.wages));

  g.append("path")
    .datum(wagesData)
    .attr("d", lineGen)
    .attr("fill", "none")
    .attr("stroke", "#000")
    .attr("opacity", 0.7);

  const lineGen2 = d3.line()
    .defined(d => d.wages != null)
    .x(d => x(d.year))
    .y(d => y(d.wages) - 2);

  g.append("path")
    .datum(wagesData)
    .attr("d", lineGen2)
    .attr("fill", "none")
    .attr("stroke", "#EE8182");

  const fillScale = d3.scaleOrdinal()
    .domain([false, true])
    .range(["black", "white"]);

  g.selectAll(".monarch-rect")
    .data(monarchs)
    .join("rect")
    .attr("x", d => x(d.start))
    .attr("y", d => Math.min(y(d.y), y(d.offset)))
    .attr("width", d => x(d.end) - x(d.start))
    .attr("height", d => Math.abs(y(d.y) - y(d.offset)))
    .attr("fill", d => fillScale(d.commonwealth))
    .attr("stroke", "#000");

  g.selectAll(".monarch-label")
    .data(monarchs)
    .join("text")
    .attr("x", d => x(d.mid))
    .attr("y", d => y(d.off2) + 16)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "auto")
    .attr("font-size", 9)
    .attr("font-style", "italic")
    .attr("fill", "black")
    .text(d => d.name);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(d3.format("d")));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)));
})();
