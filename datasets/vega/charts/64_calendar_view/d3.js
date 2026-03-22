const step = 16;
const monthOffset = 10;
const yearGap = 15;
const margin = { top: 50, right: 20, bottom: 10, left: 80 };
const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri"];

const svg = d3.select("body").append("svg")
  .style("background", "white");

(async () => {
  const rawData = await d3.csv("../../data/sp500-2000.csv", d => ({
    date: new Date(d.date),
    close: +d.close
  }));

  rawData.sort((a, b) => a.date - b.date);

  const data = rawData.map((d, i) => {
    const prev = i > 0 ? rawData[i - 1].close : null;
    return {
      date: d.date,
      value: prev ? (d.close - prev) / prev : 0,
      year: d.date.getFullYear(),
      dayOfWeek: d.date.getDay(),
      weekOfYear: d3.timeMonday.count(new Date(d.date.getFullYear(), 0, 1), d.date),
      month: d.date.getMonth()
    };
  }).filter(d => d.dayOfWeek >= 1 && d.dayOfWeek <= 5);

  const years = [...new Set(data.map(d => d.year))].sort((a, b) => b - a);
  const calWidth = step * 53 + monthOffset * 12;
  const totalHeight = margin.top + years.length * (step * 5 + yearGap);

  svg.attr("width", calWidth + margin.left + margin.right)
    .attr("height", totalHeight);

  const color = d3.scaleDiverging(d3.interpolatePiYG)
    .domain([-0.06, 0, 0.06])
    .clamp(true);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "cal-grad")
    .attr("x1", "0%").attr("x2", "100%");

  for (let t = 0; t <= 1; t += 0.01) {
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", d3.interpolatePiYG(t));
  }

  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left}, 10)`);

  legendG.append("text")
    .attr("x", -10).attr("y", 8)
    .attr("text-anchor", "end")
    .attr("font-size", 12)
    .text("Daily Change, S&P 500");

  legendG.append("rect")
    .attr("width", 250).attr("height", 10)
    .style("fill", "url(#cal-grad)");

  const legendTicks = [-0.06, -0.03, 0, 0.03, 0.06];
  legendTicks.forEach(v => {
    legendG.append("text")
      .attr("x", ((v + 0.06) / 0.12) * 250)
      .attr("y", 22)
      .attr("text-anchor", "middle")
      .attr("font-size", 9)
      .text(d3.format("+.0%")(v));
  });

  years.forEach((year, yi) => {
    const yearData = data.filter(d => d.year === year);
    const yOff = margin.top + yi * (step * 5 + yearGap);
    const yearG = svg.append("g")
      .attr("transform", `translate(${margin.left}, ${yOff})`);

    yearG.append("text")
      .attr("x", -8).attr("y", -2)
      .attr("text-anchor", "end")
      .attr("font-size", 10)
      .attr("font-weight", "bold")
      .text(year);

    dayLabels.forEach((label, i) => {
      yearG.append("text")
        .attr("x", -8)
        .attr("y", i * step + step / 2 + 3)
        .attr("text-anchor", "end")
        .attr("font-size", 10)
        .text(label);
    });

    if (yi === 0) {
      for (let m = 0; m < 12; m++) {
        const firstDay = new Date(year, m, 1);
        const wk = d3.timeMonday.count(new Date(year, 0, 1), firstDay);
        yearG.append("text")
          .attr("x", wk * step + m * monthOffset)
          .attr("y", -5)
          .attr("text-anchor", "start")
          .attr("font-size", 10)
          .text(d3.timeFormat("%b")(firstDay));
      }
    }

    yearG.selectAll(".day")
      .data(yearData)
      .join("rect")
      .attr("class", "day")
      .attr("x", d => d.weekOfYear * step + d.month * monthOffset)
      .attr("y", d => (d.dayOfWeek - 1) * step)
      .attr("width", step - 1)
      .attr("height", step - 1)
      .attr("rx", 2)
      .attr("fill", d => color(d.value));
  });
})();
