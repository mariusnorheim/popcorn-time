import { useEffect, useRef } from "react";

// Run before first paint so returning visitors never see a closed curtain.
const start = `
  try {
    if (matchMedia("(prefers-reduced-motion: no-preference)").matches &&
        !sessionStorage.getItem("popcorn-time.curtain")) {
      sessionStorage.setItem("popcorn-time.curtain", "1");
      const curtain = document.getElementById("curtain");
      const skip = () => { curtain.hidden = true; };
      document.addEventListener("focusin", skip, { once: true });
      curtain.addEventListener("animationend", skip, { once: true });
      curtain.hidden = false;
      const preload = document.createElement("link");
      preload.rel = "preload";
      preload.as = "image";
      preload.href = "/curtain.webp";
      preload.onload = () => curtain.classList.add("loaded");
      preload.onerror = skip;
      document.head.append(preload);
      setTimeout(() => {
        if (curtain.classList.contains("loaded")) curtain.classList.add("opening");
        else skip();
      }, 1200);
    }
  } catch {} // Skip the intro if storage is blocked.
`;

export default function Curtain({ ready }: { ready: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const curtain = ref.current;
    if (!ready || !curtain || curtain.hidden) return;
    const images = document.querySelectorAll<HTMLImageElement>(
      ".daily-art img, .posters img[loading=eager]",
    );
    void Promise.allSettled(Array.from(images, (img) => img.decode())).then(
      () => curtain.classList.add("opening"),
    );
  }, [ready]);

  return (
    <>
      <div
        id="curtain"
        hidden
        aria-hidden="true"
        suppressHydrationWarning
        ref={ref}
      />
      <script dangerouslySetInnerHTML={{ __html: start }} />
    </>
  );
}
