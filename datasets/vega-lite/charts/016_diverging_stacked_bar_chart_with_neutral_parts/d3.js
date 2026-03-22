const padding = 5;
const width = 300;
const yStep = 20;
const margin = { top: 10, right: 150, bottom: 40, left: 80 };

const sourceData = [
  { question: "Question 1", type: "Strongly disagree", value: 24, percentage: 0.7 },
  { question: "Question 1", type: "Disagree", value: 294, percentage: 9.1 },
  { question: "Question 1", type: "Neither agree nor disagree", value: 594, percentage: 18.5 },
  { question: "Question 1", type: "Agree", value: 1927, percentage: 59.9 },
  { question: "Question 1", type: "Strongly agree", value: 376, percentage: 11.7 },
  { question: "Question 2", type: "Strongly disagree", value: 2, percentage: 18.2 },
  { question: "Question 2", type: "Disagree", value: 2, percentage: 18.2 },
  { question: "Question 2", type: "Neither agree nor disagree", value: 0, percentage: 0 },
  { question: "Question 2", type: "Agree", value: 7, percentage: 63.6 },
  { question: "Question 2", type: "Strongly agree", value: 11, percentage: 0 },
  { question: "Question 3", type: "Strongly disagree", value: 2, percentage: 20 },
  { question: "Question 3", type: "Disagree", value: 0, percentage: 0 },
  { question: "Question 3", type: "Neither agree nor disagree", value: 2, percentage: 20 },
  { question: "Question 3", type: "Agree", value: 4, percentage: 40 },
  { question: "Question 3", type: "Strongly agree", value: 2, percentage: 20 },
  { question: "Question 4", type: "Strongly disagree", value: 0, percentage: 0 },
  { question: "Question 4", type: "Disagree", value: 2, percentage: 12.5 },
  { question: "Question 4", type: "Neither agree nor disagree", value: 1, percentage: 6.3 },
  { question: "Question 4", type: "Agree", value: 7, percentage: 43.8 },
  { question: "Question 4", type: "Strongly agree", value: 6, percentage: 37.5 },
  { question: "Question 5", type: "Strongly disagree", value: 0, percentage: 0 },
  { question: "Question 5", type: "Disagree", value: 1, percentage: 4.2 },
  { question: "Question 5", type: "Neither agree nor disagree", value: 3, percentage: 12.5 },
  { question: "Question 5", type: "Agree", value: 16, percentage: 66.7 },
  { question: "Question 5", type: "Strongly agree", value: 4, percentage: 16.7 },
  { question: "Question 6", type: "Strongly disagree", value: 1, percentage: 6.3 },
  { question: "Question 6", type: "Disagree", value: 1, percentage: 6.3 },
  { question: "Question 6", type: "Neither agree nor disagree", value: 2, percentage: 12.5 },
  { question: "Question 6", type: "Agree", value: 9, percentage: 56.3 },
  { question: "Question 6", type: "Strongly agree", value: 3, percentage: 18.8 },
  { question: "Question 7", type: "Strongly disagree", value: 0, percentage: 0 },
  { question: "Question 7", type: "Disagree", value: 0, percentage: 0 },
  { question: "Question 7", type: "Neither agree nor disagree", value: 1, percentage: 20 },
  { question: "Question 7", type: "Agree", value: 4, percentage: 80 },
  { question: "Question 7", type: "Strongly agree", value: 0, percentage: 0 },
  { question: "Question 8", type: "Strongly disagree", value: 0, percentage: 0 },
  { question: "Question 8", type: "Disagree", value: 0, percentage: 0 },
  { question: "Question 8", type: "Neither agree nor disagree", value: 0, percentage: 0 },
  { question: "Question 8", type: "Agree", value: 0, percentage: 0 },
  { question: "Question 8", type: "Strongly agree", value: 2, percentage: 100 }
];

const typeOrder = ["Strongly disagree", "Disagree", "Neither agree nor disagree", "Agree", "Strongly agree"];

const data = sourceData.map(d => ({
  ...d,
  signed_percentage:
    (d.type === "Disagree" || d.type === "Strongly disagree" ? d.percentage : 0) +
    (d.type === "Neither agree nor disagree" ? d.percentage / 2 : 0)
}));

const questions = [...new Set(data.map(d => d.question))].sort();

const processed = [];
questions.forEach(q => {
  const items = data.filter(d => d.question === q);
  items.sort((a, b) => typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type));

  let cumulative = 0;
  const withStack = items.map(d => {
    const v1 = cumulative;
    cumulative += d.percentage;
    return { ...d, v1, v2: cumulative };
  });

  const offset = d3.sum(items, d => d.signed_percentage);

  withStack.forEach(d => {
    d.nx = d.v1 - offset;
    d.nx2 = d.v2 - offset;
  });

  processed.push(...withStack.filter(d => d.nx != null && isFinite(d.nx)));
});

const questionDomain = questions;
const height = questionDomain.length * yStep;

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const xExtent = [d3.min(processed, d => d.nx), d3.max(processed, d => d.nx2)];
const x = d3.scaleLinear()
  .domain(xExtent).nice()
  .range([0, width]);

const y = d3.scaleBand()
  .domain(questionDomain)
  .range([0, height])
  .paddingInner(0.1)
  .paddingOuter(0.05);

const color = d3.scaleOrdinal()
  .domain(typeOrder)
  .range(["#c30d24", "#f3a583", "#cccccc", "#94c6da", "#1770ab"]);

g.append("g")
  .selectAll("line")
  .data(x.ticks(Math.ceil(width / 40)))
  .join("line")
  .attr("x1", d => x(d))
  .attr("x2", d => x(d))
  .attr("y1", 0)
  .attr("y2", height)
  .attr("stroke", "#ddd")
  .attr("stroke-width", 1);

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
  .text("Percentage");

g.append("g")
  .call(d3.axisLeft(y).tickSize(0))
  .call(g => g.select(".domain").remove())
  .attr("transform", `translate(-5,0)`);

g.append("g")
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2)
  .attr("y", -65)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("Question");

g.selectAll("rect")
  .data(processed)
  .join("rect")
  .attr("x", d => x(Math.min(d.nx, d.nx2)))
  .attr("width", d => Math.abs(x(d.nx2) - x(d.nx)))
  .attr("y", d => y(d.question))
  .attr("height", y.bandwidth())
  .attr("fill", d => color(d.type));

const legend = svg.append("g")
  .attr("transform", `translate(${width + margin.left + 15}, ${margin.top})`);

legend.append("text")
  .attr("font-size", "11px")
  .attr("font-weight", "bold")
  .text("Response");

typeOrder.forEach((label, i) => {
  const row = legend.append("g")
    .attr("transform", `translate(0, ${15 + i * 18})`);
  row.append("rect")
    .attr("width", 12)
    .attr("height", 12)
    .attr("fill", color(label));
  row.append("text")
    .attr("x", 16)
    .attr("y", 10)
    .attr("font-size", "10px")
    .text(label);
});
