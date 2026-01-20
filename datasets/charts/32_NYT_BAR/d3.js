// D3.js recreation of: Top recipients of U.S. foreign aid since 2010
// Assumes d3 v7+ is already loaded by the HTML

const data = [
  // Afghanistan
  { country: "Afghanistan", year: 2010, value: 13.8 },
  { country: "Afghanistan", year: 2011, value: 16.2 },
  { country: "Afghanistan", year: 2012, value: 14.0 },
  { country: "Afghanistan", year: 2013, value: 10.8 },
  { country: "Afghanistan", year: 2014, value: 9.4 },
  { country: "Afghanistan", year: 2015, value: 8.0 },
  { country: "Afghanistan", year: 2016, value: 6.0 },
  { country: "Afghanistan", year: 2017, value: 5.8 },
  { country: "Afghanistan", year: 2018, value: 5.2 },
  { country: "Afghanistan", year: 2019, value: 4.8 },
  { country: "Afghanistan", year: 2020, value: 4.0 },

  // Israel
  { country: "Israel", year: 2010, value: 3.2 },
  { country: "Israel", year: 2011, value: 3.1 },
  { country: "Israel", year: 2012, value: 3.0 },
  { country: "Israel", year: 2013, value: 3.0 },
  { country: "Israel", year: 2014, value: 3.0 },
  { country: "Israel", year: 2015, value: 3.1 },
  { country: "Israel", year: 2016, value: 3.2 },
  { country: "Israel", year: 2017, value: 3.3 },
  { country: "Israel", year: 2018, value: 3.3 },
  { country: "Israel", year: 2019, value: 3.4 },
  { country: "Israel", year: 2020, value: 3.4 },

  // Iraq
  { country: "Iraq", year: 2010, value: 2.4 },
  { country: "Iraq", year: 2011, value: 2.2 },
  { country: "Iraq", year: 2012, value: 2.0 },
  { country: "Iraq", year: 2013, value: 1.5 },
  { country: "Iraq", year: 2014, value: 1.2 },
  { country: "Iraq", year: 2015, value: 3.2 },
  { country: "Iraq", year: 2016, value: 2.2 },
  { country: "Iraq", year: 2017, value: 1.8 },
  { country: "Iraq", year: 2018, value: 2.6 },
  { country: "Iraq", year: 2019, value: 1.6 },
  { country: "Iraq", year: 2020, value: 1.1 },

  // Jordan
  { country: "Jordan", year: 2010, value: 1.1 },
  { country: "Jordan", year: 2011, value: 1.2 },
  { country: "Jordan", year: 2012, value: 1.3 },
  { country: "Jordan", year: 2013, value: 1.4 },
  { country: "Jordan", year: 2014, value: 1.5 },
  { country: "Jordan", year: 2015, value: 1.6 },
  { country: "Jordan", year: 2016, value: 1.6 },
  { country: "Jordan", year: 2017, value: 1.7 },
  { country: "Jordan", year: 2018, value: 1.8 },
  { country: "Jordan", year: 2019, value: 1.9 },
  { country: "Jordan", year: 2020, value: 2.0 },

  // Ukraine
  { country: "Ukraine", year: 2010, value: 0.2 },
  { country: "Ukraine", year: 2011, value: 0.2 },
  { country: "Ukraine", year: 2012, value: 0.2 },
  { country: "Ukraine", year: 2013, value: 0.2 },
  { country: "Ukraine", year: 2014, value: 0.3 },
  { country: "Ukraine", year: 2015, value: 0.4 },
  { country: "Ukraine", year: 2016, value: 0.4 },
  { country: "Ukraine", year: 2017, value: 0.4 },
  { country: "Ukraine", year: 2018, value: 0.5 },
  { country: "Ukraine", year: 2019, value: 0.5 },
  { country: "Ukraine", year: 2020, value: 0.6 },
  { country: "Ukraine", year: 2021, value: 0.9 },
  { country: "Ukraine", year: 2022, value: 31.2 }
];

const countries = ["Afghanistan", "Israel", "Iraq", "Jordan", "Ukraine"];

const margin = { top: 40, right: 10, bottom: 40, left: 56 };
const facetWidth = 90;
const facetHeight = 210;
const width = facetWidth * countries.length + 14 * (countries.length - 1);
const height = facetHeight;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 20)
  .attr("font-size", 13)
  .attr("font-weight", "bold")
  .attr("fill", "#111")
  .text("Top recipients of U.S. foreign aid since 2010");

const y = d3
  .scaleLinear()
  .domain([0, 32])
  .range([height, 0]);

const yTicks = [5, 10, 15, 20, 25, 30];

svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`)
  .selectAll("line")
  .data(yTicks)
  .join("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", d => y(d))
  .attr("y2", d => y(d))
  .attr("stroke", "#e6e6e6")
  .attr("stroke-width", 1);

svg
  .append("g")
  .attr("transform", `translate(${margin.left - 10},${margin.top})`)
  .selectAll("text")
  .data(yTicks)
  .join("text")
  .attr("y", d => y(d))
  .attr("dy", "0.35em")
  .attr("text-anchor", "end")
  .attr("font-size", 10)
  .attr("fill", "#6b6b6b")
  .text(d => `$${d}`);

svg
  .append("text")
  .attr("x", margin.left - 10)
  .attr("y", margin.top + y(30))
  .attr("dy", "-0.3em")
  .attr("text-anchor", "end")
  .attr("font-size", 10)
  .attr("fill", "#6b6b6b")
  .text("$30 billion");

countries.forEach((country, i) => {
  const g = svg
    .append("g")
    .attr(
      "transform",
      `translate(${margin.left + i * (facetWidth + 14)},${margin.top})`
    );

  const subset = data.filter(d => d.country === country);

  const x = d3
    .scaleBand()
    .domain(subset.map(d => d.year))
    .range([0, facetWidth])
    .paddingInner(0.18)
    .paddingOuter(0.08);

  g.append("text")
    .attr("x", 0)
    .attr("y", 14)
    .attr("font-size", 11)
    .attr("font-weight", country === "Ukraine" ? "bold" : "normal")
    .attr("fill", "#111")
    .text(country);

  g.selectAll("rect")
    .data(subset)
    .join("rect")
    .attr("x", d => x(d.year))
    .attr("y", d => y(d.value))
    .attr("width", x.bandwidth())
    .attr("height", d => height - y(d.value))
    .attr("fill", country === "Ukraine" ? "#2f3b4f" : "#c9c9c9");

  const tickYears =
    country === "Ukraine" ? [2010, 2020, 2022] : [2010, 2020];

  g.selectAll(".xtick")
    .data(tickYears)
    .join("text")
    .attr("x", d => x(d) + x.bandwidth() / 2)
    .attr("y", height + 14)
    .attr("text-anchor", "center")
    .attr("font-size", 10)
    .attr("fill", "#6b6b6b")
    .text(d => `'${String(d).slice(-2)}`);
});

