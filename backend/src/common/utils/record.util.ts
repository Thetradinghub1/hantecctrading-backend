import { randomUUID } from 'node:crypto';
import type { BaseModel } from '../models/base.model';
export const now = () => new Date();
export const newRow = <T extends Record<string, unknown>>(fields: T): BaseModel & T => ({ _id: randomUUID(), createdAt: now(), ...fields });
