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

const AUTH_DIR = path.join(process.cwd(), 'data', 'baileys_auth');
const BINDING_FILE = path.join(AUTH_DIR, 'merchant_binding.json');

function loadBoundMerchantId(): number | null {
  try {
    if (fs.existsSync(BINDING_FILE)) {
      const raw = JSON.parse(fs.readFileSync(BINDING_FILE, 'utf8')) as { merchantId?: number };
      if (typeof raw.merchantId === 'number' && raw.merchantId > 0) return raw.merchantId;
    }
  } catch {
    // ignore
  }
  return null;
}

function saveBoundMerchantId(merchantId: number | null): void {
  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    if (merchantId === null) {
      if (fs.existsSync(BINDING_FILE)) fs.unlinkSync(BINDING_FILE);
    } else {
      fs.writeFileSync(BINDING_FILE, JSON.stringify({ merchantId }), 'utf8');
    }
  } catch {
    // ignore
  }
}

let sock: WASocket | null = null;
let manualDisconnect = false;
let reconnectTimer: NodeJS.Timeout | null = null;
const phoneToJid = new Map<string, string>();

const state: LiveWhatsAppState = {
  status: 'disconnected',
  qrCodeDataUrl: null,
  pairingCode: null,
  connectedPhone: null,
  connectedName: null,
  merchantId: loadBoundMerchantId(),
  lastError: null,
  inboundCount: 0,
  outboundCount: 0,
};

function cleanDigits(phone: string): string {
  const digits = phone.replace(/^whatsapp:/i, '').replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function getLiveWhatsAppState(): LiveWhatsAppState {
  return { ...state };
}

export function isLiveBaileysConnected(): boolean {
  return state.status === 'connected' && sock !== null;
}

export function hasSavedWhatsAppSession(): boolean {
  return fs.existsSync(path.join(AUTH_DIR, 'creds.json'));
}

function clearAuthFolder(): void {
  try {
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }
}

export async function disconnectLiveWhatsApp(clearAuth = true): Promise<LiveWhatsAppState> {
  manualDisconnect = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (sock) {
    try {
      if (clearAuth && state.status === 'connected') {
        await sock.logout().catch(() => {});
      }
      sock.end(undefined);
    } catch {
      // Ignore socket close error
    }
    sock = null;
  }
  if (clearAuth) {
    clearAuthFolder();
  }
  state.status = 'disconnected';
  state.qrCodeDataUrl = null;
  state.pairingCode = null;
  state.connectedPhone = null;
  state.connectedName = null;
  state.merchantId = null;
  saveBoundMerchantId(null);
  state.lastError = null;
  return getLiveWhatsAppState();
}

export async function connectLiveWhatsApp(options?: {
  pairingPhone?: string;
  forceReconnect?: boolean;
  merchantId?: number;
}): Promise<LiveWhatsAppState> {
  if (typeof options?.merchantId === 'number' && options.merchantId > 0) {
    state.merchantId = options.merchantId;
    saveBoundMerchantId(options.merchantId);
  }
  if (process.env.YOSELL_DB_PATH === ':memory:') {
    return getLiveWhatsAppState();
  }

  if (!options?.forceReconnect && sock && (state.status === 'connected' || state.status === 'connecting')) {
    if (!options?.pairingPhone) {
      return getLiveWhatsAppState();
    }
  }

  manualDisconnect = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  if (sock) {
    try {
      sock.end(undefined);
    } catch {
      // ignore
    }
    sock = null;
  }

  const pairingPhoneDigits = options?.pairingPhone ? cleanDigits(options.pairingPhone) : '';
  if (pairingPhoneDigits && state.status !== 'connected') {
    clearAuthFolder();
  }

  fs.mkdirSync(AUTH_DIR, { recursive: true });
  state.status = 'connecting';
  state.lastError = null;
  state.qrCodeDataUrl = null;
  state.pairingCode = null;

  const { state: authState, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const currentSock = makeWASocket({
    version,
    auth: authState,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome'),
  });
  sock = currentSock;

  let pairingRequested = false;

  currentSock.ev.on('creds.update', saveCreds);

  currentSock.ev.on('connection.update', async (update) => {
    if (sock !== currentSock) return;
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      if (pairingPhoneDigits && !currentSock.authState.creds.registered && !pairingRequested) {
        pairingRequested = true;
        setTimeout(async () => {
          if (sock !== currentSock) return;
          try {
            const rawCode = await currentSock.requestPairingCode(pairingPhoneDigits);
            state.pairingCode =
              rawCode.length === 8 ? `${rawCode.slice(0, 4)}-${rawCode.slice(4)}` : rawCode;
            state.status = 'pairing_ready';
          } catch (err) {
            state.lastError = `Pairing code error: ${(err as Error).message}`;
          }
        }, 1000);
      }

      try {
        state.qrCodeDataUrl = await QRCode.toDataURL(qr, {
          width: 320,
          margin: 1,
          color: { dark: '#0B1220', light: '#FFFFFF' },
        });
        if (state.status !== 'pairing_ready') {
          state.status = 'qr_ready';
        }
      } catch (err) {
        state.lastError = (err as Error).message;
      }
    }

    if (connection === 'open') {
      const rawId = currentSock.user?.id || '';
      const cleanId = rawId.split(':')[0]?.split('@')[0] || null;
      state.status = 'connected';
      state.connectedPhone = cleanId ? `+${cleanId}` : null;
      state.connectedName = currentSock.user?.name || 'WhatsApp Business';
      state.qrCodeDataUrl = null;
      state.pairingCode = null;
      state.lastError = null;
    } else if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } })?.output?.statusCode;
      if (manualDisconnect || statusCode === DisconnectReason.loggedOut) {
        if (statusCode === DisconnectReason.loggedOut) {
          clearAuthFolder();
          state.lastError = 'WhatsApp session logged out from phone. Re-scan QR or enter pairing code.';
        }
        sock = null;
        state.status = 'disconnected';
        state.qrCodeDataUrl = null;
        state.pairingCode = null;
        state.connectedPhone = null;
        state.connectedName = null;
      } else {
        // CRITICAL FIX: clear dead socket reference so reconnectTimer doesn't deadlock on `if (sock && status === 'connecting')`!
        sock = null;
        state.status = 'connecting';
        state.qrCodeDataUrl = null;
        state.pairingCode = null;
        state.lastError =
          statusCode === DisconnectReason.restartRequired
            ? 'Pairing accepted! Finishing WhatsApp connection…'
            : 'Reconnecting to WhatsApp…';
        reconnectTimer = setTimeout(() => {
          void connectLiveWhatsApp({ forceReconnect: true });
        }, statusCode === DisconnectReason.restartRequired ? 800 : 2500);
      }
    }
  });

  currentSock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify' || sock !== currentSock) return;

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
        phoneToJid.set(buyerPhone, remoteJid);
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

      state.inboundCount += 1;

      try {
        await processBuyerChatMessage({
          merchantId: state.merchantId ?? undefined,
          buyerPhone: buyerPhone || remoteJid,
          buyerName: msg.pushName || 'WhatsApp Buyer',
          channel: 'whatsapp',
          text: finalText,
          messageKind: isImage ? 'image' : 'text',
        });
      } catch (err) {
        state.lastError = `Inbound handler error: ${(err as Error).message}`;
      }
    }
  });

  return getLiveWhatsAppState();
}

function resolveTargetJid(toPhone: string): string {
  const digits = cleanDigits(toPhone);
  return phoneToJid.get(digits) || `${digits}@s.whatsapp.net`;
}

export async function sendLiveBaileysMessage(toPhone: string, text: string): Promise<string | null> {
  if (!isLiveBaileysConnected() || !sock) {
    throw new Error('WhatsApp Live Bridge is not connected.');
  }
  const jid = resolveTargetJid(toPhone);
  const res = await sock.sendMessage(jid, { text });
  state.outboundCount += 1;
  return res?.key?.id || `wa_${Date.now()}`;
}

export async function sendLiveBaileysImage(
  toPhone: string,
  pngBuffer: Buffer,
  caption: string
): Promise<string | null> {
  if (!isLiveBaileysConnected() || !sock) {
    throw new Error('WhatsApp Live Bridge is not connected.');
  }
  const jid = resolveTargetJid(toPhone);
  const res = await sock.sendMessage(jid, {
    image: pngBuffer,
    caption,
  });
  state.outboundCount += 1;
  return res?.key?.id || `wa_img_${Date.now()}`;
}
