const width = 200;
const height = 200;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const data = [
  {id: 1, field: 4},
  {id: 2, field: 6},
  {id: 3, field: 10},
  {id: 4, field: 3},
  {id: 5, field: 7},
  {id: 6, field: 8}
];

const category20 = [
  "#1f77b4", "#aec7e8", "#ff7f0e", "#ffbb78", "#2ca02c", "#98df8a",
  "#d62728", "#ff9896", "#9467bd", "#c5b0d5", "#8c564b", "#c49c94",
  "#e377c2", "#f7b6d2", "#7f7f7f", "#c7c7c7", "#bcbd22", "#dbdb8d",
  "#17becf", "#9edae5"
];

const color = d3.scaleOrdinal()
  .domain(data.map(d => d.id))
  .range(category20);

const pie = d3.pie()
  .value(d => d.field)
  .sort(null);

const arc = d3.arc()
  .innerRadius(60)
  .outerRadius(width / 2);

const g = svg.append("g")
  .attr("transform", `translate(${width / 2},${height / 2})`);

g.selectAll("path")
  .data(pie(data))
  .join("path")
  .attr("d", arc)
  .attr("fill", d => color(d.data.id));
