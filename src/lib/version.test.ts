import { describe, expect, it } from "vitest";
import { readEntry } from "./version";

const answer = (body: string, status = 200) => readEntry(async () => new Response(body, { status }));

describe("the build on the server", () => {
  it("is named by its main script", async () => {
    expect(await answer('{ "component": "web", "entry": "/assets/index-abc.js" }')).toBe("/assets/index-abc.js");
  });

  it.each([
    ["a build from before `entry`", '{ "component": "web", "revision": "unknown" }'],
    ["another type", '{ "entry": 1 }'],
    ["no object", "null"],
    ["the page itself, from the dev server", "<!doctype html>"],
  ])("is not known from %s", async (_, body) => {
    expect(await answer(body)).toBeNull();
  });

  it("is not known when the server fails", async () => {
    await expect(answer("", 502)).rejects.toThrow("HTTP 502");
  });
});
