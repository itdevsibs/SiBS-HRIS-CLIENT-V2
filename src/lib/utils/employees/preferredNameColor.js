export function validPreferredNameColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : undefined;
}
export function preferredNameStyle(member, displayedName) {
  const preferred = String(member?.preferredName ?? member?.preferred_name ?? "").trim();
  const color = validPreferredNameColor(member?.preferredNameColor ?? member?.preferred_name_color);
  return preferred && preferred === String(displayedName ?? "").trim() && color ? { color } : undefined;
}
export function rgbChannels(color) {
  const hex = validPreferredNameColor(color) || "#07304D";
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}
export function replaceRgbChannel(color, index, value) {
  const channels = rgbChannels(color);
  channels[index] = Math.max(0, Math.min(255, Math.round(Number(value) || 0)));
  return "#" + channels.map((part) => part.toString(16).padStart(2, "0")).join("").toUpperCase();
}
