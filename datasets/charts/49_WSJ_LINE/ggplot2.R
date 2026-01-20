library(ggplot2)
library(grid)   # for unit()

df <- data.frame(
  year  = c(2001,2002,2003,2004,2005,2006,2007,2008,2009,2010,2011,2012,2013,2014,2015,2016,2017,2018,2019,2020,2021,2022),
  value = c(130, 170, 170, 170, 160, 110,  95, 115, 130, 135, 140, 138, 152, 172, 225, 330, 410, 520, 620, 585, 600, 620)
)

x_ticks <- c(2001, 2005, 2010, 2015, 2020, 2021)
y_ticks <- c(0, 150, 300, 450, 600)

p <- ggplot(df, aes(year, value)) +
  # horizontal gridlines only
  geom_hline(yintercept = y_ticks, color = "#e8e8e8", linewidth = 0.6) +
  geom_line(color = "#ff3b3b", linewidth = 0.9, lineend = "round", linejoin = "round") +
  geom_point(color = "#ff3b3b", fill = "#ff3b3b", size = 2.4) +
  scale_x_continuous(
    limits = c(2001, 2022),
    breaks = x_ticks,
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(0, 600),
    breaks = y_ticks,
    labels = function(v) ifelse(v == 600, "600 thousand", as.character(v)),
    expand = c(0, 0)
  ) +
  labs(
    title = "Communist Party members and others disciplined by party inspectors",
    caption = "Notes: First data point is for January to November 2000.   Source: Central Commission for Discipline Inspection",
    x = NULL, y = NULL
  ) +
  theme_minimal(base_size = 12) +
  theme(
    plot.background  = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    panel.grid.major = element_blank(),
    panel.grid.minor = element_blank(),

    axis.text = element_text(color = "#7a7a7a", size = 12, family = "sans"),
    axis.ticks.x = element_line(color = "#9a9a9a", linewidth = 0.5),
    axis.ticks.length.x = unit(4, "pt"),
    axis.line.x = element_line(color = "#9a9a9a", linewidth = 0.5),
    axis.line.y = element_blank(),
    axis.ticks.y = element_blank(),

    plot.title = element_text(color = "#3a3a3a", face = "bold", size = 20, hjust = 0, family = "sans"),
    plot.caption = element_text(color = "#9a9a9a", size = 11, hjust = 0, family = "sans"),

    plot.margin = margin(t = 15, r = 20, b = 15, l = 15)
  )

print(p)

