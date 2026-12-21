import { useEffect, useRef, useState, type ReactNode } from "react";

export default function PosterGroup({
  children,
  pinned,
  complete,
}: {
  children: () => ReactNode;
  pinned: boolean;
  complete: boolean;
}) {
  const group = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [focused, setFocused] = useState(false);
  const hidden = complete && height > 0 && !focused && !pinned;

  useEffect(() => {
    const el = group.current;
    if (
      !complete ||
      pinned ||
      focused ||
      !el ||
      !window.IntersectionObserver ||
      !window.ResizeObserver
    )
      return;
    let near = true;
    let width = el.getBoundingClientRect().width;
    const visible = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        near = entry.isIntersecting;
        setHeight(near ? 0 : el.getBoundingClientRect().height);
      },
      { rootMargin: "1200px 0px" },
    );
    const size = new ResizeObserver(() => {
      const box = el.getBoundingClientRect();
      if (width !== box.width) {
        width = box.width;
        setHeight(0);
      } else if (!near && box.height) setHeight(box.height);
    });
    visible.observe(el);
    size.observe(el);
    return () => {
      visible.disconnect();
      size.disconnect();
    };
  }, [complete, pinned, focused]);

  return (
    <div
      ref={group}
      className="poster-group"
      onFocus={() => {
        setHeight(0);
        setFocused(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      style={hidden ? { height } : undefined}
    >
      {hidden ? (
        <button
          className="sr-only"
          onClick={(e) => e.currentTarget.focus()}
          onFocus={(e) => {
            const backwards =
              e.relatedTarget instanceof Node &&
              !!(
                e.currentTarget.compareDocumentPosition(e.relatedTarget) &
                Node.DOCUMENT_POSITION_FOLLOWING
              );
            requestAnimationFrame(() => {
              const buttons =
                group.current?.querySelectorAll<HTMLButtonElement>(
                  ".poster-card",
                );
              buttons?.[backwards ? buttons.length - 1 : 0]?.focus();
            });
          }}
        >
          Show more titles
        </button>
      ) : (
        children()
      )}
    </div>
  );
}
