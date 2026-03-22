const width = 800;
const height = 400;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${width / 2},${height / 2})`);

const texts = [
  "Declarative visualization grammars can accelerate development, facilitate retargeting across platforms, and allow language-level optimizations. However, existing declarative visualization languages are primarily concerned with visual encoding, and rely on imperative event handlers for interactive behaviors. In response, we introduce a model of declarative interaction design for data visualizations. Adopting methods from reactive programming, we model low-level events as composable data streams from which we form higher-level semantic signals. Signals feed predicates and scale inversions, which allow us to generalize interactive selections at the level of item geometry (pixels) into interactive queries over the data domain. Production rules then use these queries to manipulate the visualization's appearance. To facilitate reuse and sharing, these constructs can be encapsulated as named interactors: standalone, purely declarative specifications of interaction techniques. We assess our model's feasibility and expressivity by instantiating it with extensions to the Vega visualization grammar. Through a diverse range of examples, we demonstrate coverage over an established taxonomy of visualization interaction techniques.",
  "We present Reactive Vega, a system architecture that provides the first robust and comprehensive treatment of declarative visual and interaction design for data visualization. Starting from a single declarative specification, Reactive Vega constructs a dataflow graph in which input data, scene graph elements, and interaction events are all treated as first-class streaming data sources. To support expressive interactive visualizations that may involve time-varying scalar, relational, or hierarchical data, Reactive Vega's dataflow graph can dynamically re-write itself at runtime by extending or pruning branches in a data-driven fashion. We discuss both compile- and run-time optimizations applied within Reactive Vega, and share the results of benchmark studies that indicate superior interactive performance to both D3 and the original, non-reactive Vega system.",
  "We present Vega-Lite, a high-level grammar that enables rapid specification of interactive data visualizations. Vega-Lite combines a traditional grammar of graphics, providing visual encoding rules and a composition algebra for layered and multi-view displays, with a novel grammar of interaction. Users specify interactive semantics by composing selections. In Vega-Lite, a selection is an abstraction that defines input event processing, points of interest, and a predicate function for inclusion testing. Selections parameterize visual encodings by serving as input data, defining scale extents, or by driving conditional logic. The Vega-Lite compiler automatically synthesizes requisite data flow and event handling logic, which users can override for further customization. In contrast to existing reactive specifications, Vega-Lite selections decompose an interaction design into concise, enumerable semantic units. We evaluate Vega-Lite through a range of examples, demonstrating succinct specification of both customized interaction methods and common techniques such as panning, zooming, and linked selection."
];

const stopwords = new Set("i|me|my|myself|we|us|our|ours|ourselves|you|your|yours|yourself|yourselves|he|him|his|himself|she|her|hers|herself|it|its|itself|they|them|their|theirs|themselves|what|which|who|whom|whose|this|that|these|those|am|is|are|was|were|be|been|being|have|has|had|having|do|does|did|doing|will|would|should|can|could|ought|i'm|you're|he's|she's|it's|we're|they're|i've|you've|we've|they've|i'd|you'd|he'd|she'd|we'd|they'd|i'll|you'll|he'll|she'll|we'll|they'll|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|doesn't|don't|didn't|won't|wouldn't|shan't|shouldn't|can't|cannot|couldn't|mustn't|let's|that's|who's|what's|here's|there's|when's|where's|why's|how's|a|an|the|and|but|if|or|because|as|until|while|of|at|by|for|with|about|against|between|into|through|during|before|after|above|below|to|from|up|upon|down|in|out|on|off|over|under|again|further|then|once|here|there|when|where|why|how|all|any|both|each|few|more|most|other|some|such|no|nor|not|only|own|same|so|than|too|very|say|says|said|shall".split("|"));

const wordCounts = {};
const combined = texts.join(" ").toUpperCase();
const wordPattern = /[\w']{3,}/g;
let match;
while ((match = wordPattern.exec(combined)) !== null) {
  const w = match[0];
  if (!stopwords.has(w.toLowerCase())) {
    wordCounts[w] = (wordCounts[w] || 0) + 1;
  }
}

const words = Object.entries(wordCounts).map(([text, count]) => ({
  text,
  count,
  weight: text === "VEGA" ? 600 : 300
}));

const colors = ["#d5a928", "#652c90", "#939597"];
const colorScale = d3.scaleOrdinal().range(colors);

const fontSizeScale = d3.scaleLinear()
  .domain(d3.extent(words, d => d.count))
  .range([12, 56]);

const angles = [-45, 0, 45];

const placed = [];
function spiralPlace(word) {
  const fontSize = fontSizeScale(word.count);
  const angle = angles[Math.floor(Math.random() * 3)];
  const radians = angle * Math.PI / 180;
  const approxW = word.text.length * fontSize * 0.6;
  const approxH = fontSize;
  const cosA = Math.abs(Math.cos(radians)), sinA = Math.abs(Math.sin(radians));
  const bboxW = approxW * cosA + approxH * sinA;
  const bboxH = approxW * sinA + approxH * cosA;

  for (let t = 0; t < 2000; t++) {
    const spiralR = t * 0.15;
    const spiralA = t * 0.2;
    const cx = spiralR * Math.cos(spiralA);
    const cy = spiralR * Math.sin(spiralA);
    const left = cx - bboxW / 2, top = cy - bboxH / 2;
    const right = cx + bboxW / 2, bottom = cy + bboxH / 2;
    if (Math.abs(cx) + bboxW / 2 > width / 2 || Math.abs(cy) + bboxH / 2 > height / 2) continue;
    let overlaps = false;
    for (const p of placed) {
      if (!(left > p.right || right < p.left || top > p.bottom || bottom < p.top)) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) {
      placed.push({ left, top, right, bottom });
      return { x: cx, y: cy, angle, fontSize };
    }
  }
  return null;
}

words.sort((a, b) => b.count - a.count);

words.forEach(word => {
  const pos = spiralPlace(word);
  if (!pos) return;
  g.append("text")
    .attr("text-anchor", "middle")
    .attr("transform", `translate(${pos.x},${pos.y}) rotate(${pos.angle})`)
    .attr("font-size", pos.fontSize)
    .attr("font-weight", word.weight)
    .attr("font-family", "Helvetica Neue, Arial")
    .attr("fill", colorScale(word.text))
    .text(word.text);
});
