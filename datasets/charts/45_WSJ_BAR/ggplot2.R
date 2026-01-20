# ggplot2 recreation of the U.S. recessions timeline (matches the provided Vega/D3 layout)
# Packages
library(ggplot2)
library(dplyr)
library(lubridate)

# Data
recessions <- tibble::tribble(
  ~start,   ~end,
  "1857-06","1858-12",
  "1860-10","1861-06",
  "1865-04","1867-12",
  "1869-06","1870-12",
  "1873-10","1879-03",
  "1882-03","1885-05",
  "1887-03","1888-04",
  "1890-07","1891-05",
  "1893-01","1894-06",
  "1895-12","1897-06",
  "1899-06","1900-12",
  "1902-09","1904-08",
  "1907-05","1908-06",
  "1910-01","1912-01",
  "1913-01","1914-12",
  "1918-08","1919-03",
  "1920-01","1921-07",
  "1923-05","1924-07",
  "1926-10","1927-11",
  "1929-08","1933-03",
  "1937-05","1938-06",
  "1945-02","1945-10",
  "1948-11","1949-10",
  "1953-07","1954-05",
  "1957-08","1958-04",
  "1960-04","1961-02",
  "1969-12","1970-11",
  "1973-11","1975-03",
  "1980-01","1980-07",
  "1981-07","1982-11",
  "1990-07","1991-03",
  "2001-03","2001-11",
  "2007-12","2009-06",
  "2020-02","2020-04"
) %>%
  mutate(
    startDate = as.Date(paste0(start, "-01")),
    endDate   = as.Date(paste0(end, "-01"))
  )

# Tick positions + labels (match the Vega spec)
tick_dates <- as.Date(c(
  "1860-01-01","1870-01-01","1880-01-01","1890-01-01",
  "1900-01-01","1910-01-01","1920-01-01","1930-01-01",
  "1940-01-01","1950-01-01","1960-01-01","1970-01-01",
  "1980-01-01","1990-01-01","2000-01-01","2010-01-01","2020-01-01"
))

tick_labels <- vapply(tick_dates, function(d) {
  y <- as.integer(format(d, "%Y"))
  if (y %% 100 == 0) sprintf("%d", y) else paste0("'", format(d, "%y"))
}, character(1))

# Colors
recession_fill <- "#d6bf6a"
axis_stroke <- "#6a6a6a"
axis_label <- "#4a4a4a"

# Plot
p <- ggplot() +
  # recession rectangles
  geom_rect(
    data = recessions,
    aes(xmin = startDate, xmax = endDate, ymin = 0, ymax = 1),
    fill = recession_fill,
    color = NA
  ) +
  # draw the x-axis baseline explicitly (to match the D3/Vega rule)
  geom_segment(
    aes(x = as.Date("1856-01-01"), xend = as.Date("2021-01-01"), y = 0, yend = 0),
    linewidth = 0.4,
    color = axis_stroke
  ) +
  # coordinate system: single band from y=0..1, no y-axis
  scale_y_continuous(limits = c(0, 1), expand = c(0, 0)) +
  scale_x_date(
    limits = as.Date(c("1856-01-01", "2021-01-01")),
    breaks = tick_dates,
    labels = tick_labels,
    expand = c(0, 0)
  ) +
  labs(
    title = "U.S. recessions",
    caption = "Source: Federal Reserve Bank of St. Louis"
  ) +
  theme_minimal(base_family = "sans-serif") +
  theme(
    # remove all gridlines
    panel.grid = element_blank(),

    # remove y axis visuals
    axis.title.y = element_blank(),
    axis.text.y  = element_blank(),
    axis.ticks.y = element_blank(),

    # x axis styling
    axis.title.x = element_blank(),
    axis.text.x  = element_text(color = axis_label, size = 12),
    axis.ticks.x = element_line(color = axis_stroke, linewidth = 0.4),
    axis.ticks.length = unit(6, "pt"),

    # hide default axis line (we drew our own baseline)
    axis.line.x = element_blank(),

    # titles/caption styling and spacing similar to Vega padding
    plot.title = element_text(face = "bold", size = 14, hjust = 0),
    plot.caption = element_text(color = axis_stroke, size = 12, hjust = 0),

    # margins approximate padLeft/padRight/padTop/padBottom
    plot.margin = margin(t = 46, r = 20, b = 58, l = 50),

    # white background
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA)
  )

