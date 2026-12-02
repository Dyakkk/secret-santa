const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static('public'));

// Хранилище комнат в памяти (хватит для посиделки)
const rooms = {};

function randomId(len = 6) {
  return crypto.randomBytes(len).toString('hex').slice(0, len);
}

function derangement(arr) {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const shuffled = [...arr].sort(() => Math.random() - 0.5);
    if (shuffled.every((v, i) => v !== arr[i])) return shuffled;
  }
  return null;
}

// Создать комнату
app.post('/api/room', (req, res) => {
  const id = randomId();
  rooms[id] = {
    participants: [],      // [{name, token}]
    assignments: null,     // {token: receiverName}
    drawn: false
  };
  res.json({ id });
});

// Получить состояние комнаты (без токенов!)
app.get('/api/room/:id', (req, res) => {
  const room = rooms[req.params.id];
  if (!room) return res.status(404).json({ error: 'Комната не найдена' });
  res.json({
    participants: room.participants.map(p => p.name),
    drawn: room.drawn
  });
});

// Присоединиться — вводишь имя, получаешь токен
app.post('/api/room/:id/join', (req, res) => {
  const room = rooms[req.params.id];
  if (!room) return res.status(404).json({ error: 'Комната не найдена' });
  if (room.drawn) return res.status(400).json({ error: 'Раздача уже произошла' });

  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Введи имя' });
  if (room.participants.some(p => p.name.toLowerCase() === name.toLowerCase())) {
    return res.status(400).json({ error: 'Такое имя уже есть' });
  }

  const token = randomId(16);
  room.participants.push({ name, token });
  res.json({ token, name });
});

// Раздать (только админ — у него adminToken)
app.post('/api/room/:id/draw', (req, res) => {
  const room = rooms[req.params.id];
  if (!room) return res.status(404).json({ error: 'Комната не найдена' });
  if (room.drawn) return res.status(400).json({ error: 'Уже раздано' });
  if (room.participants.length < 2) return res.status(400).json({ error: 'Мало участников' });

  const names = room.participants.map(p => p.name);
  const receivers = derangement(names);
  if (!receivers) return res.status(500).json({ error: 'Не удалось раздать' });

  room.assignments = {};
  room.participants.forEach((p, i) => {
    room.assignments[p.token] = receivers[i];
  });
  room.drawn = true;
  res.json({ ok: true });
});

// Узнать своего получателя по токену
app.post('/api/room/:id/reveal', (req, res) => {
  const room = rooms[req.params.id];
  if (!room) return res.status(404).json({ error: 'Комната не найдена' });
  if (!room.drawn) return res.status(400).json({ error: 'Ещё не раздано' });

  const receiver = room.assignments[req.body.token];
  if (!receiver) return res.status(403).json({ error: 'Неверный токен' });
  res.json({ receiver });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('🎄 Santa server on', PORT));
