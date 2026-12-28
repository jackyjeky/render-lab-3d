export function drawCaption(context, words, frame, style = 'upper') {
  const word = words.find((entry) => frame >= entry.start && frame < entry.end);
  if (!word) return;

  const text = style === 'asis' ? word.text : word.text.toUpperCase();
  const popFrame = Math.floor(frame - word.start);
  const scale = [0.78, 1.04, 1][Math.min(popFrame, 2)];
  const baseFontSize = 128;
  context.save();
  context.translate(540, 1306);
  context.font = `800 ${baseFontSize}px Poppins`;
  const fit = Math.min(1, 860 / context.measureText(text).width);
  context.scale(scale * fit, scale * fit);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = 22;
  context.strokeStyle = '#0B0710';
  context.shadowColor = 'rgba(0,0,0,.55)';
  context.shadowBlur = 6;
  context.shadowOffsetY = 8;
  context.strokeText(text, 0, 0);
  context.shadowColor = 'transparent';
  context.fillStyle = word.accent ? '#FFC247' : '#FFFFFF';
  context.fillText(text, 0, 0);
  context.restore();
}
