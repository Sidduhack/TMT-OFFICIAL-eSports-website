import { all, execute, one } from "./db";

export const SETTING_KEYS = {
  upiId: "payments.upi_id",
  upiName: "payments.upi_name",
  paymentNote: "payments.note",
  supportEmail: "site.support_email",
  discordUrl: "site.discord_url",
  instagramUrl: "site.instagram_url",
  youtubeMain: "site.youtube_main",
  youtubeAlt: "site.youtube_alt",
  contactPhone: "site.contact_phone",
  registrationPaused: "tournaments.registration_paused",
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

export const DEFAULT_SETTINGS: Record<string, string> = {
  [SETTING_KEYS.upiId]: "tmtofficial@upi",
  [SETTING_KEYS.upiName]: "TMT OFFICIAL",
  [SETTING_KEYS.paymentNote]:
    "Pay the exact entry fee to the UPI ID above, then submit the transaction reference and a screenshot. Registrations are confirmed only after manual verification.",
  [SETTING_KEYS.supportEmail]: "support@tmtofficial.in",
  [SETTING_KEYS.discordUrl]: "https://discord.gg/tmtofficial",
  [SETTING_KEYS.instagramUrl]: "https://www.instagram.com/tmt_official",
  [SETTING_KEYS.youtubeMain]: "https://www.youtube.com/@tmt_official-y2x",
  [SETTING_KEYS.youtubeAlt]: "https://www.youtube.com/@TMTOFFICIAL",
  [SETTING_KEYS.contactPhone]: "",
  [SETTING_KEYS.registrationPaused]: "false",
};

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await all<{ key: string; value: string }>("SELECT key, value FROM app_settings");
  const map: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const row of rows) map[row.key] = row.value;
  return map;
}

export async function getSetting(key: string): Promise<string> {
  const row = await one<{ value: string }>("SELECT value FROM app_settings WHERE key = ?", key);
  return row?.value ?? DEFAULT_SETTINGS[key] ?? "";
}

export async function setSetting(key: string, value: string): Promise<void> {
  await execute(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    value,
    new Date().toISOString()
  );
}
