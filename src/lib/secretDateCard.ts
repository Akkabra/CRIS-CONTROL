export interface SecretDateImageResult {
  dataBase64: string;
  mimeType: 'image/png';
  previewDataUrl: string;
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const topCurveHeight = size * 0.3;
  ctx.moveTo(cx, cy + topCurveHeight);
  ctx.bezierCurveTo(cx, cy, cx - size / 2, cy, cx - size / 2, cy + topCurveHeight);
  ctx.bezierCurveTo(
    cx - size / 2,
    cy + (size + topCurveHeight) / 2,
    cx,
    cy + (size + topCurveHeight) / 1.15,
    cx,
    cy + size,
  );
  ctx.bezierCurveTo(
    cx,
    cy + (size + topCurveHeight) / 1.15,
    cx + size / 2,
    cy + (size + topCurveHeight) / 2,
    cx + size / 2,
    cy + topCurveHeight,
  );
  ctx.bezierCurveTo(cx + size / 2, cy, cx, cy, cx, cy + topCurveHeight);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function generateSecretDateImage(params: {
  mamaName: string;
  childName: string;
  dateLabel: string;
}): SecretDateImageResult {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo generar la imagen de constancia.');
  }

  // Soft warm cream-sky backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#F7F9FC');
  bgGrad.addColorStop(0.55, '#EAF3FF');
  bgGrad.addColorStop(1, '#FFF5F6');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Outer keepsake card
  roundRectPath(ctx, 72, 84, width - 144, height - 168, 48);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#CBE0FA';
  ctx.stroke();

  // Inner delicate dotted/hairline frame
  roundRectPath(ctx, 102, 114, width - 204, height - 228, 34);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E6EFFA';
  ctx.stroke();

  // Little hearts decoration
  drawHeart(ctx, width / 2, 185, 58, '#E45858');
  drawHeart(ctx, width / 2 - 96, 206, 26, '#8BBBF2');
  drawHeart(ctx, width / 2 + 96, 206, 26, '#8BBBF2');

  // Kicker
  ctx.fillStyle = '#2478D4';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CONSTANCIA OFICIAL · CUIDADO DE ' + params.childName.toUpperCase(), width / 2, 310);

  // Title
  ctx.fillStyle = '#17365C';
  ctx.font = '700 64px Georgia, serif';
  ctx.fillText('Vale por una cita', width / 2, 415);
  ctx.fillText('romántica con Papá', width / 2, 495);

  // Divider line
  ctx.strokeStyle = '#D9E8FB';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(260, 555);
  ctx.lineTo(width - 260, 555);
  ctx.stroke();

  // Acceptance text
  ctx.fillStyle = '#4A5D75';
  ctx.font = '500 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Aceptada oficialmente y con una sonrisa por:', width / 2, 645);

  // Mama name box
  roundRectPath(ctx, 170, 690, width - 340, 128, 28);
  ctx.fillStyle = '#F7F9FC';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#DCE9FA';
  ctx.stroke();

  ctx.fillStyle = '#17365C';
  ctx.font = '700 46px Georgia, serif';
  ctx.fillText(params.mamaName.slice(0, 28), width / 2, 770);

  // Timestamp
  ctx.fillStyle = '#2478D4';
  ctx.font = '600 30px "JetBrains Mono", monospace';
  ctx.fillText(params.dateLabel, width / 2, 900);

  // Playful promise note
  ctx.fillStyle = '#243247';
  ctx.font = '400 29px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Válido para salir juntos, reír sin prisas', width / 2, 985);
  ctx.fillText('y celebrar el gran equipo que somos.', width / 2, 1028);

  // Stamp seal
  ctx.save();
  ctx.translate(width / 2, 1155);
  ctx.rotate(-0.06);
  roundRectPath(ctx, -190, -48, 380, 96, 22);
  ctx.fillStyle = '#EAF3FF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2478D4';
  ctx.stroke();
  ctx.fillStyle = '#17365C';
  ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ACEPTADO · SIN DEVOLUCIONES', 0, 11);
  ctx.restore();

  const previewDataUrl = canvas.toDataURL('image/png');
  const dataBase64 = previewDataUrl.replace(/^data:image\/png;base64,/, '');

  return {
    dataBase64,
    mimeType: 'image/png',
    previewDataUrl,
  };
}
