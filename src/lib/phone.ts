/**
 * Pakistani 11-digit WhatsApp mobile number normalization & validation.
 * Accepts 03XXXXXXXXX, +923XXXXXXXXX, 923XXXXXXXXX, or dashed/spaced variants.
 * Rejects numbers that are not 11 digits (in local 03XXXXXXXXX format).
 */

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string; // e.g. "03005550192"
  display: string;    // e.g. "+92-300-5550192"
  errorEn?: string;
  errorUr?: string;
}

export function normalizePakistaniPhone(raw: string): PhoneValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: "",
      display: "",
      errorEn: "Enter an 11-digit WhatsApp mobile number (e.g. 03005550192).",
      errorUr: "براہِ کرم 11 ہندسوں کا واٹس ایپ نمبر درج کریں (مثلاً 03005550192)۔",
    };
  }

  let digits = trimmed.replace(/\D/g, "");

  // Allow +923XXXXXXXXX / 923XXXXXXXXX / 00923XXXXXXXXX -> convert to 03XXXXXXXXX
  if (digits.startsWith("0092") && digits.length === 14) {
    digits = "0" + digits.slice(4);
  } else if (digits.startsWith("92") && digits.length === 12) {
    digits = "0" + digits.slice(2);
  }

  if (digits.length !== 11) {
    return {
      valid: false,
      normalized: digits,
      display: trimmed,
      errorEn: `Invalid number (${digits.length} digits). Pakistani WhatsApp numbers must be exactly 11 digits (e.g. 03005550192).`,
      errorUr: `غلط نمبر (${digits.length} ہندسے)۔ واٹس ایپ نمبر پورے 11 ہندسوں کا ہونا ضروری ہے (مثلاً 03005550192)۔`,
    };
  }

  if (!digits.startsWith("03")) {
    return {
      valid: false,
      normalized: digits,
      display: trimmed,
      errorEn: "Invalid WhatsApp mobile number. Pakistani mobile numbers must start with 03 (11 digits).",
      errorUr: "غلط واٹس ایپ نمبر۔ پاکستانی موبائل نمبر 03 سے شروع ہونا چاہیے (11 ہندسے)۔",
    };
  }

  const display = `+92-${digits.slice(1, 4)}-${digits.slice(4)}`;
  return {
    valid: true,
    normalized: digits,
    display,
  };
}

/**
 * Returns digits in international form (e.g. "923005550192"), or null if invalid.
 */
export function whatsappNumber(raw: string): string | null {
  let p = (raw || "").replace(/[\s\-()]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  if (!/^\+?\d+$/.test(p)) return null;
  const plus = p.startsWith("+");
  let d = plus ? p.slice(1) : p;
  if (!plus && d.startsWith("03")) d = "92" + d.slice(1);
  if (d.startsWith("92")) return /^923\d{9}$/.test(d) ? d : null;
  return plus && /^[1-9]\d{7,14}$/.test(d) ? d : null;
}

/**
 * Builds a real https://wa.me/<digits>?text=<encoded> deep link, or null if number invalid.
 */
export function whatsappLink(number: string, message: string): string | null {
  const d = whatsappNumber(number);
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(message)}` : null;
}
