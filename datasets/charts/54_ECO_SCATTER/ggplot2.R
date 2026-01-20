# Replicate the chart in R with ggplot2 (no annotations like callouts/arrows).
# Uses only ggplot2 + grid/gtable (comes with ggplot2 dependencies).

library(ggplot2)
library(grid)
library(gtable)

df <- data.frame(
  maker = c(
    rep("Goldman Sachs", 5),
    rep("OECD", 2),
    rep("EIU", 7),
    "The Economist"
  ),
  yearMade = c(
    2003, 2008, 2009, 2011, 2022,
    2018, 2021,
    2012, 2014, 2015, 2020, 2021, 2022, 2023,
    2010
  ),
  overtakeYear = c(
    2041, 2027, 2027, 2026, 2035,
    2025, 2030,
    2021, 2024, 2032, 2029, 2032, 2037, 2039,
    2019
  )
)

cols <- c(
  "Goldman Sachs" = "#6b6a58",
  "OECD" = "#bdb9ad",
  "EIU" = "#f44336",
  "The Economist" = "#f3a3a4"
)

x_breaks <- 2003:2023
x_labels <- function(x) {
  sapply(x, function(v) {
    if (v == 2003) "2003"
    else if (v %% 5 == 0 || v == 2023) substr(as.character(v), 3, 4)
    else ""
  })
}

p <- ggplot(df, aes(x = yearMade, y = overtakeYear, color = maker)) +
  # trend line
  geom_smooth(
    method = "loess",
    span = 0.55,
    se = FALSE,
    linewidth = 2.2,
    color = "#b6b6b6"
  ) +
  # points
  geom_point(size = 4.4) +
  scale_color_manual(values = cols) +
  scale_x_continuous(
    limits = c(2003, 2023),
    breaks = x_breaks,
    labels = x_labels,
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(2015, 2045),
    breaks = c(2015, 2020, 2025, 2030, 2035, 2040, 2045),
    position = "right",
    expand = c(0, 0)
  ) +
  labs(
    title = "(Probably) right the first time",
    subtitle = "Forecasts of year China’s GDP will overtake the United States’",
    x = "Year forecast was made",
    y = NULL,
    color = "Made by:",
    caption = "Sources: Goldman Sachs; OECD; EIU; The Economist"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    # layout / spacing so title + legend don't overlap
    plot.title.position = "plot",
    plot.title = element_text(size = 22, face = "bold", color = "black", margin = margin(b = 6)),
    plot.subtitle = element_text(size = 18, color = "black", margin = margin(b = 14)),
    plot.margin = margin(t = 18, r = 18, b = 18, l = 18),

    legend.position = "top",
    legend.direction = "horizontal",
    legend.justification = "left",
    legend.title = element_text(size = 14, color = "black"),
    legend.text = element_text(size = 14, color = "black"),
    legend.key.width = unit(16, "pt"),
    legend.spacing.x = unit(14, "pt"),

    # axes + grid styling
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#d8d8d8", linewidth = 0.6),

    axis.text.x = element_text(size = 14, color = "black", margin = margin(t = 8)),
    axis.ticks.x = element_line(color = "black", linewidth = 0.8),
    axis.ticks.length.x = unit(8, "pt"),
    axis.text.y = element_text(size = 14, color = "black"),
    axis.title.x = element_text(size = 16, color = "black", margin = margin(t = 12)),

    # caption
    plot.caption = element_text(size = 13, color = "#8c8c8c", hjust = 0)
  ) +
  guides(
    color = guide_legend(nrow = 2, byrow = TRUE, override.aes = list(size = 5))
  )

# --- Add the small red bar above the title (like the original) ---
g <- ggplotGrob(p)

# A red rectangle grob placed in the top title area.
red_bar <- rectGrob(
  gp = gpar(fill = "#e11c1c", col = NA)
)

# Add it near the left within the top rows of the gtable.
# These indices are reasonably stable for ggplot2 title layout.
# If it shifts slightly in your environment, tweak t/l/b/r below.
g <- gtable_add_grob(
  g,
  grobs = red_bar,
  t = 1, l = 2, b = 1, r = 2,
  z = Inf,
  clip = "off"
)

grid.newpage()
grid.draw(g)

