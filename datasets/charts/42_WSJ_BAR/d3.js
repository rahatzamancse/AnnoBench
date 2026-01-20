// D3.js script to recreate the chart (no weekend shading, no annotations)

const data = [
  { date: "2020-05-26", value: 2 },
  { date: "2020-05-27", value: 5 },
  { date: "2020-05-28", value: 35 },
  { date: "2020-05-29", value: 92 },
  { date: "2020-05-30", value: 160 },
  { date: "2020-05-31", value: 182 },
  { date: "2020-06-01", value: 130 },
  { date: "2020-06-02", value: 156 },
  { date: "2020-06-03", value: 92 },
  { date: "2020-06-04", value: 36 },
  { date: "2020-06-05", value: 50 },
  { date: "2020-06-06", value: 95 },
  { date: "2020-06-07", value: 72 }
];

data.forEach(d => {
  d.date = new Date(d.date);
});

const width = 320;
const height = 280;

const margin = {
  top: 34,
  right: 10,
  bottom: 34,
  left: 44
};

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 18)
  .attr("text-anchor", "start")
  .attr("font-family", "sans-serif")
  .attr("font-size", 14)
  .attr("font-weight", "bold")
  .text("Estimated number of places with protests");

// Scales
const x = d3
  .scaleBand()
  .domain(data.map(d => d.date))
  .range([0, width])
  .paddingInner(0.25)
  .paddingOuter(0.1);

const y = d3
  .scaleLinear()
  .domain([0, 210])
  .range([height, 0]);

// Y axis with gridlines
g.append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([0, 50, 100, 150, 200])
      .tickSize(3)
  )
  .call(g => g.select(".domain").remove())
  .call(g =>
    g
      .selectAll(".tick line")
      .clone()
      .attr("x2", width)
      .attr("stroke", "#e6e6e6")
  )
  .selectAll("text")
  .attr("font-family", "sans-serif")
  .attr("font-size", 11)
  .attr("fill", "#333");

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3
      .axisBottom(x)
      .tickSize(3)
      .tickFormat(d => {
        const day = d.getDate();
        const isFirst = day === 1;
        return isFirst
          ? `${day}\n${d3.timeFormat("%B")(d)}`
          : `${day}`;
      })
  )
  .selectAll("text")
  .attr("font-family", "sans-serif")
  .attr("font-size", 11)
  .attr("fill", "#333");

// Bars
g.selectAll("rect")
  .data(data)
  .enter()
  .append("rect")
  .attr("x", d => x(d.date))
  .attr("y", d => y(d.value))
  .attr("width", x.bandwidth())
  .attr("height", d => height - y(d.value))
  .attr("fill", "#ffd21a");

