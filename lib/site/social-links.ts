/**
 * Social media links of the site footer (Owner 2026-12-17). Edit the `href`
 * values here only. Facebook and WhatsApp are placeholders until the Owner
 * has the account and the contact number (WhatsApp: `https://wa.me/<number>`,
 * country code without "+" or spaces, e.g. `https://wa.me/6281234567890`).
 */
export type SocialKey = "instagram" | "facebook" | "tiktok" | "whatsapp";
export type SocialLink = { key: SocialKey; label: string; href: string };

export const SOCIAL_LINKS: SocialLink[] = [
  { key: "instagram", label: "Instagram", href: "https://www.instagram.com/mahirafoundation.id" },
  { key: "facebook", label: "Facebook", href: "https://www.facebook.com" },
  { key: "tiktok", label: "TikTok", href: "https://www.tiktok.com/@mahirafoundation.id" },
  { key: "whatsapp", label: "WhatsApp", href: "https://wa.me/" },
];
