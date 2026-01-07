// Dimensions and margins
const width = 600;
const height = 320;
const margin = { top: 70, right: 30, bottom: 70, left: 70 };

// Create SVG
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Data
const data = [
  { date: "2019-01-04", value: 9610000 },
  { date: "2019-01-11", value: 9550000 },
  { date: "2019-01-18", value: 9620000 },
  { date: "2019-01-25", value: 9730000 },
  { date: "2019-02-01", value: 9400000 },
  { date: "2019-02-08", value: 9450000 },
  { date: "2019-02-15", value: 9440000 },
  { date: "2019-02-22", value: 9360000 },
  { date: "2019-03-01", value: 9470000 },
  { date: "2019-03-08", value: 9410000 },
  { date: "2019-03-15", value: 9440000 },
  { date: "2019-03-22", value: 9440000 },
  { date: "2019-03-29", value: 9400000 },
  { date: "2019-04-05", value: 9560000 },
  { date: "2019-04-12", value: 9580000 },
  { date: "2019-04-19", value: 9530000 },
  { date: "2019-04-26", value: 9700000 },
  { date: "2019-05-03", value: 9570000 },
  { date: "2019-05-10", value: 9630000 },
  { date: "2019-05-17", value: 9540000 },
  { date: "2019-05-24", value: 9640000 },
  { date: "2019-05-31", value: 9550000 },
  { date: "2019-06-07", value: 9560000 },
  { date: "2019-06-14", value: 9620000 },
  { date: "2019-06-21", value: 9710000 },
  { date: "2019-06-28", value: 9640000 },
  { date: "2019-07-05", value: 9700000 },
  { date: "2019-07-12", value: 9560000 },
  { date: "2019-07-19", value: 9660000 },
  { date: "2019-07-26", value: 9560000 },
  { date: "2019-08-02", value: 9640000 },
  { date: "2019-08-09", value: 9610000 },
  { date: "2019-08-16", value: 9520000 },
  { date: "2019-08-23", value: 9600000 },
  { date: "2019-08-30", value: 9600000 },
  { date: "2019-09-06", value: 9550000 },
  { date: "2019-09-13", value: 9580000 },
  { date: "2019-09-20", value: 9640000 },
  { date: "2019-09-27", value: 9610000 },
  { date: "2019-10-04", value: 9580000 },
  { date: "2019-10-11", value: 9600000 },
  { date: "2019-10-18", value: 9710000 },
  { date: "2019-10-25", value: 9620000 },
  { date: "2019-11-01", value: 9640000 },
  { date: "2019-11-08", value: 9590000 },
  { date: "2019-11-15", value: 9550000 },
  { date: "2019-11-22", value: 9580000 },
  { date: "2019-11-29", value: 9520000 },
  { date: "2019-12-06", value: 9590000 },
  { date: "2019-12-13", value: 9460000 },
  { date: "2019-12-20", value: 9510000 },
  { date: "2019-12-27", value: 9460000 },
  { date: "2020-01-03", value: 9500000 },
  { date: "2020-01-10", value: 9360000 },
  { date: "2020-01-17", value: 9420000 },
  { date: "2020-01-24", value: 9360000 },
  { date: "2020-01-31", value: 9330000 },
  { date: "2020-02-07", value: 9370000 },
  { date: "2020-02-14", value: 9290000 },
  { date: "2020-02-21", value: 9260000 },
  { date: "2020-02-28", value: 9190000 },
  { date: "2020-03-06", value: 9720000 },
  { date: "2020-03-13", value: 8440000 },
  { date: "2020-03-20", value: 7210000 },
  { date: "2020-03-27", value: 6140000 },
  { date: "2020-04-03", value: 5460000 },
  { date: "2020-04-10", value: 4930000 },
  { date: "2020-04-17", value: 5360000 },
  { date: "2020-04-24", value: 5660000 },
  { date: "2020-05-01", value: 5970000 },
  { date: "2020-05-08", value: 6350000 },
  { date: "2020-05-15", value: 6640000 },
  { date: "2020-05-22", value: 6950000 },
  { date: "2020-05-29", value: 7130000 },
  { date: "2020-06-05", value: 7410000 },
  { date: "2020-06-12", value: 7560000 },
  { date: "2020-06-19", value: 7760000 },
  { date: "2020-06-26", value: 7900000 },
  { date: "2020-07-03", value: 8100000 },
  { date: "2020-07-10", value: 7840000 },
  { date: "2020-07-17", value: 7920000 },
  { date: "2020-07-24", value: 8300000 },
  { date: "2020-07-31", value: 8800000 }
];

// Parse dates
const parseDate = d3.timeParse("%Y-%m-%d");
data.forEach(d => (d.date = parseDate(d.date)));

// Scales
const x = d3
  .scaleTime()
  .domain(d3.extent(data, d => d.date))
  .range([0, width]);

const y = d3
  .scaleLinear()
  .domain([0, 10000000])
  .range([height, 0]);

// Y axis with gridlines
g.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([0, 5000000, 10000000])
      .tickSize(0)
      .tickFormat(d =>
        d === 0 ? "0" : d === 5000000 ? "5 million" : "10 million"
      )
  )
  .call(g => g.select(".domain").remove())
  .call(g =>
    g
      .selectAll(".tick")
      .append("line")
      .attr("x2", width)
      .attr("stroke", "#d9d9d9")
  );

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(x)
      .tickValues([
        new Date("2019-01-01"),
        new Date("2020-03-01"),
        new Date("2020-07-01")
      ])
      .tickSize(0)
      .tickFormat(d =>
        d.getFullYear() === 2019
          ? "Jan. 2019"
          : d.getMonth() === 2
          ? "Mar. '20"
          : "July 2020"
      )
  )
  .call(g => g.select(".domain").attr("stroke", "#777777"));

// Line
g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#1f5f78")
  .attr("stroke-width", 3)
  .attr("d", d3.line().x(d => x(d.date)).y(d => y(d.value)));

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 30)
  .attr("font-size", 20)
  .attr("font-weight", "bold")
  .attr("font-family", "sans-serif")
  .text("Gas usage for cars and trucks is over 80 percent recovered");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 55)
  .attr("font-size", 13)
  .attr("font-family", "sans-serif")
  .text("Finished motor gasoline product supplied in the U.S. (barrels per day).");

// Footer (source + credit only)
svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 62)
  .attr("font-size", 12)
  .attr("font-family", "sans-serif")
  .attr("fill", "#555")
  .text("Source: Energy Information Administration");

svg.append("text")
  .attr("x", width + margin.left)
  .attr("y", height + margin.top + 62)
  .attr("font-size", 12)
  .attr("font-family", "sans-serif")
  .attr("fill", "#555")
  .attr("text-anchor", "end")
  .text("HEATHER LONG/THE WASHINGTON POST");

