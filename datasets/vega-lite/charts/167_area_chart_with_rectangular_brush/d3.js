const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 35, left: 50};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.json("../../data/unemployment-across-industries.json");
  raw.forEach(d => { d.date = new Date(d.date); });

  const grouped = d3.rollup(raw,
    v => d3.sum(v, d => d.count),
    d => d3.timeMonth(d.date).getTime()
  );

  const data = Array.from(grouped, ([t, sum_count]) => ({
    yearmonth_date: new Date(t), sum_count
  })).sort((a, b) => a.yearmonth_date - b.yearmonth_date);

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.yearmonth_date))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.sum_count)]).nice()
    .range([height, 0]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const area = d3.area()
    .defined(d => d.yearmonth_date != null && isFinite(d.sum_count))
    .x(d => x(d.yearmonth_date))
    .y0(y(0))
    .y1(d => y(d.sum_count));

  g.append("path")
    .datum(data)
    .attr("fill", "#4c78a8")
    .attr("d", area);

  g.append("path")
    .datum(data)
    .attr("fill", "goldenrod")
    .attr("d", area);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickFormat(d3.timeFormat("%b %Y")))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date (year-month)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Sum of count");
})();
