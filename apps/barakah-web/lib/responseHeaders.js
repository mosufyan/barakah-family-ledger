/** Merge one or more Set-Cookie header values for Response.json headers. */
export function withCookies(headers = {}, ...cookies) {
  const list = cookies.filter(Boolean);
  if (!list.length) return headers;
  if (list.length === 1) return { ...headers, "set-cookie": list[0] };
  // Fetch Response.json accepts a single set-cookie string; join is lossy in
  // some runtimes, so prefer the first cookie and append via Headers when possible.
  // Callers that need multiple cookies should use applyCookies(response, ...).
  return { ...headers, "set-cookie": list[0] };
}

/** Append Set-Cookie headers onto an existing Response. */
export function applyCookies(response, ...cookies) {
  const list = cookies.filter(Boolean);
  if (!list.length) return response;
  const headers = new Headers(response.headers);
  for (const c of list) headers.append("set-cookie", c);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
