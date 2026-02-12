---
name: Vega-Lite Annotation Tasks
overview: Create hand-crafted annotation tasks for all 192 vega-lite charts by having Cursor agents analyze each chart's spec, image, and metadata individually. Each agent handles one chart at a time.
todos:
  - id: create-tasks-dir
    content: Create the datasets/vega-lite/tasks/ directory structure
    status: pending
  - id: process-all-charts
    content: Process all 192 charts one at a time using Cursor agents, each agent examining the chart's vegalite.json, render.png, metadata.json and writing task files
    status: pending
isProject: false
---

# Vega-Lite Annotation Task Creation -- Agent Guide

## Overview

Each Cursor agent processes **one chart** at a time. The agent must:

1. Read the chart's `metadata.json`, `vegalite.json`, and view `render.png`
2. Understand what the chart shows, what data it contains, and what visual elements are present
3. Create 1-5 annotation task JSON files grounded in the chart's actual content
4. Write them to `datasets/vega-lite/tasks/{chart_id}/`

## Files Per Chart

Each chart lives in `datasets/vega-lite/charts/{chart_id}/` with:

- `metadata.json` -- chart_id, description, chart_type
- `vegalite.json` -- full Vega-Lite v6 spec with data, marks, encodings
- `render.png` -- rendered chart image (look at this to understand layout and positions)
- `vega.json` -- compiled Vega spec (use if vegalite.json is ambiguous)
- `vector.svg` -- SVG render (optional reference)

Some charts use inline data (`data.values`), others reference external files (`data.url` like `data/stocks.csv`). For external data, check the spec's encoding and transforms to understand what fields are used.

## Task JSON Schema

Every task file must follow this exact schema:

```json
{
  "task_id": "t01_<descriptive_name>",
  "task_type": "annotation",
  "difficulty": "easy|medium|hard",
  "description": "One-line summary of what annotation to add",
  "prompt": "Natural language instruction describing what I want to see in in the chart by adding annotations. You may reference specific data values, visual elements, and positions visible in the chart. ",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["text", "arrow", "reference_line", "highlight", "enclosure"],
    "count": {"text": 2, "arrow": 1},
    "text_patterns": ["regex patterns for expected text"],
    "regions": [
      {
        "name": "descriptive_region_name",
        "bounds": {"x": [0.0, 1.0], "y": [0.0, 1.0]},
        "tolerance": 0.15
      }
    ]
  },
  "points": 30
}
```

# Level of Details in Task Description

Tasks do not have to be very specific and exact. Some tasks can be a little vague or open ended. In the description of the task, add how much vague/open-ended that task is. For example:

1. Very Specific Task: Add a red square enclosing the most top-right point in the scatterplot, and add a text below that square saying "Largest Growth/Year".
2. Open-ended task: Highlight the point that has largest growth/year.

Another example can be:

1. Very Specific Task: Look at this scatter plot comparing baseball players' average yearly salary during contract versus their average yearly WAR (wins above replacement) during contract. Add a light red/pink shaded region in the bottom-right quadrant (high salary, below average WAR) to highlight underperforming contracts. This shaded region should cover roughly from $22M to $35M salary and from WAR -2 to about 3.5.
2. Somewhat Specific: For the baseball players chart, add a shaded region for the bottom-right quadrant (high salary, below average WAR) to highlight underperforming contracts.
3. Open-ended task: Highlight the underperforming contracts in the chart.

## Difficulty and Points Guidelines

- **easy** (10-25 pts): 1 annotation, straightforward identification
  - Example: "Add a text label 'Highest' above the tallest bar"
  - 1-2 annotation types, simple text patterns
- **medium** (25-40 pts): 2-3 annotations, comparison or reference
  - Example: "Add a horizontal reference line at the mean value and label it"
  - 2-3 annotation types, positional accuracy matters
- **hard** (40-50 pts): 3+ annotations, complex contextual annotations
  - Example: "Add labeled arrows to the top 3 values, a mean reference line, and a shaded region"
  - Multiple types, precise text patterns, multiple regions

## Taxonomy Categories and How to Apply Them

For each chart, select tasks from these taxonomy categories based on what the chart shows:

### Category 1: Attention and Selection (Identify)

**Use when:** The chart has clear max/min values, outliers, or notable data points.

- Highlight the highest/lowest value with arrow + text
- Circle an outlier or notable cluster
- Label specific data points of interest
- Mark a threshold crossing

### Category 2: Relational (Compare)

**Use when:** The chart has multiple series, groups, or comparable elements.

- Compare two specific bars/lines/points
- Show the difference between two values
- Highlight where two trends diverge or intersect
- Compare groups within a grouped/stacked chart

### Category 3: Abstraction (Summarize)

**Use when:** The chart data can benefit from statistical or pattern summary.

- Add a mean/median reference line
- Add a trend line description
- Mark a confidence interval or standard deviation band
- Indicate an overall positive/negative trend

### Category 4: Contextualization (Describe)

**Use when:** The chart data relates to real-world events or needs explanation.

- Add an explanatory note about an anomaly
- Label a time period with a contextual event
- Add a descriptive callout explaining a pattern
- Provide narrative guidance (e.g., "Read left to right: ...")

### Category 5: Reference and Anchoring

**Use when:** The chart benefits from reference frames or baselines.

- Add a horizontal/vertical reference line at a meaningful value
- Add a target or threshold line
- Shade a region of interest (e.g., "above average" zone)
- Add axis reference labels (e.g., "Increasing ->")

### Category 6: Encoding Adjustment (Emphasize / De-emphasize)

**Use when:** Some elements should be visually distinguished.

- Highlight a specific bar/line/point by changing its visual emphasis
- De-emphasize background elements
- Add a color-coded region overlay

## How Many Tasks Per Chart

Decide based on chart complexity:

- **Simple charts** (single series, basic mark, few data points): 1-2 tasks
  - Examples: simple bar, simple line, basic pie, single histogram
  - Pick from: Category 1 + Category 5
- **Medium charts** (multiple series, grouped/stacked, moderate data): 2-3 tasks
  - Examples: grouped bar, multi-line, scatter with overlay, stacked area
  - Pick from: Category 1 + Category 2 + Category 5
- **Complex charts** (layered, faceted, maps, advanced transforms): 3-5 tasks
  - Examples: faceted plots, choropleths, interactive dashboards, parallel coordinates
  - Pick from: Category 1 + Category 2 + Category 3 + Category 4 + Category 5

## Task Naming Convention

Files: `t{NN}_{taxonomy_category}_{brief_description}.json`

Examples:

- `t01_identify_highlight_max.json`
- `t02_compare_two_bars.json`
- `t03_summarize_add_mean_line.json`
- `t04_context_label_event.json`
- `t05_reference_threshold_line.json`

The `task_id` field inside the JSON must match the filename (without `.json`).

## Agent Workflow for One Chart

1. **Read** `datasets/vega-lite/charts/{chart_id}/metadata.json`
2. **Read** `datasets/vega-lite/charts/{chart_id}/vegalite.json`
3. **View** `datasets/vega-lite/charts/{chart_id}/render.png` (to understand visual layout and estimate regions)
4. Optionally read `vector.svg` , `vega.svg` to understand better.
5. **Analyze:**
  - What chart type is it?
  - What data does it show? (fields, values, categories)
  - What are the notable features? (max, min, trends, clusters, outliers)
  - How complex is it? (simple/medium/complex)
6. **Select** taxonomy categories and task types appropriate for this chart
7. **Create** task directory: `datasets/vega-lite/tasks/{chart_id}/`
8. **Write** task JSON files with chart-specific prompts

## Reference Examples from Professional Charts

### Example 1: Simple identification (medium difficulty)

```json
{
  "task_id": "t07_annotate_highest_image",
  "task_type": "annotation",
  "difficulty": "medium",
  "description": "Add visual annotations to the chart image highlighting the highest bar",
  "prompt": "Add visual annotations directly on the image to highlight the bar with the highest value. Draw an arrow pointing to the top of the highest bar and add a text label saying 'Highest' or 'Maximum' near it.",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["arrow", "text"],
    "count": {"arrow": 1, "text": 1},
    "text_patterns": ["[Hh]ighest", "[Mm]ax", "[Ll]argest"],
    "regions": [
      {
        "name": "highest_bar_area",
        "bounds": {"x": [0.0, 1.0], "y": [0.0, 0.4]},
        "tolerance": 0.2
      }
    ]
  },
  "points": 35
}
```

### Example 2: Reference line + labels (hard difficulty) (specific)

```json
{
  "task_id": "t01_annotate_income_weeks",
  "task_type": "annotation",
  "difficulty": "hard",
  "description": "Add key data point labels and 52-week reference line to the male income line chart",
  "prompt": "Look at this line chart titled 'Not adding up' showing weeks of male income needed to cover a year of major expenses for a family of four from 1985 to 2018. Add the following annotations: (1) Add a data point marker and label at the start of the line (1985) showing '1985 30 weeks', (2) Add a data point marker and label at the end of the line (2018) showing '2018 53 weeks', (3) Add a horizontal dashed reference line at 52 weeks with the label '52 weeks' on the left side to show when expenses equal one full year of income. ",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["text", "reference_line", "highlight"],
    "count": {"text": 3, "reference_line": 1, "highlight": 2},
    "text_patterns": ["1985", "30\\s*[Ww]eeks", "2018", "53\\s*[Ww]eeks", "52\\s*[Ww]eeks"],
    "regions": [
      {
        "name": "start_point",
        "bounds": {"x": [0, 0.25], "y": [0.55, 0.75]},
        "tolerance": 0.15
      },
      {
        "name": "end_point",
        "bounds": {"x": [0.75, 1], "y": [0.1, 0.35]},
        "tolerance": 0.15
      }
    ]
  },
  "evaluation_method": "annotation_cv",
  "evaluation_params": {
    "require_all_types": false,
    "position_tolerance": 0.2,
    "partial_credit": true,
    "min_contour_area": 50,
    "weights": {
      "presence": 0.30,
      "accuracy": 0.30,
      "relevance": 0.20,
      "clarity": 0.10,
      "preservation": 0.10
    }
  },
  "points": 50
}
```

### Example 2: Reference line + labels (hard difficulty) (vague)

```json
{
  "task_id": "t01_annotate_income_weeks",
  "task_type": "annotation",
  "difficulty": "hard",
  "description": "Add key data point labels and 52-week reference line to the male income line chart",
  "prompt": "Add the following annotations: (1) Add text at the start and end of the line, (2) Add a reference line at 52 weeks and text on the left side to show when expenses equal one full year of income.",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["text", "reference_line", "highlight"],
    "count": {"text": 3, "reference_line": 1, "highlight": 2},
    "text_patterns": ["1985", "30\\s*[Ww]eeks", "2018", "53\\s*[Ww]eeks", "52\\s*[Ww]eeks"],
    "regions": [
      {
        "name": "start_point",
        "bounds": {"x": [0, 0.25], "y": [0.55, 0.75]},
        "tolerance": 0.15
      },
      {
        "name": "end_point",
        "bounds": {"x": [0.75, 1], "y": [0.1, 0.35]},
        "tolerance": 0.15
      }
    ]
  },
  "points": 50
}
```

### Example 3: Enclosure (easy difficulty)

```json
{
  "task_id": "t09_annotate_circle_image",
  "task_type": "annotation",
  "difficulty": "easy",
  "description": "Circle the bar with the lowest value in the chart image",
  "prompt": "Draw a circle or ellipse around the bar with the lowest value to highlight it. Add a text label near the circle saying 'Lowest' or 'Minimum'.",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["enclosure", "text"],
    "count": {"enclosure": 1, "text": 1},
    "text_patterns": ["[Ll]owest", "[Mm]in", "[Ss]mallest"]
  },
  "points": 25
}
```

### Example 4: Complex multi-annotation (hard difficulty)

```json
{
  "task_id": "t01_annotate_inflation_changes",
  "task_type": "annotation",
  "difficulty": "hard",
  "description": "Add target rate reference line and inflation explanation callouts to the CPI bar chart",
  "prompt": "Look at this bar chart showing change in consumer-price index from a year earlier, from January 2020 to May 2021. Solid bars show when inflation rose, hatched bars show when inflation fell. Add the following annotations: (1) Add a horizontal dashed reference line at 2% with label 'Target rate: 2%', (2) Add a callout with arrow pointing to the March-April 2020 drop saying 'Annual inflation slumped at the onset of the pandemic, with a March drop pulling the rate below 2%.', (3) Add a callout with arrow pointing to the March 2021 rise saying 'March 2021 prices were high relative to 2020s slump, which helped boost inflation above 2%.', (4) Add a label at the final May 2021 bar showing 'MAY 2021 5.0% annual inflation'. Return the annotated image.",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["text", "reference_line", "arrow"],
    "count": {"text": 4, "reference_line": 1, "arrow": 2},
    "text_patterns": ["[Tt]arget\\s*[Rr]ate", "2\\s*%", "[Pp]andemic", "[Ss]lump", "[Mm]arch\\s*2021", "[Bb]oost", "[Mm]ay\\s*2021", "5\\.?0\\s*%", "[Aa]nnual\\s*[Ii]nflation"],
    "regions": [
      {
        "name": "target_line",
        "bounds": {"x": [0.3, 0.7], "y": [0.55, 0.7]},
        "tolerance": 0.15
      },
      {
        "name": "may_2021_label",
        "bounds": {"x": [0.85, 1], "y": [0, 0.35]},
        "tolerance": 0.15
      }
    ]
  },
  "points": 50
}
```

## Complete Chart List (192 charts)

All charts are in `datasets/vega-lite/charts/`. The chart_id is the folder name (e.g., `001_simple_bar_chart`). Chart types (from metadata):

- Bar Charts (24)
- Line Charts (20)
- Scatter and Strip Plots (13)
- Histograms, Density Plots, and Dot Plots (15)
- Area Charts and Streamgraphs (7)
- Circular Plots (6)
- Maps / Geographic Displays (12)
- Table-based Plots (7)
- Box Plots (3)
- Error Bars and Error Bands (4)
- Faceting / Trellis / Small Multiples (10)
- Repeat and Concatenation (8)
- Labeling and Annotation (9)
- Advanced Calculations (17)
- Interactive Charts (24)
- Interactive Multi-View Displays (7)
- Other Layered Plots (6)

## Execution Plan

This plan is designed to be executed by Cursor agents. Each agent:

1. Takes one chart_id as input
2. Follows the "Agent Workflow for One Chart" section above
3. Creates the task directory and writes all task JSON files for that chart
4. Moves to the next chart

The agents should process charts sequentially or in parallel batches. Each agent is independent and needs no coordination with others.