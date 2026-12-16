"use client";
import { type Entity } from "@/lib/client";
import { tr } from "@/lib/i18n";
import { type DescriptionOptions, isTemporaryPackage } from "@/lib/listing-options";
import { Field } from "./common";

export function descriptionOptions(initial?: Record<string,unknown>): DescriptionOptions {
  return {
    userIntents: String(initial?.userIntents || ""),
    addDisclaimer: !!initial?.addDisclaimer,
    disclaimerText: String(initial?.disclaimerText || ""),
  };
}

export default function DescriptionFields({value, change, apps, full = true}: {
  value: DescriptionOptions;
  change: (v: DescriptionOptions) => void;
  apps?: Entity[];
  full?: boolean;
}) {
  const noKey = apps?.filter(app => !app.package || isTemporaryPackage(app.package)).length || 0;
  const keys = apps?.map(app => (
    <div key={app.id} className="description-package">
      <span>{apps.length > 1 ? app.name : tr("Ключ приложения")}</span>
      <code translate="no">{app.package && !isTemporaryPackage(app.package) ? app.package : tr("Укажите package ID в карточке")}</code>
    </div>
  ));
  return <section className="description-options" aria-label={tr("Настройки описания")}>
    <Field title="Намерения пользователя">
      <textarea rows={2} placeholder={tr("Что человек хочет сделать в приложении?")} maxLength={1200}
        value={value.userIntents} onChange={event => change({...value,userIntents:event.target.value})}/>
      <small>{tr("Если оставить пустым, модель учтёт профиль бренда и функции приложения.")}</small>
    </Field>
    {full && <>
      {apps && apps.length > 1 ? (
        <details><summary>{tr("Ключи приложений")} · {apps.length}{noKey > 0 && " · " + tr("Без ID") + " " + noKey}</summary>
          <div className="description-keys">{keys}</div>
        </details>
      ) : keys}
      <small>{tr("Package ID из карточки добавится в полное описание минимум дважды. Временные ID пропускаются.")}</small>
      <label className="check"><input type="checkbox" checked={value.addDisclaimer}
        onChange={event => change({...value,addDisclaimer:event.target.checked})}/>
        {tr("Добавить дисклеймер 18+")}</label>
      {value.addDisclaimer && <Field title="Текст дисклеймера">
        <textarea rows={2} maxLength={500} placeholder={tr("18+. Только для совершеннолетних.")} value={value.disclaimerText}
          onChange={event => change({...value,disclaimerText:event.target.value})}/>
        <small>{tr("По умолчанию предупреждение зависит от языка. Свой текст добавится без перевода во все выбранные локали.")}</small>
      </Field>}
    </>}
  </section>;
}
