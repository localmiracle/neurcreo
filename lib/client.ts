"use client";
import { tr, uiLocale } from "./i18n";
import { useEffect, useState } from "react";
export type Obj = Record<string, unknown>;
export interface Entity {
  id: string;
  name: string;
  brand?: string;
  brand_id: string;
  app_id?: string;
  app?: string;
  package: string;
  facts: string;
  category: string;
  locales: string[];
  status: string;
  locale: string;
  kind: string;
  version: number;
  brand_version: number;
  profile: Record<string, string>;
  payload: Record<string, unknown>;
  quality: Quality;
  created_at: string;
  updated_at: string;
  assets: number;
  apps: number;
  translations: number;
  brand_scope?: string[] | null;
  owner_name: string;
  markets: string;
  creative_notes: string;
  semantic_notes: string;
  cover_id: string | null;
  aso?: {
    category?: { name: string; confidence: number } | null;
    entities?: string[] | null;
    nlpStatus?: string;
    mismatch?: boolean;
    terms?: number;
    covered: number;
    entityHits?: number | null;
    peak?: Quality["keywords"][number];
    match?: Quality["matches"][number];
  };
  generation?: { status: string; locale: string } | null;
  latest_id?: string;
  latest_locale?: string;
  latest_version?: number;
  latest_nlp_task?: string;
  latest_quality: Quality | null;
  latest_status: string | null;
  title: string;
  source: string;
  enabled: boolean;
  body: string;
  role: string;
  email: string;
  event: string;
  subject: string;
  author: string;
  decision: string;
  comment: string;
  total: number;
  done: number;
  failed: number;
  failed_app?: string;
  failed_kind?: string;
  retrying?: number;
  cancelled: number;
  running: number;
  attempts: number;
  error: string;
  input: Obj;
  usage: Obj;
  settings: Obj;
  result_id?: string;
  app_count?: number;
  preview_count?: number;
  previews?: string[];
  has_preview?: boolean;
  result_missing?: boolean;
  seen: boolean;
  distance: number;
  detail: Obj;
}
export interface Quality {
  issues: string[];
  visualEvaluation?: {
    visibleText: string[];
    readability: string;
    blur: string;
    cropping: string;
    brandRules: string;
    logo: string;
    productAccuracy: string;
    concerns: string[];
  };
  points: number;
  available: number;
  version: number;
  partial: boolean;
  components: {
    key: string;
    weight: number;
    points: number | null;
    reason: string;
  }[];
  checkedAt?: string;
  brandTerm?: {
    keyword: string;
    hits: number;
    density: number;
    titleHits: number;
    shortHits: number;
  };
  fullWords?: number;
  corpus?: number;
  scopeLimited?: boolean;
  keywords: {
    keyword: string;
    hits: number;
    density: number;
    titleHits?: number;
    shortHits?: number;
  }[];
  matches: {
    id: string;
    name: string;
    jaccard: number;
    exact: boolean;
    fragments: string[];
  }[];
  intent?: {
    intents: string[];
    languageNotes?: string[];
    readability?: string;
    supportedClaims: string[];
    unsupportedClaims: string[];
    mismatch: boolean;
    explanation: string;
  };
  nlp?: Obj;
}
export interface Detail extends Entity {
  semantic: { id: string; name: string; model: string; similarity: number }[];
  reviews: Entity[];
  versions: Entity[];
  similar: Entity[];
  usage: Entity[] & Obj;
}
export type Page = { items: Entity[]; more: boolean; page: number };
export interface Provider {
  provider: string;
  connected: boolean;
  text: boolean;
  image: boolean;
  textModel: string;
  embeddingModel: string;
  imageModel: string;
  analyzeUploads: boolean;
  imageInput: boolean;
  multi: boolean;
  masks: boolean;
  reserveUSD: number | null;
  inputPrice: number | null;
  outputPrice: number | null;
}
export interface Me {
  tourVisit: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    org_id: string;
    role: string;
  };
  orgs: { id: string; name: string; role: string }[];
  capabilities: Provider[];
}
export interface Dash {
  stats: Record<string, number | null>;
  trend: { day: string; metadata: number; creative: number }[];
  activity: Entity[];
  apps: Entity[];
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request(path: string, value?: unknown) {
  const post = value !== undefined,
    form = value instanceof FormData;
  const res = await fetch("/api/" + path, {
    method: post ? "POST" : "GET",
    headers: post
      ? {
          "X-Studio-Request": "1",
          ...(!form ? { "Content-Type": "application/json" } : {}),
        }
      : {},
    body: post ? (form ? value : JSON.stringify(value)) : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.error?.message || "Ошибка соединения");
  }
  return res;
}
export async function api<T = Entity>(
  path: string,
  value?: unknown,
): Promise<T> {
  return (await request(path, value)).json();
}
export function useLoad<T>(path: string | null, revision = 0) {
  const [s, set] = useState<{ path: string | null; data?: T; error?: string }>({
    path: null,
  });
  useEffect(() => {
    let live = true;
    if (path)
      api<T>(path)
        .then((data) => {
          if (live) set({ path, data });
        })
        .catch((e) => {
          if (live) set({ path, error: e.message });
        });
    return () => {
      live = false;
    };
  }, [path, revision]);
  return s.path === path ? s : { path };
}
export function nav(page: string) {
  window.location.hash = page;
}
export function date(s: string) {
  return s
    ? new Intl.DateTimeFormat(uiLocale(), {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(s))
    : "—";
}
export const labels: Record<string, string> = {
  dashboard: "Обзор",
  applications: "Приложения",
  brands: "Бренды",
  creative: "Creative Studio",
  aso: "ASO Studio",
  assets: "Библиотека ассетов",
  quality: "Проверки",
  reviews: "Согласование",
  automation: "Автоматизации",
  analytics: "Аналитика",
  knowledge: "База знаний",
  settings: "Настройки",
  history: "История действий",
  notifications: "Уведомления",
  active: "Активно",
  preparation: "В подготовке",
  archived: "Архив",
  draft: "Референс",
  pending: "На согласовании",
  approved: "Утверждено",
  generated: "Создано",
  rejected: "Отклонено",
  changes: "На доработке",
  icon: "Иконка",
  banner: "Feature Graphic",
  screenshot: "Скриншот",
  mockup: "Бесшовные мокапы",
  reference: "Референс",
  square: "Квадрат",
  portrait: "Вертикальный креатив",
  landscape: "Горизонтальный креатив",
  custom: "Свой размер",
  logo: "Логотип",
  character: "Персонаж",
  background: "Фон",
  metadata: "Метаданные",
  administrator: "Администратор",
  manager: "Менеджер",
  designer: "Дизайнер",
  operator: "Оператор",
  asoRole: "ASO-специалист",
  viewer: "Наблюдатель",
  completed: "Завершено",
  partial: "Частично завершено",
  failed: "Ошибка",
  queued: "В очереди",
  running: "В работе",
  cancelled: "Отменено",
  nlp: "Google NLP",
  embedding: "Индекс сходства",
  "visual-check": "Проверка визуала",
  "intent-analysis": "Интенты и факты",
  "reference-analysis": "Анализ референса",
  semantic: "Семантика",
  facts: "Факты",
  natural: "Естественность",
  unique: "Уникальность",
  locale: "Локализация",
  technical: "Технические требования",
  openai: "OpenAI",
  gemini: "Google Gemini",
  compatible: "OpenAI-compatible",
  comment: "Комментарий",
  listed: "В листинге",
  "quality.assessed": "Проверены факты и локализация",
  "keywords.imported": "Импортированы ключевые фразы",
  "workspace.created": "Создано пространство",
  "workspace.renamed": "Переименовано пространство",
  "brand.created": "Создан бренд",
  "brand.updated": "Изменён бренд",
  "app.created": "Создано приложение",
  "app.updated": "Изменено приложение",
  "material.deleted": "Удалён креатив",
  "material.created": "Сохранена версия",
  "job.queued": "Добавлено задание",
  "job.result": "Обработан материал",
  "export.created": "Создан экспорт",
  "knowledge.saved": "Сохранён документ",
  "integration.updated": "Изменена интеграция",
  "member.invited": "Создано приглашение",
};
export const label = (s: string) =>
  tr(labels[s] || (s.startsWith("review.") ? labels[s.slice(7)] : s) || s);
export const jobStatus = (r: Entity) =>
  r.done === r.total
    ? "completed"
    : r.cancelled === r.total
      ? "cancelled"
      : r.done + r.failed + r.cancelled === r.total
        ? r.done
          ? "partial"
          : "failed"
        : r.running
          ? "running"
          : "queued";
export const fileUrl = (id: string, thumb = false) =>
  "/api/file?id=" + id + (thumb ? "&thumb=1" : "");
export function query(
  path: string,
  values: Record<string, string | number | undefined>,
) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v) p.set(k, String(v));
  return path + "?" + p;
}
export type Action = (name: string, item?: Entity) => void;
export type Context = {
  me: Me;
  revision: number;
  action: Action;
  navigate?: typeof nav;
  refresh: () => void;
  notify: (s: string) => void;
};
