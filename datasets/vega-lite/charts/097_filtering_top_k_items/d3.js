const padding = 5;
const width = 300;
const yStep = 20;
const margin = { top: 10, right: 10, bottom: 40, left: 60 };

const sourceData = [
  { student: "A", score: 100 },
  { student: "B", score: 56 },
  { student: "C", score: 88 },
  { student: "D", score: 65 },
  { student: "E", score: 45 },
  { student: "F", score: 23 },
  { student: "G", score: 66 },
  { student: "H", score: 67 },
  { student: "I", score: 13 },
  { student: "J", score: 12 },
  { student: "K", score: 50 },
  { student: "L", score: 78 },
  { student: "M", score: 66 },
  { student: "N", score: 30 },
  { student: "O", score: 97 },
  { student: "P", score: 75 },
  { student: "Q", score: 24 },
  { student: "R", score: 42 },
  { student: "S", score: 76 },
  { student: "T", score: 78 },
  { student: "U", score: 21 },
  { student: "V", score: 46 }
];

const sorted = [...sourceData].sort((a, b) => b.score - a.score);
sorted.forEach((d, i) => d.rank = i + 1);
const top5 = sorted.filter(d => d.rank <= 5);

const studentDomain = top5.map(d => d.student);
const height = studentDomain.length * yStep;

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear()
  .domain([0, d3.max(top5, d => d.score)]).nice()
  .range([0, width]);

const y = d3.scaleBand()
  .domain(studentDomain)
  .range([0, height])
  .paddingInner(0.1)
  .paddingOuter(0.05);

g.append("g")
  .selectAll("line")
  .data(x.ticks(Math.ceil(width / 40)))
  .join("line")
  .attr("x1", d => x(d))
  .attr("x2", d => x(d))
  .attr("y1", 0)
  .attr("y2", height)
  .attr("stroke", "#ddd");

g.selectAll("rect")
  .data(top5)
  .join("rect")
  .attr("x", 0)
  .attr("width", d => x(d.score))
  .attr("y", d => y(d.student))
  .attr("height", y.bandwidth())
  .attr("fill", "#4c78a8");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)));

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .append("text")
  .attr("x", width / 2)
  .attr("y", 30)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("score");

g.append("g")
  .call(d3.axisLeft(y).tickSizeOuter(0));
