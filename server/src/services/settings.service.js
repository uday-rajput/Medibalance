import { Hospital } from '../models/Hospital.js';
import { ensureHospitalAndPolicy } from './seed.service.js';

export async function getSettings() {
  const { hospital } = await ensureHospitalAndPolicy();
  return hospital;
}

export async function updateHospitalSettings(data) {
  const { hospital } = await ensureHospitalAndPolicy();
  hospital.name = data.name;
  hospital.code = data.code.toUpperCase();
  hospital.timezone = data.timezone;
  hospital.settings = data.settings;
  await hospital.save();
  return hospital;
}
