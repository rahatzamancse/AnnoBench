// Assumes d3 v6+ is already loaded in the HTML

const margin = { top: 90, right: 80, bottom: 70, left: 60 };
const width = 1200 - margin.left - margin.right;
const height = 520 - margin.top - margin.bottom;

// Data (same as Vega / Vega-Lite spec)
const data = [
  // Anglo films
  { date: "2010-01-01", group: "Anglo films", value: 52 },
  { date: "2010-07-01", group: "Anglo films", value: 54 },
  { date: "2011-01-01", group: "Anglo films", value: 55 },
  { date: "2011-07-01", group: "Anglo films", value: 47 },
  { date: "2012-01-01", group: "Anglo films", value: 42 },
  { date: "2012-07-01", group: "Anglo films", value: 52 },
  { date: "2013-01-01", group: "Anglo films", value: 49 },
  { date: "2013-07-01", group: "Anglo films", value: 46 },
  { date: "2014-01-01", group: "Anglo films", value: 50 },
  { date: "2014-07-01", group: "Anglo films", value: 48 },
  { date: "2015-01-01", group: "Anglo films", value: 50 },
  { date: "2015-07-01", group: "Anglo films", value: 34 },
  { date: "2016-01-01", group: "Anglo films", value: 39 },
  { date: "2016-07-01", group: "Anglo films", value: 43 },
  { date: "2017-01-01", group: "Anglo films", value: 42 },
  { date: "2017-07-01", group: "Anglo films", value: 45 },
  { date: "2018-01-01", group: "Anglo films", value: 40 },
  { date: "2018-07-01", group: "Anglo films", value: 34 },
  { date: "2019-01-01", group: "Anglo films", value: 38 },
  { date: "2019-07-01", group: "Anglo films", value: 33 },
  { date: "2020-01-01", group: "Anglo films", value: 38 },
  { date: "2020-07-01", group: "Anglo films", value: 33 },
  { date: "2021-01-01", group: "Anglo films", value: 20 },
  { date: "2021-07-01", group: "Anglo films", value: 22 },
  { date: "2022-01-01", group: "Anglo films", value: 27 },
  { date: "2022-07-01", group: "Anglo films", value: 40 },
  { date: "2023-01-01", group: "Anglo films", value: 39 },

  // Mainland Chinese
  { date: "2010-01-01", group: "Mainland Chinese", value: 20 },
  { date: "2010-07-01", group: "Mainland Chinese", value: 21 },
  { date: "2011-01-01", group: "Mainland Chinese", value: 18 },
  { date: "2011-07-01", group: "Mainland Chinese", value: 19 },
  { date: "2012-01-01", group: "Mainland Chinese", value: 25 },
  { date: "2012-07-01", group: "Mainland Chinese", value: 24 },
  { date: "2013-01-01", group: "Mainland Chinese", value: 29 },
  { date: "2013-07-01", group: "Mainland Chinese", value: 30 },
  { date: "2014-01-01", group: "Mainland Chinese", value: 26 },
  { date: "2014-07-01", group: "Mainland Chinese", value: 31 },
  { date: "2015-01-01", group: "Mainland Chinese", value: 33 },
  { date: "2015-07-01", group: "Mainland Chinese", value: 42 },
  { date: "2016-01-01", group: "Mainland Chinese", value: 37 },
  { date: "2016-07-01", group: "Mainland Chinese", value: 29 },
  { date: "2017-01-01", group: "Mainland Chinese", value: 30 },
  { date: "2017-07-01", group: "Mainland Chinese", value: 33 },
  { date: "2018-01-01", group: "Mainland Chinese", value: 41 },
  { date: "2018-07-01", group: "Mainland Chinese", value: 46 },
  { date: "2019-01-01", group: "Mainland Chinese", value: 49 },
  { date: "2019-07-01", group: "Mainland Chinese", value: 42 },
  { date: "2020-01-01", group: "Mainland Chinese", value: 47 },
  { date: "2020-07-01", group: "Mainland Chinese", value: 45 },
  { date: "2021-01-01", group: "Mainland Chinese", value: 60 },
  { date: "2021-07-01", group: "Mainland Chinese", value: 55 },
  { date: "2022-01-01", group: "Mainland Chinese", value: 48 },
  { date: "2022-07-01", group: "Mainland Chinese", value: 40 },
  { date: "2023-01-01", group: "Mainland Chinese", value: 42 },

  // Other origin
  { date: "2010-01-01", group: "Other origin", value: 24 },
  { date: "2010-07-01", group: "Other origin", value: 22 },
  { date: "2011-01-01", group: "Other origin", value: 31 },
  { date: "2011-07-01", group: "Other origin", value: 34 },
  { date: "2012-01-01", group: "Other origin", value: 22 },
  { date: "2012-07-01", group: "Other origin", value: 20 },
  { date: "2013-01-01", group: "Other origin", value: 21 },
  { date: "2013-07-01", group: "Other origin", value: 20 },
  { date: "2014-01-01", group: "Other origin", value: 20 },
  { date: "2014-07-01", group: "Other origin", value: 16 },
  { date: "2015-01-01", group: "Other origin", value: 15 },
  { date: "2015-07-01", group: "Other origin", value: 18 },
  { date: "2016-01-01", group: "Other origin", value: 20 },
  { date: "2016-07-01", group: "Other origin", value: 24 },
  { date: "2017-01-01", group: "Other origin", value: 25 },
  { date: "2017-07-01", group: "Other origin", value: 20 },
  { date: "2018-01-01", group: "Other origin", value: 17 },
  { date: "2018-07-01", group: "Other origin", value: 16 },
  { date: "2019-01-01", group: "Other origin", value: 15 },
  { date: "2019-07-01", group: "Other origin", value: 16 },
  { date: "2020-01-01", group: "Other origin", value: 16 },
  { date: "2020-07-01", group: "Other origin", value: 18 },
  { date: "2021-01-01", group: "Other origin", value: 20 },
  { date: "2021-07-01", group: "Other origin", value: 17 },
  { date: "2022-01-01", group: "Other origin", value: 16 },
  { date: "2022-07-01", group: "Other origin", value: 15 },
  { date: "2023-01-01", group: "Other origin", value: 14 }
];

// Parse dates
const parseDate = d3.timeParse("%Y-%m-%d");
data.forEach(d => (d.date = parseDate(d.date)));

const color = d3.scaleOrdinal()
  .domain(["Anglo films", "Mainland Chinese", "Other origin"])
  .range(["#33B5CF", "#F44336", "#A9A79A"]);

const x = d3.scaleTime()
  .domain(d3.extent(data, d => d.date))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([10, 60])
  .range([height, 0]);

const svg = d3.select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Gridlines
g.append("g")
  .call(
    d3.axisRight(y)
      .tickValues([10, 20, 30, 40, 50, 60])
      .tickSize(width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#D9D9D9")
  .attr("stroke-width", 2);

g.selectAll(".domain").remove();

// Lines
const line = d3.line()
  .x(d => x(d.date))
  .y(d => y(d.value))
  .curve(d3.curveLinear);

const groups = d3.group(data, d => d.group);

groups.forEach((values, key) => {
  g.append("path")
    .datum(values)
    .attr("fill", "none")
    .attr("stroke", color(key))
    .attr("stroke-width", 5)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", line);
});

// X axis
const xAxis = d3.axisBottom(x)
  .tickValues([
    parseDate("2011-01-01"),
    parseDate("2012-01-01"),
    parseDate("2013-01-01"),
    parseDate("2014-01-01"),
    parseDate("2015-01-01"),
    parseDate("2016-01-01"),
    parseDate("2017-01-01"),
    parseDate("2018-01-01"),
    parseDate("2019-01-01"),
    parseDate("2020-01-01"),
    parseDate("2021-01-01"),
    parseDate("2022-01-01")
  ])
  .tickFormat(d => d.getFullYear() === 2011 ? "2011" : d3.timeFormat("%y")(d))
  .tickSize(8);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis)
  .call(g => g.select(".domain").remove())
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "18px");

// Y axis (right)
const yAxis = d3.axisRight(y)
  .tickValues([10, 20, 30, 40, 50, 60]);

g.append("g")
  .attr("transform", `translate(${width},0)`)
  .call(yAxis)
  .call(g => g.select(".domain").remove())
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "22px");

// Title underline
svg.append("rect")
  .attr("x", margin.left - 2)
  .attr("y", margin.top - 42)
  .attr("width", 64)
  .attr("height", 3)
  .attr("fill", "#111");

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 40)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "32px")
  .style("font-weight", "bold")
  .text("Share of total views on Douban*, %");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 70)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "22px")
  .text("Seasonally adjusted");

