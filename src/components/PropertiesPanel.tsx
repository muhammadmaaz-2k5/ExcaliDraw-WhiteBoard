import { useCallback } from "react";
import type {
  AppState,
  DrawElement,
  FillStyle,
  FontFamily,
  FontSize,
  Roughness,
  StrokeColor,
  StrokeStyle,
  StrokeWidth,
} from "../draw/types";
import { STROKE_COLORS, FILL_COLORS, BACKGROUND_COLORS } from "../draw/types";

function Swatch({
  color,
  active,
  onClick,
  transparent,
}: {
  color: string;
  active: boolean;
  onClick: () => void;
  transparent?: boolean;
}) {
  return (
    <button
      className={`h-7 w-7 rounded-md border transition-all ${
        active ? "ring-2 ring-indigo-500 ring-offset-1" : "border-gray-200 hover:scale-110"
      }`}
      style={{
        background: transparent
          ? "repeating-conic-gradient(#d1d5db 0% 25%, #fff 0% 50%) 50% / 8px 8px"
          : color,
      }}
      onClick={onClick}
      aria-label={color}
    />
  );
}

export function PropertiesPanel({
  appState,
  setAppState,
  elements,
  onUpdate,
}: {
  appState: AppState;
  setAppState: React.Dispatch<React.SetStateAction<AppState>>;
  elements: DrawElement[];
  onUpdate: (patch: Partial<DrawElement>) => void;
}) {
  const hasText = elements.some((e) => e.type === "text");
  const single = elements.length === 1 ? elements[0] : null;

  const update = useCallback(
    (patch: Partial<DrawElement> & Partial<AppState>) => {
      const { ...rest } = patch;
      onUpdate(rest as Partial<DrawElement>);
      setAppState((s) => ({ ...s, ...rest } as AppState));
    },
    [onUpdate, setAppState],
  );

  return (
    <div className="absolute left-3 top-20 z-30 w-60 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl border border-gray-200 bg-white/95 p-3 shadow-lg backdrop-blur">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Properties
        </span>
        <span className="text-xs text-gray-400">{elements.length} selected</span>
      </div>

      {/* Stroke */}
      <Section title="Stroke">
        <div className="flex flex-wrap gap-1.5">
          {STROKE_COLORS.map((c) => (
            <Swatch
              key={c}
              color={c}
              active={appState.strokeColor === c}
              onClick={() => update({ strokeColor: c as StrokeColor })}
            />
          ))}
          <label className="relative h-7 w-7 cursor-pointer rounded-md border border-gray-200">
            <input
              type="color"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              value={appState.strokeColor}
              onChange={(e) => update({ strokeColor: e.target.value })}
            />
            <div
              className="h-full w-full rounded-md"
              style={{ background: appState.strokeColor }}
            />
          </label>
        </div>
        <div className="mt-2 flex gap-1">
          {([1, 2, 4] as StrokeWidth[]).map((w) => (
            <button
              key={w}
              className={`flex-1 rounded-md border px-2 py-1 text-xs ${
                appState.strokeWidth === w
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
              onClick={() => update({ strokeWidth: w })}
            >
              <div className="flex items-center justify-center gap-1">
                <span
                  className="block rounded-full bg-current"
                  style={{ width: w * 2, height: w * 2 }}
                />
              </div>
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-1">
          {(["solid", "dashed", "dotted"] as StrokeStyle[]).map((s) => (
            <button
              key={s}
              className={`flex-1 rounded-md border px-2 py-1 text-xs capitalize ${
                appState.strokeStyle === s
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
              onClick={() => update({ strokeStyle: s })}
            >
              {s}
            </button>
          ))}
        </div>
      </Section>

      {/* Background / Fill */}
      <Section title="Background">
        <div className="flex flex-wrap gap-1.5">
          {FILL_COLORS.map((c) => (
            <Swatch
              key={c}
              color={c}
              transparent={c === "transparent"}
              active={appState.fillColor === c}
              onClick={() => update({ fillColor: c })}
            />
          ))}
          <label className="relative h-7 w-7 cursor-pointer rounded-md border border-gray-200">
            <input
              type="color"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              value={appState.fillColor === "transparent" ? "#ffffff" : appState.fillColor}
              onChange={(e) => update({ fillColor: e.target.value })}
            />
            <div
              className="h-full w-full rounded-md"
              style={{
                background:
                  appState.fillColor === "transparent"
                    ? "repeating-conic-gradient(#d1d5db 0% 25%, #fff 0% 50%) 50% / 8px 8px"
                    : appState.fillColor,
              }}
            />
          </label>
        </div>
        <div className="mt-2 flex gap-1">
          {(["none", "hachure", "cross-hatch", "solid"] as FillStyle[]).map((s) => (
            <button
              key={s}
              className={`flex-1 rounded-md border px-1 py-1 text-[10px] capitalize ${
                appState.fillStyle === s
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
              onClick={() => update({ fillStyle: s })}
            >
              {s === "cross-hatch" ? "cross" : s}
            </button>
          ))}
        </div>
      </Section>

      {/* Fill / Sloppiness */}
      <Section title="Edges">
        <div className="flex gap-1">
          {([0, 1, 2] as Roughness[]).map((r) => (
            <button
              key={r}
              className={`flex-1 rounded-md border px-2 py-1 text-xs ${
                appState.roughness === r
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
              onClick={() => update({ roughness: r })}
            >
              {r === 0 ? "Sharp" : r === 1 ? "Rough" : "Very rough"}
            </button>
          ))}
        </div>
      </Section>

      {/* Opacity */}
      <Section title="Opacity">
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={10}
            max={100}
            value={appState.opacity}
            onChange={(e) => update({ opacity: Number(e.target.value) })}
            className="flex-1 accent-indigo-600"
          />
          <span className="w-10 text-right text-xs text-gray-600">{appState.opacity}%</span>
        </div>
      </Section>

      {/* Text */}
      {hasText && (
        <Section title="Font">
          <div className="flex gap-1">
            {([16, 20, 28, 36] as FontSize[]).map((s) => (
              <button
                key={s}
                className={`flex-1 rounded-md border py-1 text-xs ${
                  appState.fontSize === s
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
                onClick={() => update({ fontSize: s })}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-1">
            {(
              [
                { v: "hand", label: "Hand" },
                { v: "mono", label: "Mono" },
                { v: "sans", label: "Sans" },
              ] as { v: FontFamily; label: string }[]
            ).map((f) => (
              <button
                key={f.v}
                className={`flex-1 rounded-md border px-1 py-1 text-xs ${
                  appState.fontFamily === f.v
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
                onClick={() => update({ fontFamily: f.v })}
              >
                {f.label}
              </button>
            ))}
          </div>
        </Section>
      )}

      {/* Canvas background */}
      <Section title="Canvas">
        <div className="flex flex-wrap gap-1.5">
          {BACKGROUND_COLORS.map((c) => (
            <Swatch
              key={c}
              color={c}
              transparent={c === "transparent"}
              active={appState.backgroundColor === c}
              onClick={() => setAppState((s) => ({ ...s, backgroundColor: c }))}
            />
          ))}
        </div>
      </Section>

      {single && single.angle !== 0 && (
        <Section title="Angle">
          <div className="text-xs text-gray-600">{Math.round(single.angle)}°</div>
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-3 border-b border-gray-100 pb-3 last:border-0 last:pb-0">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
        {title}
      </div>
      {children}
    </div>
  );
}
