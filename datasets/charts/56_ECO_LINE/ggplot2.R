# ggplot2 recreation (no annotations)
# Produces a static chart matching the D3/Vega styling as closely as possible.

suppressPackageStartupMessages({
  library(ggplot2)
  library(grid)
})

df <- data.frame(
  year = c(
    1980,1981,1982,1983,1984,1985,1986,1987,1988,1989,
    1990,1991,1992,1993,1994,1995,1996,1997,1998,1999,
    2000,2001,2002,2003,2004,2005,2006,2007,2008,2009,
    2010,2011,2012,2013,2014,2015,2016,2017,2018,2019,
    2020,2021,2022
  ),
  deaths = c(
    46.0,46.1,46.3,46.8,47.0,47.3,47.6,47.5,47.7,48.4,
    48.2,48.7,49.2,49.4,50.0,50.7,50.6,50.7,50.7,51.0,
    51.2,51.3,51.3,51.7,52.0,52.2,52.0,52.4,53.0,52.9,
    53.2,53.3,53.6,53.8,54.0,54.5,54.7,55.2,55.6,56.0,
    62.5,68.5,66.5
  )
)

# Tick positions and labels to mimic: 1980, 85, 90, 95, 2000, 05, 10, 15, 20, 22
x_breaks <- c(1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2022)
x_labels <- c("1980", "85", "90", "95", "2000", "05", "10", "15", "20", "22")

# Build plot
p <- ggplot(df, aes(x = year, y = deaths)) +
  # horizontal gridlines
  geom_hline(yintercept = c(40, 50, 60, 70), color = "#d9d9d9", linewidth = 0.8) +
  # main line
  geom_line(color = "#ff3b30", linewidth = 2, lineend = "round", linejoin = "round") +
  # title
  ggtitle("world, estimated deaths per year, m") +
  # axes / scales
  scale_x_continuous(
    limits = c(1980, 2022),
    breaks = x_breaks,
    labels = x_labels,
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(40, 70),
    breaks = c(40, 50, 60, 70),
    expand = c(0, 0),
    position = "right"
  ) +
  # theme to match style
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid = element_blank(),          # we draw our own gridlines
    axis.title = element_blank(),
    axis.line = element_blank(),

    # x ticks as visible black marks
    axis.ticks.x = element_line(color = "#111111", linewidth = 0.8),
    axis.ticks.length.x = unit(10, "pt"),

    axis.text.x = element_text(size = 16, color = "#111111", margin = margin(t = 10)),
    axis.text.y = element_text(size = 18, color = "#111111", margin = margin(l = 10)),

    # title styling (bold, left)
    plot.title = element_text(
      hjust = 0, face = "bold", size = 22, color = "#111111",
      margin = margin(b = 12)
    ),

    # approximate padding around the plotting area
    plot.margin = margin(t = 22, r = 26, b = 22, l = 22)
  )

# Add the short black rule above the title (like the source)
g <- ggplotGrob(p)

# position is in "npc" (0..1) relative to full plot drawing region
g <- gtable::gtable_add_grob(
  g,
  grobs = segmentsGrob(
    x0 = unit(0.06, "npc"),
    x1 = unit(0.12, "npc"),
    y0 = unit(0.985, "npc"),
    y1 = unit(0.985, "npc"),
    gp = gpar(col = "#111111", lwd = 2)
  ),
  t = 1, l = 1, r = ncol(g)
)

grid.newpage()
grid.draw(g)

# If you want to save:
# ggsave("chart.png", g, width = 14, height = 4.3, dpi = 150, bg = "white")

