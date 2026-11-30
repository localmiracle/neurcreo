"use client";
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
export default function NlpReport({ report }: { report: Obj }) {
  const categories = report.classifyText as Operation,
    entities = report.analyzeEntities as Operation,
    sentiment = (report.analyzeSentiment as Operation)?.data?.documentSentiment;
  const status = (op?: Operation) =>
    op?.status === "too_short"
      ? "Недостаточно слов для классификации"
      : op?.status === "unsupported_input"
        ? "Неподдерживаемый язык или ввод"
        : "Ответ без результатов";
  return (
    <details open>
      <summary>Google Natural Language</summary>
      <small>
        {String(report.locale)} · API {String(report.api)} · версия{" "}
        {String(report.version || "—")}
      </small>
      <h3>Категории текста</h3>
      {categories?.data?.categories?.length ? (
        categories.data.categories.map((v) => (
          <div className="quality-row" key={v.name}>
            <b>{v.name}</b>
            <small>Confidence {v.confidence.toFixed(3)}</small>
          </div>
        ))
      ) : (
        <p>{status(categories)}</p>
      )}
      <h3>Распознанные сущности</h3>
      {entities?.data?.entities?.length ? (
        <div className="table-scroll">
          <table>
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
                  <td>{v.salience?.toFixed(3) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{status(entities)}</p>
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
