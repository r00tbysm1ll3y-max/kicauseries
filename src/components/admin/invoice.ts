import type { StoreOrder, StoreSettings } from '../../types/shop';
import { formatRupiah } from '../../data/catalog';
import { escapeHtml as e } from '../../lib/utils';

const openPrint = (title: string, body: string) => {
  const w = window.open('', '_blank', 'width=820,height=900');
  if (!w) {
    alert('Popup diblokir browser. Izinkan popup untuk mencetak.');
    return;
  }
  w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${e(title)}</title>
<style>
  *{box-sizing:border-box} body{font-family:Inter,Arial,sans-serif;color:#141414;margin:0;padding:28px;font-size:12px}
  h1{font-size:20px;margin:0} .muted{color:#71717a} table{width:100%;border-collapse:collapse;margin-top:16px}
  th,td{padding:8px;border-bottom:1px solid #e4e4e7;text-align:left;vertical-align:top} th{background:#f4f4f5;font-size:11px;text-transform:uppercase}
  .r{text-align:right} .tot td{border:none;padding:4px 8px} .big{font-size:16px;font-weight:800;color:#DC2626}
  .row{display:flex;justify-content:space-between;gap:24px} .box{border:1px solid #e4e4e7;border-radius:10px;padding:12px;flex:1}
  .label{border:2px dashed #141414;border-radius:12px;padding:18px;margin-bottom:18px;page-break-inside:avoid}
  .label h2{margin:0 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.08em}
  .to{font-size:16px;font-weight:800} @media print{body{padding:0} .noprint{display:none}}
  button{background:#DC2626;color:#fff;border:0;border-radius:8px;padding:10px 18px;font-weight:700;cursor:pointer}
</style></head><body>${body}
<div class="noprint" style="margin-top:20px;text-align:center"><button onclick="window.print()">Cetak</button></div>
<script>setTimeout(function(){window.print()},300)</script></body></html>`);
  w.document.close();
};

export const printInvoice = (o: StoreOrder, s: StoreSettings) => {
  const subtotal = o.subtotal ?? o.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  openPrint(
    `Invoice ${o.id}`,
    `<div class="row">
      <div><h1>${e(s.storeName)}</h1><div class="muted">${e(s.address)} · WA ${e(s.whatsapp)}</div></div>
      <div class="r"><h1>INVOICE</h1><div class="muted">${e(o.id)}</div><div class="muted">${e(o.createdAt)}</div></div>
    </div>
    <div class="row" style="margin-top:18px">
      <div class="box"><b>Kepada</b><br>${e(o.buyerName)}<br>${e(o.buyerPhone)}<br><span class="muted">${e(o.buyerAddress)}</span></div>
      <div class="box"><b>Pembayaran</b><br>${e(o.paymentMethod)}<br>Status: <b>${e(o.status)}</b>${
        o.resi ? `<br>Resi: ${e(o.courier ?? '')} ${e(o.resi)}` : ''
      }</div>
    </div>
    <table><thead><tr><th>Produk</th><th>Varian</th><th class="r">Qty</th><th class="r">Harga</th><th class="r">Subtotal</th></tr></thead><tbody>
    ${o.items
      .map(
        (i) => `<tr><td>${e(i.name)}${i.customNotes ? `<br><span class="muted">${e(i.customNotes)}</span>` : ''}</td><td>${e(
          i.variant
        )}</td><td class="r">${i.quantity}</td><td class="r">${formatRupiah(i.price)}</td><td class="r">${formatRupiah(
          i.price * i.quantity
        )}</td></tr>`
      )
      .join('')}
    </tbody></table>
    <table class="tot" style="width:280px;margin-left:auto">
      <tr><td>Subtotal</td><td class="r">${formatRupiah(subtotal)}</td></tr>
      <tr><td>Ongkir</td><td class="r">${o.shippingCost ? formatRupiah(o.shippingCost) : 'GRATIS'}</td></tr>
      ${o.discount ? `<tr><td>Diskon ${e(o.voucherCode ?? '')}</td><td class="r">-${formatRupiah(o.discount)}</td></tr>` : ''}
      <tr><td><b>Total</b></td><td class="r big">${formatRupiah(o.total)}</td></tr>
    </table>
    ${o.buyerNote ? `<p><b>Catatan pembeli:</b> ${e(o.buyerNote)}</p>` : ''}
    <p class="muted" style="margin-top:28px">Terima kasih telah berbelanja di ${e(s.storeName)}. Garansi packing kayu: kirim video unboxing maks. 1x24 jam bila ada kerusakan.</p>`
  );
};

export const printShippingLabels = (orders: StoreOrder[], s: StoreSettings) => {
  openPrint(
    'Label Pengiriman',
    orders
      .map(
        (o) => `<div class="label">
        <div class="row"><h2>${e(s.storeName)}</h2><b>${e(o.id)}</b></div>
        <div class="muted">Pengirim: ${e(s.storeName)} · ${e(s.whatsapp)} · ${e(s.address)}</div>
        <hr>
        <div class="muted">PENERIMA</div>
        <div class="to">${e(o.buyerName)} — ${e(o.buyerPhone)}</div>
        <div style="font-size:14px;margin-top:4px">${e(o.buyerAddress)}</div>
        <hr>
        <div>${o.items.map((i) => `${i.quantity}× ${e(i.name)} (${e(i.variant)})`).join('<br>')}</div>
        <div style="margin-top:8px"><b>${e(o.courier || 'Kargo')}</b> ${o.resi ? `· Resi ${e(o.resi)}` : ''} · ${
          o.paymentMethod.startsWith('COD') ? `<b>COD ${formatRupiah(o.total)}</b>` : 'NON-COD'
        }</div>
        <div style="margin-top:6px;font-weight:800">⚠ FRAGILE — SANGKAR BURUNG, JANGAN DIBANTING</div>
      </div>`
      )
      .join('')
  );
};
