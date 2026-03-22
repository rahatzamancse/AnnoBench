const data = [
  { category: "A", position: 0, value: 0.1 },
  { category: "A", position: 1, value: 0.6 },
  { category: "A", position: 2, value: 0.9 },
  { category: "A", position: 3, value: 0.4 },
  { category: "B", position: 0, value: 0.7 },
  { category: "B", position: 1, value: 0.2 },
  { category: "B", position: 2, value: 1.1 },
  { category: "B", position: 3, value: 0.8 },
  { category: "C", position: 0, value: 0.6 },
  { category: "C", position: 1, value: 0.1 },
  { category: "C", position: 2, value: 0.2 },
  { category: "C", position: 3, value: 0.7 }
];

const category20 = [
  "#1f77b4", "#aec7e8", "#ff7f0e", "#ffbb78", "#2ca02c",
  "#98df8a", "#d62728", "#ff9896", "#9467bd", "#c5b0d5",
  "#8c564b", "#c49c94", "#e377c2", "#f7b6d2", "#7f7f7f",
  "#c7c7c7", "#bcbd22", "#dbdb8d", "#17becf", "#9edae5"
];

const width = 300;
const height = 240;
const margin = { top: 10, right: 10, bottom: 25, left: 30 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const y0 = d3.scaleBand()
  .domain(["A", "B", "C"])
  .range([0, height])
  .padding(0.2);

const y1 = d3.scaleBand()
  .domain([0, 1, 2, 3])
  .range([0, y0.bandwidth()]);

const x = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.value)])
  .nice()
  .range([0, width]);

const color = d3.scaleOrdinal()
  .domain([0, 1, 2, 3])
  .range(category20);

g.append("g")
  .call(d3.axisLeft(y0).tickSize(0).tickPadding(4));

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x));

g.selectAll(".bar")
  .data(data)
  .join("rect")
  .attr("class", "bar")
  .attr("x", 0)
  .attr("y", d => y0(d.category) + y1(d.position))
  .attr("width", d => x(d.value))
  .attr("height", y1.bandwidth())
  .attr("fill", d => color(d.position));

g.selectAll(".label")
  .data(data)
  .join("text")
  .attr("class", "label")
  .attr("x", d => x(d.value) - 5)
  .attr("y", d => y0(d.category) + y1(d.position) + y1.bandwidth() / 2)
  .attr("text-anchor", "end")
  .attr("dominant-baseline", "middle")
  .attr("font-size", "11px")
  .attr("fill", d => {
    const rgb = d3.color(color(d.position));
    const luminance = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
    return luminance > 150 ? "black" : "white";
  })
  .text(d => d.value);
