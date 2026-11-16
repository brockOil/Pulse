// Keeps work alive after the HTTP response has been sent. On Vercel the function
// is frozen as soon as the response ends, so background work must be registered
// with waitUntil; on a plain Node server the promise just keeps running.
function runInBackground(promise) {
  try {
    const { waitUntil } = require('@vercel/functions');
    waitUntil(promise);
  } catch (err) {
    // Not on Vercel (or no request context): fire-and-forget.
  }
  return promise;
}

module.exports = { runInBackground };
