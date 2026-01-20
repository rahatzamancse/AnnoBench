library(ggplot2)
library(dplyr)
library(tibble)

df <- tibble(
  start = c(
    "October 1873","August 1929","March 1882","April 1865","January 1910",
    "September 1902","January 1913","June 1857","June 1869","December 1895",
    "June 1899","January 1920","December 2007","January 1893","November 1973",
    "July 1981","May 1923","March 1887","May 1907","October 1926","May 1937",
    "November 1948","December 1969","July 1953","April 1960","July 1890",
    "October 1860","February 1945","August 1957","July 1990","March 2001",
    "August 1918","January 1980","February 2020"
  ),
  months = c(
    65,43,38,30,24,
    23,23,18,18,18,
    18,18,18,17,16,
    16,14,13,13,13,13,
    11,11,10,10,8,
    8,8,8,8,8,
    7,6,2
  ),
  era = c(
    "1857-1979","1857-1979","1857-1979","1857-1979","1857-1979",
    "1857-1979","1857-1979","1857-1979","1857-1979","1857-1979",
    "1857-1979","1857-1979","1980-2022","1857-1979","1857-1979",
    "1980-2022","1857-1979","1857-1979","1857-1979","1857-1979","1857-1979",
    "1857-1979","1857-1979","1857-1979","1857-1979","1857-1979",
    "1857-1979","1857-1979","1857-1979","1980-2022","1980-2022",
    "1857-1979","1980-2022","1980-2022"
  )
) %>%
  arrange(desc(months)) %>%
  mutate(start = factor(start, levels = start))

cols <- c("1857-1979" = "#d99ab4", "1980-2022" = "#6f6f6f")

ggplot(df, aes(x = months, y = start, fill = era)) +
  geom_col(width = 0.72) +
  scale_fill_manual(values = cols) +
  scale_x_continuous(
    limits = c(0, 66),
    breaks = c(0, 12, 24, 36, 48, 60),
    expand = c(0, 0),
    position = "top"
  ) +
  labs(
    title = "Past recessions since 1857, sorted by duration",
    x = "MONTHS",
    y = "START DATE",
    caption = "Source: National Bureau of Economic Research",
    fill = NULL
  ) +
  theme_minimal() +
  theme(
    panel.grid.major.x = element_line(color = "#e9e9e9", linewidth = 0.6),
    panel.grid.minor.x = element_blank(),
    panel.grid.major.y = element_blank(),

    axis.ticks.x = element_line(color = "#cfcfcf", linewidth = 0.6),
    axis.ticks.y = element_blank(),

    axis.text.x = element_text(color = "#4a4a4a", size = 12),
    axis.text.y = element_text(color = "#4a4a4a", size = 12),

    axis.title.x = element_text(color = "#4a4a4a", size = 12, face = "bold", margin = margin(b = 8)),
    axis.title.y = element_text(color = "#7a7a7a", size = 11, face = "bold", margin = margin(r = 10)),

    plot.title = element_text(size = 16, face = "bold", hjust = 0, margin = margin(b = 10)),
    plot.caption = element_text(color = "#6b6b6b", size = 12, hjust = 0),

    legend.position = c(0.68, 0.70),
    legend.justification = c(0, 0),
    legend.direction = "vertical",
    legend.text = element_text(color = "#4a4a4a", size = 12),

    plot.margin = margin(t = 20, r = 45, b = 20, l = 35)
  )

