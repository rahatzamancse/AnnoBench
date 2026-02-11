const width = 1070;
const height = 600;
const margin = { top: 70, right: 70, bottom: 90, left: 60 };

const seriesData = [
  { year: 1979, value: 52.0, group: "Whites aged 45-64" },
  { year: 1980, value: 51.0, group: "Whites aged 45-64" },
  { year: 1981, value: 49.5, group: "Whites aged 45-64" },
  { year: 1982, value: 47.8, group: "Whites aged 45-64" },
  { year: 1983, value: 46.5, group: "Whites aged 45-64" },
  { year: 1984, value: 45.3, group: "Whites aged 45-64" },
  { year: 1985, value: 44.0, group: "Whites aged 45-64" },
  { year: 1986, value: 42.8, group: "Whites aged 45-64" },
  { year: 1987, value: 41.6, group: "Whites aged 45-64" },
  { year: 1988, value: 40.6, group: "Whites aged 45-64" },
  { year: 1989, value: 39.6, group: "Whites aged 45-64" },
  { year: 1990, value: 38.6, group: "Whites aged 45-64" },
  { year: 1991, value: 37.6, group: "Whites aged 45-64" },
  { year: 1992, value: 36.7, group: "Whites aged 45-64" },
  { year: 1993, value: 36.2, group: "Whites aged 45-64" },
  { year: 1994, value: 35.9, group: "Whites aged 45-64" },
  { year: 1995, value: 35.6, group: "Whites aged 45-64" },
  { year: 1996, value: 35.8, group: "Whites aged 45-64" },
  { year: 1997, value: 36.0, group: "Whites aged 45-64" },
  { year: 1998, value: 35.9, group: "Whites aged 45-64" },
  { year: 1999, value: 36.3, group: "Whites aged 45-64" },
  { year: 2000, value: 38.0, group: "Whites aged 45-64" },
  { year: 2001, value: 40.5, group: "Whites aged 45-64" },
  { year: 2002, value: 43.5, group: "Whites aged 45-64" },
  { year: 2003, value: 46.5, group: "Whites aged 45-64" },
  { year: 2004, value: 48.8, group: "Whites aged 45-64" },
  { year: 2005, value: 50.0, group: "Whites aged 45-64" },
  { year: 2006, value: 52.0, group: "Whites aged 45-64" },
  { year: 2007, value: 55.0, group: "Whites aged 45-64" },
  { year: 2008, value: 58.5, group: "Whites aged 45-64" },
  { year: 2009, value: 61.0, group: "Whites aged 45-64" },
  { year: 2010, value: 63.0, group: "Whites aged 45-64" },
  { year: 2011, value: 65.0, group: "Whites aged 45-64" },
  { year: 2012, value: 67.5, group: "Whites aged 45-64" },
  { year: 2013, value: 70.5, group: "Whites aged 45-64" },
  { year: 2014, value: 73.5, group: "Whites aged 45-64" },
  { year: 2015, value: 76.0, group: "Whites aged 45-64" },
  { year: 2016, value: 79.0, group: "Whites aged 45-64" },
  { year: 2017, value: 82.0, group: "Whites aged 45-64" },
  { year: 2018, value: 81.0, group: "Whites aged 45-64" },
  { year: 2019, value: 82.5, group: "Whites aged 45-64" },
  { year: 1979, value: 25.0, group: "All" },
  { year: 1980, value: 24.8, group: "All" },
  { year: 1981, value: 24.6, group: "All" },
  { year: 1982, value: 24.3, group: "All" },
  { year: 1983, value: 24.1, group: "All" },
  { year: 1984, value: 23.9, group: "All" },
  { year: 1985, value: 23.7, group: "All" },
  { year: 1986, value: 23.7, group: "All" },
  { year: 1987, value: 23.6, group: "All" },
  { year: 1988, value: 23.6, group: "All" },
  { year: 1989, value: 23.5, group: "All" },
  { year: 1990, value: 23.4, group: "All" },
  { year: 1991, value: 23.3, group: "All" },
  { year: 1992, value: 23.2, group: "All" },
  { year: 1993, value: 23.1, group: "All" },
  { year: 1994, value: 23.1, group: "All" },
  { year: 1995, value: 23.0, group: "All" },
  { year: 1996, value: 22.9, group: "All" },
  { year: 1997, value: 22.8, group: "All" },
  { year: 1998, value: 22.8, group: "All" },
  { year: 1999, value: 22.9, group: "All" },
  { year: 2000, value: 23.0, group: "All" },
  { year: 2001, value: 24.0, group: "All" },
  { year: 2002, value: 25.0, group: "All" },
  { year: 2003, value: 26.0, group: "All" },
  { year: 2004, value: 26.6, group: "All" },
  { year: 2005, value: 27.2, group: "All" },
  { year: 2006, value: 28.2, group: "All" },
  { year: 2007, value: 29.2, group: "All" },
  { year: 2008, value: 30.4, group: "All" },
  { year: 2009, value: 31.2, group: "All" },
  { year: 2010, value: 31.8, group: "All" },
  { year: 2011, value: 32.4, group: "All" },
  { year: 2012, value: 33.2, group: "All" },
  { year: 2013, value: 34.2, group: "All" },
  { year: 2014, value: 35.2, group: "All" },
  { year: 2015, value: 37.0, group: "All" },
  { year: 2016, value: 39.6, group: "All" },
  { year: 2017, value: 44.0, group: "All" },
  { year: 2018, value: 46.0, group: "All" },
  { year: 2019, value: 47.0, group: "All" }
];

const labelPositions = [
  { year: 2014, value: 84.0, label: "Whites aged 45-64", color: "#34b3c9" },
  { year: 2018.2, value: 44.0, label: "All", color: "#1b4f8c" }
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
  .domain([1979, 2019])
  .range([0, width]);

const yScale = d3
  .scaleLinear()
  .domain([20, 82])
  .range([height, 0]);

const xAxis = d3
  .axisBottom(xScale)
  .tickValues([1979, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2019])
  .tickFormat((d) => (d === 1979 ? "1979" : d === 2000 ? "2000" : String(d).slice(2)))
  .tickSize(6);

const yAxis = d3
  .axisRight(yScale)
  .tickValues([20, 30, 40, 50, 60, 70, 80])
  .tickSize(0);

chart
  .append("g")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis)
  .call((g) =>
    g
      .selectAll("text")
      .attr("fill", "#222222")
      .style("font-family", "Arial")
      .style("font-size", "13px")
  )
  .call((g) => g.selectAll(".domain").remove());

chart
  .append("g")
  .attr("transform", `translate(${width},0)`)
  .call(yAxis)
  .call((g) =>
    g
      .selectAll("text")
      .attr("fill", "#222222")
      .style("font-family", "Arial")
      .style("font-size", "13px")
  )
  .call((g) => g.selectAll(".tick line").remove())
  .call((g) => g.selectAll(".domain").remove());

chart
  .append("g")
  .attr("class", "y-grid")
  .call(
    d3
      .axisLeft(yScale)
      .tickValues([20, 30, 40, 50, 60, 70, 80])
      .tickSize(-width)
      .tickFormat("")
  )
  .call((g) => g.selectAll("line").attr("stroke", "#d9d9d9").attr("stroke-width", 1))
  .call((g) => g.selectAll(".domain").remove());

const lineGen = d3
  .line()
  .x((d) => xScale(d.year))
  .y((d) => yScale(d.value))
  .curve(d3.curveMonotoneX);

const colors = { "Whites aged 45-64": "#34b3c9", All: "#1b4f8c" };

["Whites aged 45-64", "All"].forEach((group) => {
  const data = seriesData.filter((d) => d.group === group);
  chart
    .append("path")
    .datum(data)
    .attr("d", lineGen)
    .attr("fill", "none")
    .attr("stroke", colors[group])
    .attr("stroke-width", 4)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round");
});

chart
  .selectAll(".line-label")
  .data(labelPositions)
  .join("text")
  .attr("class", "line-label")
  .attr("x", (d) => xScale(d.year))
  .attr("y", (d) => yScale(d.value))
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "middle")
  .attr("fill", (d) => d.color)
  .style("font-family", "Arial")
  .style("font-size", "18px")
  .style("font-weight", "bold")
  .text((d) => d.label);

svg
  .append("rect")
  .attr("x", margin.left)
  .attr("y", margin.top - 52)
  .attr("width", 36)
  .attr("height", 2)
  .attr("fill", "#111111");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", margin.top - 22)
  .text("United States, deaths of despair* per 100,000 people")
  .attr("fill", "#111111")
  .style("font-family", "Arial")
  .style("font-size", "24px")
  .style("font-weight", "bold");

svg
  .append("text")
  .attr("x", margin.left + width + margin.right)
  .attr("y", margin.top + height + 55)
  .text("*Suicide, drug or alcohol-related")
  .attr("fill", "#8c8c8c")
  .attr("text-anchor", "end")
  .style("font-family", "Arial")
  .style("font-size", "14px");
