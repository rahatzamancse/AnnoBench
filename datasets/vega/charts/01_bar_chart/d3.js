const data = [
  { category: "A", amount: 28 },
  { category: "B", amount: 55 },
  { category: "C", amount: 43 },
  { category: "D", amount: 91 },
  { category: "E", amount: 81 },
  { category: "F", amount: 53 },
  { category: "G", amount: 19 },
  { category: "H", amount: 87 }
];

const width = 400;
const height = 200;
const margin = { top: 10, right: 10, bottom: 25, left: 35 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleBand()
  .domain(data.map(d => d.category))
  .range([0, width]);
  .padding(0.05)

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.amount)])
  .nice()
  .range([height, 0]);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x));

g.append("g")
  .call(d3.axisLeft(y));

g.selectAll("rect")
  .data(data)
  .join("rect")
  .attr("x", d => x(d.category))
  .attr("y", d => y(d.amount))
  .attr("width", x.bandwidth())
  .attr("height", d => height - y(d.amount))
  .attr("fill", "steelblue");
