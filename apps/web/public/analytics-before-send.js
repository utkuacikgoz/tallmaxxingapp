// Vercel Web Analytics calls this before each event. Shared result links (/r?h=…) carry a height
// range in the query string, so only the path is sent. A separate file keeps the strict CSP intact.
window.webAnalyticsBeforeSend = (event) => ({ ...event, url: event.url.split(/[?#]/)[0] });
