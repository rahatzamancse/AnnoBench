// Dimensions and margins
const width = 620;
const height = 360;
const margin = { top: 80, right: 40, bottom: 60, left: 80 };

// Data – Cost-of-Thriving Index (weeks of male income to cover major expenses)
const data = [
  { year: 1985, weeks: 30 },
  { year: 1986, weeks: 30 },
  { year: 1987, weeks: 30 },
  { year: 1988, weeks: 30 },
  { year: 1989, weeks: 31 },
  { year: 1990, weeks: 32 },
  { year: 1991, weeks: 33 },
  { year: 1992, weeks: 35 },
  { year: 1993, weeks: 37 },
  { year: 1994, weeks: 36 },
  { year: 1995, weeks: 35 },
  { year: 1996, weeks: 35 },
  { year: 1997, weeks: 36 },
  { year: 1998, weeks: 36 },
  { year: 1999, weeks: 37 },
  { year: 2000, weeks: 38 },
  { year: 2001, weeks: 40 },
  { year: 2002, weeks: 42 },
  { year: 2003, weeks: 43 },
  { year: 2004, weeks: 43 },
  { year: 2005, weeks: 44 },
  { year: 2006, weeks: 44 },
  { year: 2007, weeks: 45 },
  { year: 2008, weeks: 44 },
  { year: 2009, weeks: 43 },
  { year: 2010, weeks: 44 },
  { year: 2011, weeks: 45 },
  { year: 2012, weeks: 46 },
  { year: 2013, weeks: 47 },
  { year: 2014, weeks: 49 },
  { year: 2015, weeks: 49 },
  { year: 2016, weeks: 50 },
  { year: 2017, weeks: 51 },
  { year: 2018, weeks: 53 }
];

// SVG
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Scales
const x = d3
  .scaleLinear()
  .domain([1985, 2018])
  .range([0, width]);

const y = d3
  .scaleLinear()
  .domain([20, 60])
  .range([height, 0]);

// Y gridlines at 20, 40, 60
g.append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([20, 40, 60])
      .tickSize(-width)
      .tickFormat(d => `${d} weeks`)
  )
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll("line").attr("stroke", "#e0e0e0"))
  .call(g =>
    g
      .selectAll("text")
      .attr("fill", "#6b6b6b")
      .attr("font-family", "sans-serif")
      .attr("font-size", 12)
  );

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3
      .axisBottom(x)
      .tickValues([1985, 2015])
      .tickSize(0)
      .tickFormat(d3.format("d"))
  )
  .call(g => g.select(".domain").remove())
  .call(g =>
    g
      .selectAll("text")
      .attr("fill", "#6b6b6b")
      .attr("font-family", "sans-serif")
      .attr("font-size", 12)
      .attr("dy", "1em")
  );

// Line generator
const line = d3
  .line()
  .x(d => x(d.year))
  .y(d => y(d.weeks))
  .curve(d3.curveLinear);

// Line
g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#222")
  .attr("stroke-width", 2.5)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round")
  .attr("d", line);

// Title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 30)
  .attr("text-anchor", "start")
  .attr("font-family", "sans-serif")
  .attr("font-size", 22)
  .attr("font-weight", 700)
  .attr("fill", "#222")
  .text("Not adding up");

// Subtitle
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 52)
  .attr("text-anchor", "start")
  .attr("font-family", "sans-serif")
  .attr("font-size", 13)
  .attr("fill", "#555")
  .text("Weeks of male income needed to cover a year of major expenses");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 68)
  .attr("text-anchor", "start")
  .attr("font-family", "sans-serif")
  .attr("font-size", 13)
  .attr("fill", "#555")
  .text("for a family of four");

// Source
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 50)
  .attr("font-family", "sans-serif")
  .attr("font-size", 11)
  .attr("fill", "#777")
  .text("Source: The Cost-of-Thriving Index");

// Credit
svg
  .append("text")
  .attr("x", margin.left + width)
  .attr("y", height + margin.top + 50)
  .attr("text-anchor", "end")
  .attr("font-family", "sans-serif")
  .attr("font-size", 11)
  .attr("fill", "#777")
  .text("THE WASHINGTON POST");
