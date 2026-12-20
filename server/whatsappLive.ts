import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

export type LiveWhatsAppStatus =
  | 'disconnected'
  | 'connecting'
  | 'qr_ready'
  | 'pairing_ready'
  | 'connected';

export interface LiveWhatsAppState {
  status: LiveWhatsAppStatus;
  qrCodeDataUrl: string | null;
  pairingCode: string | null;
  connectedPhone: string | null;
  connectedName: string | null;
  merchantId: number | null;
  lastError: string | null;
  inboundCount: number;
  outboundCount: number;
}

interface MerchantSession {
  merchantId: number;
  sock: WASocket | null;
  manualDisconnect: boolean;
  reconnectTimer: NodeJS.Timeout | null;
  phoneToJid: Map<string, string>;
  state: LiveWhatsAppState;
}

const AUTH_ROOT = path.join(process.cwd(), 'data', 'baileys_auth');
const sessions = new Map<number, MerchantSession>();

function authDirFor(merchantId: number): string {
  return path.join(AUTH_ROOT, `merchant_${merchantId}`);
}

function getOrCreateSession(merchantId: number): MerchantSession {
  let s = sessions.get(merchantId);
  if (!s) {
    s = {
      merchantId,
      sock: null,
      manualDisconnect: false,
      reconnectTimer: null,
      phoneToJid: new Map<string, string>(),
      state: {
        status: 'disconnected',
        qrCodeDataUrl: null,
        pairingCode: null,
        connectedPhone: null,
        connectedName: null,
        merchantId,
        lastError: null,
        inboundCount: 0,
        outboundCount: 0,
      },
    };
    sessions.set(merchantId, s);
  }
  return s;
}

function cleanDigits(phone: string): string {
  const digits = phone.replace(/^whatsapp:/i, '').replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function getLiveWhatsAppState(merchantId = 1): LiveWhatsAppState {
  return { ...getOrCreateSession(merchantId).state };
}

export function isLiveBaileysConnected(merchantId?: number): boolean {
  if (typeof merchantId === 'number') {
    const s = sessions.get(merchantId);
    return Boolean(s && s.state.status === 'connected' && s.sock !== null);
  }
  for (const s of sessions.values()) {
    if (s.state.status === 'connected' && s.sock !== null) return true;
  }
  return false;
}

export function hasSavedWhatsAppSession(merchantId = 1): boolean {
  return fs.existsSync(path.join(authDirFor(merchantId), 'creds.json'));
}

export function listSavedMerchantSessions(): number[] {
  if (!fs.existsSync(AUTH_ROOT)) return [];
  const ids: number[] = [];
  for (const entry of fs.readdirSync(AUTH_ROOT)) {
    const m = entry.match(/^merchant_(\d+)$/);
    if (m && fs.existsSync(path.join(AUTH_ROOT, entry, 'creds.json'))) {
      ids.push(Number(m[1]));
    }
  }
  return ids;
}

function clearAuthFolder(merchantId: number): void {
  try {
    fs.rmSync(authDirFor(merchantId), { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }
}

export async function disconnectLiveWhatsApp(clearAuth = true, merchantId = 1): Promise<LiveWhatsAppState> {
  const sess = getOrCreateSession(merchantId);
  sess.manualDisconnect = true;
  if (sess.reconnectTimer) {
    clearTimeout(sess.reconnectTimer);
    sess.reconnectTimer = null;
  }
  if (sess.sock) {
    try {
      if (clearAuth && sess.state.status === 'connected') {
        await sess.sock.logout().catch(() => {});
      }
      sess.sock.end(undefined);
    } catch {
      // Ignore socket close error
    }
    sess.sock = null;
  }
  if (clearAuth) {
    clearAuthFolder(merchantId);
  }
  sess.state.status = 'disconnected';
  sess.state.qrCodeDataUrl = null;
  sess.state.pairingCode = null;
  sess.state.connectedPhone = null;
  sess.state.connectedName = null;
  sess.state.lastError = null;
  return { ...sess.state };
}

export async function connectLiveWhatsApp(options?: {
  pairingPhone?: string;
  forceReconnect?: boolean;
  merchantId?: number;
}): Promise<LiveWhatsAppState> {
  const merchantId = options?.merchantId && options.merchantId > 0 ? options.merchantId : 1;
  const sess = getOrCreateSession(merchantId);

  if (process.env.YOSELL_DB_PATH === ':memory:') {
    return { ...sess.state };
  }

  if (!options?.forceReconnect && sess.sock && (sess.state.status === 'connected' || sess.state.status === 'connecting')) {
    if (!options?.pairingPhone) {
      return { ...sess.state };
    }
  }

  sess.manualDisconnect = false;
  if (sess.reconnectTimer) {
    clearTimeout(sess.reconnectTimer);
    sess.reconnectTimer = null;
  }

  if (sess.sock) {
    try {
      sess.sock.end(undefined);
    } catch {
      // ignore
    }
    sess.sock = null;
  }

  const pairingPhoneDigits = options?.pairingPhone ? cleanDigits(options.pairingPhone) : '';
  if (pairingPhoneDigits && sess.state.status !== 'connected') {
    clearAuthFolder(merchantId);
  }

  const dir = authDirFor(merchantId);
  fs.mkdirSync(dir, { recursive: true });
  sess.state.status = 'connecting';
  sess.state.lastError = null;
  sess.state.qrCodeDataUrl = null;
  sess.state.pairingCode = null;

  const { state: authState, saveCreds } = await useMultiFileAuthState(dir);
  const { version } = await fetchLatestBaileysVersion();

  const currentSock = makeWASocket({
    version,
    auth: authState,
    logger: pino({ level: 'warn' }),
    printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome'),
  });
  sess.sock = currentSock;

  let pairingRequested = false;

  currentSock.ev.on('creds.update', saveCreds);

  currentSock.ev.on('connection.update', async (update) => {
    if (sess.sock !== currentSock) return;
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      if (pairingPhoneDigits && !currentSock.authState.creds.registered && !pairingRequested) {
        pairingRequested = true;
        setTimeout(async () => {
          if (sess.sock !== currentSock) return;
          try {
            const rawCode = await currentSock.requestPairingCode(pairingPhoneDigits);
            sess.state.pairingCode =
              rawCode.length === 8 ? `${rawCode.slice(0, 4)}-${rawCode.slice(4)}` : rawCode;
            sess.state.status = 'pairing_ready';
          } catch (err) {
            sess.state.lastError = `Pairing code error: ${(err as Error).message}`;
          }
        }, 1000);
      }

      try {
        sess.state.qrCodeDataUrl = await QRCode.toDataURL(qr, {
          width: 320,
          margin: 1,
          color: { dark: '#0B1220', light: '#FFFFFF' },
        });
        if (sess.state.status !== 'pairing_ready') {
          sess.state.status = 'qr_ready';
        }
      } catch (err) {
        sess.state.lastError = (err as Error).message;
      }
    }

    if (connection === 'open') {
      const rawId = currentSock.user?.id || '';
      const cleanId = rawId.split(':')[0]?.split('@')[0] || null;
      sess.state.status = 'connected';
      sess.state.connectedPhone = cleanId ? `+${cleanId}` : null;
      sess.state.connectedName = currentSock.user?.name || 'WhatsApp Business';
      sess.state.qrCodeDataUrl = null;
      sess.state.pairingCode = null;
      sess.state.lastError = null;
    } else if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } })?.output?.statusCode;
      if (sess.manualDisconnect || statusCode === DisconnectReason.loggedOut) {
        if (statusCode === DisconnectReason.loggedOut) {
          clearAuthFolder(merchantId);
          sess.state.lastError = 'WhatsApp session logged out from phone. Re-scan QR or enter pairing code.';
        }
        sess.sock = null;
        sess.state.status = 'disconnected';
        sess.state.qrCodeDataUrl = null;
        sess.state.pairingCode = null;
        sess.state.connectedPhone = null;
        sess.state.connectedName = null;
      } else {
        sess.sock = null;
        sess.state.status = 'connecting';
        sess.state.qrCodeDataUrl = null;
        sess.state.pairingCode = null;
        sess.state.lastError =
          statusCode === DisconnectReason.restartRequired
            ? 'Pairing accepted! Finishing WhatsApp connection…'
            : 'Reconnecting to WhatsApp…';
        sess.reconnectTimer = setTimeout(() => {
          void connectLiveWhatsApp({ forceReconnect: true, merchantId });
        }, statusCode === DisconnectReason.restartRequired ? 800 : 2500);
      }
    }
  });

  currentSock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify' || sess.sock !== currentSock) return;

    const { processBuyerChatMessage } = await import('./orderParser.ts');

    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;
      const remoteJid = msg.key.remoteJid || '';
      if (!remoteJid || remoteJid === 'status@broadcast' || remoteJid.endsWith('@g.us')) {
        continue;
      }

      const altJid = (msg.key as { remoteJidAlt?: string }).remoteJidAlt || '';
      const phoneSource = altJid.includes('@s.whatsapp.net') ? altJid : remoteJid;
      const buyerPhone = cleanDigits(phoneSource.split('@')[0] || '');
      if (buyerPhone) {
        sess.phoneToJid.set(buyerPhone, remoteJid);
      }

      const content = msg.message;
      const imageMsg = content.imageMessage;
      const textBody =
        content.conversation ||
        content.extendedTextMessage?.text ||
        imageMsg?.caption ||
        '';

      const isImage = Boolean(imageMsg);
      const finalText = isImage
        ? textBody || '[Image Attachment: Payment Alert Screenshot]'
        : textBody.trim();

      if (!finalText) continue;

      sess.state.inboundCount += 1;

      try {
        await processBuyerChatMessage({
          merchantId,
          buyerPhone: buyerPhone || remoteJid,
          buyerName: msg.pushName || 'WhatsApp Buyer',
          channel: 'whatsapp',
          text: finalText,
          messageKind: isImage ? 'image' : 'text',
        });
      } catch (err) {
        sess.state.lastError = `Inbound handler error: ${(err as Error).message}`;
      }
    }
  });

  return { ...sess.state };
}

function findConnectedSession(merchantId?: number): MerchantSession | null {
  if (typeof merchantId === 'number') {
    const s = sessions.get(merchantId);
    if (s && s.state.status === 'connected' && s.sock) return s;
  }
  for (const s of sessions.values()) {
    if (s.state.status === 'connected' && s.sock) return s;
  }
  return null;
}

function resolveTargetJid(sess: MerchantSession, toPhone: string): string {
  const digits = cleanDigits(toPhone);
  return sess.phoneToJid.get(digits) || `${digits}@s.whatsapp.net`;
}

export async function sendLiveBaileysMessage(
  toPhone: string,
  text: string,
  merchantId?: number
): Promise<string | null> {
  const sess = findConnectedSession(merchantId);
  if (!sess || !sess.sock) {
    throw new Error('WhatsApp Live Bridge is not connected.');
  }
  const jid = resolveTargetJid(sess, toPhone);
  const res = await sess.sock.sendMessage(jid, { text });
  sess.state.outboundCount += 1;
  return res?.key?.id || `wa_${Date.now()}`;
}

export async function sendLiveBaileysImage(
  toPhone: string,
  pngBuffer: Buffer,
  caption: string,
  merchantId?: number
): Promise<string | null> {
  const sess = findConnectedSession(merchantId);
  if (!sess || !sess.sock) {
    throw new Error('WhatsApp Live Bridge is not connected.');
  }
  const jid = resolveTargetJid(sess, toPhone);
  const res = await sess.sock.sendMessage(jid, {
    image: pngBuffer,
    caption,
  });
  sess.state.outboundCount += 1;
  return res?.key?.id || `wa_img_${Date.now()}`;
}
