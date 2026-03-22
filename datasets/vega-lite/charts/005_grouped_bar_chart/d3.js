const data = [
  {category: "A", group: "x", value: 0.1},
  {category: "A", group: "y", value: 0.6},
  {category: "A", group: "z", value: 0.9},
  {category: "B", group: "x", value: 0.7},
  {category: "B", group: "y", value: 0.2},
  {category: "B", group: "z", value: 1.1},
  {category: "C", group: "x", value: 0.6},
  {category: "C", group: "y", value: 0.1},
  {category: "C", group: "z", value: 0.2}
];

const categories = [...new Set(data.map(d => d.category))].sort();
const groups = [...new Set(data.map(d => d.group))].sort();

const groupStep = 20;
const paddingInner = 0.2;
const paddingOuter = 0.2;
const categoryStep = groupStep * groups.length / (1 - paddingInner);
const width = categoryStep * (categories.length - paddingInner + 2 * paddingOuter);
const height = 300;
const margin = {top: 10, right: 120, bottom: 50, left: 40};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x0 = d3.scaleBand()
  .domain(categories)
  .range([0, width])
  .paddingInner(paddingInner)
  .paddingOuter(paddingOuter);

const x1 = d3.scaleBand()
  .domain(groups)
  .range([0, x0.bandwidth()])
  .padding(0);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.value)]).nice()
  .range([height, 0]);

const color = d3.scaleOrdinal()
  .domain(groups)
  .range(d3.schemeTableau10);

g.append("g")
  .call(d3.axisLeft(y)
    .ticks(Math.ceil(height / 40))
    .tickSize(-width)
    .tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

const categoryGroups = g.selectAll(".category")
  .data(categories)
  .join("g")
  .attr("transform", d => `translate(${x0(d)},0)`);

categoryGroups.selectAll("rect")
  .data(cat => data.filter(d => d.category === cat))
  .join("rect")
  .attr("x", d => x1(d.group))
  .attr("y", d => y(d.value))
  .attr("width", x1.bandwidth())
  .attr("height", d => height - y(d.value))
  .attr("fill", d => color(d.group));

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x0).tickSizeOuter(0))
  .call(g => g.selectAll("text")
    .attr("text-anchor", "end")
    .attr("transform", "rotate(-90)")
    .attr("dx", "-0.6em")
    .attr("dy", "-0.5em")
    .style("font-size", "11px"))
  .append("text")
  .attr("x", width / 2)
  .attr("y", 45)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("category");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2)
  .attr("y", -30)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("value");

const legend = svg.append("g")
  .attr("transform", `translate(${width + margin.left + 10},${margin.top})`);

legend.append("text")
  .attr("font-weight", "bold")
  .attr("font-size", "11px")
  .text("group");

groups.forEach((grp, i) => {
  const row = legend.append("g")
    .attr("transform", `translate(0,${15 + i * 18})`);
  row.append("rect")
    .attr("width", 15).attr("height", 15)
    .attr("fill", color(grp));
  row.append("text")
    .attr("x", 20).attr("y", 12)
    .attr("font-size", "11px")
    .text(grp);
});
