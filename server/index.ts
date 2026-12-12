import './env.ts';
import { createApp } from './app.ts';
import { connectLiveWhatsApp, hasSavedWhatsAppSession } from './whatsappLive.ts';

const port = Number(process.env.PORT || 4000);
const app = createApp();

app.listen(port, () => {
  console.log(`YoSell API & Server listening on http://localhost:${port}`);
  if (process.env.YOSELL_DB_PATH !== ':memory:' && hasSavedWhatsAppSession()) {
    console.log('Restoring saved WhatsApp Multi-Device session...');
    void connectLiveWhatsApp().catch((err) => {
      console.error('WhatsApp session auto-restore failed:', err);
    });
  }
});
