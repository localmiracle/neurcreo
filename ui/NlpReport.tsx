"use client";
import { percent, nlpState } from "@/lib/aso-display";
import { localeName } from "@/lib/locales";
import type { Obj } from "@/lib/client";
type Operation = {
  status?: string;
  data?: {
    categories?: { name: string; confidence: number }[];
    entities?: {
      name: string;
      type: string;
      salience?: number;
      mentions?: unknown[];
    }[];
    documentSentiment?: { score: number; magnitude: number };
  };
};
export default function NlpReport({
  report,
  keywords,
}: {
  report: Obj;
  keywords: { keyword: string }[];
}) {
  const categories = report.classifyText as Operation,
    entities = report.analyzeEntities as Operation,
    sentiment = (report.analyzeSentiment as Operation)?.data?.documentSentiment;
  const normalize = (s: string) => s.trim().normalize("NFKC").toLowerCase();
  const names = new Set(
    entities?.data?.entities?.map((e) => normalize(e.name)),
  );
  const hits = keywords.filter((k) => names.has(normalize(k.keyword)));
  const status = (op?: Operation) => nlpState(op?.status);
  return (
    <details className="report-block nlp-report" open>
      <summary>Google Natural Language</summary>
      <small>
        {localeName(String(report.locale || "—"))} · API {String(report.api)} · версия{" "}
        {String(report.version || "—")}
      </small>
      <h3>Классификация текста</h3>
      <p className="report-note">
        Уверенность модели Google Cloud в выбранной категории.
      </p>
      {categories?.data?.categories?.length ? (
        [...categories.data.categories]
          .sort((a, b) => b.confidence - a.confidence)
          .map((v) => (
            <div className="quality-row" key={v.name}>
              <b>{v.name}</b>
              <strong>{percent(v.confidence * 100)}</strong>
            </div>
          ))
      ) : (
        <p>{status(categories)}</p>
      )}
      <h3>Распознанные сущности</h3>
      {keywords.length > 0 && entities?.status === "ok" && (
        <p className="report-note">
          Точные совпадения с целевыми фразами · {hits.length} из{" "}
          {keywords.length}
          {hits.length > 0 &&
            " (" + hits.map((k) => k.keyword).join(", ") + ")"}
        </p>
      )}
      {entities?.data?.entities?.length ? (
        <div className="table-scroll">
          <table aria-label="Сущности Google NLP" className="metric-table">
            <thead>
              <tr>
                <th>Сущность</th>
                <th>Тип</th>
                <th>Упоминания</th>
                <th>Значимость</th>
              </tr>
            </thead>
            <tbody>
              {entities.data.entities.map((v, i) => (
                <tr key={i}>
                  <td>{v.name}</td>
                  <td>{v.type}</td>
                  <td>{v.mentions?.length ?? "—"}</td>
                  <td>
                    {v.salience === undefined ? "—" : percent(v.salience * 100)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>
          {entities?.status === "ok" ? "Сущности не найдены" : status(entities)}
        </p>
      )}
      {sentiment && (
        <p>
          Тональность {sentiment.score.toFixed(2)} · интенсивность{" "}
          {sentiment.magnitude.toFixed(2)}
        </p>
      )}
      <details>
        <summary>Исходный ответ API</summary>
        <pre>{JSON.stringify(report, null, 2)}</pre>
      </details>
    </details>
  );
}
