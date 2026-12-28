export type WeekdayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

export interface DaySchedule {
  enabled: boolean;
  open: string; // HH:MM
  close: string; // HH:MM
}

export type WeeklySchedule = Record<WeekdayKey, DaySchedule>;

export const WEEKDAY_ORDER: WeekdayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const WEEKDAY_LABELS: Record<WeekdayKey, string> = {
  sun: "Domingo",
  mon: "Segunda",
  tue: "Terça",
  wed: "Quarta",
  thu: "Quinta",
  fri: "Sexta",
  sat: "Sábado",
};

const JS_DAY_TO_KEY: WeekdayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const DEFAULT_WEEKLY_SCHEDULE: WeeklySchedule = {
  mon: { enabled: false, open: "07:00", close: "22:00" },
  tue: { enabled: true, open: "07:00", close: "22:00" },
  wed: { enabled: true, open: "07:00", close: "22:00" },
  thu: { enabled: true, open: "07:00", close: "22:00" },
  fri: { enabled: true, open: "07:00", close: "23:00" },
  sat: { enabled: true, open: "07:30", close: "23:00" },
  sun: { enabled: true, open: "07:30", close: "21:00" },
};

export function parseWeeklySchedule(raw: string | null | undefined): WeeklySchedule {
  if (!raw || raw.trim() === "{}" || raw.trim() === "") {
    return DEFAULT_WEEKLY_SCHEDULE;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<WeeklySchedule>;
    const merged: WeeklySchedule = { ...DEFAULT_WEEKLY_SCHEDULE };
    for (const key of JS_DAY_TO_KEY) {
      const candidate = parsed[key];
      if (
        candidate &&
        typeof candidate.enabled === "boolean" &&
        typeof candidate.open === "string" &&
        typeof candidate.close === "string"
      ) {
        merged[key] = candidate;
      }
    }
    return merged;
  } catch {
    return DEFAULT_WEEKLY_SCHEDULE;
  }
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function getSaoPauloClock(now: Date): { weekday: WeekdayKey; dayIndex: number; minutes: number } {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const wStr = parts.find((p) => p.type === "weekday")?.value ?? "Tue";
  const hStr = parts.find((p) => p.type === "hour")?.value ?? "12";
  const mStr = parts.find((p) => p.type === "minute")?.value ?? "00";
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dayIndex = map[wStr] ?? now.getDay();
  const hour = Number(hStr) === 24 ? 0 : Number(hStr);
  const minute = Number(mStr);
  return {
    weekday: JS_DAY_TO_KEY[dayIndex],
    dayIndex,
    minutes: hour * 60 + minute,
  };
}

export interface StoreOpenEvaluation {
  isOpen: boolean;
  reason: "OPEN" | "MANUAL_PAUSE" | "OUTSIDE_HOURS";
  message: string;
  nextOpeningText: string | null;
}

export function evaluateStoreOpenStatus(params: {
  manualOpen: boolean;
  businessHoursJson?: string | null;
  closedMessage?: string | null;
  now?: Date;
  enforceSchedule?: boolean;
}): StoreOpenEvaluation {
  if (!params.manualOpen) {
    return {
      isOpen: false,
      reason: "MANUAL_PAUSE",
      message: params.closedMessage?.trim() || "Loja temporariamente pausada para novos pedidos.",
      nextOpeningText: null,
    };
  }

  // If schedule JSON is empty or enforcement explicitly disabled, respect manual flag.
  if (
    params.enforceSchedule === false ||
    !params.businessHoursJson ||
    params.businessHoursJson.trim() === "{}"
  ) {
    return {
      isOpen: true,
      reason: "OPEN",
      message: "Aberto agora",
      nextOpeningText: null,
    };
  }

  const schedule = parseWeeklySchedule(params.businessHoursJson);
  const now = params.now ?? new Date();
  const clock = getSaoPauloClock(now);
  const today = schedule[clock.weekday];

  if (today.enabled) {
    const openMin = toMinutes(today.open);
    const closeMin = toMinutes(today.close);
    const isOvernight = closeMin <= openMin;
    const isWithinToday = isOvernight
      ? clock.minutes >= openMin || clock.minutes < closeMin
      : clock.minutes >= openMin && clock.minutes < closeMin;
    if (isWithinToday) {
      return {
        isOpen: true,
        reason: "OPEN",
        message: `Aberto até ${today.close}`,
        nextOpeningText: null,
      };
    }
    if (!isOvernight && clock.minutes < openMin) {
      return {
        isOpen: false,
        reason: "OUTSIDE_HOURS",
        message: params.closedMessage?.trim() || `Fechado agora. Abrimos hoje às ${today.open}.`,
        nextOpeningText: `Hoje às ${today.open}`,
      };
    }
  }

  for (let offset = 1; offset <= 7; offset += 1) {
    const idx = (clock.dayIndex + offset) % 7;
    const key = JS_DAY_TO_KEY[idx];
    const day = schedule[key];
    if (day.enabled) {
      const label = offset === 1 ? "Amanhã" : WEEKDAY_LABELS[key];
      return {
        isOpen: false,
        reason: "OUTSIDE_HOURS",
        message: params.closedMessage?.trim() || `Fechado agora. Abrimos ${label.toLowerCase()} às ${day.open}.`,
        nextOpeningText: `${label} às ${day.open}`,
      };
    }
  }

  return {
    isOpen: false,
    reason: "OUTSIDE_HOURS",
    message: params.closedMessage?.trim() || "Fora do horário de funcionamento.",
    nextOpeningText: null,
  };
}
