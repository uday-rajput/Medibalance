import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ApiError } from '../utils/api-error.js';
import { signToken } from '../middleware/auth.js';

export async function login({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user || !user.isActive) throw ApiError.unauthorized('Invalid email or password.');
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw ApiError.unauthorized('Invalid email or password.');
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  const token = signToken(user);
  return {
    token,
    user: { id: String(user._id), name: user.name, email: user.email, role: user.role },
  };
}

export async function register(data, actor) {
  const passwordHash = await bcrypt.hash(data.password, 10);
  try {
    const user = await User.create({ ...data, email: data.email.toLowerCase(), passwordHash });
    return { id: String(user._id), name: user.name, email: user.email, role: user.role };
  } catch (error) {
    if (error.code === 11000) throw ApiError.conflict('A user with this email already exists.');
    throw error;
  }
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw ApiError.notFound('User not found.');
  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) throw ApiError.badRequest('Current password is incorrect.');
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save({ validateBeforeSave: false });
  return { changed: true };
}

export async function getCurrentUser(user) {
  return { id: String(user._id), name: user.name, email: user.email, role: user.role };
}
