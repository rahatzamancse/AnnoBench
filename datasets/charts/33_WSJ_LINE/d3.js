// D3.js v7+
// Assumes d3 is already loaded and <body> is empty

const margin = { top: 70, right: 30, bottom: 70, left: 90 };
const width = 1400 - margin.left - margin.right;
const height = 520 - margin.top - margin.bottom;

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
  { year: 1980, small: 28.4, large: 26.2 },
  { year: 1981, small: 28.1, large: 26.3 },
  { year: 1982, small: 28.3, large: 26.4 },
  { year: 1983, small: 28.2, large: 25.2 },
  { year: 1984, small: 30.0, large: 26.0 },
  { year: 1985, small: 31.2, large: 26.6 },
  { year: 1986, small: 32.2, large: 27.4 },
  { year: 1987, small: 33.1, large: 27.9 },
  { year: 1988, small: 33.7, large: 28.1 },
  { year: 1989, small: 34.0, large: 28.6 },
  { year: 1990, small: 34.4, large: 30.0 },
  { year: 1991, small: 35.0, large: 30.6 },
  { year: 1992, small: 35.6, large: 31.0 },
  { year: 1993, small: 35.0, large: 31.1 },
  { year: 1994, small: 35.1, large: 30.9 },
  { year: 1995, small: 35.4, large: 31.4 },
  { year: 1996, small: 35.8, large: 31.8 },
  { year: 1997, small: 36.8, large: 33.0 },
  { year: 1998, small: 37.6, large: 34.2 },
  { year: 1999, small: 38.3, large: 35.2 },
  { year: 2000, small: 39.0, large: 36.8 },
  { year: 2001, small: 40.0, large: 38.2 },
  { year: 2002, small: 40.2, large: 39.6 },
  { year: 2003, small: 40.2, large: 41.0 },
  { year: 2004, small: 40.6, large: 42.0 },
  { year: 2005, small: 41.1, large: 41.2 },
  { year: 2006, small: 41.5, large: 40.8 },
  { year: 2007, small: 42.3, large: 41.4 },
  { year: 2008, small: 42.2, large: 43.2 },
  { year: 2009, small: 41.8, large: 44.2 },
  { year: 2010, small: 39.0, large: 44.6 },
  { year: 2011, small: 38.4, large: 42.8 },
  { year: 2012, small: 38.3, large: 41.6 },
  { year: 2013, small: 39.2, large: 42.5 },
  { year: 2014, small: 39.4, large: 43.0 },
  { year: 2015, small: 39.7, large: 45.0 },
  { year: 2016, small: 40.0, large: 46.0 }
];

const x = d3
  .scaleLinear()
  .domain([1980, 2016])
  .range([0, width]);

const y = d3
  .scaleLinear()
  .domain([20, 50])
  .range([height, 0]);

// Gridlines
g.append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([20, 25, 30, 35, 40, 45])
      .tickSize(-width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#e6e6e6")
  .attr("stroke-width", 1);

g.selectAll(".domain").remove();

// Y axis labels
g.append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([20, 25, 30, 35, 40, 45])
      .tickSize(0)
  )
  .call(g => g.select(".domain").remove())
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "14px")
  .style("fill", "#8a8a8a")
  .attr("dx", "-0.5em");

// X axis (major ticks)
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3
      .axisBottom(x)
      .tickValues([1980, 1990, 2000, 2010])
      .tickSize(12)
      .tickFormat(d =>
        d === 1980 ? "1980" :
        d === 1990 ? "’90" :
        d === 2000 ? "2000" :
        "’10"
      )
  )
  .call(g => g.select(".domain").remove())
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "14px")
  .style("fill", "#8a8a8a");

// X axis (minor ticks)
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3
      .axisBottom(x)
      .tickValues(d3.range(1980, 2017))
      .tickSize(6)
      .tickFormat("")
  )
  .call(g => g.select(".domain").remove());

// Lines
const lineSmall = d3
  .line()
  .x(d => x(d.year))
  .y(d => y(d.small))
  .curve(d3.curveLinear);

const lineLarge = d3
  .line()
  .x(d => x(d.year))
  .y(d => y(d.large))
  .curve(d3.curveLinear);

g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#8EC3EA")
  .attr("stroke-width", 5)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round")
  .attr("d", lineSmall);

g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#F59A1B")
  .attr("stroke-width", 5)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round")
  .attr("d", lineLarge);

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 30)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "28px")
  .style("font-weight", "700")
  .style("fill", "#111111")
  .text("Employment by employer size");

// Top reference rule + label
g.append("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", y(50))
  .attr("y2", y(50))
  .attr("stroke", "#e6e6e6")
  .attr("stroke-width", 1);

g.append("text")
  .attr("x", 0)
  .attr("y", y(50) - 10)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "14px")
  .style("fill", "#9a9a9a")
  .text("50 million employees");

