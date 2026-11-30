"use client";
import { useRef, useState } from "react";
import { api, fileUrl, type Entity } from "@/lib/client";
export default function MaskCanvas({
  source,
  select,
}: {
  source: Entity;
  select: (id: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [radius, setRadius] = useState(28),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  function reset() {
    const c = canvas.current;
    if (!c) return;
    c.width = Number(source.payload.width);
    c.height = Number(source.payload.height);
    const g = c.getContext("2d")!;
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#274623";
    g.fillRect(0, 0, c.width, c.height);
    select("");
    setMessage("");
  }
  function brush(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!e.buttons) return;
    const c = e.currentTarget,
      r = c.getBoundingClientRect(),
      g = c.getContext("2d")!;
    g.globalCompositeOperation = "destination-out";
    g.beginPath();
    g.arc(
      ((e.clientX - r.left) * c.width) / r.width,
      ((e.clientY - r.top) * c.height) / r.height,
      (radius * c.width) / r.width,
      0,
      Math.PI * 2,
    );
    g.fill();
    select("");
    setMessage("");
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && canvas.current?.width === 300) reset();
      }}
    >
      <summary>Маска локального редактирования</summary>
      <p>Кистью выделите область, которую модель может изменить.</p>
      <div
        className="mask-stage"
        style={{ backgroundImage: "url(" + fileUrl(source.id) + ")" }}
      >
        <canvas
          ref={canvas}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            brush(e);
          }}
          onPointerMove={brush}
        />
      </div>
      <label className="field">
        Размер кисти
        <input
          type="range"
          min={3}
          max={90}
          value={radius}
          onChange={(e) => setRadius(+e.target.value)}
        />
      </label>
      <div className="actions">
        <button type="button" onClick={reset}>
          Очистить
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const blob = await new Promise<Blob | null>((r) =>
                canvas.current!.toBlob(r, "image/png"),
              );
              if (!blob) throw new Error("Ошибка маски");
              const f = new FormData();
              f.set("source_id", source.id);
              f.set("file", blob, "mask.png");
              select((await api("mask", f)).id);
              setMessage("Маска применена");
            } catch (e) {
              setMessage((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Применить маску
        </button>
      </div>
      {message && <p>{message}</p>}
    </details>
  );
}
