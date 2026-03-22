const svg = d3.select("body").append("svg")
  .style("background", "white");

(async () => {
  const raw = await d3.json("../../data/cars.json");
  const padding = 5;
  const mainWidth = 300, minimapWidth = 50, minimapHeight = 200;

  const counts = d3.rollups(raw, v => v.length, d => d.Name)
    .map(([Name, count]) => ({ Name, count }))
    .sort((a, b) => b.count - a.count);

  const stepSize = 20;
  const mainHeight = counts.length * stepSize;

  svg.attr("width", mainWidth + minimapWidth + 300 + padding * 2)
    .attr("height", Math.max(mainHeight, minimapHeight) + 80 + padding * 2);

  const gMain = svg.append("g").attr("transform", `translate(${padding + 200},${padding + 30})`);

  const xMain = d3.scaleLinear().domain([0, 6]).range([0, mainWidth]);
  const yMain = d3.scaleBand().domain(counts.map(d => d.Name)).range([0, mainHeight]).paddingInner(0.1).paddingOuter(0.05);

  gMain.append("g").attr("transform", `translate(0,-2)`).call(d3.axisTop(xMain).ticks(mainWidth / 40));
  gMain.append("text").attr("x", mainWidth / 2).attr("y", -20).attr("text-anchor", "middle").attr("font-size", 11).text("Count of Records");
  gMain.append("g").call(d3.axisLeft(yMain).tickSize(0)).selectAll("text").attr("font-size", 7);

  gMain.selectAll("rect.bar")
    .data(counts)
    .join("rect")
    .attr("class", "bar")
    .attr("x", 0)
    .attr("y", d => yMain(d.Name))
    .attr("width", d => xMain(d.count))
    .attr("height", yMain.bandwidth())
    .attr("fill", "#4c78a8");

  const gMini = svg.append("g").attr("transform", `translate(${padding + 200 + mainWidth + 40},${padding + 30})`);

  const xMini = d3.scaleLinear().domain([0, d3.max(counts, d => d.count)]).nice().range([0, minimapWidth]);
  const yMini = d3.scaleBand().domain(counts.map(d => d.Name)).range([0, minimapHeight]).paddingInner(0.1).paddingOuter(0.05);

  gMini.selectAll("rect.mini")
    .data(counts)
    .join("rect")
    .attr("class", "mini")
    .attr("x", 0)
    .attr("y", d => yMini(d.Name))
    .attr("width", d => xMini(d.count))
    .attr("height", yMini.bandwidth())
    .attr("fill", "#4c78a8");
})();
