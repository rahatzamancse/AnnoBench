library(ggplot2)

# --------------------
# Data
# --------------------
df <- data.frame(
  day = c(
    0,5,10,15,18,20,22,24,26,28,30,32,34,36,38,40,42,44,45,46,47,48,49,50,55,
    0,10,20,30,40,50,60,70,80,90,100,110,120,130,140,150
  ),
  series = c(rep("Covid-19", 25), rep("SARS", 16)),
  cases = c(
    0,0,0,0,300,1200,3200,7000,12000,18500,25000,31500,38000,43500,47000,50500,51500,52000,68000,70000,72000,74000,76000,78000,82000,
    0,80,220,520,900,1400,1900,2600,3600,4600,5400,6000,6400,6700,6900,7000
  )
)

# Endpoint dots (last day per series)
df_end <- do.call(
  rbind,
  lapply(split(df, df$series), function(d) d[which.max(d$day), ])
)
row.names(df_end) <- NULL

# Labels positioned to match the screenshot roughly
lab_df <- data.frame(
  day   = c(33,   121,  0),
  cases = c(36000, 7600, 75000),
  label = c("Covid-19", "SARS", "75,000 reported cases"),
  col   = c("#d61c1c",  "#9a9a9a", "#9a9a9a"),
  face  = c("bold",     "bold",    "plain"),
  size  = c(4.0,        4.0,       3.6)
)

bottom_title <- "The first day that W.H.O. received reports of the outbreaks"
bottom_notes <- paste(
  "Notes: The official World Health Organization case count for SARS was delayed at the beginning of the",
  "outbreak. Some cases were suspected but not confirmed; SARS is a diagnosis

