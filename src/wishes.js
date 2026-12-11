export function whatsappWishUrl({
  phoneNumber = "",
  message = "Heartfelt wishes for your beautiful new beginning, Nabeel & Saniya!",
} = {}) {
  if (typeof phoneNumber !== "string" || typeof message !== "string")
    return null;
  const number = phoneNumber.replace(/[+\s()-]/g, "");
  if (phoneNumber.trim() === "" && !/^[1-9]\d{6,14}$/.test(number)) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
