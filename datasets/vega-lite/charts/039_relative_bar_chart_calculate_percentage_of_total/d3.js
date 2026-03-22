const padding = 5;
const width = 300;
const yStep = 12;
const margin = { top: 10, right: 10, bottom: 40, left: 60 };

const sourceData = [
  { Activity: "Sleeping", Time: 8 },
  { Activity: "Eating", Time: 2 },
  { Activity: "TV", Time: 4 },
  { Activity: "Work", Time: 8 },
  { Activity: "Exercise", Time: 2 }
];

const totalTime = d3.sum(sourceData, d => d.Time);
const data = sourceData.map(d => ({
  ...d,
  PercentOfTotal: d.Time / totalTime * 100
}));

const activityDomain = data.map(d => d.Activity).sort();
const height = activityDomain.length * yStep;

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.PercentOfTotal)]).nice()
  .range([0, width]);

const y = d3.scaleBand()
  .domain(activityDomain)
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
  .data(data)
  .join("rect")
  .attr("x", 0)
  .attr("width", d => x(d.PercentOfTotal))
  .attr("y", d => y(d.Activity))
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
  .text("% of total Time");

g.append("g")
  .call(d3.axisLeft(y).tickSizeOuter(0));
