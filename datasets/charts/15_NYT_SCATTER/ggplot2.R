# ggplot2 recreation (no name annotations)
# Matches: white background, light gray grid, no panel border, bottom x-axis title,
# top-left title text, horizontal rule at y=0, blue points with white stroke.

library(ggplot2)

df <- data.frame(
  salary = c(
    14.5, 24.0, 25.0, 30.0, 22.0, 18.5, 31.0, 23.0, 23.5, 19.5,
    16.5, 16.5, 24.5, 24.0, 24.0, 14.5, 19.5, 21.0, 22.0, 16.5,
    17.5, 15.0, 17.0, 13.5, 15.0, 21.0, 26.5, 24.5, 32.0, 34.5,
    28.0, 26.0, 27.0, 31.0, 19.0, 20.0, 20.0, 20.0, 25.0, 24.0,
    22.0, 25.0, 17.0, 17.5, 15.5, 12.5, 14.5, 15.0, 15.0
  ),
  war = c(
    8.7, 9.2, 8.0, 7.2, 6.7, 5.8, 5.8, 5.3, 4.9, 4.9,
    4.7, 4.5, 4.5, 4.0, 3.7, 3.6, 3.8, 4.2, 3.4, 3.3,
    3.0, 3.1, 2.8, 2.8, 2.4, 3.0, 3.0, 2.6, 2.8, 4.1,
    2.2, 1.8, 1.2, 1.4, 2.2, 1.7, 1.2, 0.8, 0.8, 0.1,
    -0.2, -1.0, 0.2, -0.5, 1.5, 1.4, 1.1, 0.9, 0.6
  )
)

x_breaks <- c(5, 10, 15, 20, 25, 30, 35)
y_breaks <- c(-2, 0, 2, 4, 6, 8, 10)

ggplot(df, aes(x = salary, y = war)) +
  # horizontal baseline at y=0
  geom_hline(yintercept = 0, color = "#6f6f6f", linewidth = 0.5) +
  # points (filled blue with white stroke)
  geom_point(
    shape = 21,
    size = sqrt(85 / pi),     # approximate Vega "size" area=85
    fill = "#4E86B7",
    color = "white",
    stroke = 0.35,
    alpha = 0.85
  ) +
  scale_x_continuous(
    limits = c(5, 35),
    breaks = x_breaks,
    labels = function(x) ifelse(x == 5, "$5 million", paste0("$", x)),
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(-2, 10),
    breaks = y_breaks,
    expand = c(0, 0)
  ) +
  labs(x = "AVERAGE YEARLY SALARY DURING CONTRACT", y = NULL) +
  annotate(
    "text",
    x = 5, y = 10,
    label = "10 AVERAGE YEARLY WAR DURING CONTRACT",
    hjust = 0, vjust = 1.2,
    family = "sans",
    size = 12 / 3.88,  # ggplot size is in mm; this approximates 12px
    color = "#5f5f5f"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    panel.grid.major = element_line(color = "#e6e6e6", linewidth = 0.5),
    panel.grid.minor = element_blank(),

    axis.title.x = element_text(color = "#6b6b6b", size = 10, margin = margin(t = 18)),
    axis.text = element_text(color = "#6b6b6b", size = 11),

    axis.ticks = element_line(color = "#cfcfcf", linewidth = 0.5),
    axis.ticks.length = unit(4, "pt"),

    axis.line = element_blank(),
    panel.border = element_blank(),

    plot.margin = margin(t = 35, r = 25, b = 55, l = 55)
  )

