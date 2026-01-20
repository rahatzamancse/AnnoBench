// Data (annual change in GDP)
const data = [
  { year: 2000, gdp: 8.5 },
  { year: 2001, gdp: 8.3 },
  { year: 2002, gdp: 9.1 },
  { year: 2003, gdp: 10.0 },
  { year: 2004, gdp: 10.1 },
  { year: 2005, gdp: 11.4 },
  { year: 2006, gdp: 12.7 },
  { year: 2007, gdp: 14.2 },
  { year: 2008, gdp: 9.7 },
  { year: 2009, gdp: 9.4 },
  { year: 2010, gdp: 10.6 },
  { year: 2011, gdp: 9.5 },
  { year: 2012, gdp: 7.9 },
  { year: 2013, gdp: 7.8 },
  { year: 2014, gdp: 7.3 },
  { year: 2015, gdp: 6.9 },
  { year: 2016, gdp: 6.7 },
  { year: 2017, gdp: 6.9 },
  { year: 2018, gdp: 6.7 },
  { year: 2019, gdp: 6.0 },
  { year: 2020, gdp: 2.2 },
  { year: 2021, gdp: 8.1 },
  { year: 2022, gdp: 3.0 }
];

// Dimensions
const width = 920;
const height = 440;
const margin = { top: 55, right: 20, bottom: 48, left: 55 };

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
  .scaleBand()
  .domain(data.map(d => d.year))
  .range([0, width])
  .paddingInner(0.12)
  .paddingOuter(0.02);

const y = d3
  .scaleLinear()
  .domain([0, 15])
  .range([height, 0]);

// Gridlines
g.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([0, 5, 10, 15])
      .tickSize(-width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#e6e6e6")
  .attr("stroke-width", 1);

g.selectAll(".domain").remove();

// Bars
g.selectAll(".bar")
  .data(data)
  .enter()
  .append("rect")
  .attr("class", "bar")
  .attr("x", d => x(d.year))
  .attr("y", d => y(d.gdp))
  .attr("width", x.bandwidth())
  .attr("height", d => height - y(d.gdp))
  .attr("fill", "#ef3b3f");

// Y axis
g.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([0, 5, 10, 15])
      .tickSize(0)
  )
  .call(g => g.select(".domain").remove())
  .call(g =>
    g.selectAll("text")
      .attr("fill", "#8c8c8c")
      .style("font-size", "12px")
      .style("font-family", "sans-serif")
  );

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(x)
      .tickValues([2000, 2010, 2020, 2022])
      .tickSize(0)
  )
  .call(g =>
    g.selectAll("text")
      .attr("fill", "#8c8c8c")
      .style("font-size", "12px")
      .style("font-family", "sans-serif")
      .attr("dy", "1em")
  )
  .call(g =>
    g.select(".domain")
      .attr("stroke", "#6f6f6f")
      .attr("stroke-width", 1.5)
  );

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 32)
  .text("Annual change in GDP")
  .attr("fill", "#333333")
  .style("font-size", "26px")
  .style("font-weight", "bold")
  .style("font-family", "sans-serif");

// Footnote
svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + margin.bottom - 10)
  .text("Notes: In constant prices; projections after 2021   Source: IMF")
  .attr("fill", "#9a9a9a")
  .style("font-size", "12px")
  .style("font-family", "sans-serif");

