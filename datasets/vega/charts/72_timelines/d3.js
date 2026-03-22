const width = 500;
const height = 80;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2 + 30)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding + 20})`);

const people = [
  { label: "Washington", born: -7506057600000, died: -5366196000000, enter: -5701424400000, leave: -5453884800000 },
  { label: "Adams", born: -7389766800000, died: -4528285200000, enter: -5453884800000, leave: -5327740800000 },
  { label: "Jefferson", born: -7154586000000, died: -4528285200000, enter: -5327740800000, leave: -5075280000000 },
  { label: "Madison", born: -6904544400000, died: -4213184400000, enter: -5075280000000, leave: -4822819200000 },
  { label: "Monroe", born: -6679904400000, died: -4370518800000, enter: -4822819200000, leave: -4570358400000 }
];

const events = [
  { name: "Decl. of Independence", when: new Date("July 4, 1776") },
  { name: "U.S. Constitution", when: new Date("March 4, 1789") },
  { name: "Louisiana Purchase", when: new Date("April 30, 1803") },
  { name: "Monroe Doctrine", when: new Date("December 2, 1823") }
];

const allBorn = people.map(d => d.born);
const allDied = people.map(d => d.died);
const xDomain = [d3.min(allBorn), d3.max(allDied)];

const xScale = d3.scaleTime()
  .domain(xDomain.map(d => new Date(d)))
  .range([0, width]);

const yScale = d3.scaleBand()
  .domain(people.map(d => d.label))
  .range([0, height]);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(xScale).tickFormat(d3.timeFormat("%Y")));

events.forEach(ev => {
  const x = xScale(ev.when);
  g.append("text")
    .attr("x", x)
    .attr("y", -30)
    .attr("font-size", 10)
    .attr("fill", "#000")
    .attr("transform", `rotate(-25,${x},-30)`)
    .text(ev.name);
  g.append("rect")
    .attr("x", x)
    .attr("y", -28)
    .attr("width", 1)
    .attr("height", height + 28)
    .attr("fill", "#888");
});

people.forEach(d => {
  const y = yScale(d.label);
  g.append("text")
    .attr("x", xScale(new Date(d.born)))
    .attr("y", y - 3)
    .attr("font-size", 10)
    .attr("fill", "#000")
    .text(d.label);
  g.append("rect")
    .attr("x", xScale(new Date(d.born)))
    .attr("y", y)
    .attr("width", xScale(new Date(d.died)) - xScale(new Date(d.born)))
    .attr("height", 2)
    .attr("fill", "#557");
  g.append("rect")
    .attr("x", xScale(new Date(d.enter)))
    .attr("y", y - 1)
    .attr("width", xScale(new Date(d.leave)) - xScale(new Date(d.enter)))
    .attr("height", 4)
    .attr("fill", "#e44");
});
