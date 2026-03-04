(function () {
  const data = [
    { date: "1998-01-01", rank: 20 },
    { date: "1998-03-01", rank: 20 },
    { date: "1998-05-01", rank: 20 },
    { date: "1998-06-01", rank: 15 },
    { date: "1998-07-01", rank: 10 },
    { date: "1998-08-01", rank: 8 },
    { date: "1998-09-01", rank: 6 },
    { date: "1998-10-01", rank: 5 },
    { date: "1998-12-01", rank: 5 },
    { date: "1999-01-01", rank: 5 },
    { date: "1999-02-01", rank: 8 },
    { date: "1999-03-01", rank: 4 },
    { date: "1999-04-01", rank: 7 },
    { date: "1999-06-01", rank: 6 },
    { date: "1999-07-01", rank: 3 },
    { date: "1999-09-01", rank: 5 },
    { date: "1999-10-01", rank: 6 },
    { date: "1999-12-01", rank: 5 },
    { date: "2000-01-01", rank: 5 },
    { date: "2000-02-01", rank: 8 },
    { date: "2000-04-01", rank: 6 },
    { date: "2000-06-01", rank: 10 },
    { date: "2000-08-01", rank: 8 },
    { date: "2000-10-01", rank: 6 },
    { date: "2000-12-01", rank: 6 },
    { date: "2001-01-01", rank: 6 },
    { date: "2001-03-01", rank: 8 },
    { date: "2001-05-01", rank: 10 },
    { date: "2001-07-01", rank: 8 },
    { date: "2001-09-01", rank: 10 },
    { date: "2001-10-01", rank: 7 },
    { date: "2001-12-01", rank: 6 },
    { date: "2002-01-01", rank: 8 },
    { date: "2002-02-01", rank: 9 },
    { date: "2002-04-01", rank: 10 },
    { date: "2002-05-01", rank: 6 },
    { date: "2002-06-01", rank: 2 },
    { date: "2002-07-08", rank: 1 },
    { date: "2002-10-01", rank: 1 },
    { date: "2002-12-01", rank: 1 },
    { date: "2003-01-01", rank: 1 },
    { date: "2003-04-01", rank: 1 },
    { date: "2003-07-01", rank: 1 },
    { date: "2003-08-18", rank: 3 },
    { date: "2003-10-01", rank: 3 },
    { date: "2003-12-01", rank: 3 },
    { date: "2004-01-01", rank: 3 },
    { date: "2004-02-01", rank: 2 },
    { date: "2004-03-01", rank: 1 },
    { date: "2004-05-01", rank: 3 },
    { date: "2004-07-01", rank: 5 },
    { date: "2004-09-01", rank: 7 },
    { date: "2004-12-01", rank: 7 },
    { date: "2005-01-01", rank: 7 },
    { date: "2005-03-01", rank: 8 },
    { date: "2005-06-01", rank: 10 },
    { date: "2005-09-01", rank: 11 },
    { date: "2005-12-01", rank: 11 },
    { date: "2006-01-01", rank: 11 },
    { date: "2006-03-01", rank: 14 },
    { date: "2006-05-01", rank: 20 },
    { date: "2006-08-01", rank: 20 },
    { date: "2006-12-01", rank: 20 },
    { date: "2007-01-01", rank: 20 },
    { date: "2007-03-01", rank: 14 },
    { date: "2007-05-01", rank: 10 },
    { date: "2007-07-01", rank: 8 },
    { date: "2007-09-01", rank: 7 },
    { date: "2007-12-01", rank: 6 },
    { date: "2008-01-01", rank: 6 },
    { date: "2008-03-01", rank: 5 },
    { date: "2008-06-01", rank: 4 },
    { date: "2008-09-01", rank: 3 },
    { date: "2008-12-01", rank: 2 },
    { date: "2009-01-01", rank: 2 },
    { date: "2009-02-02", rank: 1 },
    { date: "2009-05-01", rank: 2 },
    { date: "2009-06-01", rank: 1 },
    { date: "2009-09-01", rank: 1 },
    { date: "2009-12-01", rank: 1 },
    { date: "2010-01-01", rank: 1 },
    { date: "2010-05-01", rank: 1 },
    { date: "2010-07-01", rank: 2 },
    { date: "2010-10-11", rank: 4 },
    { date: "2010-12-01", rank: 4 },
    { date: "2011-01-01", rank: 4 },
    { date: "2011-02-01", rank: 10 },
    { date: "2011-05-01", rank: 10 },
    { date: "2011-08-01", rank: 12 },
    { date: "2011-12-01", rank: 12 },
    { date: "2012-01-01", rank: 12 },
    { date: "2012-03-01", rank: 8 },
    { date: "2012-06-01", rank: 6 },
    { date: "2012-08-01", rank: 4 },
    { date: "2012-10-01", rank: 3 },
    { date: "2012-12-01", rank: 3 },
    { date: "2013-01-01", rank: 2 },
    { date: "2013-02-18", rank: 1 },
    { date: "2013-06-01", rank: 1 },
    { date: "2013-12-01", rank: 1 },
    { date: "2014-06-01", rank: 1 },
    { date: "2014-12-01", rank: 1 },
    { date: "2015-06-01", rank: 1 },
    { date: "2015-12-01", rank: 1 },
    { date: "2016-06-01", rank: 1 },
    { date: "2016-09-12", rank: 1 },
    { date: "2016-10-01", rank: 2 },
    { date: "2016-12-01", rank: 2 },
    { date: "2017-01-30", rank: 1 },
    { date: "2017-03-01", rank: 1 },
    { date: "2017-04-01", rank: 20 },
    { date: "2017-09-01", rank: 20 },
    { date: "2017-12-01", rank: 20 },
    { date: "2018-01-01", rank: 20 },
    { date: "2018-05-01", rank: 20 },
    { date: "2018-07-01", rank: 18 },
    { date: "2018-09-01", rank: 16 },
    { date: "2018-12-01", rank: 16 },
    { date: "2019-01-01", rank: 16 },
    { date: "2019-03-01", rank: 11 },
    { date: "2019-06-01", rank: 10 },
    { date: "2019-09-01", rank: 8 },
    { date: "2019-12-01", rank: 9 },
    { date: "2020-01-01", rank: 9 },
    { date: "2020-04-01", rank: 9 },
    { date: "2020-07-01", rank: 9 },
    { date: "2020-09-01", rank: 8 },
    { date: "2020-12-01", rank: 11 },
    { date: "2021-01-01", rank: 11 },
    { date: "2021-04-01", rank: 8 },
    { date: "2021-07-01", rank: 8 },
    { date: "2021-12-01", rank: 8 },
    { date: "2022-01-01", rank: 8 },
    { date: "2022-04-01", rank: 8 },
    { date: "2022-06-01", rank: 10 },
    { date: "2022-08-01", rank: 10 }
  ];

  const parseDate = d3.timeParse("%Y-%m-%d");
  data.forEach((d) => (d.date = parseDate(d.date)));

  const lineColor = "#335a8a";
  const highlightColor = "#e67832";
  const gridColor = "#e6e6e6";
  const axisColor = "#999999";
  const tickLabelColor = "#666666";

  const innerW = 660;
  const innerH = 260;
  const margin = { top: 40, right: 20, bottom: 36, left: 42 };
  const svgW = innerW + margin.left + margin.right;
  const svgH = innerH + margin.top + margin.bottom;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", svgW)
    .attr("height", svgH)
    .style("background", "white");

  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 22)
    .attr("text-anchor", "start")
    .style("font-family", "Helvetica, Arial, sans-serif")
    .style("font-size", "15px")
    .style("font-weight", "700")
    .style("fill", "#222")
    .text("Serena Williams\u2019s world ranking since 1998");

  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3
    .scaleTime()
    .domain([new Date(1998, 0, 1), new Date(2022, 8, 1)])
    .range([0, innerW]);

  const y = d3.scaleLinear().domain([1, 21]).range([0, innerH]);

  const yTicks = [1, 5, 10, 15, 20];
  g.append("g")
    .selectAll("line")
    .data(yTicks)
    .join("line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", (d) => y(d))
    .attr("y2", (d) => y(d))
    .attr("stroke", gridColor)
    .attr("stroke-width", 1);

  g.append("g")
    .selectAll("text")
    .data(yTicks)
    .join("text")
    .attr("x", -8)
    .attr("y", (d) => y(d))
    .attr("dy", "0.35em")
    .attr("text-anchor", "end")
    .attr("fill", tickLabelColor)
    .attr("font-size", 11)
    .attr("font-family", "Helvetica, Arial, sans-serif")
    .text((d) => (d === 1 ? "No. 1" : d));

  const years = d3.range(1998, 2023);
  g.append("g")
    .selectAll("text")
    .data(years)
    .join("text")
    .attr("x", (d) => x(new Date(d, 0, 1)))
    .attr("y", innerH + 18)
    .attr("text-anchor", "middle")
    .attr("fill", tickLabelColor)
    .attr("font-size", 11)
    .attr("font-family", "Helvetica, Arial, sans-serif")
    .text((d) => "\u2018" + String(d).slice(2));

  g.append("g")
    .selectAll("line")
    .data(years)
    .join("line")
    .attr("x1", (d) => x(new Date(d, 0, 1)))
    .attr("x2", (d) => x(new Date(d, 0, 1)))
    .attr("y1", innerH)
    .attr("y2", innerH + 4)
    .attr("stroke", tickLabelColor)
    .attr("stroke-width", 1);

  const line = d3
    .line()
    .x((d) => x(d.date))
    .y((d) => y(d.rank))
    .curve(d3.curveStepAfter);

  g.append("path")
    .datum(data)
    .attr("fill", "none")
    .attr("stroke", lineColor)
    .attr("stroke-width", 1.5)
    .attr("stroke-linejoin", "round")
    .attr("d", line);
})();
