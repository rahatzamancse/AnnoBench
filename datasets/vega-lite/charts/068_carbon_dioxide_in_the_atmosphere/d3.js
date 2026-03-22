const width = 800;
const height = 500;
const margin = {top: 10, right: 20, bottom: 35, left: 65};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.csv("../../data/co2-concentration.csv", d3.autoType);

  raw.forEach(d => {
    const date = new Date(d.Date);
    d.year = date.getUTCFullYear();
    d.decade = Math.floor(d.year / 10);
    d.scaled_date = (d.year % 10) + (date.getUTCMonth() / 12);
  });

  const decades = [...new Set(raw.map(d => d.decade))].sort((a, b) => a - b);
  const colorScale = d3.scaleOrdinal()
    .domain(decades)
    .range(d3.quantize(d3.interpolateMagma, decades.length));

  const x = d3.scaleLinear()
    .domain(d3.extent(raw, d => d.scaled_date)).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(raw, d => d.CO2)).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(11).tickSize(-height).tickFormat(() => ""))
    .attr("transform", `translate(0,${height})`)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const byDecade = d3.groups(raw, d => d.decade);

  byDecade.forEach(([decade, values]) => {
    const sorted = values.sort((a, b) => a.scaled_date - b.scaled_date);
    const line = d3.line()
      .defined(d => d.scaled_date != null && d.CO2 != null)
      .x(d => x(d.scaled_date))
      .y(d => y(d.CO2));

    g.append("path")
      .datum(sorted)
      .attr("fill", "none")
      .attr("stroke", colorScale(decade))
      .attr("stroke-width", 2)
      .attr("d", line);
  });

  const decadeAgg = byDecade.map(([decade, values]) => {
    const minEntry = values.reduce((a, b) => a.scaled_date < b.scaled_date ? a : b);
    const maxEntry = values.reduce((a, b) => a.scaled_date > b.scaled_date ? a : b);
    return {decade, minEntry, maxEntry};
  });

  decadeAgg.forEach(({decade, minEntry}) => {
    g.append("text")
      .attr("x", x(minEntry.scaled_date))
      .attr("y", y(minEntry.CO2))
      .attr("dy", 10)
      .attr("dx", 3)
      .attr("fill", colorScale(decade))
      .attr("text-anchor", "start")
      .style("font-size", "10px")
      .text(minEntry.year);
  });

  decadeAgg.forEach(({decade, maxEntry}) => {
    g.append("text")
      .attr("x", x(maxEntry.scaled_date))
      .attr("y", y(maxEntry.CO2))
      .attr("dy", 3)
      .attr("dx", 3)
      .attr("fill", colorScale(decade))
      .attr("text-anchor", "start")
      .attr("dominant-baseline", "middle")
      .style("font-size", "10px")
      .text(maxEntry.year);
  });

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(11))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Year into Decade");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -50)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("CO2 concentration in ppm");
})();
