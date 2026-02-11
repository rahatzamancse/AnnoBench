// Dimensions and margins
const width = 620;
const height = 340;
const margin = { top: 70, right: 25, bottom: 55, left: 70 };

// Data
const data = [
  { year: 2006, income: 58746 },
  { year: 2007, income: 59200 },
  { year: 2008, income: 57300 },
  { year: 2009, income: 56700 },
  { year: 2010, income: 55500 },
  { year: 2011, income: 54850 },
  { year: 2012, income: 54569 },
  { year: 2013, income: 54700 },
  { year: 2014, income: 56300 },
  { year: 2015, income: 58200 },
  { year: 2016, income: 60200 },
  { year: 2017, income: 61372 }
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
  .domain(d3.extent(data, d => d.year))
  .range([0, width]);

const y = d3
  .scaleLinear()
  .domain([40000, 62000])
  .range([height, 0]);

// Y gridlines
g.append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([40000, 50000, 60000])
      .tickSize(-width)
      .tickFormat(d3.format("~s"))
  )
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll("line").attr("stroke", "#e6e6e6"))
  .call(g => g.selectAll("text")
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
      .tickValues([2006, 2012, 2017])
      .tickSize(0)
      .tickFormat(d3.format("d"))
  )
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll("text")
    .attr("fill", "#6b6b6b")
    .attr("font-family", "sans-serif")
    .attr("font-size", 12)
    .attr("dy", "1em")
  );

// Line generator
const line = d3
  .line()
  .x(d => x(d.year))
  .y(d => y(d.income))
  .curve(d3.curveLinear);

// Line
g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#2f6f8f")
  .attr("stroke-width", 3)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round")
  .attr("d", line);

// Points
g.selectAll("circle")
  .data(data)
  .enter()
  .append("circle")
  .attr("cx", d => x(d.year))
  .attr("cy", d => y(d.income))
  .attr("r", 5)
  .attr("fill", "#2f6f8f")
  .attr("stroke", "white")
  .attr("stroke-width", 2);

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", margin.top - 42)
  .attr("text-anchor", "start")
  .attr("font-family", "sans-serif")
  .attr("font-size", 20)
  .attr("font-weight", 700)
  .attr("fill", "#2b2b2b")
  .text("Middle-Class Income (Median Household Income)");

// Subtitle
svg.append("text")
  .attr("x", margin.left)
  .attr("y", margin.top - 16)
  .attr("text-anchor", "start")
  .attr("font-family", "sans-serif")
  .attr("font-size", 12)
  .attr("fill", "#6b6b6b")
  .text("(Obama era shaded)");

