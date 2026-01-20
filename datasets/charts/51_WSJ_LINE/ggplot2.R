# R (ggplot2) recreation (no annotations) of the provided chart.
# Uses only ggplot2 + grid (ships with R). No patchwork / extrafont / showtext.

library(ggplot2)
library(grid)

df <- data.frame(
  date = as.Date(c(
    rep("2020-02-19", 7),
    rep("2020-03-23", 7),
    rep("2022-01-03", 7),
    rep("2022-06-17", 7)
  )),
  sector = factor(rep(c(
    "Energy",
    "Technology",
    "Healthcare",
    "S&P 500",
    "Consumer discretionary",
    "Utilities",
    "Communication services"
  ), times = 4), levels = c(
    "Energy",
    "Technology",
    "Healthcare",
    "S&P 500",
    "Consumer discretionary",
    "Utilities",
    "Communication services"
  )),
  value = c(
    0, 0, 0, 0, 0, 0, 0,
    -58, -30, -28, -34, -35, -21, -33,
    5, 70, 32, 38, 56, 0, 40,
    52, 18, 12, -8, 5, -5, -2
  )
)

# Shaded periods (as in the image, but no labels/annotations)
bands <- data.frame(
  start = as.Date(c("2020-02-19", "2022-01-01")),
  end   = as.Date(c("2020-03-10", "2022-07-01"))
)

cols <- c(
  "Energy" = "#c2187a",
  "Technology" = "#e58fb4",
  "Healthcare" = "#c8a400",
  "S&P 500" = "#000000",
  "Consumer discretionary" = "#b6b86a",
  "Utilities" = "#d8d6a7",
  "Communication services" = "#bcbcbc"
)

# X tick labels formatted to match the reference (March 2020, '21, '22)
x_breaks <- as.Date(c("2020-03-01", "2021-01-01", "2022-01-01"))
x_labels <- c("March 2020", "'21", "'22")

# Linetype: dashed only for S&P 500
df$linetype <- ifelse(df$sector == "S&P 500", "dashed", "solid")

p <- ggplot() +
  # background bands
  geom_rect(
    data = bands,
    aes(xmin = start, xmax = end, ymin = -Inf, ymax = Inf),
    fill = "#efefef",
    color = NA
  ) +
  # horizontal gridlines
  geom_hline(
    yintercept = seq(-80, 80, by = 20),
    color = "#e6e6e6",
    linewidth = 0.4
  ) +
  # zero line
  geom_hline(yintercept = 0, color = "#777777", linewidth = 0.5) +
  # lines
  geom_line(
    data = df,
    aes(x = date, y = value, color = sector, group = sector, linetype = linetype),
    linewidth = 0.8,
    lineend = "round"
  ) +
  # open circles (white fill)
  geom_point(
    data = df,
    aes(x = date, y = value, color = sector),
    size = 2.1,
    stroke = 0.7,
    shape = 21,
    fill = "white"
  ) +
  scale_color_manual(values = cols, guide = guide_legend(override.aes = list(
    shape = 15, size = 4.2, linetype = 0, stroke = 0
  ))) +
  scale_linetype_identity() +
  scale_y_continuous(
    limits = c(-80, 80),
    breaks = seq(-80, 80, by = 20),
    expand = c(0, 0)
  ) +
  scale_x_date(
    limits = c(as.Date("2020-02-19"), as.Date("2022-06-30")),
    breaks = x_breaks,
    labels = x_labels,
    expand = c(0, 0)
  ) +
  labs(
    title = "S&P 500 performance by sector, change from prepandemic high on Feb. 19, 2020",
    x = NULL,
    y = NULL,
    color = NULL
  ) +
  theme_minimal(base_family = "sans", base_size = 12) +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    axis.text.x = element_text(color = "#555555", size = 11, margin = margin(t = 10)),
    axis.text.y = element_text(color = "#555555", size = 11),
    axis.ticks = element_blank(),
    plot.title = element_text(face = "bold", size = 13, hjust = 0),
    legend.position = c(1.05, 0.63),
    legend.justification = c(0, 0.5),
    legend.text = element_text(color = "#444444", size = 11),
    legend.key = element_rect(fill = "white", color = NA),
    plot.margin = margin(t = 12, r = 120, b = 55, l = 10)
  ) +
  coord_cartesian(clip = "off")

print(p)

# Footnotes (bottom-left), placed using grid so no extra packages are required
grid.text(
  "Note: Materials, consumer staples, industrials, financials and real estate not shown.",
  x = unit(0.08, "npc"),
  y = unit(0.04, "npc"),
  just = c("left", "bottom"),
  gp = gpar(col = "#666666", fontsize = 10, fontfamily = "sans")
)
grid.text(
  "Source: FactSet",
  x = unit(0.08, "npc"),
  y = unit(0.015, "npc"),
  just = c("left", "bottom"),
  gp = gpar(col = "#666666", fontsize = 10, fontfamily = "sans")
)

