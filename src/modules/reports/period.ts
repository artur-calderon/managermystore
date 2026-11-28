export const reportTabs = ["produtos", "caixa", "custos", "por-produto"] as const;
export type ReportTab = (typeof reportTabs)[number];

export const reportTabLabels: Record<ReportTab, string> = {
  produtos: "Mais vendidos",
  caixa: "Entradas e saídas",
  custos: "Custos",
  "por-produto": "Por produto/categoria",
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function todayIn(timezone: string, offsetDays = 0) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return offsetDays === 0 ? date : shiftDate(date, offsetDays);
}

export function shiftDate(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function validDate(value: string | undefined) {
  if (!value || !datePattern.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : value;
}

/** Lê aba e período da URL; datas inválidas caem para hoje e o intervalo é invertido se vier ao contrário. */
export function parseReportParams(
  params: { tab?: string; from?: string; to?: string },
  timezone: string,
) {
  const today = todayIn(timezone);
  let from = validDate(params.from) ?? today;
  let to = validDate(params.to) ?? from;
  if (from > to) [from, to] = [to, from];
  const tab: ReportTab = reportTabs.includes(params.tab as ReportTab) ? (params.tab as ReportTab) : "produtos";
  return { tab, from, to, today };
}

export function periodPresets(timezone: string) {
  const today = todayIn(timezone);
  const monthStart = `${today.slice(0, 8)}01`;
  const previousMonthEnd = shiftDate(monthStart, -1);
  return [
    { label: "Hoje", from: today, to: today },
    { label: "Ontem", from: shiftDate(today, -1), to: shiftDate(today, -1) },
    { label: "7 dias", from: shiftDate(today, -6), to: today },
    { label: "30 dias", from: shiftDate(today, -29), to: today },
    { label: "Este mês", from: monthStart, to: today },
    { label: "Mês passado", from: `${previousMonthEnd.slice(0, 8)}01`, to: previousMonthEnd },
  ];
}

export function formatDateBR(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}
