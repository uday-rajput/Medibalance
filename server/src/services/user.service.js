import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ApiError } from '../utils/api-error.js';

function toPublic(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export async function listUsers() {
  const items = await User.find().sort({ createdAt: 1 }).lean();
  return { items: items.map(toPublic), total: items.length };
}

export async function createUser(data) {
  const passwordHash = await bcrypt.hash(data.password, 10);
  try {
    const user = await User.create({ ...data, email: data.email.toLowerCase(), passwordHash });
    return toPublic(user);
  } catch (error) {
    if (error.code === 11000) throw ApiError.conflict('A user with this email already exists.');
    throw error;
  }
}

export async function updateUser(id, data, actor) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found.');
  if (String(user._id) === String(actor._id) && data.isActive === false) {
    throw ApiError.conflict('You cannot deactivate your own account.');
  }
  if (user.role === 'admin' && (data.role && data.role !== 'admin' || data.isActive === false)) {
    const activeAdmins = await User.countDocuments({ role: 'admin', isActive: true });
    if (activeAdmins <= 1) throw ApiError.conflict('At least one active administrator must remain.');
  }
  if (data.password) {
    user.passwordHash = await bcrypt.hash(data.password, 10);
    delete data.password;
  }
  Object.assign(user, data);
  await user.save();
  return toPublic(user);
}

export async function deleteUser(id, actor) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found.');
  if (String(user._id) === String(actor._id)) throw ApiError.conflict('You cannot delete your own account.');
  if (user.role === 'admin') {
    const activeAdmins = await User.countDocuments({ role: 'admin', isActive: true });
    if (activeAdmins <= 1) throw ApiError.conflict('At least one active administrator must remain.');
  }
  await User.findByIdAndDelete(id);
  return { deleted: true, id };
}
