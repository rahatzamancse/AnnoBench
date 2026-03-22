const width = 800;
const height = 500;
const padding = 5;
const margin = { top: 35, right: 100, bottom: 40, left: 90 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

svg.append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", 22)
  .attr("text-anchor", "middle")
  .attr("font-size", 16)
  .attr("font-weight", "bold")
  .text("Seattle Annual Temperatures");

(async () => {
  const rawData = await d3.csv("../../data/seattle-weather-hourly-normals.csv", d => ({
    date: new Date(d.date),
    temperature: +d.temperature
  }));

  const data = rawData.map(d => ({
    ...d,
    hour: d.date.getUTCHours(),
    day: new Date(Date.UTC(d.date.getUTCFullYear(), d.date.getUTCMonth(), d.date.getUTCDate()))
  }));

  const hourOrder = [6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2,3,4,5];

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.day))
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(hourOrder)
    .range([0, height]);

  const [tMin, tMax] = d3.extent(data, d => d.temperature);
  const color = d3.scaleSequential(d3.interpolateViridis)
    .domain([Math.floor(tMin), Math.ceil(tMax)]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickFormat(d3.utcFormat("%b")))
    .call(g => g.select(".domain").remove());

  g.append("text")
    .attr("x", width / 2).attr("y", height + 35)
    .attr("text-anchor", "middle").attr("font-size", 11).text("Month");

  function hourLabel(h) {
    if (h === 0) return "Midnight";
    if (h === 12) return "Noon";
    return h < 12 ? h + ":00 am" : (h - 12) + ":00 pm";
  }

  g.append("g")
    .call(d3.axisLeft(y).tickFormat(hourLabel))
    .call(g => g.select(".domain").remove());

  g.append("text").attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -75)
    .attr("text-anchor", "middle").attr("font-size", 11).text("Hour");

  g.selectAll(".cell")
    .data(data)
    .join("rect")
    .attr("class", "cell")
    .attr("x", d => x(d.day))
    .attr("y", d => y(d.hour))
    .attr("width", 5)
    .attr("height", y.bandwidth())
    .attr("fill", d => color(d.temperature));

  const legendHeight = height - 16;
  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "viridis-grad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  for (let t = 0; t <= 1; t += 0.01) {
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", d3.interpolateViridis(t));
  }

  const legendG = g.append("g").attr("transform", `translate(${width + 20}, 8)`);

  legendG.append("rect")
    .attr("width", 15)
    .attr("height", legendHeight)
    .style("fill", "url(#viridis-grad)");

  const legendScale = d3.scaleLinear()
    .domain(color.domain())
    .range([legendHeight, 0]);

  legendG.append("g")
    .attr("transform", "translate(15, 0)")
    .call(d3.axisRight(legendScale).ticks(5));

  legendG.append("text")
    .attr("x", 0).attr("y", -6)
    .attr("font-size", 12)
    .text("Avg. Temp (°C)");
})();
