// d3.js (ES module version) — Parallel Sets (Sankey-style), static
// Usage:
//   1) Put this file next to titanic.csv
//   2) In your HTML (empty body is fine):
//        <script type="module" src="./d3.js"></script>

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { sankey, sankeyLinkHorizontal } from "https://cdn.jsdelivr.net/npm/d3-sankey@0.12/+esm";

(() => {
  const width = 928;
  const height = 720;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .style("max-width", "100%")
    .style("height", "auto");

  const color = d3.scaleOrdinal(["Perished"], ["#da4f81"]).unknown("#ccc");

  const layout = sankey()
    .nodeSort(null)
    .linkSort(null)
    .nodeWidth(4)
    .nodePadding(20)
    .extent([
      [0, 5],
      [width, height - 5],
    ]);

  function buildGraph(data) {
    // Observable used: keys = data.columns.slice(0, -1)
    // With d3.csv + autoType, we reconstruct similarly:
    const columns = data.columns ?? Object.keys(data[0] ?? {});
    const keys = columns.filter((k) => k !== "value"); // titanic.csv ends with value in the Observable example

    let index = -1;
    const nodes = [];
    const nodeByKey = new d3.InternMap([], JSON.stringify);
    const indexByKey = new d3.InternMap([], JSON.stringify);
    const links = [];

    for (const k of keys) {
      for (const d of data) {
        const key = [k, d[k]];
        if (nodeByKey.has(key)) continue;
        const node = { name: d[k] };
        nodes.push(node);
        nodeByKey.set(key, node);
        indexByKey.set(key, ++index);
      }
    }

    for (let i = 1; i < keys.length; ++i) {
      const a = keys[i - 1];
      const b = keys[i];
      const prefix = keys.slice(0, i + 1);
      const linkByKey = new d3.InternMap([], JSON.stringify);

      for (const d of data) {
        const names = prefix.map((k) => d[k]);
        const value = d.value != null ? +d.value : 1;

        let link = linkByKey.get(names);
        if (link) {
          link.value += value;
          continue;
        }

        link = {
          source: indexByKey.get([a, d[a]]),
          target: indexByKey.get([b, d[b]]),
          names,
          value,
        };

        links.push(link);
        linkByKey.set(names, link);
      }
    }

    return { nodes, links };
  }

  d3.csv("titanic.csv", d3.autoType)
    .then((data) => {
      const graph = buildGraph(data);

      const { nodes, links } = layout({
        nodes: graph.nodes.map((d) => Object.create(d)),
        links: graph.links.map((d) => Object.create(d)),
      });

      // Nodes
      svg
        .append("g")
        .selectAll("rect")
        .data(nodes)
        .join("rect")
        .attr("x", (d) => d.x0)
        .attr("y", (d) => d.y0)
        .attr("height", (d) => d.y1 - d.y0)
        .attr("width", (d) => d.x1 - d.x0)
        .attr("fill", "#666")
        .append("title")
        .text((d) => `${d.name}\n${d.value.toLocaleString()}`);

      // Links
      svg
        .append("g")
        .attr("fill", "none")
        .selectAll("path")
        .data(links)
        .join("path")
        .attr("d", sankeyLinkHorizontal())
        .attr("stroke", (d) => color(d.names[0]))
        .attr("stroke-width", (d) => Math.max(1, d.width))
        .style("mix-blend-mode", "multiply")
        .append("title")
        .text((d) => `${d.names.join(" → ")}\n${d.value.toLocaleString()}`);

      // Labels
      const labels = svg
        .append("g")
        .style("font", "10px sans-serif")
        .selectAll("text")
        .data(nodes)
        .join("text")
        .attr("x", (d) => (d.x0 < width / 2 ? d.x1 + 6 : d.x0 - 6))
        .attr("y", (d) => (d.y1 + d.y0) / 2)
        .attr("dy", "0.35em")
        .attr("text-anchor", (d) => (d.x0 < width / 2 ? "start" : "end"))
        .text((d) => d.name);

      labels
        .append("tspan")
        .attr("fill-opacity", 0.7)
        .text((d) => ` ${d.value.toLocaleString()}`);
    })
    .catch((err) => {
      console.error("Failed to load/parse titanic.csv:", err);
      svg
        .append("text")
        .attr("x", 12)
        .attr("y", 24)
        .style("font", "12px sans-serif")
        .text("Error: could not load titanic.csv (see console).");
    });
})();
