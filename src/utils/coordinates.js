/**
 * Pull latitude and longitude out of whatever an owner pasted into "Map Pin".
 *
 * The signup form has always accepted "a Google Maps link, or coordinates"
 * and stored the text verbatim in `map_pin_url`, where nothing ever read it.
 * Meanwhile `latitude` and `longitude` — the columns the parent app's
 * "centres near me" actually sorts on — stayed null for every centre on the
 * platform. The information was being collected and thrown away.
 *
 * This does not replace the text field: the text is still sent, because a
 * shortened link (maps.app.goo.gl/…) carries no coordinates until it is
 * followed, and that needs a network call this form has no business making.
 * When the paste does contain numbers, they are now also sent as numbers.
 *
 * Returns `{ latitude, longitude }` or `null`. Never throws.
 */

/** `28.4595, 77.0266` — the plain pair, comma or whitespace separated. */
const PLAIN_PAIR = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** `https://www.google.com/maps/@28.4595,77.0266,17z` — the viewport centre. */
const AT_FORM = /@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/;

/**
 * `...!3d28.4595!4d77.0266` — the PLACE, which is what we want when both are
 * present. `@` is wherever the camera happened to be sitting; `!3d!4d` is the
 * pin itself, and the two differ when someone scrolled before copying.
 */
const PLACE_FORM = /!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/;

/** `?q=28.4595,77.0266` and `?query=28.4595,77.0266`. */
const QUERY_FORM = /[?&](?:q|query|ll|daddr)=(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/;

function build(latitude, longitude) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  // 0,0 is in the Gulf of Guinea. It is never a daycare in India, and it is
  // exactly what a half-filled form or a failed parse produces.
  if (lat === 0 && lng === 0) return null;
  return { latitude: lat, longitude: lng };
}

export function parseCoordinates(text) {
  if (!text) return null;
  const value = String(text);

  // Most specific first: the place pin beats the camera position.
  for (const pattern of [PLACE_FORM, QUERY_FORM, AT_FORM, PLAIN_PAIR]) {
    const match = value.match(pattern);
    if (match) {
      const parsed = build(match[1], match[2]);
      if (parsed) return parsed;
    }
  }
  return null;
}

/**
 * True when the text looks like a link we cannot read without following it.
 *
 * Used to tell an owner that their short link will need a human to resolve,
 * rather than silently accepting it and leaving the centre unpinned.
 */
export function isShortenedMapLink(text) {
  if (!text) return false;
  return /(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)/i.test(String(text));
}
