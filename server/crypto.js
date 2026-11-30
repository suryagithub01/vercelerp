import crypto from 'node:crypto';

const MASTER_SECRET =
  process.env.DATA_ENCRYPTION_KEY ||
  process.env.JWT_SECRET ||
  'veralica-erp-e2e-workspace-master-key';

const PREFIX = 'enc:v1:';

function deriveWorkspaceKey(workspaceId) {
  return crypto
    .createHash('sha256')
    .update(`${MASTER_SECRET}:workspace:${Number(workspaceId || 0)}`)
    .digest();
}

export function encryptField(value, workspaceId) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (!str) return '';
  if (str.startsWith(PREFIX)) return str;
  const key = deriveWorkspaceKey(workspaceId);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptField(value, workspaceId) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (!str.startsWith(PREFIX)) return str;
  try {
    const parts = str.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return str;
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveWorkspaceKey(workspaceId);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return str;
  }
}

export function decryptRow(row, fields, workspaceId) {
  if (!row) return row;
  const out = { ...row };
  for (const f of fields) {
    if (out[f] !== undefined && out[f] !== null) {
      out[f] = decryptField(out[f], workspaceId);
    }
  }
  return out;
}
