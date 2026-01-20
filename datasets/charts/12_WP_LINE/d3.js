// D3.js (v6+). Assumes d3 is already loaded on the page.

const data = [
  { date: "2015-01-01", fatalities: 635, airstrikes: -652 },
  { date: "2015-02-01", fatalities: 558, airstrikes: -633 },
  { date: "2015-03-01", fatalities: 553, airstrikes: -776 },
  { date: "2015-04-01", fatalities: 698, airstrikes: -688 },
  { date: "2015-05-01", fatalities: 705, airstrikes: -708 },
  { date: "2015-06-01", fatalities: 614, airstrikes: -865 },
  { date: "2015-07-01", fatalities: 653, airstrikes: -740 },
  { date: "2015-08-01", fatalities: 466, airstrikes: -915 },
  { date: "2015-09-01", fatalities: 975, airstrikes: -695 },
  { date: "2015-10-01", fatalities: 611, airstrikes: -741 },
  { date: "2015-11-01", fatalities: 320, airstrikes: -655 },
  { date: "2015-12-01", fatalities: 300, airstrikes: -604 },

  { date: "2016-01-01", fatalities: 313, airstrikes: -526 },
  { date: "2016-02-01", fatalities: 279, airstrikes: -533 },
  { date: "2016-03-01", fatalities: 239, airstrikes: -560 },
  { date: "2016-04-01", fatalities: 75, airstrikes: -557 },
  { date: "2016-05-01", fatalities: 112, airstrikes: -473 },
  { date: "2016-06-01", fatalities: 66, airstrikes: -459 },
  { date: "2016-07-01", fatalities: 111, airstrikes: -439 },
  { date: "2016-08-01", fatalities: 506, airstrikes: -631 },
  { date: "2016-09-01", fatalities: 385, airstrikes: -610 },
  { date: "2016-10-01", fatalities: 349, airstrikes: -672 },
  { date: "2016-11-01", fatalities: 251, airstrikes: -602 },
  { date: "2016-12-01", fatalities: 188, airstrikes: -542 },

  { date: "2017-01-01", fatalities: 295, airstrikes: -498 },
  { date: "2017-02-01", fatalities: 123, airstrikes: -462 },
  { date: "2017-03-01", fatalities: 141, airstrikes: -474 },
  { date: "2017-04-01", fatalities: 166, airstrikes: -418 },
  { date: "2017-05-01", fatalities: 160, airstrikes: -424 },
  { date: "2017-06-01", fatalities: 172, airstrikes: -361 },
  { date: "2017-07-01", fatalities: 172, airstrikes: -451 },
  { date: "2017-08-01", fatalities: 141, airstrikes: -392 },
  { date: "2017-09-01", fatalities: 150, airstrikes: -331 },
  { date: "2017-10-01", fatalities: 129, airstrikes: -382 },
  { date: "2017-11-01", fatalities: 159, airstrikes: -333 },
  { date: "2017-12-01", fatalities: 171, airstrikes: -449 },

  { date: "2018-01-01", fatalities: 290, airstrikes: -339 },
  { date: "2018-02-01", fatalities: 603, airstrikes: -401 },
  { date: "2018-03-01", fatalities: 396, airstrikes: -360 },
  { date: "2018-04-01", fatalities: 265, airstrikes: -313 },
  { date: "2018-05-01", fatalities: 339, airstrikes: -444 },
  { date: "2018-06-01", fatalities: 579, airstrikes: -322 },
  { date: "2018-07-01", fatalities: 318, airstrikes: -351 },
  { date: "2018-08-01", fatalities: 283, airstrikes: -292 },
  { date: "2018-09-01", fatalities: 399, airstrikes: -297 },
  { date: "2018-10-01", fatalities: 257, airstrikes: -278 },
  { date: "2018-11-01", fatalities: 468, airstrikes: -310 },
  { date: "2018-12-01", fatalities: 330, airstrikes: -271 },

  { date: "2019-01-01", fatalities: 276, airstrikes: -249 },
  { date: "2019-02-01", fatalities: 207, airstrikes: -277 },
  { date: "2019-03-01", fatalities: 203, airstrikes: -219 },
  { date: "2019-04-01", fatalities: 223, airstrikes: -245 },
  { date: "2019-05-01", fatalities: 259, airstrikes: -286 },
  { date: "2019-06-01", fatalities: 282, airstrikes: -330 },
  { date: "2019-07-01", fatalities: 307, airstrikes: -315 },
  { date: "2019-08-01", fatalities: 446, airstrikes: -268 },
  { date: "2019-09-01", fatalities: 192, airstrikes: -258 },
  { date: "2019-10-01", fatalities: 164, airstrikes: -217 },
  { date: "2019-11-01", fatalities: 205, airstrikes: -257 },
  { date: "2019-12-01", fatalities: 200, airstrikes: -245 },

  { date: "2020-01-01", fatalities: 158, airstrikes: -296 },
  { date: "2020-02-01", fatalities: 193, airstrikes: -285 },
  { date: "2020-03-01", fatalities: 191, airstrikes: -306 },
  { date: "2020-04-01", fatalities: 152, airstrikes: -241 },
  { date: "2020-05-01", fatalities: 211, airstrikes: -279 },
  { date: "2020-06-01", fatalities: 162, airstrikes: -246 },
  { date: "2020-07-01", fatalities: 150, airstrikes: -257 },
  { date: "2020-08-01", fatalities: 175, airstrikes: -243 },
  { date: "2020-09-01", fatalities: 187, airstrikes: -235 },
  { date: "2020-10-01", fatalities: 137, airstrikes: -251 },
  { date: "2020-11-01", fatalities: 130, airstrikes: -269 },
  { date: "2020-12-01", fatalities: 172, airstrikes: -254 },

  { date: "2021-01-01", fatalities: 169, airstrikes: -298 },
  { date: "2021-02-01", fatalities: 156, airstrikes: -249 },
  { date: "2021-03-01", fatalities: 212, airstrikes: -261 },
  { date: "2021-04-01", fatalities: 206, airstrikes: -275 },
  { date: "2021-05-01", fatalities: 159, airstrikes: -236 },
  { date: "2021-06-01", fatalities: 149, airstrikes: -256 },
  { date: "2021-07-01", fatalities: 176, airstrikes: -286 },
  { date: "2021-08-01", fatalities: 139, airstrikes: -300 },
  { date: "2021-09-01", fatalities: 164, airstrikes: -272 },
  { date: "2021-10-01", fatalities: 150, airstrikes: -282 },
  { date: "2021-11-01", fatalities: 169, airstrikes: -314 },
  { date: "2021-12-01", fatalities: 152, airstrikes: -290 },

  { date: "2022-01-01", fatalities: 185, airstrikes: -260 },
  { date: "2022-02-01", fatalities: 168, airstrikes: -271 },
  { date: "2022-03-01", fatalities: 389, airstrikes: -301 },
  { date: "2022-04-01", fatalities: 707, airstrikes: -351 },
  { date: "2022-05-01", fatalities: 652, airstrikes: -334 },
  { date: "2022-06-01", fatalities: 613, airstrikes: -404 },
  { date: "2022-07-01", fatalities: 512, airstrikes: -462 },
  { date: "2022-08-01", fatalities: 350, airstrikes: -408 },
  { date: "2022-09-01", fatalities: 270, airstrikes: -377 },
  { date: "2022-10-01", fatalities: 245, airstrikes: -353 },
  { date: "2022-11-01", fatalities: 174, airstrikes: -251 },
  { date: "2022-12-01", fatalities: 190, airstrikes: -225 }
];

const W = 640, H = 420;
const margin = { top: 55, right: 24, bottom: 44, left: 58 };
const width = W - margin.left - margin.right;
const height = H - margin.top - margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", W)
  .attr("height", H)
  .style("background", "white");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 28)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "18px")
  .style("font-weight", "700")
  .text("Fatalities resulting from airstrikes throughout the war in Yemen");

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3
  .scaleBand()
  .domain(data.map(d => d.date))
  .range([0, width])
  .paddingInner(0.22)
  .paddingOuter(0.04);

const y = d3.scaleLinear().domain([-1000, 1000]).range([height, 0]);

const yTickValues = [-1000, -500, 0, 500, 1000];
const fmtComma = d3.format(",");

// gridlines
g.append("g")
  .selectAll("line.grid")
  .data(yTickValues)
  .enter()
  .append("line")
  .attr("class", "grid")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", d => y(d))
  .attr("y2", d => y(d))
  .attr("stroke", "#d9d9d9")
  .attr("stroke-width", 1);

// y labels (left)
g.append("g")
  .selectAll("text.ylabel")
  .data(yTickValues)
  .enter()
  .append("text")
  .attr("class", "ylabel")
  .attr("x", -10)
  .attr("y", d => y(d))
  .attr("dy", "0.32em")
  .attr("text-anchor", "end")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .text(d => (d === 0 ? "0" : fmtComma(Math.abs(d))));

// baseline at 0
g.append("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", y(0))
  .attr("y2", y(0))
  .attr("stroke", "#3a3a3a")
  .attr("stroke-width", 1);

// bars: fatalities (up)
g.append("g")
  .selectAll("rect.fatal")
  .data(data)
  .enter()
  .append("rect")
  .attr("class", "fatal")
  .attr("x", d => x(d.date))
  .attr("width", x.bandwidth())
  .attr("y", d => y(Math.max(0, d.fatalities)))
  .attr("height", d => Math.max(0, y(0) - y(d.fatalities)))
  .attr("fill", "#d74a3a");

// bars: airstrikes (down; values already negative)
g.append("g")
  .selectAll("rect.air")
  .data(data)
  .enter()
  .append("rect")
  .attr("class", "air")
  .attr("x", d => x(d.date))
  .attr("width", x.bandwidth())
  .attr("y", y(0))
  .attr("height", d => Math.max(0, y(d.airstrikes) - y(0)))
  .attr("fill", "#9c9c9c");

// series labels (not event annotations)
const midDate = "2019-07-01";
g.append("text")
  .attr("x", x(midDate) + x.bandwidth() / 2)
  .attr("y", y(520))
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("font-weight", "700")
  .attr("fill", "#d74a3a")
  .text("FATALITIES");

g.append("text")
  .attr("x", x(midDate) + x.bandwidth() / 2)
  .attr("y", y(-520))
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("font-weight", "700")
  .attr("fill", "#9c9c9c")
  .text("AIRSTRIKES");

// year labels near the baseline
const firstDate = data[0].date;
const lastDate = data[data.length - 1].date;

g.append("text")
  .attr("x", x(firstDate))
  .attr("y", y(0) + 14)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .attr("fill", "#3a3a3a")
  .text("2015");

g.append("text")
  .attr("x", x(lastDate) + x.bandwidth())
  .attr("y", y(0) + 14)
  .attr("text-anchor", "end")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .attr("fill", "#3a3a3a")
  .text("2022");

