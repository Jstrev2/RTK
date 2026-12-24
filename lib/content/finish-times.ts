/*
 * Published finish-time statistics for the "average time" pages. Every number
 * was read on the source page on CHECKED, except MARATHON, which
 * scripts/marathon-by-age.mjs works out from an open dataset.
 *
 * There is no 10K page on purpose: no source we could open gives 10K times by
 * age. RunRepeat publishes only overall figures, and Runbundle's are times its
 * own calculator users typed in.
 */
export const CHECKED = "December 23, 2026";

/** "39:02" or "2:19:37" to seconds. */
export const toSeconds = (time: string) => time.split(":").reduce((total, part) => total * 60 + Number(part), 0);

/** HalfRuns, U.S. chip times from 58:20 to 5:00:00. The site adds results every week. */
export const HALF = {
  source: "https://halfruns.com/half-marathon-times",
  year: { year: 2025, average: "2:19:37", median: "2:14:05", finishes: "1,613,124" },
  all: {
    years: "1995 to 2026", average: "2:19:14", median: "2:13:15", finishes: "29,381,809",
    fastQuarter: "1:55:55", slowQuarter: "2:36:35", under130: 2.7, under2: 31.4, menUnder2: 46.4, womenUnder2: 19.9
  },
  men: { average: "2:08:27", median: "2:02:25" },
  women: { average: "2:27:32", median: "2:21:15" },
  /** Age, everyone's median, men average, men median, women average, women median. */
  byAge: [
    ["Under 20", "2:10:25", "2:06:02", "1:58:45", "2:24:10", "2:18:05"],
    ["20 to 29", "2:09:45", "2:03:02", "1:58:15", "2:20:22", "2:15:35"],
    ["30 to 39", "2:10:55", "2:05:23", "1:59:55", "2:24:28", "2:18:45"],
    ["40 to 49", "2:13:35", "2:07:56", "2:01:55", "2:29:54", "2:23:25"],
    ["50 to 59", "2:19:55", "2:14:08", "2:07:45", "2:39:58", "2:33:55"],
    ["60 to 69", "2:30:25", "2:25:22", "2:18:25", "2:52:31", "2:49:05"],
    ["70 and up", "2:49:25", "2:44:24", "2:39:05", "3:09:51", "3:09:35"]
  ]
};

/** RunRepeat with World Athletics, August 28, 2025: averages, about 97% of U.S. marathon results. */
export const MARATHON_US = {
  source: "https://runrepeat.com/uk/the-state-of-us-marathons-2025",
  finishers2024: "432,562",
  /** Group, 2019 average, 2024 average, in hours and minutes. */
  rows: [
    ["Everyone", "4:39", "4:34"],
    ["Men", "4:28", "4:24"],
    ["Women", "4:54", "4:51"],
    ["18 to 24", "4:21", "4:19"],
    ["25 to 34", "4:33", "4:27"],
    ["35 to 44", "4:35", "4:29"],
    ["45 to 54", "4:42", "4:38"],
    ["55 to 64", "4:58", "4:58"],
    ["65 and up", "5:39", "5:35"]
  ]
};

/** Output of scripts/marathon-by-age.mjs: nine large U.S. marathons, 2015 to 2019. */
export const MARATHON = {
  data: "https://doi.org/10.5281/zenodo.6959864",
  paper: "https://doi.org/10.1371/journal.pone.0283851",
  finishes: "855,553",
  men: { average: "4:30:30", median: "4:23:25", fastQuarter: "3:47:39" },
  women: { average: "4:56:52", median: "4:49:53", fastQuarter: "4:13:27" },
  /** Age, men average, men median, women average, women median. */
  byAge: [
    ["18 to 34", "4:21:59", "4:15:25", "4:47:18", "4:40:35"],
    ["35 to 39", "4:22:26", "4:15:32", "4:52:03", "4:45:58"],
    ["40 to 44", "4:25:02", "4:18:02", "4:55:49", "4:49:21"],
    ["45 to 49", "4:29:16", "4:22:09", "5:02:07", "4:55:35"],
    ["50 to 54", "4:34:42", "4:28:03", "5:06:54", "5:00:04"],
    ["55 to 59", "4:44:51", "4:38:17", "5:15:11", "5:08:02"],
    ["60 to 64", "4:58:46", "4:52:04", "5:29:34", "5:24:05"],
    ["65 to 69", "5:16:59", "5:12:03", "5:48:27", "5:45:46"],
    ["70 to 74", "5:40:44", "5:35:53", "6:15:22", "6:09:43"],
    ["75 and up", "6:19:09", "6:17:00", "6:44:45", "6:41:17"]
  ],
  /** Minutes, then the percent of men, women and everyone who finish under it. */
  under: [
    [180, 3.8, 0.7, 2.4],
    [210, 14.9, 4.4, 10.3],
    [240, 34.7, 17.4, 27.1],
    [270, 54.5, 36.3, 46.5],
    [300, 72.2, 57.1, 65.6],
    [360, 92.0, 85.2, 89.0]
  ]
};

export const FIVE_K = {
  /** Outside Run: 2.2 million U.S. results from 2024, ages 10 to 79, times from 12:00 to an hour. */
  recent: {
    source: "https://run.outsideonline.com/road/road-racing/whats-a-good-5k-time-heres-what-the-latest-data-says/",
    results: "2.2 million",
    under20: 1.85,
    /** Age, men median, women median. */
    byAge: [
      ["10 to 14", "30:38", "36:19"],
      ["15 to 18", "26:16", "33:44"],
      ["19 to 22", "28:01", "34:29"],
      ["23 to 29", "29:41", "35:26"],
      ["30 to 39", "30:32", "36:34"],
      ["40 to 49", "31:49", "38:11"],
      ["50 to 59", "33:04", "41:05"],
      ["60 to 69", "35:23", "44:28"],
      ["70 to 79", "39:38", "47:56"]
    ]
  },
  /** RunRepeat with the IAAF: U.S. 5K finishers in 2018, without parkrun. Free to use with a link, says the page. */
  all2018: {
    source: "https://runrepeat.com/uk/the-us-5k-stats-page",
    finishers: "2,616,876",
    everyone: "39:02",
    men: "35:22",
    women: "41:21",
    /** Age, men average, women average. */
    byAge: [
      ["Under 20", "31:28", "38:38"],
      ["20 to 29", "33:19", "38:44"],
      ["30 to 39", "34:36", "40:13"],
      ["40 to 49", "35:24", "41:40"],
      ["50 to 59", "36:34", "43:57"],
      ["60 and up", "40:42", "48:41"]
    ]
  }
};
