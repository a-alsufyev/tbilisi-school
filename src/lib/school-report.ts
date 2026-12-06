import type { SchoolReportTarget } from "../db/queries";

const MAX_MESSAGE_LENGTH = 2000;

export class TelegramConfigError extends Error {
  constructor() {
    super("telegram_not_configured");
    this.name = "TelegramConfigError";
  }
}

export function parseReportMessage(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const message = (body as { message?: unknown }).message;
  if (typeof message !== "string") return null;
  const trimmed = message.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_MESSAGE_LENGTH) return null;
  return trimmed;
}

export async function sendSchoolReport(input: {
  school: SchoolReportTarget;
  message: string;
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
