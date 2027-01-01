export const CUSTOMER_TOPUP_OPEN_EVENT = 'nexus:customer-open-topup';
export const CUSTOMER_WALLET_SYNC_EVENT = 'nexus:customer-wallet-sync';

export function openCustomerTopUpModal() {
  globalThis.dispatchEvent(new CustomEvent(CUSTOMER_TOPUP_OPEN_EVENT));
}

export function notifyCustomerWalletSync(detail = {}) {
  globalThis.dispatchEvent(new CustomEvent(CUSTOMER_WALLET_SYNC_EVENT, { detail }));
}

export function subscribeCustomerTopUpOpen(handler) {
  const listener = () => handler();
  globalThis.addEventListener(CUSTOMER_TOPUP_OPEN_EVENT, listener);
  return () => {
    globalThis.removeEventListener(CUSTOMER_TOPUP_OPEN_EVENT, listener);
  };
}

export function subscribeCustomerWalletSync(handler) {
  const listener = (event) => handler(event?.detail || {});
  globalThis.addEventListener(CUSTOMER_WALLET_SYNC_EVENT, listener);
  return () => {
    globalThis.removeEventListener(CUSTOMER_WALLET_SYNC_EVENT, listener);
  };
}
