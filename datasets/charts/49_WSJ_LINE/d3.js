// Assumes d3 v7+ is already loaded in the HTML

const data = [
  { year: 2001, value: 130 },
  { year: 2002, value: 170 },
  { year: 2003, value: 170 },
  { year: 2004, value: 170 },
  { year: 2005, value: 160 },
  { year: 2006, value: 110 },
  { year: 2007, value: 95 },
  { year: 2008, value: 115 },
  { year: 2009, value: 130 },
  { year: 2010, value: 135 },
  { year: 2011, value: 140 },
  { year: 2012, value: 138 },
  { year: 2013, value: 152 },
  { year: 2014, value: 172 },
  { year: 2015, value: 225 },
  { year: 2016, value: 330 },
  { year: 2017, value: 410 },
  { year: 2018, value: 520 },
  { year: 2019, value: 620 },
  { year: 2020, value: 585 },
  { year: 2021, value: 600 },
  { year: 2022, value: 620 }
];

const margin = { top: 55, right: 20, bottom: 55, left: 60 };
const width = 860;
const height = 400;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3
  .scaleLinear()
  .domain([2001, 2022])
  .range([0, width]);

const y = d3
  .scaleLinear()
  .domain([0, 600])
  .range([height, 0]);

// Y gridlines
g.append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([0, 150, 300, 450, 600])
      .tickSize(-width)
      .tickFormat(d =>
        d === 600 ? "600 thousand" : d
      )
  )
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll("line").attr("stroke", "#e8e8e8"))
  .call(g => g.selectAll("text")
    .attr("fill", "#7a7a7a")
    .attr("font-size", 12)
    .attr("font-family", "sans-serif")
  );

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3
      .axisBottom(x)
      .tickValues([2001, 2005, 2010, 2015, 2020, 2021])
      .tickSize(4)
  )
  .call(g => g.selectAll("text")
    .attr("fill", "#7a7a7a")
    .attr("font-size", 12)
    .attr("font-family", "sans-serif")
  )
  .call(g => g.selectAll("line").attr("stroke", "#9a9a9a"))
  .call(g => g.select(".domain")
    .attr("stroke", "#9a9a9a")
    .attr("stroke-width", 1)
  );

// Line generator
const line = d3
  .line()
  .x(d => x(d.year))
  .y(d => y(d.value));

// Line
g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#ff3b3b")
  .attr("stroke-width", 2)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round")
  .attr("d", line);

// Points
g.selectAll("circle")
  .data(data)
  .enter()
  .append("circle")
  .attr("cx", d => x(d.year))
  .attr("cy", d => y(d.value))
  .attr("r", Math.sqrt(35 / Math.PI))
  .attr("fill", "#ff3b3b");

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 25)
  .attr("text-anchor", "start")
  .attr("font-family", "sans-serif")
  .attr("font-size", 20)
  .attr("font-weight", "700")
  .attr("fill", "#3a3a3a")
  .text("Communist Party members and others disciplined by party inspectors");

// Footnote
svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + margin.bottom - 10)
  .attr("text-anchor", "start")
  .attr("font-family", "sans-serif")
  .attr("font-size", 11)
  .attr("fill", "#9a9a9a")
  .text("Notes: First data point is for January to November 2000.   Source: Central Commission for Discipline Inspection");

