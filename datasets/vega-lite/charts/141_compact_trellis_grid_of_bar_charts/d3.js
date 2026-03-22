const sourceData = [
  {a:"a1",b:"b1",c:"x",p:0.14},{a:"a1",b:"b1",c:"y",p:0.60},{a:"a1",b:"b1",c:"z",p:0.03},
  {a:"a1",b:"b2",c:"x",p:0.80},{a:"a1",b:"b2",c:"y",p:0.38},{a:"a1",b:"b2",c:"z",p:0.55},
  {a:"a1",b:"b3",c:"x",p:0.11},{a:"a1",b:"b3",c:"y",p:0.58},{a:"a1",b:"b3",c:"z",p:0.79},
  {a:"a2",b:"b1",c:"x",p:0.83},{a:"a2",b:"b1",c:"y",p:0.87},{a:"a2",b:"b1",c:"z",p:0.67},
  {a:"a2",b:"b2",c:"x",p:0.97},{a:"a2",b:"b2",c:"y",p:0.84},{a:"a2",b:"b2",c:"z",p:0.90},
  {a:"a2",b:"b3",c:"x",p:0.74},{a:"a2",b:"b3",c:"y",p:0.64},{a:"a2",b:"b3",c:"z",p:0.19},
  {a:"a3",b:"b1",c:"x",p:0.57},{a:"a3",b:"b1",c:"y",p:0.35},{a:"a3",b:"b1",c:"z",p:0.49},
  {a:"a3",b:"b2",c:"x",p:0.91},{a:"a3",b:"b2",c:"y",p:0.38},{a:"a3",b:"b2",c:"z",p:0.91},
  {a:"a3",b:"b3",c:"x",p:0.99},{a:"a3",b:"b3",c:"y",p:0.80},{a:"a3",b:"b3",c:"z",p:0.37}
];

const aValues = [...new Set(sourceData.map(d => d.a))].sort();
const bValues = [...new Set(sourceData.map(d => d.b))].sort();
const cValues = [...new Set(sourceData.map(d => d.c))].sort();

const category10 = ["#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd","#8c564b","#e377c2","#7f7f7f","#bcbd22","#17becf"];
const color = d3.scaleOrdinal().domain(cValues).range(category10);

const childWidth = 60;
const yStep = 8;
const childHeight = cValues.length * yStep;
const margin = { top: 40, right: 20, bottom: 60, left: 50 };
const cellPadding = 5;

const totalWidth = margin.left + bValues.length * childWidth + (bValues.length - 1) * cellPadding + margin.right;
const totalHeight = margin.top + aValues.length * childHeight + (aValues.length - 1) * cellPadding + margin.bottom;

const svg = d3.select("body").append("svg")
  .attr("width", totalWidth)
  .attr("height", totalHeight)
  .style("background", "white");

const stackedData = {};
aValues.forEach(a => {
  bValues.forEach(b => {
    const facet = sourceData.filter(d => d.a === a && d.b === b);
    let cumStart = 0;
    stackedData[`${a}-${b}`] = cValues.map(c => {
      const item = facet.find(d => d.c === c);
      const val = item ? item.p : 0;
      const row = { c, p: val, start: 0, end: val };
      return row;
    });
  });
});

const x = d3.scaleLinear()
  .domain([0, d3.max(sourceData, d => d.p)]).nice()
  .range([0, childWidth]);

const yScale = d3.scaleBand()
  .domain(cValues)
  .range([0, childHeight])
  .paddingInner(0.1)
  .paddingOuter(0.05);

svg.append("text")
  .attr("transform", `translate(${12},${margin.top + aValues.length * (childHeight + cellPadding) / 2}) rotate(-90)`)
  .attr("text-anchor", "middle")
  .attr("font-size", "11px")
  .attr("font-weight", "bold")
  .text("Factor A");

svg.append("text")
  .attr("x", margin.left + bValues.length * (childWidth + cellPadding) / 2)
  .attr("y", 14)
  .attr("text-anchor", "middle")
  .attr("font-size", "11px")
  .attr("font-weight", "bold")
  .text("Factor B");

bValues.forEach((b, ci) => {
  const xOff = margin.left + ci * (childWidth + cellPadding);
  svg.append("text")
    .attr("x", xOff + childWidth / 2).attr("y", margin.top - 6)
    .attr("text-anchor", "middle").attr("font-size", "10px").text(b);
});

aValues.forEach((a, ri) => {
  const yOff = margin.top + ri * (childHeight + cellPadding);
  svg.append("text")
    .attr("x", margin.left - 10).attr("y", yOff + childHeight / 2)
    .attr("text-anchor", "end").attr("font-size", "10px")
    .attr("dominant-baseline", "middle").text(a);

  bValues.forEach((b, ci) => {
    const xOff = margin.left + ci * (childWidth + cellPadding);
    const g = svg.append("g")
      .attr("transform", `translate(${xOff},${yOff})`);

    g.append("rect")
      .attr("width", childWidth).attr("height", childHeight)
      .attr("fill", "none").attr("stroke", "#ddd");

    g.append("g")
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)).tickSize(-childHeight).tickFormat(() => ""))
      .attr("transform", `translate(0,${childHeight})`)
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd").attr("transform", `translate(0,${-childHeight})`));

    const items = stackedData[`${a}-${b}`];
    g.selectAll(".bar")
      .data(items)
      .join("rect")
      .attr("x", 0)
      .attr("y", d => yScale(d.c))
      .attr("width", d => x(d.p))
      .attr("height", yScale.bandwidth())
      .attr("fill", d => color(d.c));

    if (ri === aValues.length - 1) {
      g.append("g")
        .attr("transform", `translate(0,${childHeight})`)
        .call(d3.axisBottom(x).ticks(2).tickFormat(d3.format("%")))
        .call(g => g.selectAll("text").style("font-size", "8px"));
    }
  });
});

const legend = svg.append("g")
  .attr("transform", `translate(${margin.left},${totalHeight - 20})`);
legend.append("text").attr("font-weight", "bold").attr("font-size", "10px").text("settings");
cValues.forEach((c, i) => {
  const item = legend.append("g").attr("transform", `translate(${60 + i * 50},0)`);
  item.append("rect").attr("width", 12).attr("height", 12).attr("y", -10).attr("fill", color(c));
  item.append("text").attr("x", 16).attr("font-size", "10px").text(c);
});
