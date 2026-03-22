const xStep = 20;
const height = 300;
const margin = {top: 10, right: 10, bottom: 40, left: 55};

const svg = d3.select("body").append("svg")
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.csv("../../data/seattle-weather.csv", d3.autoType);

  const byMonth = d3.rollups(raw, v => d3.mean(v, d => d.precipitation),
    d => d.date.getMonth())
    .map(([m, mean]) => ({month: m, mean}))
    .sort((a, b) => a.month - b.month);

  const overallMean = d3.mean(raw, d => d.precipitation);
  const n = byMonth.length;
  const width = (n - 0.1 + 0.1) * xStep;

  svg.attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const x = d3.scaleBand()
    .domain(byMonth.map(d => d.month))
    .range([0, width])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const y = d3.scaleLinear()
    .domain([0, Math.max(d3.max(byMonth, d => d.mean), overallMean)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".bar")
    .data(byMonth)
    .join("rect")
    .attr("x", d => x(d.month))
    .attr("y", d => y(d.mean))
    .attr("width", x.bandwidth())
    .attr("height", d => height - y(d.mean))
    .attr("fill", "#4c78a8");

  g.append("line")
    .attr("x1", 0).attr("x2", width)
    .attr("y1", y(overallMean)).attr("y2", y(overallMean))
    .attr("stroke", "red")
    .attr("stroke-width", 3);

  const monthFmt = i => d3.timeFormat("%b")(new Date(2012, i, 1));
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickFormat(monthFmt))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date (month)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Mean of precipitation");
})();
