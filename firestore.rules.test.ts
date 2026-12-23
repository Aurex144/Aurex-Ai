import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8')) as {
  entities: Record<
    string,
    {
      properties: Record<string, { maxLength?: number; pattern?: string; enum?: string[] }>;
      required?: string[];
    }
  >;
  firestore: Record<string, { schema: { $ref: string } }>;
};

test('firestore.rules starts with default-deny catch-all and enforces email_verified', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
  assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
});

test('Dirty Dozen security gates cover PII isolation, Master Gate, immutability, and strict keys', () => {
  // PII isolation: /users list is explicitly denied
  assert.match(rulesText, /match\s+\/users\/\{userId\}[\s\S]*allow\s+list:\s*if\s+false;/);

  // Master Gate on chats & messages creation
  assert.match(rulesText, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
  assert.match(rulesText, /get\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\/chats\/\$\(chatId\)\)\.data\.ownerId\s*==\s*request\.auth\.uid/);

  // Query Enforcer on list rules
  assert.match(rulesText, /allow\s+list:[\s\S]*existing\(\)\.ownerId\s*==\s*request\.auth\.uid/);

  // Temporal Integrity & Immutability
  assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
  assert.match(rulesText, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
});

test('Validation synchronicity matches firebase-blueprint.json constants', () => {
  const userChat = blueprint.entities.UserChat;
  const userMessage = blueprint.entities.UserMessage;
  assert.equal(userChat.properties.title.maxLength, 120);
  assert.equal(userMessage.properties.content.maxLength, 20000);
  assert.match(rulesText, /data\.title\.size\(\)\s*<=\s*120/);
  assert.match(rulesText, /data\.content\.size\(\)\s*<=\s*20000/);
  assert.match(rulesText, /sources\.size\(\)\s*<=\s*12/);
  assert.match(rulesText, /\^\[a-zA-Z0-9_\\\\-\]\+\$/);
});

test('firebase.json and .firebaserc match provisioned project and dist build directory', () => {
  const appletCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8')) as {
    projectId: string;
  };
  const rc = JSON.parse(fs.readFileSync(path.join(ROOT, '.firebaserc'), 'utf8')) as {
    projects: { default: string };
  };
  const fbJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8')) as {
    firestore: { rules: string };
    hosting: {
      public: string;
      predeploy?: string[];
      headers?: Array<{ source: string }>;
      rewrites: Array<{ source: string; destination: string }>;
    };
  };
  const swText = fs.readFileSync(path.join(ROOT, 'client/public/sw.js'), 'utf8');

  assert.equal(rc.projects.default, appletCfg.projectId);
  assert.equal(fbJson.firestore.rules, 'firestore.rules');
  assert.equal(fbJson.hosting.public, 'dist');
  assert.deepEqual(fbJson.hosting.predeploy, ['npm run build']);
  assert.ok(fbJson.hosting.headers?.some((h) => h.source === '/index.html'));
  assert.ok(fbJson.hosting.headers?.some((h) => h.source === '/sw.js'));
  assert.ok(fbJson.hosting.rewrites.some((r) => r.source === '**' && r.destination === '/index.html'));
  assert.match(swText, /startsWith\('\/__\/'\)/);
});

test('Stage 4 image mode & imageId synchronicity and complete LightCanvas removal', () => {
  const userChat = blueprint.entities.UserChat;
  const userMessage = blueprint.entities.UserMessage;
  assert.deepEqual(userChat.properties.mode.enum, ['chat', 'homework', 'image']);
  assert.ok('imageId' in userMessage.properties);
  assert.equal('generatedImage' in userMessage.properties, false);
  assert.match(rulesText, /data\.mode in \['chat', 'homework', 'image'\]/);
  assert.match(rulesText, /'imageId'/);
  assert.equal(/lightcanvas/i.test(rulesText), false);
});

test('get and delete rules on chats and messages handle missing docs (resource == null) safely', () => {
  const nullGuards = rulesText.match(/resource == null \|\| existing\(\)\.ownerId == request\.auth\.uid/g) ?? [];
  assert.equal(nullGuards.length, 4);
});

