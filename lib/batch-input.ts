// Both the local preview and import API use these aliases, quoting rules and defaults.
export class BatchFormatError extends Error {}

function requireField(value: unknown, message: string): asserts value {
  if (!value) throw new BatchFormatError(message);
}

const headings: Record<string, string> = {
  name: "name",
  "app name": "name",
  application: "name",
  название: "name",
  приложение: "name",
  "выбранное название": "name",
  app_name: "name",
  appname: "name",
  title: "name",
  brand: "brand",
  бренд: "brand",
  "назначенный бренд": "brand",
  assigned_brand: "brand",
  "assigned brand": "brand",
  assignedbrand: "brand",
  package: "package",
  "package id": "package",
  "package name": "package",
  package_id: "package",
  packageid: "package",
  "идентификатор приложения": "package",
  пакет: "package",
  facts: "facts",
  факты: "facts",
  функции: "facts",
  theme: "facts",
  тема: "facts",
  "исходная тема": "facts",
  "исходная тема игры": "facts",
  theme_description: "facts",
  "theme description": "facts",
  themedescription: "facts",
  description: "facts",
  описание: "facts",
  locales: "locales",
  локали: "locales",
  язык: "locales",
  языки: "locales",
  locale: "locales",
};

const header = (value: string) =>
  value
    .trim()
    .toLocaleLowerCase()
    .replace(/^"|"$/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");

function fieldOf(raw: Record<string, unknown>, key: string) {
  for (const [k, v] of Object.entries(raw)) {
    if (headings[header(k)] === key && v != null && String(v).trim())
      return String(v).trim();
  }
  return "";
}

function normalizeRow(raw: Record<string, unknown>) {
  return {
    name: fieldOf(raw, "name"),
    brand: fieldOf(raw, "brand"),
    package: fieldOf(raw, "package"),
    facts: fieldOf(raw, "facts"),
    locales: fieldOf(raw, "locales"),
  };
}

function parseJsonApps(input: string): Record<string, string>[] | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith("[") && !trimmed.startsWith("{")) return null;
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    throw new BatchFormatError(
      "JSON списка приложений повреждён. Проверьте скобки, запятые и кавычки",
    );
  }
  const list = Array.isArray(data)
    ? data
    : data &&
        typeof data === "object" &&
        Array.isArray((data as { apps?: unknown }).apps)
      ? (data as { apps: unknown[] }).apps
      : data &&
          typeof data === "object" &&
          Array.isArray((data as { applications?: unknown }).applications)
        ? (data as { applications: unknown[] }).applications
        : null;
  requireField(list, "JSON должен быть массивом приложений или объектом с полем apps");
  return list.map((item, index) => {
    requireField(
      item && typeof item === "object" && !Array.isArray(item),
      "Элемент " + (index + 1) + ": ожидается объект приложения",
    );
    return normalizeRow(item as Record<string, unknown>);
  });
}

export function readBatchInput(input: string, parse: typeof import("csv-parse/sync").parse) {
  const clean = input.replace(/^\uFEFF/, "").replace(/^(?:[ \t]*\r?\n)+/, "");
  const jsonRows = parseJsonApps(clean);
  let rows: Record<string, string>[];
  let delimiter: string | undefined;
  if (jsonRows) {
    rows = jsonRows;
  } else {
    const first = clean.split(/\r?\n/, 1)[0];
    delimiter = ["\t", ",", ";"].find((value) =>
      first.split(value).some((piece) => headings[header(piece)] === "name"),
    );
    requireField(
      delimiter || !first.includes("\t"),
      "Добавьте в первую строку таблицы заголовок «Название» (или вставьте JSON-массив)",
    );
    try {
      rows = delimiter
        ? parse(clean, {
            delimiter,
            columns: (columns: string[]) =>
              columns.map((col) => headings[header(col)] || false),
            skip_empty_lines: true,
            trim: true,
            max_record_size: 30000,
          })
        : clean
            .split(/\r?\n/)
            .filter((line) => line.trim())
            .map((line) => ({ name: line }));
    } catch {
      throw new BatchFormatError(
        "Проверьте заголовок таблицы и количество столбцов в строках",
      );
    }
  }
  return { rows, firstLine: delimiter ? 2 : 1 };
}
