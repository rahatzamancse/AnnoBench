// Patent applications – grouped bar chart (D3.js)

const data = [
  { year: 2000, country: "China", value: 0.01 },
  { year: 2000, country: "U.S.", value: 0.26 },

  { year: 2001, country: "China", value: 0.02 },
  { year: 2001, country: "U.S.", value: 0.29 },

  { year: 2002, country: "China", value: 0.04 },
  { year: 2002, country: "U.S.", value: 0.30 },

  { year: 2003, country: "China", value: 0.06 },
  { year: 2003, country: "U.S.", value: 0.31 },

  { year: 2004, country: "China", value: 0.09 },
  { year: 2004, country: "U.S.", value: 0.33 },

  { year: 2005, country: "China", value: 0.13 },
  { year: 2005, country: "U.S.", value: 0.35 },

  { year: 2006, country: "China", value: 0.16 },
  { year: 2006, country: "U.S.", value: 0.39 },

  { year: 2007, country: "China", value: 0.20 },
  { year: 2007, country: "U.S.", value: 0.42 },

  { year: 2008, country: "China", value: 0.25 },
  { year: 2008, country: "U.S.", value: 0.42 },

  { year: 2009, country: "China", value: 0.28 },
  { year: 2009, country: "U.S.", value: 0.42 },

  { year: 2010, country: "China", value: 0.34 },
  { year: 2010, country: "U.S.", value: 0.45 },

  { year: 2011, country: "China", value: 0.48 },
  { year: 2011, country: "U.S.", value: 0.47 },

  { year: 2012, country: "China", value: 0.62 },
  { year: 2012, country: "U.S.", value: 0.50 },

  { year: 2013, country: "China", value: 0.80 },
  { year: 2013, country: "U.S.", value: 0.53 },

  { year: 2014, country: "China", value: 0.90 },
  { year: 2014, country: "U.S.", value: 0.54 },

  { year: 2015, country: "China", value: 1.06 },
  { year: 2015, country: "U.S.", value: 0.55 },

  { year: 2016, country: "China", value: 1.30 },
  { year: 2016, country: "U.S.", value: 0.56 },

  { year: 2017, country: "China", value: 1.35 },
  { year: 2017, country: "U.S.", value: 0.56 },

  { year: 2018, country: "China", value: 1.52 },
  { year: 2018, country: "U.S.", value: 0.56 },

  { year: 2019, country: "China", value: 1.38 },
  { year: 2019, country: "U.S.", value: 0.58 },

  { year: 2020, country: "China", value: 1.47 },
  { year: 2020, country: "U.S.", value: 0.56 }
];

const margin = { top: 60, right: 20, bottom: 55, left: 70 };
const width = 900 - margin.left - margin.right;
const height = 420 - margin.top - margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const years = [...new Set(data.map(d => d.year))];
const countries = ["China", "U.S."];

const x0 = d3
  .scaleBand()
  .domain(years)
  .range([0, width])
  .paddingInner(0.25)
  .paddingOuter(0.05);

const x1 = d3
  .scaleBand()
  .domain(countries)
  .range([0, x0.bandwidth()])
  .paddingInner(0.15)
  .paddingOuter(0.05);

const y = d3
  .scaleLinear()
  .domain([0, 1.5])
  .range([height, 0]);

const color = d3
  .scaleOrdinal()
  .domain(countries)
  .range(["#ef3b3a", "#0b74b8"]);

// Gridlines
svg
  .append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([0, 0.5, 1.0, 1.5])
      .tickSize(-width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#e6e6e6")
  .attr("stroke-width", 1);

svg.selectAll(".domain").remove();

// Bars
const yearGroup = svg
  .selectAll(".year-group")
  .data(years)
  .enter()
  .append("g")
  .attr("transform", d => `translate(${x0(d)},0)`);

yearGroup
  .selectAll("rect")
  .data(d => data.filter(v => v.year === d))
  .enter()
  .append("rect")
  .attr("x", d => x1(d.country))
  .attr("y", d => y(d.value))
  .attr("width", x1.bandwidth())
  .attr("height", d => height - y(d.value))
  .attr("fill", d => color(d.country));

// X-axis
svg
  .append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3
      .axisBottom(x0)
      .tickValues([2000, 2010, 2020])
      .tickSize(0)
  )
  .call(g => g.selectAll("text").attr("fill", "#6e6e6e").attr("font-size", 12))
  .call(g => g.select(".domain").attr("stroke", "#9e9e9e"));

// Y-axis
svg
  .append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([0, 0.5, 1.0, 1.5])
      .tickSize(0)
      .tickFormat(d3.format(".1f"))
  )
  .call(g => g.selectAll("text").attr("fill", "#6e6e6e").attr("font-size", 12))
  .call(g => g.select(".domain").remove());

// Title
svg
  .append("text")
  .attr("x", 0)
  .attr("y", -25)
  .attr("font-size", 22)
  .attr("font-weight", "bold")
  .attr("fill", "#000")
  .text("Patent applications");

// Y-axis top label
svg
  .append("text")
  .attr("x", 0)
  .attr("y", -8)
  .attr("font-size", 12)
  .attr("fill", "#7a7a7a")
  .text("1.5 million");

// Legend
const legend = svg
  .append("g")
  .attr("transform", "translate(25,-5)");

countries.forEach((c, i) => {
  const g = legend.append("g").attr("transform", `translate(0,${i * 20})`);

  g.append("rect")
    .attr("width", 12)
    .attr("height", 12)
    .attr("fill", color(c));

  g.append("text")
    .attr("x", 18)
    .attr("y", 10)
    .attr("font-size", 13)
    .attr("fill", "#3a3a3a")
    .text(c);
});

// Source
svg
  .append("text")
  .attr("x", 0)
  .attr("y", height + 40)
  .attr("font-size", 12)
  .attr("fill", "#9a9a9a")
  .text("Source: WIPO IP Facts and Figures");

