const width = 400;
const height = 300;
const margin = {top: 10, right: 60, bottom: 35, left: 55};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.csv("../../data/weather.csv", d3.autoType);
  const seattle = raw.filter(d => d.location === "Seattle");

  const byMonth = d3.groups(seattle, d => d.date.getMonth());
  const data = byMonth.map(([month, values]) => ({
    month: new Date(2001, month, 1),
    average_temp_max: d3.mean(values, d => d.temp_max),
    average_temp_min: d3.mean(values, d => d.temp_min),
    average_precipitation: d3.mean(values, d => d.precipitation)
  })).sort((a, b) => a.month - b.month);

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.month))
    .range([0, width]);

  const yLeft = d3.scaleLinear()
    .domain([0, 30])
    .range([height, 0]);

  const yRight = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.average_precipitation)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).tickFormat(() => "").tickSize(-height))
    .attr("transform", `translate(0,${height})`)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(yLeft).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const area = d3.area()
    .defined(d => d.month != null)
    .x(d => x(d.month))
    .y0(d => yLeft(d.average_temp_min))
    .y1(d => yLeft(d.average_temp_max));

  g.append("path")
    .datum(data)
    .attr("fill", "#85C5A6")
    .attr("opacity", 0.3)
    .attr("d", area);

  const line = d3.line()
    .defined(d => d.month != null && isFinite(d.average_precipitation))
    .x(d => x(d.month))
    .y(d => yRight(d.average_precipitation))
    .curve(d3.curveMonotoneX);

  g.append("path")
    .datum(data)
    .attr("fill", "none")
    .attr("stroke", "#85A9C5")
    .attr("stroke-width", 2)
    .attr("d", line);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickFormat(d3.timeFormat("%b")))
    .call(g => g.selectAll("text").style("font-size", "11px"));

  g.append("g")
    .call(d3.axisLeft(yLeft).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "#85C5A6").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Avg. Temperature (°C)");

  g.append("g")
    .attr("transform", `translate(${width},0)`)
    .call(d3.axisRight(yRight).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", 45)
    .attr("fill", "#85A9C5").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Precipitation (inches)");
})();
