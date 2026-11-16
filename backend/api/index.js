// Vercel serverless entrypoint: exports the Express app as the request handler.
const createApp = require('../src/app');

module.exports = createApp();
