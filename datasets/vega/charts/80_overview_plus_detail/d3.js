const totalWidth = 720;
const totalHeight = 480;
const padding = 5;
const detailHeight = 390;
const overviewHeight = 70;
const overviewY = 430;
const margin = { top: 10, right: 10, bottom: 30, left: 50 };

const svg = d3.select("body").append("svg")
  .attr("width", totalWidth + margin.left + margin.right)
  .attr("height", totalHeight + margin.top + margin.bottom)
  .style("background", "white");

(async () => {
  const data = await d3.csv("../../data/sp500.csv", d => ({
    date: new Date(d.date),
    price: +d.price
  }));

  const xDomain = d3.extent(data, d => d.date);
  const yMax = d3.max(data, d => d.price);

  // --- DETAIL VIEW ---
  const detailG = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const xDetail = d3.scaleTime()
    .domain(xDomain)
    .range([0, totalWidth]);

  const yDetail = d3.scaleLinear()
    .domain([0, yMax]).nice()
    .range([detailHeight, 0]);

  detailG.append("g")
    .attr("transform", `translate(0,${detailHeight})`)
    .call(d3.axisBottom(xDetail));

  detailG.append("g")
    .call(d3.axisLeft(yDetail));

  detailG.append("clipPath")
    .attr("id", "detail-clip")
    .append("rect")
    .attr("width", totalWidth)
    .attr("height", detailHeight);

  detailG.append("path")
    .datum(data)
    .attr("clip-path", "url(#detail-clip)")
    .attr("fill", "steelblue")
    .attr("d", d3.area()
      .x(d => xDetail(d.date))
      .y0(detailHeight)
      .y1(d => yDetail(d.price)));

  // --- OVERVIEW VIEW ---
  const overviewG = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top + overviewY})`);

  const xOverview = d3.scaleTime()
    .domain(xDomain)
    .range([0, totalWidth]);

  const yOverview = d3.scaleLinear()
    .domain([0, yMax]).nice()
    .range([overviewHeight, 0]);

  overviewG.append("g")
    .attr("transform", `translate(0,${overviewHeight})`)
    .call(d3.axisBottom(xOverview));

  overviewG.append("path")
    .datum(data)
    .attr("fill", "steelblue")
    .attr("d", d3.area()
      .x(d => xOverview(d.date))
      .y0(overviewHeight)
      .y1(d => yOverview(d.price)));
})();
