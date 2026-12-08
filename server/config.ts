import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const ephemeralSessionSecret = crypto.randomBytes(32).toString('hex');

export interface ServerConfig {
  port: number;
  geminiApiKey: string;
  geminiModel: string;
  teamAccessPasscode: string;
  sessionSecret: string;
  apiTimeoutMs: number;
  maxBodySize: string;
}

export function getServerConfig(): ServerConfig {
  return {
    port: Number(process.env.PORT || 3000),
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiModel: (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim(),
    teamAccessPasscode: (process.env.TEAM_ACCESS_PASSCODE || '').trim(),
    sessionSecret: (process.env.SESSION_SECRET || ephemeralSessionSecret).trim(),
    apiTimeoutMs: Math.max(10000, Number(process.env.API_TIMEOUT_MS || 120000)),
    maxBodySize: '2mb',
  };
}
