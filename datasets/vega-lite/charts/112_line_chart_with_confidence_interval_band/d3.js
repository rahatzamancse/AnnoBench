const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 45, left: 60};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.json("../../data/cars.json");

  const parsed = raw.filter(d => d.Year && d.Miles_per_Gallon != null).map(d => ({
    ...d,
    Year: new Date(d.Year),
    Miles_per_Gallon: +d.Miles_per_Gallon
  }));

  const byYear = d3.groups(parsed, d => d3.timeYear(d.Year).getTime());
  const aggregated = byYear.map(([yearMs, values]) => {
    const mpgs = values.map(d => d.Miles_per_Gallon).sort(d3.ascending);
    const mean = d3.mean(mpgs);
    const n = mpgs.length;
    const std = Math.sqrt(d3.sum(mpgs, v => (v - mean) ** 2) / (n - 1));
    const ci = 1.96 * std / Math.sqrt(n);
    return {
      year: new Date(yearMs),
      mean: mean,
      lower: mean - ci,
      upper: mean + ci
    };
  }).sort((a, b) => a.year - b.year);

  const x = d3.scaleTime()
    .domain(d3.extent(aggregated, d => d.year))
    .range([0, width]);

  const allValues = aggregated.flatMap(d => [d.lower, d.upper, d.mean]);
  const y = d3.scaleLinear()
    .domain([0, d3.max(allValues)]).nice()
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

  const area = d3.area()
    .defined(d => d.year != null && isFinite(d.lower))
    .x(d => x(d.year))
    .y0(d => y(d.lower))
    .y1(d => y(d.upper));

  g.append("path")
    .datum(aggregated)
    .attr("fill", "#4c78a8")
    .attr("opacity", 0.3)
    .attr("d", area);

  const line = d3.line()
    .defined(d => d.year != null && isFinite(d.mean))
    .x(d => x(d.year))
    .y(d => y(d.mean));

  g.append("path")
    .datum(aggregated)
    .attr("fill", "none")
    .attr("stroke", "#4c78a8")
    .attr("stroke-width", 2)
    .attr("d", line);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickFormat(d3.timeFormat("%Y")))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2).attr("y", 35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Year (year)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Mean of Miles per Gallon (95% CIs)");
})();
