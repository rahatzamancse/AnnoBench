const width = 500;
const height = 300;
const margin = {top: 10, right: 100, bottom: 45, left: 55};
const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const popData = [
  {year: "1875", population: 1309}, {year: "1890", population: 1558},
  {year: "1910", population: 4512}, {year: "1925", population: 8180},
  {year: "1933", population: 15915}, {year: "1939", population: 24824},
  {year: "1946", population: 28275}, {year: "1950", population: 29189},
  {year: "1964", population: 29881}, {year: "1971", population: 26007},
  {year: "1981", population: 24029}, {year: "1985", population: 23340},
  {year: "1989", population: 22307}, {year: "1990", population: 22087},
  {year: "1991", population: 22139}, {year: "1992", population: 22105},
  {year: "1993", population: 22242}, {year: "1994", population: 22801},
  {year: "1995", population: 24273}, {year: "1996", population: 25640},
  {year: "1997", population: 27393}, {year: "1998", population: 29505},
  {year: "1999", population: 32124}, {year: "2000", population: 33791},
  {year: "2001", population: 35297}, {year: "2002", population: 36179},
  {year: "2003", population: 36829}, {year: "2004", population: 37493},
  {year: "2005", population: 38376}, {year: "2006", population: 39008},
  {year: "2007", population: 39366}, {year: "2008", population: 39821},
  {year: "2009", population: 40179}, {year: "2010", population: 40511},
  {year: "2011", population: 40465}, {year: "2012", population: 40905},
  {year: "2013", population: 41258}, {year: "2014", population: 41777}
].map(d => ({...d, date: new Date(+d.year, 0, 1)}));

const events = [
  {start: "1933", end: "1945", event: "Nazi Rule"},
  {start: "1948", end: "1989", event: "GDR (East Germany)"}
].map(d => ({...d, startDate: new Date(+d.start, 0, 1), endDate: new Date(+d.end, 0, 1)}));

const allDates = [
  ...popData.map(d => d.date),
  ...events.map(d => d.startDate),
  ...events.map(d => d.endDate)
];

const x = d3.scaleTime()
  .domain(d3.extent(allDates))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(popData, d => d.population)]).nice()
  .range([height, 0]);

const eventNames = [...new Set(events.map(d => d.event))].sort();
const colorScale = d3.scaleOrdinal().domain(eventNames).range(categoryColors);

g.append("g")
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
  .attr("transform", `translate(0,${height})`)
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

events.forEach(d => {
  g.append("rect")
    .attr("x", x(d.startDate))
    .attr("width", x(d.endDate) - x(d.startDate))
    .attr("y", 0)
    .attr("height", height)
    .attr("fill", colorScale(d.event));
});

const line = d3.line()
  .defined(d => d.date != null && isFinite(d.population))
  .x(d => x(d.date))
  .y(d => y(d.population));

g.append("path")
  .datum(popData.sort((a, b) => a.date - b.date))
  .attr("fill", "none")
  .attr("stroke", "#333")
  .attr("stroke-width", 2)
  .attr("d", line);

g.selectAll(".point")
  .data(popData)
  .enter().append("circle")
  .attr("cx", d => x(d.date))
  .attr("cy", d => y(d.population))
  .attr("r", 3.5)
  .attr("fill", "transparent")
  .attr("stroke", "#333")
  .attr("stroke-width", 1)
  .attr("opacity", 0.7);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickFormat(d3.timeFormat("%Y")))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("x", width / 2).attr("y", 35)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("year (year)");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -40)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("population");

const legend = svg.append("g")
  .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);

legend.append("text").attr("y", -5).style("font-size", "10px").style("font-weight", "bold").text("event");
eventNames.forEach((e, i) => {
  const row = legend.append("g").attr("transform", `translate(0,${i * 20 + 8})`);
  row.append("rect").attr("width", 12).attr("height", 12).attr("y", -9).attr("fill", colorScale(e));
  row.append("text").attr("x", 16).attr("y", 0).text(e).style("font-size", "10px");
});
