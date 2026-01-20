library(ggplot2)
library(dplyr)

# Data (values in thousands)
df <- tibble::tribble(
  ~date,        ~k,
  "2020-02-01",   0,
  "2020-02-15",   0,
  "2020-03-01",   0.2,
  "2020-03-10",   1.0,
  "2020-03-20",   8.0,
  "2020-03-30",  22.0,
  "2020-04-10",  28.0,
  "2020-04-20",  27.0,
  "2020-04-30",  24.0,
  "2020-05-10",  21.0,
  "2020-05-20",  19.0,
  "2020-05-31",  18.0,
  "2020-06-10",  18.0,
  "2020-06-20",  21.0,
  "2020-06-30",  30.0,
  "2020-07-10",  50.0,
  "2020-07-20",  63.0,
  "2020-07-31",  60.0,
  "2020-08-10",  50.0,
  "2020-08-20",  42.0,
  "2020-08-31",  36.0,
  "2020-09-10",  33.0,
  "2020-09-20",  38.0,
  "2020-09-30",  37.0,
  "2020-10-10",  40.0,
  "2020-10-20",  48.0,
  "2020-10-31",  62.0,
  "2020-11-05",  75.0,
  "2020-11-10",  95.0,
  "2020-11-15", 130.0,
  "2020-11-20", 165.0,
  "2020-11-25", 170.0
) %>%
  mutate(date = as.Date(date))

# X tick positions + labels to match the figure
x_breaks <- as.Date(c(
  "2020-02-01","2020-03-01","2020-04-01","2020-05-01","2020-06-01",
  "2020-07-01","2020-08-01","2020-09-01","2020-10-01","2020-11-01"
))
x_labels <- c("Feb. 2020","March","April","May","June","July","Aug.","Sept.","Oct.","Nov.")

# Y ticks + labels (top tick has "200 thousand")
y_breaks <- c(0, 25, 50, 75, 100, 125, 150, 175, 200)
y_labels <- c("0","25","50","75","100","125","150","175","200 thousand")

p <- ggplot(df, aes(x = date, y = k)) +
  geom_line(linewidth = 0.8, colour = "#f28e1c", lineend = "round", linejoin = "round") +
  scale_x_date(breaks = x_breaks, labels = x_labels, expand = c(0, 0)) +
  scale_y_continuous(
    limits = c(0, 200),
    breaks = y_breaks,
    labels = y_labels,
    expand = c(0, 0)
  ) +
  labs(
    title = "Daily Covid-19 cases in the U.S., 7-day rolling average",
    x = NULL, y = NULL,
    caption = "Source: Johns Hopkins University"
  ) +
  theme_minimal(base_family = "sans", base_size = 12) +
  theme(
    # Title
    plot.title = element_text(face = "bold", size = 16, hjust = 0),
    plot.title.position = "plot",

    # Caption (source)
    plot.caption = element_text(hjust = 0, color = "#6b6b6b", size = 12),
    plot.caption.position = "plot",

    # Gridlines: only horizontal, light gray
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#e6e6e6", linewidth = 0.5),

    # Axis styling: black axis lines + ticks, gray labels
    axis.text = element_text(color = "#4d4d4d"),
    axis.ticks = element_line(color = "black", linewidth = 0.5),
    axis.ticks.length = grid::unit(5, "pt"),
    axis.line = element_line(color = "black", linewidth = 0.5),

    # Margins to mimic the layout
    plot.margin = margin(t = 10, r = 20, b = 20, l = 10),

    # Background
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA)
  ) +
  coord_cartesian(clip = "off")

print(p)

