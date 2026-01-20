// Dimensions and margins
const width = 530;
const height = 475;
const margin = { top: 45, right: 20, bottom: 55, left: 60 };

// Append SVG
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

// Main chart group
const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Data (values in thousands)
const data = [
  { date: "2020-02-01", k: 0 },
  { date: "2020-02-15", k: 0 },
  { date: "2020-03-01", k: 0.2 },
  { date: "2020-03-10", k: 1.0 },
  { date: "2020-03-20", k: 8.0 },
  { date: "2020-03-30", k: 22.0 },
  { date: "2020-04-10", k: 28.0 },
  { date: "2020-04-20", k: 27.0 },
  { date: "2020-04-30", k: 24.0 },
  { date: "2020-05-10", k: 21.0 },
  { date: "2020-05-20", k: 19.0 },
  { date: "2020-05-31", k: 18.0 },
  { date: "2020-06-10", k: 18.0 },
  { date: "2020-06-20", k: 21.0 },
  { date: "2020-06-30", k: 30.0 },
  { date: "2020-07-10", k: 50.0 },
  { date: "2020-07-20", k: 63.0 },
  { date: "2020-07-31", k: 60.0 },
  { date: "2020-08-10", k: 50.0 },
  { date: "2020-08-20", k: 42.0 },
  { date: "2020-08-31", k: 36.0 },
  { date: "2020-09-10", k: 33.0 },
  { date: "2020-09-20", k: 38.0 },
  { date: "2020-09-30", k: 37.0 },
  { date: "2020-10-10", k: 40.0 },
  { date: "2020-10-20", k: 48.0 },
  { date: "2020-10-31", k: 62.0 },
  { date: "2020-11-05", k: 75.0 },
  { date: "2020-11-10", k: 95.0 },
  { date: "2020-11-15", k: 130.0 },
  { date: "2020-11-20", k: 165.0 },
  { date: "2020-11-25", k: 170.0 }
].map(d => ({ date: new Date(d.date), k: d.k }));

// Scales
const x = d3
  .scaleTime()
  .domain(d3.extent(data, d => d.date))
  .range([0, width]);

const y = d3
  .scaleLinear()
  .domain([0, 200])
  .range([height, 0]);

// Y gridlines
g.append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([0, 25, 50, 75, 100, 125, 150, 175, 200])
      .tickSize(-width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#e6e6e6")
  .attr("stroke-width", 1);

g.selectAll(".domain").remove();

// Y axis
g.append("g")
  .call(
    d3
      .axisLeft(y)
      .tickValues([0, 25, 50, 75, 100, 125, 150, 175, 200])
      .tickFormat(d => (d === 200 ? "200 thousand" : d))
  )
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#4d4d4d");

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3
      .axisBottom(x)
      .tickValues(d3.timeMonth.range(new Date(2020, 1, 1), new Date(2020, 10, 1)))
      .tickFormat(d => {
        if (d.getMonth() === 1) return "Feb. 2020";
        const m = d3.timeFormat("%B")(d);
        return m === "August"
          ? "Aug."
          : m === "September"
          ? "Sept."
          : m === "October"
          ? "Oct."
          : m === "November"
          ? "Nov."
          : m;
      })
  )
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#4d4d4d");

// Line generator
const line = d3
  .line()
  .x(d => x(d.date))
  .y(d => y(d.k))
  .curve(d3.curveLinear);

// Line path
g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#f28e1c")
  .attr("stroke-width", 2)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round")
  .attr("d", line);

// Title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 25)
  .text("Daily Covid-19 cases in the U.S., 7-day rolling average")
  .style("font-family", "sans-serif")
  .style("font-size", "16px")
  .style("font-weight", "bold");

// Source
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 40)
  .text("Source: Johns Hopkins University")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#6b6b6b");

