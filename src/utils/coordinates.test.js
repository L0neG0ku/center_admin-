/**
 * Run with `npm test` — Node's built-in test runner, no dependency added.
 *
 * These are the shapes a Google Maps paste actually arrives in. The console
 * has no test framework, and adding one nine days before launch is not worth
 * it, but a parser built from regular expressions is exactly the thing that
 * breaks silently when someone "tidies" a pattern.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isShortenedMapLink, parseCoordinates } from "./coordinates.js";

const GURUGRAM = { latitude: 28.4595, longitude: 77.0266 };

describe("parseCoordinates", () => {
  it("reads a plain pair however it is spaced", () => {
    for (const input of [
      "28.4595, 77.0266",
      "28.4595,77.0266",
      "28.4595 77.0266",
      "  28.4595 , 77.0266  ",
    ]) {
      assert.deepEqual(parseCoordinates(input), GURUGRAM, input);
    }
  });

  it("reads the camera position out of a maps URL", () => {
    assert.deepEqual(
      parseCoordinates("https://www.google.com/maps/@28.4595,77.0266,17z"),
      GURUGRAM,
    );
  });

  it("prefers the place pin over the camera position", () => {
    // Both are present and they disagree — this is what you get when someone
    // scrolls the map before copying the link. The pin is the centre; the
    // camera is wherever they happened to be looking.
    assert.deepEqual(
      parseCoordinates(
        "https://www.google.com/maps/place/X/@28.1,77.1,17z/data=!3m1!4b1!3d28.4595!4d77.0266",
      ),
      GURUGRAM,
    );
  });

  it("reads the query forms", () => {
    assert.deepEqual(parseCoordinates("https://maps.google.com/?q=28.4595,77.0266"), GURUGRAM);
    assert.deepEqual(
      parseCoordinates("https://www.google.com/maps/search/?api=1&query=28.4595,77.0266"),
      GURUGRAM,
    );
  });

  it("handles the southern and western hemispheres", () => {
    assert.deepEqual(parseCoordinates("-33.8688, 151.2093"), {
      latitude: -33.8688,
      longitude: 151.2093,
    });
  });

  it("returns null rather than a guess", () => {
    for (const input of [
      "https://maps.app.goo.gl/abc123", // needs following to resolve
      "Sector 24, Gurugram", // an address, not coordinates
      "0, 0", // the Gulf of Guinea — a failed parse, never a daycare
      "91, 10", // off the planet
      "28.4595", // half a pair
      "",
      null,
      undefined,
    ]) {
      assert.equal(parseCoordinates(input), null, JSON.stringify(input));
    }
  });
});

describe("isShortenedMapLink", () => {
  it("spots the links that cannot be read without following them", () => {
    assert.equal(isShortenedMapLink("https://maps.app.goo.gl/x"), true);
    assert.equal(isShortenedMapLink("https://goo.gl/maps/x"), true);
  });

  it("does not flag a readable paste", () => {
    assert.equal(isShortenedMapLink("28.4595, 77.0266"), false);
    assert.equal(isShortenedMapLink("https://www.google.com/maps/@28.4,77.0,17z"), false);
    assert.equal(isShortenedMapLink(""), false);
  });
});
