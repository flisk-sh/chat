// A throwaway signing key for tests: chat signs its calls to fleet with FS1_KEY_<time>, so any env that reaches fleet needs one.
const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
export const TEST_KID = '202601010000';
export const TEST_PRIVATE = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64url');
export const TEST_PUBLIC = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url');
// Spread into a test env: { ...FLEET_KEY }
export const FLEET_KEY = { [`FS1_KEY_${TEST_KID}`]: TEST_PRIVATE };
