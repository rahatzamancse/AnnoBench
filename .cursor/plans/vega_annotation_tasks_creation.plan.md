---
name: Vega Annotation Tasks
overview: Create hand-crafted annotation tasks for all 92 Vega example gallery charts by having Cursor agents analyze each chart's spec, image, and metadata individually. Each agent handles a batch of charts.
todos:
  - id: create-tasks-dir
    content: Create the datasets/vega/tasks/ directory structure
    status: pending
  - id: process-all-charts
    content: Process all 92 charts in parallel batches using Cursor agents, each agent examining the chart's vega.json, render.png, metadata.json and writing task files
    status: pending
isProject: false
---

# Vega Annotation Task Creation -- Agent Guide

## Overview

Each Cursor agent processes **a batch of charts**. For each chart, the agent must:

1. Read the chart's `metadata.json`, `vega.json`, and view `render.png`
2. Understand what the chart shows, what data it contains, and what visual elements are present
3. Create 1-5 annotation task JSON files grounded in the chart's actual content
4. Write them to `datasets/vega/tasks/{chart_id}/`

## Files Per Chart

Each chart lives in `datasets/vega/charts/{chart_id}/` with:

- `metadata.json` -- chart_id, description, chart_type, ignore_chart flag
- `vega.json` -- full Vega spec (marks, signals, data, scales, axes, legends)
- `render.png` -- rendered chart image (look at this to understand layout and positions)
- `vector.svg` -- SVG render (optional reference)

Vega specs are more verbose than Vega-Lite. Focus on the `marks`, `data`, and `scales` sections to understand what the chart encodes. Many charts use inline data (`data[].values`), others reference external URLs (`data[].url` like `data/cars.json`). For external data, check the marks, scales, and transforms to understand what fields are used.

## Charts to Skip

Some charts are **games or non-data-visualization demos** and should be skipped (check `ignore_chart` in metadata or use your judgment):

- `92_pacman` -- a Pac-Man game, not a chart
- `93_platformer` -- a platformer game, not a chart
- `74_clock` / `75_watch` -- clock/watch faces, minimal annotation value

If a chart's `ignore_chart` is `true` in metadata, skip it entirely. Otherwise, use your judgment -- if a chart has no meaningful data to annotate, skip it.

## Task JSON Schema

Every task file must follow this exact schema:

```json
{
  "task_id": "t01_<descriptive_name>",
  "task_type": "annotation",
  "difficulty": "easy|medium|hard",
  "description": "One-line summary of what annotation to add",
  "prompt": "Natural language instruction describing what I want to see in the chart by adding annotations. You may reference specific data values, visual elements, and positions visible in the chart.",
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

## Level of Details in Task Description

Tasks do not have to be very specific and exact. Some tasks can be a little vague or open ended. In the description of the task, add how much vague/open-ended that task is. For example:

1. Very Specific Task: Add a red square enclosing the most top-right point in the scatterplot, and add a text below that square saying "Largest Growth/Year".
2. Open-ended task: Highlight the point that has largest growth/year.

Another example:

1. Very Specific Task: On this county unemployment choropleth, add arrows pointing to the Mississippi Delta and Appalachian regions, with labels noting "Persistent poverty zones: >15% unemployment" and "Coal country: structural decline since 1980s".
2. Somewhat Specific: Highlight the US regions with highest unemployment and add labels explaining the economic context.
3. Open-ended task: Annotate the geographic pattern of unemployment visible in the map.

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

**IMPORTANT**: Many Vega gallery charts use real-world datasets. Use real-world context heavily:

- **County unemployment (39)**: Reference Great Recession, regional poverty (Appalachia, Delta, reservations)
- **Earthquakes (42, 77)**: Reference Ring of Fire, tectonic plate boundaries, specific major quakes
- **Population (05, 68)**: Reference demographic transitions, Baby Boom, reunification (Falkensee)
- **Wheat and wages (34, 67)**: Reference Playfair's historical analysis, monarch reigns, Napoleonic Wars
- **Job Voyager (10)**: Reference deindustrialization, rise of services sector, tech boom
- **Weather (48, 69, 70)**: Reference climate patterns, El Nino, seasonal cycles
- **Flight passengers (71)**: Reference aviation deregulation, 9/11 impact, seasonal travel
- **Global development (84)**: Reference demographic transition, Gapminder, Hans Rosling
- **Stock index (86)**: Reference dot-com bubble, 2008 financial crisis
- **Airport connections (58)**: Reference hub-and-spoke model, airline deregulation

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
  - Examples: grouped bar, multi-line, scatter with overlay, stacked area, tree layouts
  - Pick from: Category 1 + Category 2 + Category 5
- **Complex charts** (layered, faceted, maps, advanced transforms, rich real-world data): 3-5 tasks
  - Examples: choropleths, interactive dashboards, parallel coordinates, wheat & wages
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

1. **Read** `datasets/vega/charts/{chart_id}/metadata.json`
2. **Read** `datasets/vega/charts/{chart_id}/vega.json`
3. **View** `datasets/vega/charts/{chart_id}/render.png` (to understand visual layout and estimate regions)
4. Optionally read `vector.svg` to understand better.
5. **Check** if `ignore_chart` is `true` -- if so, skip this chart.
6. **Analyze:**
  - What chart type is it?
  - What data does it show? (fields, values, categories)
  - What are the notable features? (max, min, trends, clusters, outliers)
  - How complex is it? (simple/medium/complex)
  - Does it use real-world data that can be contextualized?
7. **Select** taxonomy categories and task types appropriate for this chart
8. **Create** task directory: `datasets/vega/tasks/{chart_id}/`
9. **Write** task JSON files with chart-specific prompts

## Region Bounds

Bounds are normalized 0-1 coordinates relative to the full image. Use this for expected_annotations field only:

- `x=0` is the left edge, `x=1` is the right edge
- `y=0` is the top edge, `y=1` is the bottom edge

## Reference Examples

### Example 1: Simple identification (easy)

```json
{
  "task_id": "t01_identify_highlight_max",
  "task_type": "annotation",
  "difficulty": "easy",
  "description": "Highlight the tallest bar in the bar chart",
  "prompt": "Look at this bar chart and add an arrow pointing to the tallest bar with a text label showing its category and value.",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["arrow", "text"],
    "count": {"arrow": 1, "text": 1},
    "text_patterns": ["[Hh]ighest", "[Mm]ax"],
    "regions": [
      {
        "name": "tallest_bar_top",
        "bounds": {"x": [0.35, 0.55], "y": [0.0, 0.25]},
        "tolerance": 0.15
      }
    ]
  },
  "points": 20
}
```

### Example 2: Real-world context (hard)

```json
{
  "task_id": "t01_context_falkensee_history",
  "task_type": "annotation",
  "difficulty": "hard",
  "description": "Add historical context annotations to the Falkensee population chart",
  "prompt": "This chart shows the population of Falkensee, a town on the western outskirts of Berlin, from 1875 to 2014. Add the following annotations: (1) Add a text callout near the 1933-1945 period saying 'Nazi era: rapid suburbanization from Berlin'. (2) Add a shaded region over 1945-1989 labeled 'East German period: growth stagnated behind the Wall'. (3) Add an arrow pointing to the sharp rise after 1989 with the label 'Fall of the Berlin Wall: population surge as border opens'. (4) Label the overall trend line from 1990-2014 as 'Post-reunification boom: +150% growth'.",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["text", "highlight", "arrow"],
    "count": {"text": 4, "highlight": 1, "arrow": 1},
    "text_patterns": ["[Nn]azi|[Ss]uburban", "[Ee]ast\\s*[Gg]erman|[Ww]all|[Ss]tagnat", "[Bb]erlin\\s*[Ww]all|1989|[Ss]urge", "[Rr]eunification|[Bb]oom"],
    "regions": [
      {
        "name": "nazi_era",
        "bounds": {"x": [0.25, 0.4], "y": [0.3, 0.7]},
        "tolerance": 0.15
      },
      {
        "name": "east_german_period",
        "bounds": {"x": [0.4, 0.65], "y": [0.2, 0.6]},
        "tolerance": 0.15
      },
      {
        "name": "post_1989_surge",
        "bounds": {"x": [0.65, 0.9], "y": [0.0, 0.4]},
        "tolerance": 0.15
      }
    ]
  },
  "points": 50
}
```

### Reference line + labels (hard difficulty) (specific)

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

### Reference line + labels (hard difficulty) (vague)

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

### Example 3: Enclosure (easy)

```json
{
  "task_id": "t01_identify_cluster",
  "task_type": "annotation",
  "difficulty": "easy",
  "description": "Circle the densest cluster of points in the scatter plot",
  "prompt": "Draw a circle or ellipse around the densest cluster of points in this scatter plot and label it 'Main Cluster'.",
  "output_format": "raster",
  "expected_annotations": {
    "types": ["enclosure", "text"],
    "count": {"enclosure": 1, "text": 1},
    "text_patterns": ["[Cc]luster|[Dd]ense|[Mm]ain"]
  },
  "points": 15
}
```

## Complete Chart List (92 charts)

All charts are in `datasets/vega/charts/`. The chart_id is the folder name. Organized by type:

### Basic Charts (7)

- 01_bar_chart
- 06_line_chart
- 07_area_chart
- 11_pie_chart
- 12_donut_chart
- 13_donut_chart_labelled
- 14_radial_plot

### Stacked/Grouped/Nested (4)

- 02_stacked_bar_chart
- 03_grouped_bar_chart
- 04_nested_bar_chart
- 08_stacked_area_chart

### Population and Demographics (2)

- 05_population_pyramid
- 68_falkensee_population

### Scatter and Connected Plots (5)

- 16_scatter_plot
- 17_scatter_plot_null_values
- 18_connected_scatter_plot
- 23_labeled_scatter_plot
- 32_binned_scatter_plot

### Statistical and Distribution (10)

- 19_error_bars
- 21_regression
- 22_loess_regression
- 26_histogram
- 27_histogram_null_values
- 29_probability_density
- 30_box_plot
- 31_violin_plot
- 35_quantile_quantile_plot
- 36_quantile_dot_plot

### Rankings and Top-K (4)

- 24_top_k_plot
- 25_top_k_plot_with_others
- 28_dot_plot
- 15_radar_chart

### Trellis and Advanced (5)

- 20_barley_trellis_plot
- 33_contour_plot
- 37_hypothetical_outcome_plots
- 61_parallel_coordinates
- 63_beeswarm_plot

### Time Series and Temporal (7)

- 09_horizon_graph
- 38_time_units
- 64_calendar_view
- 66_budget_forecasts
- 69_annual_temperature
- 70_weekly_temperature
- 71_flight_passengers

### Geographic and Maps (8)

- 39_county_unemployment
- 40_dorling_cartogram
- 41_world_map
- 42_earthquakes
- 44_zoomable_world_map
- 45_distortion_comparison
- 46_volcano_contours
- 47_wind_vectors

### Hierarchical and Network (9)

- 49_tree_layout
- 50_radial_tree_layout
- 51_treemap
- 52_circle_packing
- 53_sunburst
- 54_edge_bundling
- 55_force_directed_layout
- 56_reorderable_matrix
- 57_arc_diagram

### Heatmaps and Specialized (6)

- 48_annual_precipitation
- 59_heatmap
- 60_density_heatmaps
- 62_word_cloud
- 65_packed_bubble_chart
- 76_warming_stripes

### Historical and Narrative (5)

- 10_job_voyager
- 34_wheat_plot
- 67_wheat_and_wages
- 72_timelines
- 73_u_district_cuisine
- 78_serpentine_timeline

### Interactive (10)

- 58_airport_connections
- 77_earthquakes_globe
- 79_crossfilter_flights
- 80_overview_plus_detail
- 81_brushing_scatter_plots
- 82_zoomable_scatter_plot
- 83_zoomable_binned_plot
- 84_global_development
- 85_interactive_legend
- 86_stock_index_chart

### Special / Utility (5)

- 87_pi_monte_carlo
- 88_zoomable_circle_packing
- 89_table_scrollbar
- 90_bar_line_toggle
- 91_map_with_tooltip

### Skip (non-visualization) (4)

- 74_clock
- 75_watch
- 92_pacman
- 93_platformer

## Execution Plan

This plan is designed to be executed by Cursor agents. Each agent:

1. Takes a batch of chart_ids as input
2. Follows the "Agent Workflow for One Chart" section for each chart
3. Creates the task directory and writes all task JSON files for that chart
4. Returns a summary of tasks created

Recommended batching: ~23 charts per agent, 4 agents running in parallel. That covers all 92 charts in 1 round. Skip charts flagged as non-visualizations.