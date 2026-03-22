const svg = d3.select("body").append("svg")
  .attr("width", 490)
  .attr("height", 450)
  .style("background", "white");

(async () => {
  const raw = await d3.csv("../../data/sp500.csv", d => ({
    date: new Date(d.date),
    price: +d.price
  }));

  const padding = 5, width = 480;
  const detailHeight = 300, overviewHeight = 60, gap = 20;
  const margin = { top: 10, right: 10, bottom: 30, left: 50 };
  const plotW = width - margin.left - margin.right;

  const dateExtent = d3.extent(raw, d => d.date);
  const priceMax = d3.max(raw, d => d.price);

  const gDetail = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + margin.top})`);

  const xD = d3.scaleTime().domain(dateExtent).range([0, plotW]);
  const yD = d3.scaleLinear().domain([0, priceMax]).nice().range([detailHeight, 0]);

  const areaD = d3.area()
    .defined(d => isFinite(d.price))
    .x(d => xD(d.date))
    .y0(detailHeight)
    .y1(d => yD(d.price));

  gDetail.append("path").datum(raw).attr("d", areaD).attr("fill", "#4c78a8");
  gDetail.append("g").attr("transform", `translate(0,${detailHeight})`).call(d3.axisBottom(xD).ticks(plotW / 40));
  gDetail.append("g").call(d3.axisLeft(yD).ticks(detailHeight / 40));
  gDetail.append("text").attr("transform", "rotate(-90)").attr("x", -detailHeight / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("price");

  const overviewY = margin.top + detailHeight + margin.bottom + gap;
  const gOver = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + overviewY})`);

  const xO = d3.scaleTime().domain(dateExtent).range([0, plotW]);
  const yO = d3.scaleLinear().domain([0, priceMax]).nice().range([overviewHeight, 0]);

  const areaO = d3.area()
    .defined(d => isFinite(d.price))
    .x(d => xO(d.date))
    .y0(overviewHeight)
    .y1(d => yO(d.price));

  gOver.append("path").datum(raw).attr("d", areaO).attr("fill", "#4c78a8");
  gOver.append("g").attr("transform", `translate(0,${overviewHeight})`).call(d3.axisBottom(xO).ticks(plotW / 40));
  gOver.append("g").call(d3.axisLeft(yO).ticks(3));
  gOver.append("text").attr("x", plotW / 2).attr("y", overviewHeight + 25).attr("text-anchor", "middle").attr("font-size", 11).text("date");
  gOver.append("text").attr("transform", "rotate(-90)").attr("x", -overviewHeight / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("price");
})();
