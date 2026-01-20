# Replicate the chart in ggplot2 (no extra callouts; uses safe default "sans" font)
library(ggplot2)
library(grid)

df <- data.frame(
  category = c(
    "USSR, second world war",
    "United States, second world war",
    "United States, Korean war",
    "Russia, Ukraine war",
    "United States, Vietnam war",
    "United States, Iraq war",
    "USSR, Afghanistan war",
    "United States, Gulf war"
  ),
  value = c(61.3, 53.1, 4.2, 3.0, 2.3, 1.0, 0.4, 0.3)
)

# Ensure the same top-to-bottom order as the reference image
df$category <- factor(df$category, levels = rev(df$category))

blue <- "#1f5a94"
gridc <- "#d9d9d9"
red  <- "#e41e1e"
foot <- "#8a8a8a"

p <- ggplot(df, aes(x = value, y = category)) +
  # Bars
  geom_col(fill = blue, width = 0.72) +

  # Thick zero line
  geom_vline(xintercept = 0, linewidth = 0.9, color = "black") +

  # Value labels for < 10
  geom_text(
    data = subset(df, value < 10),
    aes(label = sprintf("%.1f", value)),
    hjust = 0, nudge_x = 0.8,
    color = blue, fontface = "bold", size = 6
  ) +

  # Axes / scales
  scale_x_continuous(
    limits = c(0, 62),
    breaks = c(0, 10, 20, 30, 40, 50, 60),
    position = "top",
    expand = expansion(mult = c(0, 0.01))
  ) +

  labs(
    title = "History lesson",
    subtitle = "Selected countries’ war budgets*, % of GDP",
    x = NULL, y = NULL
  ) +

  coord_cartesian(clip = "off") +

  theme_minimal(base_family = "sans") +
  theme(
    # Layout / margins to make space for title + footnotes
    plot.margin = unit(c(18, 18, 42, 18), "pt"),

    # Title styling
    plot.title = element_text(size = 22, face = "bold", hjust = 0, margin = margin(b = 6)),
    plot.subtitle = element_text(size = 17, hjust = 0, margin = margin(b = 18)),

    # Gridlines: vertical only
    panel.grid.major.x = element_line(color = gridc, linewidth = 0.8),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_blank(),

    # Axis styling
    axis.text.x = element_text(size = 14, color = "black"),
    axis.text.y = element_text(size = 15, color = "black"),
    axis.ticks.x = element_line(color = "black", linewidth = 0.8),
    axis.ticks.length.x = unit(5, "pt"),

    # Remove spines
    axis.line = element_blank()
  ) +

  # Red rule at top-left (inside the plot region above panel)
  annotation_custom(
    grob = rectGrob(gp = gpar(col = NA, fill = red)),
    xmin = -22, xmax = -17, ymin = length(levels(df$category)) + 1.0, ymax = length(levels(df$category)) + 1.2
  ) +

  # Footnotes (left sources + right note)
  annotation_custom(
    grob = textGrob(
      "Sources: Anatoly Karlin; Benjamin Hildenstock; CIA; Congressional Research Service;\nElina Ribakova; IMF; Ianis Kluge; Mark Harrison; Philippe Lemoine; The Economist",
      x = unit(0, "npc"), y = unit(0, "npc"),
      just = c("left", "bottom"),
      gp = gpar(col = foot, fontsize = 10, fontfamily = "sans")
    ),
    xmin = 0, xmax = 0, ymin = -1.55, ymax = -1.55
  ) +
  annotation_custom(
    grob = textGrob(
      "*Annual budget at peak of spending",
      x = unit(1, "npc"), y = unit(0, "npc"),
      just = c("right", "bottom"),
      gp = gpar(col = foot, fontsize = 10, fontfamily = "sans")
    ),
    xmin = 62, xmax = 62, ymin = -1.55, ymax = -1.55
  )

print(p)

