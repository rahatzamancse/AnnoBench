const padding = 5;
const width = 800;
const height = 450;
const margin = { top: 20, right: 20, bottom: 40, left: 60 };

const sourceData = [
  { label: "Begin", amount: 4000 },
  { label: "Jan", amount: 1707 },
  { label: "Feb", amount: -1425 },
  { label: "Mar", amount: -1030 },
  { label: "Apr", amount: 1812 },
  { label: "May", amount: -1067 },
  { label: "Jun", amount: -1481 },
  { label: "Jul", amount: 1228 },
  { label: "Aug", amount: 1176 },
  { label: "Sep", amount: 1146 },
  { label: "Oct", amount: 1205 },
  { label: "Nov", amount: -1388 },
  { label: "Dec", amount: 1492 },
  { label: "End", amount: 0 }
];

let runningSum = 0;
const data = sourceData.map((d, i) => {
  runningSum += d.amount;
  return { ...d, sum: runningSum, index: i };
});

data.forEach((d, i) => {
  d.lead = i < data.length - 1 ? data[i + 1].label : d.label;
  d.previous_sum = d.label === "End" ? 0 : d.sum - d.amount;
  d.displayAmount = d.label === "End" ? d.sum : d.amount;
  d.text_amount = (d.label !== "Begin" && d.label !== "End" && d.displayAmount > 0 ? "+" : "") + d.displayAmount;
  d.center = (d.sum + d.previous_sum) / 2;
});

const labels = data.map(d => d.label);
const allLeads = data.map(d => d.lead);
const xDomain = [...new Set([...labels, ...allLeads])];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleBand()
  .domain(xDomain)
  .range([0, width])
  .paddingInner(0.1)
  .paddingOuter(0.05);

const allYVals = data.flatMap(d => [d.previous_sum, d.sum, d.center]);
const y = d3.scaleLinear()
  .domain([d3.min(allYVals), d3.max(allYVals)]).nice()
  .range([height, 0]);

g.append("g")
  .selectAll("line")
  .data(y.ticks(Math.ceil(height / 40)))
  .join("line")
  .attr("x1", 0).attr("x2", width)
  .attr("y1", d => y(d)).attr("y2", d => y(d))
  .attr("stroke", "#ddd");

g.selectAll(".bar")
  .data(data.filter(d => d.previous_sum != null && isFinite(d.previous_sum)))
  .join("rect")
  .attr("class", "bar")
  .attr("x", d => x(d.label) + x.bandwidth() / 2 - 22.5)
  .attr("width", 45)
  .attr("y", d => y(Math.max(d.previous_sum, d.sum)))
  .attr("height", d => Math.abs(y(d.previous_sum) - y(d.sum)))
  .attr("fill", d => {
    if (d.label === "Begin" || d.label === "End") return "#f7e0b6";
    if (d.sum < d.previous_sum) return "#f78a64";
    return "#93c4aa";
  });

g.selectAll(".connector")
  .data(data.filter(d => d.sum != null && isFinite(d.sum)))
  .join("line")
  .attr("class", "connector")
  .attr("x1", d => x(d.label) + x.bandwidth() / 2 + 22.5)
  .attr("x2", d => x(d.lead) + x.bandwidth() / 2 - 22.5)
  .attr("y1", d => y(d.sum))
  .attr("y2", d => y(d.sum))
  .attr("stroke", "#404040")
  .attr("stroke-width", 2);

g.selectAll(".sum-label")
  .data(data.filter(d => d.sum != null && isFinite(d.sum)))
  .join("text")
  .attr("class", "sum-label")
  .attr("x", d => x(d.label) + x.bandwidth() / 2)
  .attr("y", d => y(d.sum))
  .attr("dy", d => d.displayAmount >= 0 ? -4 : 14)
  .attr("text-anchor", "middle")
  .attr("fill", "#404040")
  .attr("font-weight", "bold")
  .style("font-size", "11px")
  .text(d => d.sum);

g.selectAll(".amount-label")
  .data(data.filter(d => d.center != null && isFinite(d.center)))
  .join("text")
  .attr("class", "amount-label")
  .attr("x", d => x(d.label) + x.bandwidth() / 2)
  .attr("y", d => y(d.center))
  .attr("dy", "0.35em")
  .attr("text-anchor", "middle")
  .attr("fill", d => (d.label === "Begin" || d.label === "End") ? "#725a30" : "white")
  .attr("font-weight", "bold")
  .style("font-size", "11px")
  .text(d => d.text_amount);

const xAxis = g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).tickSizeOuter(0));

xAxis.append("text")
  .attr("x", width / 2)
  .attr("y", 30)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("Months");

const yAxis = g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)));

yAxis.append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2)
  .attr("y", -45)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("Amount");
