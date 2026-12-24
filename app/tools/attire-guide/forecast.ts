import type { Conditions, Sky } from "@/lib/outfit";

/*
 * Tomorrow's run from the US National Weather Service hourly forecast.
 *
 * The runner's browser asks api.weather.gov itself (weather.gov says the data
 * is "open data, free to use for any purpose", and that requests straight from
 * clients rarely meet its limits). Our server never sees the place. It sends
 * only a latitude and longitude rounded to two decimals, under a mile.
 * Read December 23, 2026: weather.gov/documentation/services-web-api
 */

const API = "https://api.weather.gov";

export type Place = { lat: number; lon: number; name?: string };

/** One run: the hour it starts and what the weather does then. */
export type Run = {
  /** "2026-12-24T06:00", local time at the place. */
  id: string;
  day: string;
  hour: number;
  words: string;
  rainChance: number;
  thunder: boolean;
  weather: Pick<Conditions, "temp" | "wind" | "sky" | "humidity" | "dark">;
};

export type Forecast = { place: string; hours: Hour[]; dawn: string; dusk: string };

/** "outside" is a place the service doesn't cover; "down" is anything else. */
export class ForecastError extends Error {
  constructor(public reason: "outside" | "down") {
    super(reason);
  }
}

type Hour = { start: string; end: number; offset: string; daytime: boolean; temp: number; wind: number; words: string; chance: number; humidity: number };

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export const roundPlace = (lat: number, lon: number): Place => ({ lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 });

/** Winds come as "5 mph" or "5 to 10 mph". Dress for the stronger one. */
const windOf = (text: unknown) => Math.max(0, ...(String(text ?? "").match(/\d+/g) ?? ["0"]).map(Number));

/** Rain counts from an even chance up. Below that the outfit stays dry and the card gives the odds. */
const LIKELY = 50;
const skyOf = (words: string, chance: number, temp: number): Sky => {
  if (chance < LIKELY) return "Dry";
  const frozen = /snow|flurr|sleet|wintry|ice|freezing/i.test(words);
  const liquid = /rain|drizzle|thunder|showers/i.test(words.replace(/snow showers/gi, ""));
  if (frozen && liquid) return temp > 34 ? "Rain" : "Snow";
  return frozen ? "Snow" : liquid ? "Rain" : "Dry";
};

export function readHours(json: Json): Hour[] {
  const periods: Json[] = json?.properties?.periods ?? [];
  return periods.flatMap((p) => {
    const start = String(p?.startTime ?? "");
    const end = Date.parse(p?.endTime);
    const value = Number(p?.temperature);
    const offset = start.match(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d([+-]\d\d:\d\d|Z)$/)?.[1];
    if (!offset || p?.temperature == null || !Number.isFinite(end) || !Number.isFinite(value)) return [];
    const temp = p.temperatureUnit === "C" ? value * 1.8 + 32 : value;
    if (temp < -90 || temp > 140) return [];
    return [{
      start: start.slice(0, 16),
      end,
      offset,
      daytime: p.isDaytime !== false,
      temp,
      wind: windOf(p.windSpeed),
      words: String(p.shortForecast ?? "").slice(0, 60),
      chance: Number(p.probabilityOfPrecipitation?.value) || 0,
      humidity: Number(p.relativeHumidity?.value) || 50
    }];
  });
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The next runs at this hour, today's included until the hour is over. */
export function nextRuns({ hours, dawn, dusk }: Pick<Forecast, "hours" | "dawn" | "dusk">, hour: number, now: number, count = 5): Run[] {
  const ahead = hours.filter((h) => h.end > now);
  if (!ahead.length) return [];
  // The date at the place, not on the runner's device.
  const { offset } = ahead[0];
  const shift = offset === "Z" ? 0 : (offset[0] === "-" ? -1 : 1) * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6))) * 60_000;
  const dateAt = (ms: number) => new Date(ms + shift).toISOString().slice(0, 10);
  const today = dateAt(now), tomorrow = dateAt(now + 86_400_000);
  return ahead
    .filter((h) => Number(h.start.slice(11, 13)) === hour)
    .slice(0, count)
    .map((h) => {
      const date = h.start.slice(0, 10), time = h.start.slice(11, 16);
      return {
        id: h.start,
        day: date === today ? "Today" : date === tomorrow ? "Tomorrow" : DAYS[new Date(date + "T12:00:00Z").getUTCDay()],
        hour,
        words: h.words,
        rainChance: h.chance,
        thunder: h.chance >= 20 && /thunder/i.test(h.words),
        weather: {
          temp: h.temp,
          wind: Math.min(40, h.wind),
          sky: skyOf(h.words, h.chance, h.temp),
          humidity: Math.min(100, Math.max(20, h.humidity)),
          // In an Alaskan summer the light goes after midnight, so dusk comes before dawn.
          dark: dawn && dusk ? (dusk < dawn ? time >= dusk && time < dawn : time < dawn || time >= dusk) : !h.daytime
        }
      };
    });
}

async function read(url: string, signal: AbortSignal) {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch {
    throw new ForecastError("down");
  }
  if (response.status === 404) throw new ForecastError("outside");
  if (!response.ok) throw new ForecastError("down");
  return response.json().catch(() => {
    throw new ForecastError("down");
  });
}

export async function getForecast({ lat, lon }: Place, signal: AbortSignal): Promise<Forecast> {
  const spot = roundPlace(lat, lon);
  const point: Json = (await read(`${API}/points/${spot.lat},${spot.lon}`, signal))?.properties;
  const url = String(point?.forecastHourly ?? "");
  if (!url.startsWith(API + "/")) throw new ForecastError("outside");
  const hours = readHours(await read(url, signal));
  if (!hours.length) throw new ForecastError("down");
  const near = point.relativeLocation?.properties;
  const clock = (value: unknown) => String(value ?? "").match(/T(\d\d:\d\d)/)?.[1] ?? "";
  return {
    place: near?.city && near?.state ? `${near.city}, ${near.state}` : "",
    hours,
    // First and last light today. It moves a few minutes over the days we show.
    dawn: clock(point.astronomicalData?.civilTwilightBegin),
    dusk: clock(point.astronomicalData?.civilTwilightEnd)
  };
}

/** The middle of a ZIP code area, from public/zip-places.txt (scripts/clothing/build-zips.mjs). Null when it isn't there. */
export function findZip(file: string, zip: string): Place | null {
  const wanted = Number(zip);
  let at = 0, lat = 0, lon = 0;
  for (const line of file.split("\n")) {
    const step = line.split(",").map(Number);
    at += step[0];
    lat += step[1];
    lon += step[2];
    if (at === wanted) return { lat: lat / 100, lon: lon / 100, name: `ZIP ${zip}` };
    if (at > wanted) return null;
  }
  return null;
}
