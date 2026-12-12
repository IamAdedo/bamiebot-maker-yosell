export type OrderStatus =
  | 'AWAITING_PAYMENT'
  | 'PAID'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'CANCELLED';

export type PaymentProvider = 'paystack' | 'monnify';

export type PlanId = 'starter' | 'growth' | 'scale';

export interface User {
  id: number;
  email: string;
  password_hash: string;
  full_name: string;
  role: 'merchant' | 'super_admin';
  merchant_id: number | null;
  created_at: string;
}

export interface Merchant {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  category: string;
  city: string;
  whatsapp_number: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  subaccount_code: string;
  settlement_provider: PaymentProvider;
  plan: PlanId;
  verified: number;
  suspended: number;
  onboarding_completed: number;
  created_at?: string;
}

export interface Branch {
  id: number;
  merchant_id: number;
  name: string;
  city: string;
  address: string;
  delivery_fee_ngn: number;
  active: number;
}

export interface Product {
  id: number;
  merchant_id: number;
  sku: string;
  name: string;
  category: string;
  price_ngn: number;
  description: string;
  image_url: string;
  variants_json: string;
  stock_lekki: number;
  stock_ikeja: number;
  stock_abuja: number;
  reserved_stock: number;
  active: number;
}

export interface OrderItem {
  productId: number;
  sku: string;
  name: string;
  variant: string;
  quantity: number;
  unitPriceNgn: number;
  lineTotalNgn: number;
}

export interface Order {
  id: number;
  order_code: string;
  merchant_id: number;
  customer_id: number;
  conversation_id: number | null;
  branch_name: string;
  delivery_address: string;
  delivery_zone: string;
  items_json: string;
  subtotal_ngn: number;
  delivery_fee_ngn: number;
  total_ngn: number;
  platform_fee_ngn: number;
  merchant_net_ngn: number;
  status: OrderStatus;
  virtual_bank: string;
  virtual_account_number: string;
  virtual_account_name: string;
  payment_ref: string | null;
  payment_provider: PaymentProvider;
  receipt_hash: string | null;
  delivery_pin: string | null;
  rider_name: string | null;
  rider_phone: string | null;
  created_at: string;
  paid_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  customer_name?: string;
  customer_phone?: string;
  channel?: string;
}

export interface Customer {
  id: number;
  phone: string;
  name: string;
  channel: string;
  total_spent_ngn: number;
  orders_count: number;
  created_at: string;
}

export interface Conversation {
  id: number;
  customer_id: number;
  channel: string;
  status: string;
  bot_paused: number;
  pending_product_id?: number | null;
  pending_variant?: string | null;
  last_message_at: string;
  customer_name?: string;
  customer_phone?: string;
  last_message?: string;
}

export interface WhatsAppReplyButton {
  id: string;
  title: string;
}

export interface WhatsAppListItem {
  id: string;
  title: string;
  description: string;
}

export interface WhatsAppListMenu {
  buttonText: string;
  sectionTitle: string;
  items: WhatsAppListItem[];
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender: 'buyer' | 'bot' | 'merchant' | 'system';
  body: string;
  message_type: 'text' | 'order_card' | 'payment_prompt' | 'receipt' | 'alert';
  metadata_json: string | null;
  created_at: string;
}

export interface WebhookEvent {
  id: number;
  provider: string;
  event_type: string;
  order_code: string | null;
  payment_ref: string | null;
  amount_ngn: number;
  signature_valid: number;
  verification_status: string;
  reason: string;
  raw_payload_json: string;
  created_at: string;
}

export interface WhatsAppOutboxRecord {
  id: number;
  to_phone: string;
  message_kind: string;
  payload_json: string;
  delivery_mode: string;
  meta_message_id: string | null;
  status: string;
  error: string | null;
  created_at: string;
}
