// Candlestick chart (static) — D3.js
// Assumptions:
// 1) Your HTML loads D3 globally (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)
// 2) You have an "aapl.csv" file next to the HTML (or adjust DATA_URL)
// 3) CSV columns: Date, Open, High, Low, Close (Yahoo-style)

(() => {
  const DATA_URL = "aapl.csv";
  const N_DAYS = 130;

  const width = 928;
  const height = 600;
  const marginTop = 20;
  const marginRight = 30;
  const marginBottom = 30;
  const marginLeft = 40;

  const parseDate =
    d3.utcParse("%Y-%m-%d") ||
    ((s) => new Date(s)); // fallback (rarely used)

  function row(d) {
    const dt =
      d.Date instanceof Date
        ? d.Date
        : parseDate(String(d.Date).trim()) || new Date(String(d.Date).trim());

    return {
      Date: dt,
      Open: +d.Open,
      High: +d.High,
      Low: +d.Low,
      Close: +d.Close
    };
  }

  d3.csv(DATA_URL, row)
    .then((data) => {
      data = data
        .filter((d) => d.Date instanceof Date && !Number.isNaN(+d.Date))
        .sort((a, b) => a.Date - b.Date);

      const ticker = data.slice(-N_DAYS);

      const domainDays = d3
        .utcDay
        .range(ticker.at(0).Date, +ticker.at(-1).Date + 1)
        .filter((d) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6);

      const x = d3
        .scaleBand()
        .domain(domainDays.map((d) => +d)) // numeric keys for exact matching
        .range([marginLeft, width - marginRight])
        .padding(0.2);

      const y = d3
        .scaleLog()
        .domain([d3.min(ticker, (d) => d.Low), d3.max(ticker, (d) => d.High)])
        .rangeRound([height - marginBottom, marginTop]);

      const svg = d3
        .select("body")
        .append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .style("width", "100%")
        .style("height", "auto");

      // X axis (Mondays only, skipping weekends)
      svg
        .append("g")
        .attr("transform", `translate(0,${height - marginBottom})`)
        .call(
          d3
            .axisBottom(x)
            .tickValues(
              d3.utcMonday
                .every(width > 720 ? 1 : 2)
                .range(ticker.at(0).Date, ticker.at(-1).Date)
                .map((d) => +d)
            )
            .tickFormat((t) => d3.utcFormat("%-m/%-d")(new Date(+t)))
        )
        .call((g) => g.select(".domain").remove());

      // Y axis (log with linear-style tick placement)
      svg
        .append("g")
        .attr("transform", `translate(${marginLeft},0)`)
        .call(
          d3
            .axisLeft(y)
            .tickFormat(d3.format("$~f"))
            .tickValues(d3.scaleLinear().domain(y.domain()).ticks())
        )
        .call((g) =>
          g
            .selectAll(".tick line")
            .clone()
            .attr("stroke-opacity", 0.2)
            .attr("x2", width - marginLeft - marginRight)
        )
        .call((g) => g.select(".domain").remove());

      // Candles
      const g = svg
        .append("g")
        .attr("stroke-linecap", "round")
        .attr("stroke", "black")
        .selectAll("g")
        .data(ticker)
        .join("g")
        .attr("transform", (d) => `translate(${x(+d.Date) ?? -9999},0)`);

      // Wick (low-high)
      g.append("line")
        .attr("y1", (d) => y(d.Low))
        .attr("y2", (d) => y(d.High));

      // Body (open-close)
      g.append("line")
        .attr("y1", (d) => y(d.Open))
        .attr("y2", (d) => y(d.Close))
        .attr("stroke-width", x.bandwidth())
        .attr("stroke", (d) =>
          d.Open > d.Close
            ? d3.schemeSet1[0]
            : d.Close > d.Open
              ? d3.schemeSet1[2]
              : d3.schemeSet1[8]
        );

      // Tooltip titles (static)
      const formatDate = d3.utcFormat("%B %-d, %Y");
      const formatValue = d3.format(".2f");
      const formatChange = ((f) => (y0, y1) => f((y1 - y0) / y0))(
        d3.format("+.2%")
      );

      g.append("title").text(
        (d) => `${formatDate(d.Date)}
Open: ${formatValue(d.Open)}
Close: ${formatValue(d.Close)} (${formatChange(d.Open, d.Close)})
Low: ${formatValue(d.Low)}
High: ${formatValue(d.High)}`
      );
    })
    .catch((err) => {
      console.error("Failed to load or render candlestick chart:", err);
      d3.select("body")
        .append("pre")
        .style("color", "crimson")
        .text(String(err));
    });
})();
