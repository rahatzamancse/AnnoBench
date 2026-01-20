# Replicate the chart in ggplot2 (plain chart, captions in border, no annotations, no x-axis labels)
# Packages
library(ggplot2)
library(tidyr)
library(dplyr)

# -----------------------------
# Data (same as your Vega/Vega-Lite spec)
# -----------------------------
df <- tibble::tribble(
  ~date,        ~cases, ~deaths, ~hosp,
  "2020-12-01",  0.70,   0.52,    0.62,
  "2020-12-15",  0.82,   0.63,    0.72,
  "2020-12-29",  0.88,   0.72,    0.80,
  "2021-01-12",  1.00,   0.86,    0.96,
  "2021-01-26",  0.84,   0.96,    1.02,
  "2021-02-09",  0.62,   0.98,    0.96,
  "2021-02-23",  0.46,   0.90,    0.82,
  "2021-03-09",  0.36,   0.74,    0.62,
  "2021-03-23",  0.30,   0.58,    0.48,
  "2021-04-06",  0.28,   0.46,    0.40,
  "2021-04-20",  0.26,   0.38,    0.34,
  "2021-05-04",  0.24,   0.32,    0.30,
  "2021-05-18",  0.21,   0.28,    0.27,
  "2021-06-01",  0.18,   0.24,    0.23,
  "2021-06-15",  0.14,   0.20,    0.19,
  "2021-06-29",  0.12,   0.18,    0.17,
  "2021-07-13",  0.14,   0.17,    0.18,
  "2021-07-27",  0.20,   0.18,    0.22,
  "2021-08-10",  0.32,   0.22,    0.34,
  "2021-08-24",  0.46,   0.30,    0.48,
  "2021-09-07",  0.54,   0.38,    0.56,
  "2021-09-21",  0.50,   0.46,    0.52,
  "2021-10-05",  0.42,   0.50,    0.46,
  "2021-10-19",  0.36,   0.48,    0.40,
  "2021-11-02",  0.32,   0.44,    0.36,
  "2021-11-16",  0.34,   0.42,    0.38,
  "2021-11-30",  0.40,   0.44,    0.42,
  "2021-12-07",  0.38,   0.40,    0.40,
  "2021-12-14",  0.55,   0.40,    0.52,
  "2021-12-21",  0.95,   0.42,    0.70,
  "2021-12-28",  1.60,   0.44,    0.86,
  "2022-01-04",  2.50,   0.46,    0.98,
  "2022-01-10",  3.07,   0.49,    1.05
) %>%
  mutate(date = as.Date(date)) %>%
  pivot_longer(c(cases, deaths, hosp), names_to = "series", values_to = "value") %>%
  mutate(
    series = recode(series,
      cases = "Cases",
      deaths = "Deaths",
      hosp  = "Hospitalizations"
    ),
    series = factor(series, levels = c("Cases", "Deaths", "Hospitalizations"))
  )

# -----------------------------
# Colors (match spec)
# -----------------------------
series_colors <- c(
  "Cases" = "#ff6a3a",
  "Deaths" = "#5a2a7a",
  "Hospitalizations" = "#e6b5d8"
)

# -----------------------------
# Plot
# -----------------------------
p <- ggplot(df, aes(x = date, y = value, color = series)) +
  geom_line(linewidth = 0.9, lineend = "round", linejoin = "round") +
  scale_color_manual(values = series_colors) +
  scale_y_continuous(
    limits = c(0, 3.1),
    breaks = c(0, 1, 2, 3),
    labels = function(x) paste0(round(x * 100), "%"),
    expand = c(0, 0)
  ) +
  scale_x_date(expand = c(0, 0)) +
  labs(
    title = "Hospitalizations and cases break records as the omicron\nwave continues",
    subtitle = "Omicron's higher infection rate means hospitalizations are more than double their previous\npeak. Currently, the seven-day average of new daily cases is more than triple its previous\npeak, but the seven-day average of new daily deaths is about 49 percent of its previous peak.",
    color = NULL
  ) +
  guides(
    color = guide_legend(
      direction = "horizontal",
      override.aes = list(linewidth = 0, shape = 16, size = 4)
    )
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    # keep captions in the outer border (above panel)
    plot.title.position = "plot",
    plot.title = element_text(size = 26, face = "bold", color = "#111", hjust = 0),
    plot.subtitle = element_text(size = 14, color = "#333", hjust = 0, margin = margin(t = 8)),

    # y-grid only
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#dedede", linewidth = 0.6),

    # remove axis lines
    axis.line = element_blank(),

    # x-axis labels removed
    axis.text.x = element_blank(),
    axis.ticks.x = element_blank(),
    axis.title.x = element_blank(),

    # y-axis styling
    axis.title.y = element_blank(),
    axis.text.y = element_text(color = "#666", size = 13),
    axis.ticks.y = element_blank(),

    # legend in the border area under subtitle
    legend.position = "top",
    legend.justification = "left",
    legend.box = "horizontal",
    legend.text = element_text(size = 14, color = "#333"),
    legend.key = element_blank(),
    legend.spacing.x = unit(10, "pt"),

    # margins to mimic Vega padding (top heavy)
    plot.margin = margin(t = 20, r = 25, b = 20, l = 80),

    # background
    panel.background = element_rect(fill = "white", color = NA),
    plot.background = element_rect(fill = "white", color = NA)
  )

print(p)

