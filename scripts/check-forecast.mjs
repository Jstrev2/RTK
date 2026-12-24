/*
 * The clothing page's forecast reading (app/tools/attire-guide/forecast.ts),
 * against a saved National Weather Service answer. No network.
 *   node scripts/check-forecast.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadLib } from "./dev/bundle-lib.mjs";

const { ForecastError, findZip, getForecast, nextRuns, readHours, roundPlace } = await loadLib("app/tools/attire-guide/forecast.ts");
const sample = JSON.parse(fs.readFileSync(new URL("./clothing/forecast-sample.json", import.meta.url), "utf8"));
const now = Date.parse(sample.read);

// The whole path, with the two answers the service gave.
const asked = [];
const answer = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const serve = (points, hourly) => {
  globalThis.fetch = async (url) => {
    asked.push(url);
    return url.includes("/points/") ? points : hourly;
  };
};
serve(answer(sample.points), answer(sample.hourly));
const forecast = await getForecast({ lat: 40.781234, lon: -73.966543 }, new AbortController().signal);
assert.equal(asked[0], "https://api.weather.gov/points/40.78,-73.97", "coordinates are rounded before they are sent");
assert.equal(asked.length, 2);
assert.equal(forecast.place, "New York, NY");

const runs = nextRuns(forecast, 6, now);
assert.deepEqual(runs.map((r) => r.day), ["Tomorrow", "Friday", "Saturday", "Sunday", "Monday"]);
assert.deepEqual(runs.map((r) => [r.weather.temp, r.weather.wind, r.weather.sky]), [[60, 20, "Rain"], [42, 10, "Rain"], [35, 8, "Dry"], [37, 1, "Dry"], [43, 21, "Rain"]]);
assert.ok(runs.every((r) => r.weather.dark), "6 AM is before first light in New York in December");
// 4:22 PM: today's 5 PM is still ahead. An hour stays "Today" until it is over.
assert.equal(nextRuns(forecast, 17, now)[0].day, "Today");
assert.equal(nextRuns(forecast, 17, Date.parse("2026-12-23T17:59:00-05:00"))[0].day, "Today");
assert.equal(nextRuns(forecast, 17, Date.parse("2026-12-23T18:01:00-05:00"))[0].day, "Tomorrow");
// Late evening at the place is already tomorrow in UTC.
assert.equal(nextRuns(forecast, 6, Date.parse("2026-12-23T23:30:00-05:00"))[0].day, "Tomorrow");
assert.deepEqual(nextRuns(forecast, 6, now + 30 * 86_400_000), []);

// Anchorage in June: light from 2:35 AM until 1:27 AM the next day.
const alaska = { hours: Array.from({ length: 24 }, (_, h) => ({ start: `2026-06-20T${String(h).padStart(2, "0")}:00`, end: Date.parse(`2026-06-20T${String(h).padStart(2, "0")}:59:59-08:00`), offset: "-08:00", daytime: true, temp: 55, wind: 5, words: "Sunny", chance: 0, humidity: 50 })), dawn: "02:35", dusk: "01:27" };
const darkAt = (h) => nextRuns(alaska, h, Date.parse("2026-06-20T00:00:00-08:00"))[0].weather.dark;
assert.deepEqual([1, 2, 3, 12, 23].map(darkAt), [false, true, false, false, false]);

// Odd weather and damaged answers.
const period = (over) => ({ startTime: "2026-01-10T06:00:00-06:00", endTime: "2026-01-10T07:00:00-06:00", isDaytime: false, temperature: 30, temperatureUnit: "F", probabilityOfPrecipitation: { value: 80 }, relativeHumidity: { value: 90 }, windSpeed: "10 to 15 mph", shortForecast: "Snow", ...over });
const one = (over) => nextRuns({ hours: readHours({ properties: { periods: [period(over)] } }), dawn: "", dusk: "" }, 6, Date.parse("2026-01-09T12:00:00-06:00"))[0]?.weather;
assert.deepEqual([one({}).sky, one({}).wind, one({}).dark], ["Snow", 15, true]);
assert.equal(one({ shortForecast: "Snow Showers Likely", temperature: 38 }).sky, "Snow");
assert.equal(one({ shortForecast: "Rain And Snow", temperature: 38 }).sky, "Rain");
assert.equal(one({ shortForecast: "Rain And Snow", temperature: 33 }).sky, "Snow");
assert.equal(one({ shortForecast: "Showers And Thunderstorms", temperature: 70 }).sky, "Rain");
assert.equal(one({ probabilityOfPrecipitation: { value: null } }).sky, "Dry");
assert.equal(one({ shortForecast: "Patchy Fog", probabilityOfPrecipitation: { value: 60 } }).sky, "Dry");
assert.equal(one({ temperature: 0, temperatureUnit: "C" }).temp, 32);
assert.equal(one({ temperature: null }), undefined);
assert.equal(one({ temperature: 900 }), undefined);
assert.equal(one({ startTime: "soon" }), undefined);
for (const bad of [null, {}, { properties: {} }, { properties: { periods: [null, {}] } }]) assert.deepEqual(readHours(bad), []);

// Outside the US, down, and answers that make no sense.
const fails = async (points, hourly) => getForecast({ lat: 51.5, lon: -0.12 }, new AbortController().signal).then(() => "worked", (e) => (e instanceof ForecastError ? e.reason : String(e)));
const when = async (points, hourly) => { serve(points, hourly); return fails(); };
assert.equal(await when(answer({}, 404)), "outside");
assert.equal(await when(answer({ properties: {} })), "outside");
assert.equal(await when(answer({ properties: { forecastHourly: "https://example.com/x" } })), "outside", "only the weather service is ever asked");
assert.equal(await when(answer({}, 500)), "down");
assert.equal(await when(answer({}, 403)), "down");
assert.equal(await when(answer(sample.points), answer({}, 503)), "down");
assert.equal(await when(answer(sample.points), answer({ properties: { periods: [] } })), "down");
assert.equal(await when(answer(sample.points), { ok: true, status: 200, json: async () => { throw new Error("not json"); } }), "down");
globalThis.fetch = async () => { throw new TypeError("offline"); };
assert.equal(await fails(), "down");

// ZIP codes, from the file the page loads.
const zips = fs.readFileSync(new URL("../public/zip-places.txt", import.meta.url), "utf8");
const near = (zip, lat, lon) => { const p = findZip(zips, zip); assert.ok(p && Math.abs(p.lat - lat) < 0.1 && Math.abs(p.lon - lon) < 0.1, `${zip}: ${JSON.stringify(p)}`); };
near("10024", 40.79, -73.97);
near("60601", 41.89, -87.62);
near("99929", 56.22, -131.92);
near("00601", 18.18, -66.75);
assert.equal(findZip(zips, "00000"), null);
assert.equal(findZip(zips, "99999"), null);
assert.deepEqual(roundPlace(41.88469, -87.62211), { lat: 41.88, lon: -87.62 });
console.log("Forecast: the saved answer, 13 odd ones, 9 failures and the ZIP file all read as they should.");
