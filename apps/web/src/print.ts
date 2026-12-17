/** Loads the receipt in a hidden frame and opens the browser's print dialog for it. */
export function printReceipt(kind: string, id: number): void {
  document.getElementById('receipt-frame')?.remove();
  const frame = document.createElement('iframe');
  frame.id = 'receipt-frame';
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.src = `/api/receipts/${kind}/${id}`;
  frame.onload = async () => {
    await frame.contentDocument?.fonts.ready;
    frame.contentWindow?.print();
  };
  document.body.appendChild(frame);
}
