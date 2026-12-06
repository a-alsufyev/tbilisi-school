import type { SchoolReportTarget } from "../db/queries";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_NAME_LENGTH = 200;
const MAX_CONTACT_LENGTH = 300;

export type SchoolReportInput = {
  message: string;
  name: string;
  contact: string;
};

export class TelegramConfigError extends Error {
  constructor() {
    super("telegram_not_configured");
    this.name = "TelegramConfigError";
  }
}

function optionalText(value: unknown, maxLength: number): string | null {
  if (value == null) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length > maxLength) return null;
  return trimmed;
}

export function parseSchoolReport(body: unknown): SchoolReportInput | null {
  if (!body || typeof body !== "object") return null;
  const record = body as { message?: unknown; name?: unknown; contact?: unknown };
  if (typeof record.message !== "string") return null;
  const message = record.message.trim();
  if (message.length < 1 || message.length > MAX_MESSAGE_LENGTH) return null;
  const name = optionalText(record.name, MAX_NAME_LENGTH);
  const contact = optionalText(record.contact, MAX_CONTACT_LENGTH);
  if (name === null || contact === null) return null;
  return { message, name, contact };
}

export async function sendSchoolReport(input: {
  school: SchoolReportTarget;
  message: string;
  name: string;
  contact: string;
  pageUrl: string;
}): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) throw new TelegramConfigError();

  const text = [
    "Сообщение об ошибке",
    "",
    `Школа: ${input.school.name}`,
    `Slug: ${input.school.slug}`,
    `Адрес: ${input.school.address}`,
    `Страница: ${input.pageUrl}`,
    ...(input.name ? ["", `Имя: ${input.name}`] : []),
    ...(input.contact ? ["", `Как связаться: ${input.contact}`] : []),
    "",
    "Текст:",
    input.message,
  ].join("\n");

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  if (!response.ok) {
    throw new Error(`telegram_${response.status}`);
  }
}
