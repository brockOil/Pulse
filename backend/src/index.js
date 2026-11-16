// Local dev / traditional hosting entrypoint. On Vercel, api/index.js is used instead.
require('dotenv').config();
const createApp = require('./app');

const app = createApp();
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Pulse backend listening on port ${PORT}`);
});
