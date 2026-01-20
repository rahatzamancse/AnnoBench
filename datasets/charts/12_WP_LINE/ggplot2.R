# ggplot2 replication (no event callout annotations)
# Packages
library(ggplot2)

# Data
df <- data.frame(
  date = as.Date(c(
    "2015-01-01","2015-02-01","2015-03-01","2015-04-01","2015-05-01","2015-06-01",
    "2015-07-01","2015-08-01","2015-09-01","2015-10-01","2015-11-01","2015-12-01",
    "2016-01-01","2016-02-01","2016-03-01","2016-04-01","2016-05-01","2016-06-01",
    "2016-07-01","2016-08-01","2016-09-01","2016-10-01","2016-11-01","2016-12-01",
    "2017-01-01","2017-02-01","2017-03-01","2017-04-01","2017-05-01","2017-06-01",
    "2017-07-01","2017-08-01","2017-09-01","2017-10-01","2017-11-01","2017-12-01",
    "2018-01-01","2018-02-01","2018-03-01","2018-04-01","2018-05-01","2018-06-01",
    "2018-07-01","2018-08-01","2018-09-01","2018-10-01","2018-11-01","2018-12-01",
    "2019-01-01","2019-02-01","2019-03-01","2019-04-01","2019-05-01","2019-06-01",
    "2019-07-01","2019-08-01","2019-09-01","2019-10-01","2019-11-01","2019-12-01",
    "2020-01-01","2020-02-01","2020-03-01","2020-04-01","2020-05-01","2020-06-01",
    "2020-07-01","2020-08-01","2020-09-01","2020-10-01","2020-11-01","2020-12-01",
    "2021-01-01","2021-02-01","2021-03-01","2021-04-01","2021-05-01","2021-06-01",
    "2021-07-01","2021-08-01","2021-09-01","2021-10-01","2021-11-01","2021-12-01",
    "2022-01-01","2022-02-01","2022-03-01","2022-04-01","2022-05-01","2022-06-01",
    "2022-07-01","2022-08-01","2022-09-01","2022-10-01","2022-11-01","2022-12-01"
  )),
  fatalities = c(
    635,558,553,698,705,614,653,466,975,611,320,300,
    313,279,239,75,112,66,111,506,385,349,251,188,
    295,123,141,166,160,172,172,141,150,129,159,171,
    290,603,396,265,339,579,318,283,399,257,468,330,
    276,207,203,223,259,282,307,446,192,164,205,200,
    158,193,191,152,211,162,150,175,187,137,130,172,
    169,156,212,206,159,149,176,139,164,150,169,152,
    185,168,389,707,652,613,512,350,270,245,174,190
  ),
  airstrikes = c(
    -652,-633,-776,-688,-708,-865,-740,-915,-695,-741,-655,-604,
    -526,-533,-560,-557,-473,-459,-439,-631,-610,-672,-602,-542,
    -498,-462,-474,-418,-424,-361,-451,-392,-331,-382,-333,-449,
    -339,-401,-360,-313,-444,-322,-351,-292,-297,-278,-310,-271,
    -249,-277,-219,-245,-286,-330,-315,-268,-258,-217,-257,-245,
    -296,-285,-306,-241,-279,-246,-257,-243,-235,-251,-269,-254,
    -298,-249,-261,-275,-236,-256,-286,-300,-272,-282,-314,-290,
    -260,-271,-301,-351,-334,-404,-462,-408,-377,-353,-251,-225
  )
)

# Use an index for even spacing like the original (monthly bars with no x-axis ticks)
df$idx <- seq_len(nrow(df))

p <- ggplot(df) +
  # faint horizontal gridlines
  geom_hline(yintercept = c(-1000, -500, 0, 500, 1000), color = "#d9d9d9", linewidth = 0.4) +
  # baseline emphasized
  geom_hline(yintercept = 0, color = "#3a3a3a", linewidth = 0.6) +
  # bars (up fatalities)
  geom_col(aes(x = idx, y = fatalities), width = 0.78, fill = "#d74a3a") +
  # bars (down airstrikes)
  geom_col(aes(x = idx, y = airstrikes), width = 0.78, fill = "#9c9c9c") +
  # series labels
  annotate("text", x = which(df$date == as.Date("2019-07-01")), y = 520,
           label = "FATALITIES", family = "sans", fontface = "bold",
           size = 3.2, color = "#d74a3a") +
  annotate("text", x = which(df$date == as.Date("2019-07-01")), y = -520,
           label = "AIRSTRIKES", family = "sans", fontface = "bold",
           size = 3.2, color = "#9c9c9c") +
  # year labels near baseline
  annotate("text", x = 1, y = 0, label = "2015", family = "sans",
           size = 3.2, color = "#3a3a3a", vjust = -0.8, hjust = 0) +
  annotate("text", x = nrow(df), y = 0, label = "2022", family = "sans",
           size = 3.2, color = "#3a3a3a", vjust = -0.8, hjust = 1) +
  scale_y_continuous(
    limits = c(-1000, 1000),
    breaks = c(-1000, -500, 0, 500, 1000),
    labels = function(x) ifelse(x == 0, "0", format(abs(x), big.mark = ","))
  ) +
  scale_x_continuous(expand = c(0, 0)) +
  labs(title = "Fatalities resulting from airstrikes throughout the war in Yemen") +
  theme_minimal(base_family = "sans") +
  theme(
    plot.title = element_text(face = "bold", size = 14, hjust = 0),
    axis.title = element_blank(),
    axis.text.x = element_blank(),
    axis.ticks.x = element_blank(),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_blank(), # we drew custom gridlines to match styling
    axis.text.y = element_text(size = 10, color = "black"),
    plot.margin = margin(t = 15, r = 15, b = 20, l = 15),
    panel.background = element_rect(fill = "white", color = NA),
    plot.background = element_rect(fill = "white", color = NA)
  )

print(p)

