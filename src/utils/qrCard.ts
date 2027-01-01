import QRCode from 'qrcode';
import { loadImage, loadPhoto } from './qrBackground';
import { CLOUD_PATH } from '../components/app/AppLogo';

/*
 * The QR card (design Q1, docs/history/design/share/options-6.png): a card with
 * the photo out of focus behind it (qrBackground.ts), the author on top, a classic black-and-white QR code and
 * the SkyReels cloud below. `QR_CARD` sizes are shared by the card on screen
 * and the image made for Download / Share image, so both look the same.
 */

export const QR_CARD = {
    width: 300, pad: 24, avatar: 52, gap: 16, qr: 200, qrPad: 12, qrRadius: 18, radius: 28, footer: 20,
} as const;

/** The QR's dark squares, as a grid of booleans (with a 2-square margin inside the white box). */
export const qrModules = (text: string) => {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    return { size: modules.size, isDark: (x: number, y: number) => !!modules.get(x, y) };
};
export const QR_MARGIN = 2;

// ── The card as an image ──
const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

const FONT = 'Inter, system-ui, -apple-system, sans-serif';

const qrCardHeight = () => {
    const c = QR_CARD;
    return c.pad + c.avatar + 8 + 20 + 16 + c.gap + (c.qr + c.qrPad * 2) + c.gap + c.footer + c.pad;
};

/** Draws the card (3× for sharp prints) and returns it as a PNG. */
export const drawQrCard = async (o: { link: string; name: string; handle: string; avatarUrl?: string; background: string }): Promise<Blob> => {
    const c = QR_CARD, scale = 3, W = c.width, H = qrCardHeight();
    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No canvas');
    ctx.scale(scale, scale);
    if (document.fonts?.ready) await document.fonts.ready;

    // Card
    const back = await loadImage(o.background);
    ctx.save();
    roundRect(ctx, 0, 0, W, H, c.radius);
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(back, 0, 0, W, H);
    ctx.restore();

    // Avatar
    let y = c.pad;
    const cx = W / 2, r = c.avatar / 2;
    const avatar = o.avatarUrl ? await loadPhoto(o.avatarUrl).catch(() => null) : null;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, y + r, r, 0, Math.PI * 2);
    ctx.clip();
    try {
        if (!avatar) throw new Error('none');
        ctx.drawImage(avatar, cx - r, y, c.avatar, c.avatar);
    } catch {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(cx - r, y, c.avatar, c.avatar);
        ctx.fillStyle = '#fff';
        ctx.font = `900 20px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((o.name || o.handle || '?').charAt(0).toUpperCase(), cx, y + r);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, y + r, r - 1, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    y += c.avatar + 8;

    // Name + handle
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `900 16px ${FONT}`;
    ctx.fillText(o.name, cx, y + 1, W - c.pad * 2);
    y += 20;
    ctx.globalAlpha = 0.8;
    ctx.font = `500 12px ${FONT}`;
    ctx.fillText(`@${o.handle}`, cx, y + 1, W - c.pad * 2);
    ctx.globalAlpha = 1;
    y += 16 + c.gap;

    // QR on white
    const box = c.qr + c.qrPad * 2, bx = (W - box) / 2;
    roundRect(ctx, bx, y, box, box, c.qrRadius);
    ctx.fillStyle = '#fff';
    ctx.fill();
    const { size, isDark } = qrModules(o.link);
    const cell = c.qr / (size + QR_MARGIN * 2);
    ctx.fillStyle = '#000';
    // On whole pixels of the image: no pale lines between the squares.
    const edge = (start: number, n: number) => Math.round((start + c.qrPad + (n + QR_MARGIN) * cell) * scale) / scale;
    for (let my = 0; my < size; my++) for (let mx = 0; mx < size; mx++) {
        if (isDark(mx, my)) ctx.fillRect(edge(bx, mx), edge(y, my), edge(bx, mx + 1) - edge(bx, mx), edge(y, my + 1) - edge(y, my));
    }
    y += box + c.gap;

    // Footer: the solid cloud + SkyReels
    ctx.font = `900 13px ${FONT}`;
    const label = 'SkyReels', tw = ctx.measureText(label).width, iconW = 20, gap = 6;
    const start = cx - (iconW + gap + tw) / 2;
    ctx.save();
    ctx.translate(start, y);
    ctx.scale(iconW / 24, iconW / 24);
    const cloud = new Path2D(CLOUD_PATH);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.fill(cloud);
    ctx.stroke(cloud);
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, start + iconW + gap, y + c.footer / 2 + 1);

    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No image'))), 'image/png'));
};
