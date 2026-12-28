// Settings that come from the environment. Everything the owner can change later lives in the database (see settings.js).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const env = process.env;
export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const VERSION = '1.0.0';

export const cfg = {
  host: env.HOST || '127.0.0.1',
  port: Number(env.PORT || 8097),
  dataDir: path.resolve(env.DATA_DIR || path.join(ROOT, 'data')),
  siteUrl: (env.SITE_URL || '').replace(/\/+$/, ''),
  // the public address is always https; only a local run without https turns this off
  cookieSecure: env.COOKIE_SECURE !== '0',
  maxImage: 12 * 1024 * 1024,
  maxVideo: Number(env.MAX_VIDEO_MB || 140) * 1024 * 1024,
  maxAudio: 10 * 1024 * 1024,
  // uploads stop while less than this is free, and one account may send only so much in a day (see lib/media.js)
  minFree: Number(env.MIN_FREE_MB || 1500) * 1024 * 1024,
  dayScale: Number(env.UPLOAD_DAY_SCALE || 1),
  turnUrl: env.TURN_URL || '',
  turnSecret: env.TURN_SECRET || '',
  logLevel: env.LOG_LEVEL || 'info',
  overpass: env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter',
  // who answers first in the chat with the team (lib/robot.js): how long Claude may take, and how long one waits for the rest of what somebody is writing
  claude: env.CLAUDE_URL || 'https://api.anthropic.com/v1/messages',
  claudeMs: Number(env.CLAUDE_MS || 25e3),
  sky: env.SKY_URL || 'https://api.met.no', // the weather, free for everybody who names it: lib/sky.js
  buddyMs: Number(env.BUDDY_MS || 14e3), // nobody waits longer than that for somebody who is spoken to
  robotWait: Number(env.ROBOT_WAIT_MS || 1600),
  // what is put before everybody is looked at first (lib/guard.js): the longest it is held for that, how long short texts are gathered, when a failed question is asked again, and how often the owner hears of it
  guardWait: Number(env.GUARD_WAIT_MS || 60e3), guardGather: Number(env.GUARD_GATHER_MS || 700), guardAgain: Number(env.GUARD_AGAIN_MS || 12e3), guardTell: Number(env.GUARD_TELL_MS || 30 * 60e3),
  // the voice of the character (lib/tongue.js): the two companies one may take it from, and how long a sentence may take
  humain: env.HUMAIN_URL || 'https://api.voice.humain.com', eleven: env.ELEVEN_URL || 'https://api.elevenlabs.io', voiceMs: Number(env.VOICE_MS || 12e3),
  brevo: env.BREVO_URL || 'https://api.brevo.com/v3/smtp/email',
  apns: env.APNS_URL || 'https://api.push.apple.com',
  apnsTopic: env.APNS_TOPIC || 'org.duckdns.blinkchat',
  ringMs: +(process.env.RING_MS || 8500), // a call that nobody has answered yet rings again after this long, just after the ringtone ends
  storeMin: Number(env.STORE_MIN || 150 * 1024), storeWait: Number(env.STORE_WAIT_MS || 120e3), // smaller files stay here; and how long a new one, or the copy of one that went over, stays (lib/store.js)
  poolMs: Number(env.POOL_MS || 5000), // how old what everybody finds in Explore may be (lib/pool.js)
  callGoneMs: Number(env.CALL_GONE_MS || 60e3), // a call that neither phone is there for any more is over after this long
  // tests push to a local receiver instead of Apple, Google and Mozilla
  pushAnyHost: env.PUSH_ANY_HOST === '1',
};
