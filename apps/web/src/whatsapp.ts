import { api } from './api';

/** Pakistani numbers as typed (0300 1234567, +92 300..., 0092...) to the form wa.me wants. */
export function whatsappNumber(phone: string | null): string {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^00/, '');
  if (/^03\d{9}$/.test(digits)) return `92${digits.slice(1)}`;
  return digits.length >= 11 ? digits : ''; // unusable: WhatsApp will ask for the contact
}

/** Opens WhatsApp with the message filled in; the Owner presses send there. */
export async function openWhatsapp(load: () => Promise<{ phone: string | null; text: string }>): Promise<void> {
  // Opened before the request, otherwise the browser blocks it as a popup.
  const tab = window.open('', '_blank');
  try {
    const { phone, text } = await load();
    const url = `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`;
    if (!tab) return void window.location.assign(url);
    tab.opener = null;
    tab.location.href = url;
  } catch {
    tab?.close();
  }
}

export const sendReceipt = (kind: string, id: number) =>
  openWhatsapp(() => api<{ phone: string | null; text: string }>(`/receipts/${kind}/${id}/text`));
