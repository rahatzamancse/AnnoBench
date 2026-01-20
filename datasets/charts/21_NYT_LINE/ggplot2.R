# ggplot2 replication (no name labels). Requires: ggplot2, dplyr
# install.packages(c("ggplot2","dplyr"))

library(ggplot2)
library(dplyr)

df <- tibble::tribble(
  ~year, ~justice, ~party, ~score,
  1988,"Kennedy","R", 1.0,
  1990,"Kennedy","R", 0.8,
  1992,"Kennedy","R", 0.6,
  1994,"Kennedy","R", 0.5,
  1996,"Kennedy","R", 0.6,
  1998,"Kennedy","R", 0.6,
  2000,"Kennedy","R", 0.3,
  2002,"Kennedy","R", 0.1,
  2004,"Kennedy","R", 0.0,
  2006,"Kennedy","R", 0.3,
  2008,"Kennedy","R", 0.4,
  2010,"Kennedy","R", 0.3,
  2012,"Kennedy","R", 0.1,
  2014,"Kennedy","R",-0.2,
  2016,"Kennedy","R", 0.1,
  2017,"Kennedy","R", 0.5,

  1992,"Thomas","R", 2.6,
  1994,"Thomas","R", 3.3,
  1996,"Thomas","R", 3.7,
  1998,"Thomas","R", 3.8,
  2000,"Thomas","R", 3.8,
  2002,"Thomas","R", 3.9,
  2004,"Thomas","R", 4.0,
  2006,"Thomas","R", 3.8,
  2008,"Thomas","R", 3.4,
  2010,"Thomas","R", 3.1,
  2012,"Thomas","R", 3.0,
  2014,"Thomas","R", 3.0,
  2016,"Thomas","R", 3.0,
  2017,"Thomas","R", 3.0,

  2006,"Alito","R", 1.2,
  2008,"Alito","R", 1.6,
  2010,"Alito","R", 1.9,
  2012,"Alito","R", 2.0,
  2014,"Alito","R", 1.7,
  2016,"Alito","R", 1.9,
  2017,"Alito","R", 2.2,

  2006,"Roberts","R", 1.3,
  2008,"Roberts","R", 1.2,
  2010,"Roberts","R", 0.9,
  2012,"Roberts","R", 0.4,
  2014,"Roberts","R", 0.0,
  2016,"Roberts","R", 0.2,
  2017,"Roberts","R", 0.6,

  2017,"Gorsuch","R", 1.1,

  1994,"Breyer","D",-0.4,
  1996,"Breyer","D",-0.8,
  1998,"Breyer","D",-1.2,
  2000,"Breyer","D",-1.5,
  2002,"Breyer","D",-1.6,
  2004,"Breyer","D",-1.4,
  2006,"Breyer","D",-1.6,
  2008,"Breyer","D",-1.5,
  2010,"Breyer","D",-1.6,
  2012,"Breyer","D",-1.7,
  2014,"Breyer","D",-1.6,
  2016,"Breyer","D",-1.7,
  2017,"Breyer","D",-1.7,

  2010,"Kagan","D",-1.6,
  2012,"Kagan","D",-1.8,
  2014,"Kagan","D",-1.7,
  2016,"Kagan","D",-1.8,
  2017,"Kagan","D",-1.8,

  1994,"Ginsburg","D",-0.6,
  1996,"Ginsburg","D",-1.0,
  1998,"Ginsburg","D",-1.4,
  2000,"Ginsburg","D",-1.6,
  2002,"Ginsburg","D",-1.7,
  2004,"Ginsburg","D",-1.8,
  2006,"Ginsburg","D",-1.7,
  2008,"Ginsburg","D",-1.8,
  2010,"Ginsburg","D",-2.4,
  2012,"Ginsburg","D",-3.0,
  2014,"Ginsburg","D",-3.1,
  2016,"Ginsburg","D",-3.2,
  2017,"Ginsburg","D",-3.0,

  2010,"Sotomayor","D",-2.0,
  2012,"Sotomayor","D",-2.7,
  2014,"Sotomayor","D",-3.1,
  2016,"Sotomayor","D",-3.4,
  2017,"Sotomayor","D",-3.5
) %>%
  mutate(colorKey = ifelse(justice == "Kennedy", "Kennedy", party))

# Colors (match the Vega/Vega-Lite)
col_map <- c(R = "#D7191C", D = "#2C7BB6", Kennedy = "#F2C84B")

# Legend as two line segments (top, horizontal), like the source chart
legend_df <- tibble::tribble(
  ~x, ~xend, ~y, ~yend, ~label, ~key,
   0,   46,   0,   0,   "Nominated by a Republican", "R",
  250, 296,   0,   0,   "Nominated by a Democrat",   "D"
)
legend_text_df <- tibble::tribble(
  ~x,  ~y, ~label,
   54,  0, "Nominated by a Republican",
  304,  0, "Nominated by a Democrat"
)

p <- ggplot(df, aes(x = year, y = score, group = justice)) +
  # y gridlines at -4,-2,2,4
  geom_hline(yintercept = c(-4, -2, 2, 4), color = "#e6e6e6", linewidth = 0.6) +
  # zero rule
  geom_hline(yintercept = 0, color = "#333333", linewidth = 0.6) +
  # series lines
  geom_line(aes(color = colorKey), linewidth = 0.9) +

  # manual "legend" drawn at top inside plot region
  geom_segment(
    data = legend_df,
    aes(x = x, xend = xend, y = y, yend = yend, color = key),
    inherit.aes = FALSE,
    linewidth = 1.0
  ) +
  geom_text(
    data = legend_text_df,
    aes(x = x, y = y, label = label),
    inherit.aes = FALSE,
    hjust = 0, vjust = 0.5,
    family = "sans",
    size = 4,
    color = "#555555"
  ) +

  scale_color_manual(values = col_map, guide = "none") +
  scale_x_continuous(
    breaks = pretty(df$year, n = 8),
    labels = function(x) format(x, scientific = FALSE, trim = TRUE),
    expand = expansion(mult = c(0, 0))
  ) +
  scale_y_continuous(
    limits = c(-4, 4),
    breaks = c(-4, -2, 2, 4),
    labels = function(v) ifelse(v > 0, paste0("+", v), as.character(v)),
    expand = expansion(mult = c(0, 0))
  ) +
  labs(x = NULL, y = NULL) +
  annotate(
    "text",
    x = min(df$year),
    y = 0,  # will be overridden by vjust + nudge; easier to place with coords
    label = "Martin-\nQuinn\nscore",
    hjust = 0, vjust = 0.5,
    family = "sans",
    size = 4.2,
    color = "#777777"
  ) +
  coord_cartesian(clip = "off") +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_blank(),  # we drew custom hlines
    axis.line.x = element_line(color = "#cccccc", linewidth = 0.6),
    axis.ticks.x = element_line(color = "#cccccc", linewidth = 0.6),
    axis.ticks.y = element_blank(),
    axis.text.x = element_text(color = "#555555", size = 11),
    axis.text.y = element_text(color = "#777777", size = 11),
    plot.margin = margin(t = 30, r = 90, b = 40, l = 70, unit = "pt")
  )

# Reposition the y-axis multiline label a bit to mimic the source (left-middle)
# In ggplot, easiest is to nudge with annotation coords (in data space):
p <- p + annotate(
  "text",
  x = min(df$year),
  y = 0,
  label = "Martin-\nQuinn\nscore",
  hjust = 0, vjust = 0.5,
  family = "sans",
  size = 4.2,
  color = "#777777"
)

print(p)

