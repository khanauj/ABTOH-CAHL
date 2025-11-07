const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);

// For Vercel deployment
const port = process.env.PORT || 3000;

// Serve static files from public directory
app.use(express.static('public'));

// Health check endpoint for Vercel
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Serve the main page
app.get('*', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

io.on('connection', (socket) => {
  console.log('a user connected', socket.id);

  // join room
  socket.on('join-room', ({roomId, name}) => {
    socket.join(roomId);
    socket.roomId = roomId;
    socket.username = name || 'Anonymous';
    // inform others
    socket.to(roomId).emit('user-joined', {id: socket.id, name: socket.username});
    // send current participants list (basic)
    const clients = Array.from(io.sockets.adapter.rooms.get(roomId) || []).map(id => {
      const s = io.sockets.sockets.get(id);
      return {id, name: s && s.username ? s.username : 'Anonymous'};
    });
    io.to(roomId).emit('participants', clients);
  });

  // chat message
  socket.on('chat-message', (data) => {
    const room = socket.roomId;
    if (room) {
      io.to(room).emit('chat-message', {id: socket.id, name: socket.username || 'Anonymous', text: data.text, ts: Date.now()});
    }
  });

  // video control events: play, pause, seek, load
  socket.on('video-event', (data) => {
    const room = socket.roomId;
    if (room) {
      // broadcast to others in room except sender
      socket.to(room).emit('video-event', data);
    }
  });

  socket.on('disconnect', () => {
    const room = socket.roomId;
    if (room) {
      socket.to(room).emit('user-left', {id: socket.id, name: socket.username});
      const clients = Array.from(io.sockets.adapter.rooms.get(room) || []).map(id => {
        const s = io.sockets.sockets.get(id);
        return {id, name: s && s.username ? s.username : 'Anonymous'};
      });
      io.to(room).emit('participants', clients);
    }
    console.log('user disconnected', socket.id);
  });
});

http.listen(port, () => {
  console.log('Server listening on port', port);
});
