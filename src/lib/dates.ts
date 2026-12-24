import { siteConfig } from "@/config/site";

export function formatDate(value: string | Date): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat(siteConfig.locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: siteConfig.timezone,
  }).format(date);
}

export function formatDateTime(value: string | Date): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat(siteConfig.locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: siteConfig.timezone,
  }).format(date);
}