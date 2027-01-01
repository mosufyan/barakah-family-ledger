/* What an error report may carry: addresses without their secret part. Kept apart from Sentry so it can be tested. */

/**
 * Share, reset, start and invite links carry their secret after `#` or `?`. Nothing past the path
 * ever leaves the browser in a report: page addresses, navigation steps and requests alike.
 */
export function scrubUrl(value) {
  if (typeof value !== "string") return value;
  return value.replace(/[?#][^\s"']*/g, "");
}

/** Every address an event can carry, cleaned in place. */
export function scrubEvent(event) {
  if (!event || typeof event !== "object") return event;
  if (event.request) {
    event.request.url = scrubUrl(event.request.url);
    delete event.request.query_string;
    delete event.request.cookies;
    if (event.request.headers) {
      delete event.request.headers.Referer;
      delete event.request.headers.referer;
    }
  }
  if (typeof event.transaction === "string") event.transaction = scrubUrl(event.transaction);
  for (const crumb of event.breadcrumbs || []) scrubBreadcrumb(crumb);
  for (const span of event.spans || []) {
    if (typeof span.description === "string") span.description = scrubUrl(span.description);
    for (const key of ["url", "http.url", "http.query", "http.fragment"]) if (span.data?.[key]) span.data[key] = key.endsWith("url") ? scrubUrl(span.data[key]) : "";
  }
  return event;
}

export function scrubBreadcrumb(crumb) {
  if (!crumb) return crumb;
  for (const key of ["from", "to", "url"]) if (crumb.data?.[key]) crumb.data[key] = scrubUrl(crumb.data[key]);
  if (typeof crumb.message === "string") crumb.message = scrubUrl(crumb.message);
  return crumb;
}

/** An address inside any text, or a bare `#share=…`, without its secret part. Questions and other words stay. */
const scrubText = (text) => text
  .replace(/((?:\b[a-z][\w+.-]*:\/\/|\/)[^\s"'?#]*)[?#][^\s"']*/gi, "$1")
  .replace(/#\w+=[^\s"']*/g, "");

/**
 * Everything about to be sent, cleaned as a copy. Newer kinds of report (timings sent one by one, logs)
 * do not pass through `scrubEvent`, so this is the door that all of them leave by.
 */
export function scrubAll(value) {
  if (typeof value === "string") return scrubText(value);
  if (Array.isArray(value)) return value.map(scrubAll);
  if (value && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([key, x]) => [key, scrubAll(x)]));
  return value;
}
