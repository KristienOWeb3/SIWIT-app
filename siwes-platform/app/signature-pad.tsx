"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";

export default function SignaturePad({ label, onSave, onClose }: { label: string; onSave: (image: string) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    element.width = Math.round(element.clientWidth * ratio);
    element.height = Math.round(element.clientHeight * ratio);
    const context = element.getContext("2d");
    if (context) {
      context.scale(ratio, ratio);
      context.strokeStyle = "#101010";
      context.lineWidth = 2.5;
      context.lineCap = "round";
      context.lineJoin = "round";
    }
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }
  function start(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const context = event.currentTarget.getContext("2d");
    const position = point(event);
    context?.beginPath();
    context?.moveTo(position.x, position.y);
    drawing.current = true;
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext("2d");
    const position = point(event);
    context?.lineTo(position.x, position.y);
    context?.stroke();
    setHasInk(true);
  }
  function stop() { drawing.current = false; }
  function clear() {
    const element = canvas.current;
    element?.getContext("2d")?.clearRect(0, 0, element.width, element.height);
    setHasInk(false);
  }

  return <div className="signature-backdrop" role="presentation">
    <div className="signature-dialog" role="dialog" aria-modal="true" aria-label={label}>
      <div className="signature-heading"><div><span className="eyebrow">SIGN ON SCREEN</span><h2>{label}</h2><p>Use your finger, pen or mouse. The saved signature has a transparent background.</p></div><button type="button" className="signature-close" onClick={onClose} aria-label="Close signature screen">×</button></div>
      <canvas ref={canvas} className="signature-canvas" aria-label="Signature drawing area" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} />
      <div className="signature-actions"><button type="button" className="button outline" onClick={clear}>Clear</button><button type="button" className="button dark" disabled={!hasInk} onClick={() => { const image = canvas.current?.toDataURL("image/png"); if (image) onSave(image); }}>Save signature</button></div>
    </div>
  </div>;
}
