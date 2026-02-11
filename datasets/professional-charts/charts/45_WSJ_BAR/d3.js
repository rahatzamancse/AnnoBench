// D3.js recreation of the given Vega chart (U.S. recessions timeline)
// Assumes d3 is already loaded in the page (e.g., d3.v7+)

(function () {
  const width = 718;
  const height = 352;

  const padLeft = 50;
  const padRight = 20;
  const padTop = 46;
  const padBottom = 58;

  const yAxis = height - padBottom; // 294
  const plotY0 = padTop;
  const plotY1 = yAxis;

  const axisStroke = "#6a6a6a";
  const axisLabel = "#4a4a4a";
  const recessionFill = "#d6bf6a";

  const parseDate = d3.timeParse("%Y-%m-%d");

  const recessions = [
    { start: "1857-06", end: "1858-12" },
    { start: "1860-10", end: "1861-06" },
    { start: "1865-04", end: "1867-12" },
    { start: "1869-06", end: "1870-12" },
    { start: "1873-10", end: "1879-03" },
    { start: "1882-03", end: "1885-05" },
    { start: "1887-03", end: "1888-04" },
    { start: "1890-07", end: "1891-05" },
    { start: "1893-01", end: "1894-06" },
    { start: "1895-12", end: "1897-06" },
    { start: "1899-06", end: "1900-12" },
    { start: "1902-09", end: "1904-08" },
    { start: "1907-05", end: "1908-06" },
    { start: "1910-01", end: "1912-01" },
    { start: "1913-01", end: "1914-12" },
    { start: "1918-08", end: "1919-03" },
    { start: "1920-01", end: "1921-07" },
    { start: "1923-05", end: "1924-07" },
    { start: "1926-10", end: "1927-11" },
    { start: "1929-08", end: "1933-03" },
    { start: "1937-05", end: "1938-06" },
    { start: "1945-02", end: "1945-10" },
    { start: "1948-11", end: "1949-10" },
    { start: "1953-07", end: "1954-05" },
    { start: "1957-08", end: "1958-04" },
    { start: "1960-04", end: "1961-02" },
    { start: "1969-12", end: "1970-11" },
    { start: "1973-11", end: "1975-03" },
    { start: "1980-01", end: "1980-07" },
    { start: "1981-07", end: "1982-11" },
    { start: "1990-07", end: "1991-03" },
    { start: "2001-03", end: "2001-11" },
    { start: "2007-12", end: "2009-06" },
    { start: "2020-02", end: "2020-04" }
  ].map(d => ({
    startDate: parseDate(d.start + "-01"),
    endDate: parseDate(d.end + "-01")
  }));

  const tickDates = [
    "1860-01-01",
    "1870-01-01",
    "1880-01-01",
    "1890-01-01",
    "1900-01-01",
    "1910-01-01",
    "1920-01-01",
    "1930-01-01",
    "1940-01-01",
    "1950-01-01",
    "1960-01-01",
    "1970-01-01",
    "1980-01-01",
    "1990-01-01",
    "2000-01-01",
    "2010-01-01",
    "2020-01-01"
  ].map(parseDate);

  const formatTick = (d) => {
    const y = d.getFullYear();
    if (y % 100 === 0) return String(y);
    return "'" + String(y).slice(-2);
  };

  const x = d3.scaleTime()
    .domain([parseDate("1856-01-01"), parseDate("2021-01-01")])
    .range([padLeft, width - padRight]);

  const svg = d3.select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("background", "white");

  // Recession bands
  svg.append("g")
    .selectAll("rect")
    .data(recessions)
    .join("rect")
    .attr("x", d => x(d.startDate))
    .attr("y", plotY0)
    .attr("width", d => Math.max(0, x(d.endDate) - x(d.startDate)))
    .attr("height", plotY1 - plotY0)
    .attr("fill", recessionFill);

  // X-axis baseline
  svg.append("line")
    .attr("x1", padLeft)
    .attr("x2", width - padRight)
    .attr("y1", yAxis)
    .attr("y2", yAxis)
    .attr("stroke", axisStroke)
    .attr("stroke-width", 1);

  // X ticks aligned with labels
  const tickSize = 6;
  svg.append("g")
    .selectAll("line")
    .data(tickDates)
    .join("line")
    .attr("x1", d => x(d))
    .attr("x2", d => x(d))
    .attr("y1", yAxis)
    .attr("y2", yAxis + tickSize)
    .attr("stroke", axisStroke)
    .attr("stroke-width", 1);

  // X tick labels
  const labelPadding = 6;
  svg.append("g")
    .selectAll("text")
    .data(tickDates)
    .join("text")
    .attr("x", d => x(d))
    .attr("y", yAxis + tickSize + labelPadding)
    .attr("fill", axisLabel)
    .attr("font-family", "sans-serif")
    .attr("font-size", 12)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "hanging")
    .text(d => formatTick(d));

  // Title
  svg.append("text")
    .attr("x", padLeft)
    .attr("y", 22)
    .attr("fill", "#222222")
    .attr("font-family", "sans-serif")
    .attr("font-size", 14)
    .attr("font-weight", "bold")
    .attr("text-anchor", "start")
    .attr("dominant-baseline", "hanging")
    .text("U.S. recessions");

  // Source
  svg.append("text")
    .attr("x", padLeft)
    .attr("y", height - 16)
    .attr("fill", "#6a6a6a")
    .attr("font-family", "sans-serif")
    .attr("font-size", 12)
    .attr("text-anchor", "start")
    .attr("dominant-baseline", "alphabetic")
    .text("Source: Federal Reserve Bank of St. Louis");
})();

