const childWidth = 300;
const childHeight = 20;
const rowGap = 10;
const margin = {top: 10, right: 10, bottom: 25, left: 120};

const data = [
  {title:"Revenue",subtitle:"US$, in thousands",ranges:[150,225,300],measures:[220,270],markers:[250]},
  {title:"Profit",subtitle:"%",ranges:[20,25,30],measures:[21,23],markers:[26]},
  {title:"Order Size",subtitle:"US$, average",ranges:[350,500,600],measures:[100,320],markers:[550]},
  {title:"New Customers",subtitle:"count",ranges:[1400,2000,2500],measures:[1000,1650],markers:[2100]},
  {title:"Satisfaction",subtitle:"out of 5",ranges:[3.5,4.25,5],measures:[3.2,4.7],markers:[4.4]}
];

data.sort((a, b) => a.title.localeCompare(b.title));

const totalHeight = data.length * (childHeight + rowGap) - rowGap;

const svg = d3.select("body").append("svg")
  .attr("width", childWidth + margin.left + margin.right)
  .attr("height", totalHeight + margin.top + margin.bottom)
  .style("background", "white");

data.forEach((d, i) => {
  const yOff = margin.top + i * (childHeight + rowGap);
  const row = svg.append("g")
    .attr("transform", `translate(${margin.left},${yOff})`);

  const xMax = d.ranges[2];
  const x = d3.scaleLinear().domain([0, xMax]).range([0, childWidth]);

  row.append("rect")
    .attr("x", 0).attr("y", 0)
    .attr("width", x(d.ranges[2])).attr("height", childHeight)
    .attr("fill", "#eee");

  row.append("rect")
    .attr("x", 0).attr("y", 0)
    .attr("width", x(d.ranges[1])).attr("height", childHeight)
    .attr("fill", "#ddd");

  row.append("rect")
    .attr("x", 0).attr("y", 0)
    .attr("width", x(d.ranges[0])).attr("height", childHeight)
    .attr("fill", "#ccc");

  row.append("rect")
    .attr("x", 0).attr("y", (childHeight - 10) / 2)
    .attr("width", x(d.measures[1])).attr("height", 10)
    .attr("fill", "lightsteelblue");

  row.append("rect")
    .attr("x", 0).attr("y", (childHeight - 10) / 2)
    .attr("width", x(d.measures[0])).attr("height", 10)
    .attr("fill", "steelblue");

  row.append("rect")
    .attr("x", x(d.markers[0]) - 1)
    .attr("y", (childHeight - childHeight * 0.75) / 2)
    .attr("width", 2)
    .attr("height", childHeight * 0.75)
    .attr("fill", "black").attr("opacity", 0.7);

  row.append("g")
    .attr("transform", `translate(0,${childHeight})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)).tickSize(3))
    .call(g => g.selectAll("text").attr("font-size", 9));

  svg.append("text")
    .attr("x", margin.left - 10)
    .attr("y", yOff + childHeight / 2)
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "middle")
    .attr("font-size", 10)
    .text(d.title);
});
