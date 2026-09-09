require('dotenv').config();
const http = require('http');
const createApp = require('./app');
const { initSockets } = require('./sockets');

const app = createApp();
const server = http.createServer(app);

const io = initSockets(server, process.env.CORS_ORIGIN);
app.set('io', io);

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Pulse backend listening on port ${PORT}`);
});
