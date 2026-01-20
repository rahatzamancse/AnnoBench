# ggplot2 recreation (plain chart, no annotations)

library(ggplot2)

df <- data.frame(
  date = as.Date(c(
    "2022-01-01","2022-01-10","2022-01-20",
    "2022-02-01","2022-02-10","2022-02-20",
    "2022-03-01","2022-03-10","2022-03-20","2022-03-28",
    "2022-04-05","2022-04-15",
    "2022-05-01","2022-05-20",
    "2022-06-01","2022-06-10","2022-06-15","2022-06-20",
    "2022-07-05","2022-07-10","2022-07-11","2022-07-20","2022-07-21","2022-07-26",
    "2022-08-01","2022-08-10","2022-08-20",
    "2022-09-01","2022-09-08"
  )),
  gwh = c(
    1600,1580,1620,
    1600,1680,1560,
    1720,1700,1200,1680,
    1720,1700,
    1720,1720,
    1700,1550,1200,600,
    600,600,0,0,700,250,
    250,250,250,
    0,0
  )
)

line_color <- "#8b3a2b"
tick_label_color <- "#666666"
grid_color <- "#e6e6e6"
axis_color <- "#999999"

# Month ticks Jan–Sep, labeled like "Jan."
x_breaks <- as.Date(c(
  "2022-01-01","2022-02-01","2022-03-01","2022-04-01","2022-05-01",
  "2022-06-01","2022-07-01","2022-08-01","2022-09-01"
))

# Last point for the end dot
last_pt <- df[which.max(df$date), , drop = FALSE]

p <- ggplot(df, aes(x = date, y = gwh)) +
  # line
  geom_line(color = line_color, linewidth = 0.8, lineend = "round", linejoin = "round") +
  # end-point dot
  geom_point(data = last_pt, aes(x = date, y = gwh), color = line_color, fill = line_color, size = 2.2) +
  # axes/scales
  scale_y_continuous(
    limits = c(0, 2000),
    breaks = c(0, 500, 1000, 1500, 2000),
    expand = c(0, 0)
  ) +
  scale_x_date(
    breaks = x_breaks,
    labels = function(d) paste0(format(d, "%b"), "."),
    expand = c(0, 0)
  ) +
  # titles
  labs(
    title = "Russia has been restricting gas supplies to Germany",
    subtitle = "Daily flow of natural gas via Nord Stream 1 pipeline.",
    x = NULL,
    y = NULL
  ) +
  # theme to match aesthetics
  theme_minimal(base_family = "Helvetica") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = grid_color, linewidth = 0.6),

    axis.text = element_text(color = tick_label_color, size = 10),
    axis.ticks = element_line(color = tick_label_color, linewidth = 0.4),
    axis.ticks.length = unit(3, "pt"),

    axis.line.x = element_line(color = axis_color, linewidth = 0.5),
    axis.line.y = element_line(color = axis_color, linewidth = 0.5),

    plot.title = element_text(size = 16, face = "bold", hjust = 0),
    plot.subtitle = element_text(size = 11, color = "#555555", hjust = 0),

    # margins roughly match Vega padding (top 42, left 58, right 16, bottom 44)
    plot.margin = margin(t = 12, r = 16, b = 18, l = 58, unit = "pt")
  ) +
  # top-left small label and footer (as plain text, not callouts)
  annotate(
    "text",
    x = min(df$date),
    y = 2000,
    label = "2,000 gigawatt hours per day",
    hjust = 0, vjust = -0.6,
    size = 3.2,
    family = "Helvetica",
    color = tick_label_color
  ) +
  annotate(
    "text",
    x = min(df$date),
    y = -120,
    label = "Source: Nord Stream  •  By Jason Karaian",
    hjust = 0, vjust = 1,
    size = 3.2,
    family = "Helvetica",
    color = tick_label_color
  ) +
  coord_cartesian(clip = "off")

print(p)

