const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 45, left: 55};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.csv("../../data/seattle-weather.csv", d3.autoType);

  raw.forEach(d => {
    d.ymd = d3.timeDay(d.date);
  });

  const x = d3.scaleTime()
    .domain(d3.extent(raw, d => d.ymd))
    .range([0, width]);

  const allTemps = raw.flatMap(d => [d.temp_max, d.temp_min]).filter(v => v != null);
  const y = d3.scaleLinear()
    .domain([0, d3.max(allTemps)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
    .attr("transform", `translate(0,${height})`)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const sorted = raw.sort((a, b) => a.ymd - b.ymd);

  const lineMax = d3.line()
    .defined(d => d.ymd != null && isFinite(d.temp_max))
    .x(d => x(d.ymd))
    .y(d => y(d.temp_max));

  const lineMin = d3.line()
    .defined(d => d.ymd != null && isFinite(d.temp_min))
    .x(d => x(d.ymd))
    .y(d => y(d.temp_min));

  g.append("path")
    .datum(sorted)
    .attr("fill", "none")
    .attr("stroke", "orange")
    .attr("stroke-width", 2)
    .attr("d", lineMax);

  g.append("path")
    .datum(sorted)
    .attr("fill", "none")
    .attr("stroke", "red")
    .attr("stroke-width", 2)
    .attr("d", lineMin);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickFormat(d3.timeFormat("%b %d, %Y")))
    .call(g => g.selectAll("text").style("font-size", "9px").attr("transform", "rotate(-30)").attr("text-anchor", "end"))
    .append("text")
    .attr("x", width / 2).attr("y", 38)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date (year-month-date)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("temp_max, temp_min");
})();
