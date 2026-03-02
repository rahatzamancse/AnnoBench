// PSR B1919+21 (Joy Division / Unknown Pleasures-style pulsar plot)
// Assumptions:
// - Your HTML already loads D3 (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)
// - This JS file is imported after D3
// - pulsar.csv is available relative to the HTML page (same folder or adjust CSV_URL)

(() => {
  const CSV_URL = "pulsar.csv";

  const width = 1152;
  const height = 760;
  const marginTop = 60;
  const marginRight = 10;
  const marginBottom = 20;
  const marginLeft = 10;
  const overlap = 16;

  function parsePulsarRows(text) {
    // Observable used FileAttachment(...).csv({ typed: true, array: true })
    // which yields rows as arrays. We'll replicate with csvParseRows.
    const rows = d3.csvParseRows(text, (row) =>
      row.map((v) => {
        const n = +v;
        return Number.isFinite(n) ? n : NaN;
      }),
    );

    // Flatten: for each row Y at index z, emit [x*92/299, y, z]
    const pulsar = [];
    for (let z = 0; z < rows.length; z++) {
      const Y = rows[z];
      for (let x = 0; x < Y.length; x++) {
        pulsar.push([x * 92 / 299, Y[x], z]);
      }
    }
    return pulsar;
  }

  function render(pulsar) {
    const x = d3
      .scaleLinear()
      .domain(d3.extent(pulsar, (d) => d[0]))
      .range([marginLeft, width - marginRight]);

    const zVals = Array.from(new Set(pulsar.map((d) => d[2])));
    const z = d3
      .scalePoint()
      .domain(zVals)
      .range([marginTop, height - marginBottom]);

    const y = d3
      .scaleLinear()
      .domain(d3.extent(pulsar, (d) => d[1]))
      .range([0, -overlap * z.step()]);

    const line = d3
      .line()
      .defined((d) => !Number.isNaN(d[1]))
      .x((d) => x(d[0]))
      .y((d) => y(d[1]));

    const svg = d3
      .select("body")
      .append("svg")
      .attr("width", width)
      .attr("height", height)
      .attr("viewBox", `0 0 ${width} ${height}`)
      .style("max-width", "100%")
      .style("height", "auto");

    const grouped = d3.group(pulsar, (d) => d[2]);

    svg
      .append("g")
      .attr("fill", "white")
      .attr("stroke", "black")
      .selectAll("path")
      .data(Array.from(grouped.entries()))
      .join("path")
      .attr("transform", (d) => `translate(0,${z(d[0])})`)
      .attr("d", (d) => line(d[1]));

    const axisG = svg
      .append("g")
      .attr("transform", `translate(0,${height - marginBottom})`)
      .call(d3.axisBottom(x).ticks(width / 80));

    axisG.select(".domain").remove();

    const firstTickText = axisG.select(".tick:first-of-type text");
    if (!firstTickText.empty()) {
      firstTickText.append("tspan").attr("x", 10).text(" ms");
    }
  }

  async function main() {
    const text = await d3.text(CSV_URL);
    const pulsar = parsePulsarRows(text);
    render(pulsar);
  }

  main().catch((err) => {
    console.error("Failed to render pulsar chart:", err);
  });
})();
