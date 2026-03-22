const svg = d3.select("body").append("svg");

const padding = 5;
const width = 300;
const height = 300;

svg.attr("width", width + padding * 2 + 60)
  .attr("height", height + padding * 2 + 50)
  .style("background", "white");

const g = svg.append("g").attr("transform", `translate(${padding + 45},${padding + 5})`);

(async () => {
  const rawData = await d3.json("../../data/movies.json");
  const data = rawData.filter(d =>
    d["IMDB Rating"] != null && isFinite(+d["IMDB Rating"])
  );

  const values = data.map(d => +d["IMDB Rating"]);
  const bins = d3.bin().thresholds(10)(values);

  const xScale = d3.scaleLinear()
    .domain([bins[0].x0, bins[bins.length - 1].x1])
    .range([0, width]);

  const yScale = d3.scaleLinear()
    .domain([0, d3.max(bins, d => d.length)])
    .range([height, 0])
    .nice();

  // Grid lines
  g.append("g")
    .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .selectAll("line").attr("stroke", "#ddd");
  g.select(".domain").remove();

  // Histogram bars
  g.selectAll("rect")
    .data(bins)
    .join("rect")
    .attr("x", d => xScale(d.x0) + 1)
    .attr("width", d => Math.max(0, xScale(d.x1) - xScale(d.x0) - 1))
    .attr("y", d => yScale(d.length))
    .attr("height", d => height - yScale(d.length))
    .attr("fill", "#4c78a8");

  // X axis
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xScale).ticks(Math.ceil(width / 10)));

  g.append("text")
    .attr("x", width / 2)
    .attr("y", height + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("IMDB Rating (binned)");

  // Y axis
  g.append("g")
    .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)));

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Count of Records");
})();
