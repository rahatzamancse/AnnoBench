// D3.js recreation of the chart (no annotations)
// Assumes D3 v7+ is already loaded in the HTML

const width = 620;
const height = 360;

const margin = {
  top: 120,
  right: 70,
  bottom: 150,
  left: 70
};

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const data = [
  { series: "English", year: 2017, value: -2.0 },
  { series: "English", year: 2018, value: -1.2 },
  { series: "English", year: 2019, value: 0.0 },
  { series: "English", year: 2021, value: -13.0 },
  { series: "English", year: 2022, value: -10.5 },

  { series: "Maths", year: 2017, value: -0.7 },
  { series: "Maths", year: 2018, value: -2.0 },
  { series: "Maths", year: 2019, value: 0.0 },
  { series: "Maths", year: 2021, value: -26.5 },
  { series: "Maths", year: 2022, value: -17.5 }
];

const dashed = [
  { series: "English", year: 2019, value: 0.0 },
  { series: "English", year: 2021, value: -13.0 },
  { series: "Maths", year: 2019, value: 0.0 },
  { series: "Maths", year: 2021, value: -26.5 }
];

const color = d3.scaleOrdinal()
  .domain(["English", "Maths"])
  .range(["#1B5A94", "#39B7CF"]);

const x = d3.scaleLinear()
  .domain([2017, 2022])
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([-30, 10])
  .range([height, 0]);

// Gridlines
g.append("g")
  .call(
    d3.axisRight(y)
      .tickValues([10, 0, -10, -20, -30])
      .tickSize(width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#D3D3D3")
  .attr("stroke-width", 2);

g.selectAll(".domain").remove();

// Zero line
g.append("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", y(0))
  .attr("y2", y(0))
  .attr("stroke", "#111")
  .attr("stroke-width", 2.5);

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(x)
      .tickValues([2017, 2018, 2019, 2020, 2021, 2022])
      .tickFormat(d =>
        d === 2017 ? "2017" : d.toString().slice(2)
      )
  )
  .call(g => g.selectAll("text")
    .attr("font-size", 22)
    .attr("fill", "#111"))
  .call(g => g.selectAll("line")
    .attr("stroke", "#111")
    .attr("stroke-width", 2)
    .attr("y2", 10))
  .call(g => g.select(".domain")
    .attr("stroke", "#111")
    .attr("stroke-width", 2));

// Y axis (right)
g.append("g")
  .attr("transform", `translate(${width},0)`)
  .call(
    d3.axisRight(y)
      .tickValues([10, 0, -10, -20, -30])
  )
  .call(g => g.selectAll("text")
    .attr("font-size", 22)
    .attr("fill", "#111"))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll("line").remove());

// Line generator
const line = d3.line()
  .x(d => x(d.year))
  .y(d => y(d.value))
  .curve(d3.curveLinear);

// Solid lines
["English", "Maths"].forEach(series => {
  g.append("path")
    .datum(data.filter(d => d.series === series))
    .attr("fill", "none")
    .attr("stroke", color(series))
    .attr("stroke-width", 5)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", line);
});

// Dashed lines
["English", "Maths"].forEach(series => {
  g.append("path")
    .datum(dashed.filter(d => d.series === series))
    .attr("fill", "none")
    .attr("stroke", color(series))
    .attr("stroke-width", 5)
    .attr("stroke-dasharray", "10,7")
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", line);
});

// Points
g.selectAll("circle")
  .data(data)
  .enter()
  .append("circle")
  .attr("cx", d => x(d.year))
  .attr("cy", d => y(d.value))
  .attr("r", 6.5)
  .attr("fill", d => color(d.series));

// Series labels
g.append("text")
  .attr("x", x(2021.25))
  .attr("y", y(-8.5))
  .attr("font-size", 26)
  .attr("fill", "#111")
  .text("English");

g.append("text")
  .attr("x", x(2021.25))
  .attr("y", y(-27.5))
  .attr("font-size", 26)
  .attr("fill", "#111")
  .text("Maths");

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 48)
  .attr("font-size", 34)
  .attr("font-weight", "bold")
  .attr("fill", "#111")
  .text("A lot to learn");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 82)
  .attr("font-size", 24)
  .attr("fill", "#333")
  .text("US school districts*, pass rates in standardised tests");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 112)
  .attr("font-size", 24)
  .attr("fill", "#333")
  .text("Change compared with 2019, %");

// Red title bar
svg.append("rect")
  .attr("x", margin.left)
  .attr("y", 20)
  .attr("width", 85)
  .attr("height", 8)
  .attr("fill", "#E31A1C");

// Source
svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 55)
  .attr("font-size", 20)
  .attr("fill", "#8A8A8A")
  .text("Source: “Post covid-19 test score recovery”, by");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 80)
  .attr("font-size", 20)
  .attr("fill", "#8A8A8A")
  .text("Clare Halloran et al., NBER working paper, 2023");

svg.append("text")
  .attr("x", width + margin.left)
  .attr("y", height + margin.top + 110)
  .attr("text-anchor", "end")
  .attr("font-size", 20)
  .attr("fill", "#8A8A8A")
  .text("*Selected states");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 135)
  .attr("font-size", 26)
  .attr("fill", "#8A8A8A")
  .attr("font-family", "serif")
  .text("The Economist");

