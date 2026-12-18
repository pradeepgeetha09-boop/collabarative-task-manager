import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Activity, Task, User } from './models.js';

await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/collaborative_tasks');
const manager = await User.findOneAndUpdate(
  { email: 'manager@demo.com' },
  { name: 'Morgan Lee', email: 'manager@demo.com', password: await bcrypt.hash('Manager123!', 12), role: 'manager' },
  { upsert: true, new: true, setDefaultsOnInsert: true }
);
const member = await User.findOneAndUpdate(
  { email: 'alex@demo.com' },
  { name: 'Alex Chen', email: 'alex@demo.com', password: await bcrypt.hash('User12345!', 12), role: 'user' },
  { upsert: true, new: true, setDefaultsOnInsert: true }
);
if (!await Task.exists({ createdBy: manager.id })) {
  const samples = await Task.insertMany([
    { title: 'Shape the onboarding flow', description: 'Map the first-run experience and align the handoff with product.', assignee: member.id, createdBy: manager.id, status: 'In progress', dueDate: new Date(Date.now() + 86400000 * 2) },
    { title: 'Audit the component library', description: 'Review shared patterns and document the highest-impact gaps.', assignee: member.id, createdBy: manager.id, status: 'Todo', dueDate: new Date(Date.now() + 86400000 * 5) },
    { title: 'Prepare the release notes', description: 'Gather the completed work for the next product update.', assignee: member.id, createdBy: manager.id, status: 'Completed', dueDate: new Date(Date.now() - 86400000) }
  ]);
  await Activity.insertMany(samples.flatMap((task) => [
    { task: task.id, actor: manager.id, action: 'created', detail: 'Created task' },
    { task: task.id, actor: manager.id, action: 'assigned', detail: `Assigned to ${member.name}` }
  ]));
}
console.log('Demo data ready: manager@demo.com / Manager123! and alex@demo.com / User12345!');
await mongoose.disconnect();