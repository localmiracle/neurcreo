"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";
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

const overlays = ["map", "journal"] as const;

export default function EntryShowcase() {
  const stage = useRef<HTMLElement>(null);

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
        if (!missing.some((img) => img.classList.contains("showcase-photo")))
          element.dataset.fallback = "cover";
        else if (!missing.some((img) => img.classList.contains("showcase-frame")))
          element.dataset.fallback = "phone";
        else element.dataset.fallback = "icon";
      }
    });
    return () => {
      mounted = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <figure className="entry-cover" ref={stage}>
      <div
        className="showcase-art"
        role="img"
        aria-label={tr(
          "Горная обложка превращается в иконку с компасом, затем в iPhone. На экране сменяются маршрут, карта и итоги похода.",
        )}
      >
        <div className="showcase-shape" aria-hidden="true">
          <Image
            {...ridge}
            unoptimized
            alt=""
            className="showcase-photo"
            loading="eager"
            fetchPriority="high"
            draggable={false}
          />
          <div className="showcase-tile">
            <RouteIcon />
          </div>
          <div className="showcase-handset">
            <Image
              unoptimized
              src="/art/iphone-trail.webp"
              className="showcase-frame"
              width={782}
              height={1600}
              alt=""
              loading="eager"
              draggable={false}
            />
            {overlays.map((name) => (
              <Image
                key={name}
                unoptimized
                className={"showcase-screen screen-" + name}
                src={"/art/screen-" + name + ".webp"}
                width={782}
                height={1600}
                alt=""
                loading="eager"
                draggable={false}
              />
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
