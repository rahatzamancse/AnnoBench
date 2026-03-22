const width = 300;
const margin = {top: 30, right: 10, bottom: 10, left: 130};

const ratings = [
  {measure:"Open Exploration",mean:1.813,lo:1.255,hi:2.37,study:"PoleStar vs Voyager"},
  {measure:"Focused Question Answering",mean:-1.688,lo:-2.325,hi:-1.05,study:"PoleStar vs Voyager"},
  {measure:"Open Exploration",mean:2.1875,lo:1.665,hi:2.71,study:"PoleStar vs Voyager 2"},
  {measure:"Focused Question Answering",mean:-0.0625,lo:-0.474,hi:0.349,study:"PoleStar vs Voyager 2"}
];

const arrows = [
  {from: -0.25, to: -2.9, label: "PoleStar"},
  {from: 0.25, to: 2.9, label: "Voyager / Voyager 2"}
];

const studies = [...new Set(ratings.map(d => d.study))].sort();
const yStep = 20;
const concat0Height = studies.length * yStep;
const concat1Height = 20;
const gap = 10;
const totalHeight = concat0Height + gap + concat1Height;

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", totalHeight + margin.top + margin.bottom + 30)
  .style("background", "white");

const g0 = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top + 20})`);

svg.append("text")
  .attr("x", margin.left)
  .attr("y", margin.top + 10)
  .attr("font-size", 12).attr("font-weight", "bold")
  .text("Mean of Subject Ratings (95% CIs)");

const x0 = d3.scaleLinear().domain([-3, 3]).range([0, width]);
const y0 = d3.scaleBand()
  .domain(studies).range([0, concat0Height])
  .paddingInner(0).paddingOuter(0);

g0.append("g")
  .call(d3.axisBottom(x0).ticks(Math.ceil(width / 40)).tickSize(-concat0Height).tickFormat(() => ""))
  .attr("transform", `translate(0,${concat0Height})`)
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line")
    .attr("stroke", d => d === 0 ? "#666" : "#CCC")
    .attr("stroke-dasharray", "3,3"));

g0.selectAll(".ci-rule")
  .data(ratings)
  .join("line")
  .attr("x1", d => x0(d.lo)).attr("x2", d => x0(d.hi))
  .attr("y1", d => y0(d.study) + y0.bandwidth() / 2)
  .attr("y2", d => y0(d.study) + y0.bandwidth() / 2)
  .attr("stroke", "black");

const measureColor = d3.scaleOrdinal()
  .domain(["Focused Question Answering", "Open Exploration"])
  .range(["black", "white"]);

g0.selectAll(".mean-dot")
  .data(ratings)
  .join("circle")
  .attr("cx", d => x0(d.mean))
  .attr("cy", d => y0(d.study) + y0.bandwidth() / 2)
  .attr("r", Math.sqrt(67 / Math.PI))
  .attr("fill", d => measureColor(d.measure))
  .attr("stroke", "black")
  .attr("opacity", 1);

g0.append("g")
  .attr("transform", `translate(0,${concat0Height})`)
  .call(d3.axisBottom(x0).ticks(Math.ceil(width / 40)));

g0.append("g")
  .call(d3.axisLeft(y0).tickSize(0))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll("text").attr("font-size", 10));

const g1 = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top + 20 + concat0Height + gap})`);

const x1 = d3.scaleLinear()
  .domain([-3, 3]).nice()
  .range([0, width]);

arrows.forEach(d => {
  g1.append("line")
    .attr("x1", x1(d.from)).attr("x2", x1(d.to))
    .attr("y1", concat1Height / 2).attr("y2", concat1Height / 2)
    .attr("stroke", "black");

  const sym = d.to > 0 ? d3.symbolTriangle : d3.symbolTriangle;
  const angle = d.to > 0 ? 90 : -90;
  g1.append("path")
    .attr("d", d3.symbol().type(d3.symbolTriangle).size(60)())
    .attr("transform", `translate(${x1(d.to)},${concat1Height / 2}) rotate(${angle})`)
    .attr("fill", "black").attr("opacity", 0.7);
});

const poleStar = arrows.find(d => d.label === "PoleStar");
g1.append("text")
  .attr("x", x1(poleStar.from))
  .attr("y", concat1Height / 2 + 12)
  .attr("text-anchor", "end")
  .attr("font-size", 9.5).attr("fill", "black")
  .text("Polestar");
g1.append("text")
  .attr("x", x1(poleStar.from))
  .attr("y", concat1Height / 2 + 24)
  .attr("text-anchor", "end")
  .attr("font-size", 9.5).attr("fill", "black")
  .text("More Valuable");

const voyager = arrows.find(d => d.label !== "PoleStar");
g1.append("text")
  .attr("x", x1(voyager.from))
  .attr("y", concat1Height / 2 + 12)
  .attr("text-anchor", "start")
  .attr("font-size", 9.5).attr("fill", "black")
  .text("Voyager / Voyager 2");
g1.append("text")
  .attr("x", x1(voyager.from))
  .attr("y", concat1Height / 2 + 24)
  .attr("text-anchor", "start")
  .attr("font-size", 9.5).attr("fill", "black")
  .text("More Valuable");
