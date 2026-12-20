import './env.ts';
import { createApp } from './app.ts';
import { expireStaleUnpaidOrders } from './payments.ts';
import { connectLiveWhatsApp, listSavedMerchantSessions } from './whatsappLive.ts';

const port = Number(process.env.PORT || 4000);
const app = createApp();

app.listen(port, () => {
  console.log(`YoSell API & Server listening on http://localhost:${port}`);
  if (process.env.YOSELL_DB_PATH !== ':memory:') {
    const savedMerchants = listSavedMerchantSessions();
    for (const merchantId of savedMerchants) {
      console.log(`Restoring saved WhatsApp Multi-Device session for merchant #${merchantId}...`);
      void connectLiveWhatsApp({ merchantId }).catch((err) => {
        console.error(`WhatsApp auto-restore failed for merchant #${merchantId}:`, err);
      });
    }
    setInterval(() => {
      try {
        const expired = expireStaleUnpaidOrders(15);
        if (expired > 0) console.log(`Expired ${expired} unpaid order(s) and released reserved stock.`);
      } catch (err) {
        console.error('Stale order expiry sweeper error:', err);
      }
    }, 60_000).unref();
  }
});
