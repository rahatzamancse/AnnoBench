const width = 250;
const height = 175;
const margin = {top: 30, right: 100, bottom: 25, left: 170};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 18)
  .attr("font-size", 13)
  .attr("font-weight", "bold")
  .text("Questionnaire Ratings");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const medians = [
  {name: "Identify Errors:", median: 1.999976, lo: "Easy", hi: "Hard"},
  {name: "Fix Errors:", median: 2, lo: "Easy", hi: "Hard"},
  {name: "Easier to Fix:", median: 1.999969, lo: "Toolbar", hi: "Gesture"},
  {name: "Faster to Fix:", median: 2.500045, lo: "Toolbar", hi: "Gesture"},
  {name: "Easier on Phone:", median: 1.500022, lo: "Toolbar", hi: "Gesture"},
  {name: "Easier on Tablet:", median: 2.99998, lo: "Toolbar", hi: "Gesture"},
  {name: "Device Preference:", median: 4.500007, lo: "Phone", hi: "Tablet"}
];

const counts = [
  {value:1,name:"Identify Errors:",count:3},{value:2,name:"Identify Errors:",count:9},
  {value:3,name:"Identify Errors:",count:4},{value:4,name:"Identify Errors:",count:1},
  {value:1,name:"Fix Errors:",count:1},{value:2,name:"Fix Errors:",count:7},
  {value:3,name:"Fix Errors:",count:8},{value:5,name:"Fix Errors:",count:1},
  {value:1,name:"Easier to Fix:",count:4},{value:2,name:"Easier to Fix:",count:8},
  {value:3,name:"Easier to Fix:",count:2},{value:4,name:"Easier to Fix:",count:3},
  {value:1,name:"Faster to Fix:",count:5},{value:2,name:"Faster to Fix:",count:4},
  {value:3,name:"Faster to Fix:",count:1},{value:4,name:"Faster to Fix:",count:5},
  {value:5,name:"Faster to Fix:",count:2},
  {value:1,name:"Easier on Phone:",count:9},{value:2,name:"Easier on Phone:",count:3},
  {value:3,name:"Easier on Phone:",count:1},{value:4,name:"Easier on Phone:",count:3},
  {value:5,name:"Easier on Phone:",count:1},
  {value:1,name:"Easier on Tablet:",count:7},{value:2,name:"Easier on Tablet:",count:1},
  {value:3,name:"Easier on Tablet:",count:2},{value:4,name:"Easier on Tablet:",count:3},
  {value:5,name:"Easier on Tablet:",count:4},
  {value:1,name:"Device Preference:",count:1},{value:2,name:"Device Preference:",count:1},
  {value:3,name:"Device Preference:",count:1},{value:4,name:"Device Preference:",count:4},
  {value:5,name:"Device Preference:",count:10}
];

const names = [...new Set([...counts.map(d => d.name), ...medians.map(d => d.name)])];

const x = d3.scaleLinear().domain([0, 6]).range([0, width]);

const y = d3.scaleBand()
  .domain(names)
  .range([0, height])
  .paddingInner(0)
  .paddingOuter(0);

const sizeScale = d3.scaleLinear()
  .domain([0, d3.max(counts, d => d.count)])
  .range([4, 361]);

g.append("g")
  .call(d3.axisLeft(y).tickSize(-width).tickFormat(() => ""))
  .attr("transform", `translate(${0},0)`)
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.selectAll(".dot")
  .data(counts)
  .join("circle")
  .attr("cx", d => x(d.value))
  .attr("cy", d => y(d.name) + y.bandwidth() / 2)
  .attr("r", d => Math.sqrt(sizeScale(d.count) / Math.PI))
  .attr("fill", "#6EB4FD");

g.selectAll(".median-tick")
  .data(medians.filter(d => isFinite(d.median)))
  .join("rect")
  .attr("x", d => x(d.median) - 0.5)
  .attr("y", d => y(d.name))
  .attr("width", 1)
  .attr("height", y.bandwidth())
  .attr("fill", "black")
  .attr("opacity", 0.7);

g.selectAll(".lo-label")
  .data(medians)
  .join("text")
  .attr("x", -5)
  .attr("y", d => y(d.name) + y.bandwidth() / 2)
  .attr("text-anchor", "end")
  .attr("dominant-baseline", "middle")
  .attr("font-size", 10)
  .attr("fill", "black")
  .text(d => d.lo);

g.selectAll(".hi-label")
  .data(medians)
  .join("text")
  .attr("x", width + 5)
  .attr("y", d => y(d.name) + y.bandwidth() / 2)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "middle")
  .attr("font-size", 10)
  .attr("fill", "black")
  .text(d => d.hi);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).tickValues([1, 2, 3, 4, 5]));

g.append("g")
  .attr("transform", `translate(-50,0)`)
  .call(d3.axisLeft(y).tickSize(0))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll("text").attr("font-weight", "bold").attr("font-size", 10));

const legend = svg.append("g")
  .attr("transform", `translate(${margin.left + width + 30},${margin.top + 10})`);
legend.append("text").attr("font-size", 10).attr("font-weight", "bold").text("Number of Ratings");
const legendSizes = [1, 5, 10];
legendSizes.forEach((s, i) => {
  const r = Math.sqrt(sizeScale(s) / Math.PI);
  legend.append("circle")
    .attr("cx", 10).attr("cy", 25 + i * 25)
    .attr("r", r).attr("fill", "#6EB4FD");
  legend.append("text")
    .attr("x", 25).attr("y", 25 + i * 25)
    .attr("dominant-baseline", "middle")
    .attr("font-size", 10).text(s);
});
