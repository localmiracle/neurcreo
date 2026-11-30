"use client";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { tr } from "@/lib/i18n";

const ridge = {
  src: "/art/atlas-ridge.webp",
  width: 1122,
  height: 1402,
  sizes: "(max-width: 740px) 100vw, 55vw",
} as const;

function RouteIcon() {
  return (
    <svg className="showcase-icon" viewBox="0 0 128 128" aria-hidden>
      <rect width="128" height="128" fill="#e96537" />
      <g fill="none" stroke="#833219" strokeWidth=".7" opacity=".33">
        <path d="M-8 67C17 64 19 42 33 25S64 14 66-6M-8 77C20 73 25 49 39 31S70 19 75-5M-8 88C25 82 30 57 45 38S80 25 84-5M-5 99C31 91 37 65 53 45S89 31 94-6" />
        <path d="M39 137C52 113 74 120 91 102S107 69 137 64M50 137C63 122 80 126 98 107S117 77 137 73M64 137C77 132 89 131 105 113S126 86 137 82" />
      </g>
      <g transform="rotate(16 64 64)">
        <path d="M64 23 96 96 64 81 32 96Z" fill="#fff5df" />
        <path d="M64 23 96 96 64 81Z" fill="#312921" />
      </g>
    </svg>
  );
}

const screens = ["trail", "map", "journal"] as const;

export default function EntryShowcase() {
  const stage = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    let visible = false,
      loaded = false,
      mounted = true;
    function sync() {
      if (element && mounted)
        element.dataset.running = String(loaded && visible && !document.hidden);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio >= 0.15;
        sync();
      },
      { threshold: [0, 0.15] },
    );
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    const images = Array.from(element.querySelectorAll("img"));
    Promise.allSettled(images.map((img) => img.decode())).then((results) => {
      if (!mounted) return;
      const missing = images.filter((_, i) => results[i].status === "rejected");
      if (!missing.length) {
        loaded = true;
        sync();
      } else {
        element.dataset.fallback = missing.some((img) =>
          img.classList.contains("showcase-photo"),
        )
          ? "devices"
          : "cover";
      }
    });
    return () => {
      mounted = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const control = tr(paused ? "Продолжить анимацию" : "Приостановить анимацию");
  return (
    <figure className="entry-cover" ref={stage} data-paused={paused}>
      <div
        className="showcase-art"
        role="img"
        aria-label={tr(
          "Кадры приложения для походов в iPhone: маршрут, карта и итоги похода. Обложка и иконка с компасом.",
        )}
      >
        <Image
          {...ridge}
          unoptimized
          alt=""
          className="showcase-photo"
          loading="eager"
        />
        <div className="showcase-scrim" />
        <div className="showcase-cover-crop" aria-hidden="true" />
        <div className="showcase-tile" aria-hidden="true">
          <RouteIcon />
        </div>
        <div className="showcase-devices" aria-hidden="true">
          {screens.map((name) => (
            <div className={"showcase-device device-" + name} key={name}>
              <Image
                unoptimized
                src={"/art/iphone-" + name + ".webp"}
                width={782}
                height={1600}
                alt=""
                loading="eager"
                fetchPriority={name === "trail" ? "high" : "auto"}
                draggable={false}
              />
            </div>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="showcase-play"
        aria-label={control}
        title={control}
        onClick={() => setPaused((v) => !v)}
      >
        {paused ? (
          <Play size={16} aria-hidden="true" />
        ) : (
          <Pause size={16} aria-hidden="true" />
        )}
      </button>
    </figure>
  );
}
