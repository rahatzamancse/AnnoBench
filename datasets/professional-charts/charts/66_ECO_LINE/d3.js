const width = 520;
const height = 380;
const margin = { top: 65, right: 50, bottom: 70, left: 20 };

const dataHistory = [
  { year: 2015.0, rate: 0.25 },
  { year: 2015.9, rate: 0.25 },
  { year: 2016.0, rate: 0.5 },
  { year: 2016.5, rate: 0.75 },
  { year: 2017.0, rate: 1.0 },
  { year: 2017.4, rate: 1.25 },
  { year: 2017.8, rate: 1.5 },
  { year: 2018.2, rate: 1.75 },
  { year: 2018.5, rate: 2.0 },
  { year: 2018.8, rate: 2.25 },
  { year: 2019.0, rate: 2.25 },
  { year: 2019.3, rate: 2.0 },
  { year: 2019.6, rate: 1.75 },
  { year: 2019.9, rate: 1.5 },
  { year: 2020.0, rate: 0.25 },
  { year: 2021.6, rate: 0.25 },
  { year: 2022.0, rate: 0.5 },
  { year: 2022.1, rate: 1.0 },
  { year: 2022.2, rate: 1.5 },
  { year: 2022.3, rate: 2.25 },
  { year: 2022.4, rate: 3.0 },
  { year: 2022.6, rate: 3.75 },
  { year: 2022.8, rate: 4.25 },
  { year: 2023.1, rate: 4.75 }
];

const dataMarch1 = [
  { year: 2023.1, rate: 4.9 },
  { year: 2023.2, rate: 5.1 },
  { year: 2023.3, rate: 5.25 },
  { year: 2023.6, rate: 5.25 },
  { year: 2023.8, rate: 5.15 }
];

const dataMarch21 = [
  { year: 2023.1, rate: 4.9 },
  { year: 2023.2, rate: 4.8 },
  { year: 2023.35, rate: 4.6 },
  { year: 2023.55, rate: 4.4 },
  { year: 2023.7, rate: 4.2 },
  { year: 2023.85, rate: 4.0 }
];

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const chart = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const xScale = d3
  .scaleLinear()
  .domain([2015, 2023.9])
  .range([0, width]);

const yScale = d3
  .scaleLinear()
  .domain([0, 6])
  .range([height, 0]);

const xAxis = d3
  .axisBottom(xScale)
  .tickValues([2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023])
  .tickFormat((d) => (d === 2015 ? "2015" : String(d).slice(2)))
  .tickSize(0);

const yAxis = d3
  .axisRight(yScale)
  .tickValues([0, 1, 2, 3, 4, 5, 6])
  .tickSize(0);

chart
  .append("g")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis)
  .call((g) => g.selectAll("text").attr("fill", "#555555").style("font-family", "Arial").style("font-size", "12px"))
  .call((g) => g.selectAll(".tick line").remove())
  .call((g) => g.selectAll(".domain").attr("stroke", "#111111").attr("stroke-width", 1));

chart
  .append("g")
  .attr("transform", `translate(${width},0)`)
  .call(yAxis)
  .call((g) => g.selectAll("text").attr("fill", "#555555").style("font-family", "Arial").style("font-size", "12px"))
  .call((g) => g.selectAll(".tick line").remove())
  .call((g) => g.selectAll(".domain").remove());

chart
  .append("g")
  .attr("class", "y-grid")
  .call(d3.axisLeft(yScale).tickValues([0, 1, 2, 3, 4, 5, 6]).tickSize(-width).tickFormat(""))
  .call((g) => g.selectAll("line").attr("stroke", "#d9d9d9").attr("stroke-width", 1))
  .call((g) => g.selectAll(".domain").remove());

const stepLine = d3
  .line()
  .x((d) => xScale(d.year))
  .y((d) => yScale(d.rate))
  .curve(d3.curveStepAfter);

chart
  .append("path")
  .datum(dataHistory)
  .attr("d", stepLine)
  .attr("fill", "none")
  .attr("stroke", "#1f5f8b")
  .attr("stroke-width", 4);

chart
  .append("path")
  .datum(dataMarch1)
  .attr("d", stepLine)
  .attr("fill", "none")
  .attr("stroke", "#a9a59a")
  .attr("stroke-width", 3);

chart
  .append("path")
  .datum(dataMarch21)
  .attr("d", stepLine)
  .attr("fill", "none")
  .attr("stroke", "#43b4c3")
  .attr("stroke-width", 3);

svg
  .append("rect")
  .attr("x", margin.left + 10)
  .attr("y", margin.top - 72)
  .attr("width", 50)
  .attr("height", 6)
  .attr("fill", "#e64b2c");

svg
  .append("text")
  .attr("x", margin.left + 10)
  .attr("y", margin.top - 35)
  .text("Course Correction")
  .attr("fill", "#111111")
  .style("font-family", "Arial")
  .style("font-size", "22px")
  .style("font-weight", "bold");

svg
  .append("text")
  .attr("x", margin.left + 10)
  .attr("y", margin.top - 12)
  .text("United States, federal funds raget rate, upper limit, %")
  .attr("fill", "#555555")
  .style("font-family", "Arial")
  .style("font-size", "14px");

svg
  .append("text")
  .attr("x", margin.left + 10)
  .attr("y", margin.top + height + 40)
  .text("Source: Bloomberg")
  .attr("fill", "#8c8c8c")
  .style("font-family", "Arial")
  .style("font-size", "12px");

svg
  .append("text")
  .attr("x", margin.left + 10)
  .attr("y", margin.top + height + 60)
  .text("The Economist")
  .attr("fill", "#8c8c8c")
  .style("font-family", "Times New Roman")
  .style("font-size", "16px");
