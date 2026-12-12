import { platformName } from './platform';
const platform = platformName();
const apiKey = platform === 'ios' ? import.meta.env.VITE_IOS_PURCHASES_KEY : platform === 'android' ? import.meta.env.VITE_ANDROID_PURCHASES_KEY : null;
export const canBuy = !!apiKey;
async function setup() {
  const { Purchases } = await import('@revenuecat/purchases-capacitor');
  await Purchases.configure({ apiKey });
  return Purchases;
}
let store: ReturnType<typeof setup> | undefined;
export function purchases() {
  return (store ??= setup());
}
export async function premium() {
  if (!apiKey) return false;
  const { customerInfo } = await (await purchases()).getCustomerInfo();
  return !!customerInfo.entitlements.active.premium;
}
