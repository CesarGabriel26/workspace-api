import bcrypt from 'bcryptjs';
import { SignOptions } from 'jsonwebtoken';
import { signJwt, verifyJwt } from '@sunnysoft/sdk/express';
import { env } from '../config/env';

export interface AuthTokenPayload {
  userId: string;
  username: string;
  department: string;
  role: string;
  sub?: string;
  id?: string;
}

export function generateAccessToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.jwt.expiresIn as SignOptions['expiresIn'],
    subject: payload.userId,
  };
  return signJwt(payload, env.jwt.secret, options);
}

export function verifyToken(token: string): AuthTokenPayload {
  return verifyJwt<AuthTokenPayload>(token, env.jwt.secret);
}

export async function hashPassword(plainText: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plainText, salt);
}

export async function comparePassword(plainText: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainText, hash);
}
