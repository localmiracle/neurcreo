export function nlpState(status?: string | null) {
  if (status === "too_short") return "Мало слов";
  if (status === "unsupported_input") return "Ввод не поддержан";
  if (status === "ok") return "Без категории";
  return "Не проверено";
}
const formatter = new Intl.NumberFormat("ru", { maximumFractionDigits: 1 });
export const percent = (value: number) => formatter.format(value) + " %";
