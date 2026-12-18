import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Activity, Task, User } from './models.js';
import { requireAuth, requireManager } from './auth.js';

const app = express();
const port = process.env.PORT || 4000;
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '20kb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

const safeUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role });
const tokenFor = (user) => jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const sendSession = (res, user, status = 200) => res.status(status).json({ token: tokenFor(user), user: safeUser(user) });

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { name, email, password, role = 'user', managerCode } = req.body;
    if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 8) {
      return res.status(400).json({ message: 'Enter your name, a valid email, and a password of at least 8 characters.' });
    }
    if (!['user', 'manager'].includes(role)) return res.status(400).json({ message: 'Choose a valid account type.' });
    if (role === 'manager' && (!process.env.MANAGER_INVITE_CODE || managerCode !== process.env.MANAGER_INVITE_CODE)) {
      return res.status(403).json({ message: 'A valid manager invite code is required.' });
    }
    if (await User.exists({ email: email.toLowerCase().trim() })) return res.status(409).json({ message: 'An account with that email already exists.' });
    const user = await User.create({ name: name.trim(), email, password: await bcrypt.hash(password, 12), role });
    sendSession(res, user, 201);
  } catch (error) { next(error); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const user = await User.findOne({ email: (req.body.email || '').toLowerCase().trim() }).select('+password');
    if (!user || !await bcrypt.compare(req.body.password || '', user.password)) return res.status(401).json({ message: 'Email or password is incorrect.' });
    sendSession(res, user);
  } catch (error) { next(error); }
});

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: safeUser(req.user) }));

app.get('/api/users', requireAuth, requireManager, async (_req, res, next) => {
  try { res.json({ users: (await User.find({ role: 'user' }, 'name email role').sort('name')).map(safeUser) }); }
  catch (error) { next(error); }
});

app.get('/api/tasks', requireAuth, async (req, res, next) => {
  try {
    const filter = req.user.role === 'manager' ? { createdBy: req.user.id } : { assignee: req.user.id };
    const tasks = await Task.find(filter).populate('assignee', 'name email').populate('createdBy', 'name').sort({ dueDate: 1, createdAt: -1 });
    res.json({ tasks });
  } catch (error) { next(error); }
});

app.post('/api/tasks', requireAuth, requireManager, async (req, res, next) => {
  try {
    const { title, description = '', assignee, dueDate = null, status = 'Todo' } = req.body;
    if (!title?.trim() || !assignee) return res.status(400).json({ message: 'A title and assignee are required.' });
    if (!['Todo', 'In progress', 'Completed'].includes(status)) return res.status(400).json({ message: 'Choose a valid task status.' });
    const assignedUser = await User.findOne({ _id: assignee, role: 'user' });
    if (!assignedUser) return res.status(400).json({ message: 'Choose an existing assignee.' });
    const task = await Task.create({ title: title.trim(), description, assignee, dueDate: dueDate || null, status, createdBy: req.user.id });
    await Activity.insertMany([
      { task: task.id, actor: req.user.id, action: 'created', detail: 'Created task' },
      { task: task.id, actor: req.user.id, action: 'assigned', detail: `Assigned to ${assignedUser.name}` }
    ]);
    res.status(201).json({ task: await task.populate('assignee', 'name email') });
  } catch (error) { next(error); }
});

app.patch('/api/tasks/:id/status', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'user') return res.status(403).json({ message: 'Only assigned team members can update task status.' });
    if (!['Todo', 'In progress', 'Completed'].includes(req.body.status)) return res.status(400).json({ message: 'Choose a valid task status.' });
    const task = await Task.findOne({ _id: req.params.id, assignee: req.user.id });
    if (!task) return res.status(404).json({ message: 'Assigned task not found.' });
    const previous = task.status;
    task.status = req.body.status;
    await task.save();
    await Activity.create({ task: task.id, actor: req.user.id, action: 'status', detail: `Changed status from ${previous} to ${task.status}` });
    res.json({ task: await task.populate('assignee', 'name email') });
  } catch (error) { next(error); }
});

app.patch('/api/tasks/:id', requireAuth, requireManager, async (req, res, next) => {
  try {
    const task = await Task.findOne({ _id: req.params.id, createdBy: req.user.id });
    if (!task) return res.status(404).json({ message: 'Task not found.' });
    const { title, description, assignee, dueDate, status } = req.body;
    if (title !== undefined && !title.trim()) return res.status(400).json({ message: 'Task title cannot be empty.' });
    if (assignee && !await User.exists({ _id: assignee, role: 'user' })) return res.status(400).json({ message: 'Choose an existing team member.' });
    const wasAssigned = assignee && String(assignee) !== String(task.assignee);
    if (status !== undefined && !['Todo', 'In progress', 'Completed'].includes(status)) return res.status(400).json({ message: 'Choose a valid task status.' });
    const previousStatus = task.status;
    if (title !== undefined) task.title = title.trim();
    if (description !== undefined) task.description = description;
    if (assignee) task.assignee = assignee;
    if (dueDate !== undefined) task.dueDate = dueDate || null;
    if (status !== undefined && ['Todo', 'In progress', 'Completed'].includes(status)) task.status = status;
    await task.save();
    const events = [];
    if (wasAssigned) events.push({ task: task.id, actor: req.user.id, action: 'assigned', detail: `Reassigned to ${(await User.findById(assignee)).name}` });
    if (previousStatus !== task.status) events.push({ task: task.id, actor: req.user.id, action: 'status', detail: `Changed status from ${previousStatus} to ${task.status}` });
    if (events.length === 0) events.push({ task: task.id, actor: req.user.id, action: 'updated', detail: 'Updated task details' });
    await Activity.insertMany(events);
    res.json({ task: await task.populate('assignee', 'name email') });
  } catch (error) { next(error); }
});

app.delete('/api/tasks/:id', requireAuth, requireManager, async (req, res, next) => {
  try {
    const task = await Task.findOneAndDelete({ _id: req.params.id, createdBy: req.user.id });
    if (!task) return res.status(404).json({ message: 'Task not found.' });
    await Activity.deleteMany({ task: task.id });
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get('/api/activity', requireAuth, requireManager, async (req, res, next) => {
  try {
    const taskIds = await Task.find({ createdBy: req.user.id }).distinct('_id');
    const activity = await Activity.find({ task: { $in: taskIds } }).populate('actor', 'name').populate('task', 'title').sort({ createdAt: -1 }).limit(80);
    res.json({ activity });
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.code === 11000) return res.status(409).json({ message: 'An account with that email already exists.' });
  if (error.name === 'CastError') return res.status(400).json({ message: 'Invalid identifier.' });
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/collaborative_tasks');
app.listen(port, () => console.log(`Task manager API listening on http://localhost:${port}`));