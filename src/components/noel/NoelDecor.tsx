/** Christmas trimmings for the everyday pages. Hidden by CSS unless <html data-noel> is set. */

/** Little Santa hat on the corner of the class logo. */
export function SantaHat({ size }: { size: number }) {
  const w = Math.round(size * 0.92);
  return (
    <svg
      viewBox="0 0 64 52"
      width={w}
      className="pointer-events-none absolute hidden noel:block"
      style={{ right: -w * 0.42, top: -w * 0.46, rotate: "14deg" }}
      aria-hidden="true"
    >
      <path d="M8 38C12 16 26 3 40 5c10 2 16 11 17 24-6-7-9-8-12-7 4 5 6 10 6 16Z" fill="#e0313a" />
      <path d="M29 9c6 4 11 13 13 29h9c0-6-2-11-6-16 3-1 6 0 12 7C56 16 50 7 40 5c-4 0-8 1-11 4Z" fill="#b81f2b" />
      <rect x="3" y="35" width="52" height="13" rx="6.5" fill="#ffffff" stroke="#d5e2f6" strokeWidth="1.5" />
      <circle cx="57" cy="31" r="6" fill="#ffffff" stroke="#d5e2f6" strokeWidth="1.5" />
    </svg>
  );
}

/** Fairy lights hanging from the top bar. */
export function NoelGarland() {
  return (
    <div className="noel-garland hidden noel:block" aria-hidden="true">
      <i />
      <i />
    </div>
  );
}

const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37.7 + 4) % 100,
  size: 7 + ((i * 5) % 11),
  fall: 15 + ((i * 7) % 13),
  delay: -((i * 11.3) % 28),
  sway: 20 + ((i * 13) % 40),
}));

/** Slow snow behind the cards; `bright` for dark backgrounds. */
export function NoelSnow({ bright = false }: { bright?: boolean }) {
  return (
    <div className={`noel-snow hidden noel:block ${bright ? "z-0 text-white" : "-z-10 text-[#9fc0f0]"}`} aria-hidden="true">
      {FLAKES.map((f, i) => (
        <svg
          key={i}
          viewBox="-12 -12 24 24"
          width={f.size}
          height={f.size}
          style={
            {
              left: `${f.left}%`,
              animationDuration: `${f.fall}s`,
              animationDelay: `${f.delay}s`,
              "--sway": `${f.sway}px`,
            } as React.CSSProperties
          }
        >
          {i % 3 ? (
            <circle r="7" fill="currentColor" />
          ) : (
            <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {[0, 60, 120].map((a) => (
                <path key={a} transform={`rotate(${a})`} d="M0-10V10M-3-8 0-5 3-8M-3 8 0 5 3 8" fill="none" />
              ))}
            </g>
          )}
        </svg>
      ))}
    </div>
  );
}

function Fir({ x, y, s, c }: { x: number; y: number; s: number; c: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-3-6h6V4h-6Z" fill="#7d6a80" />
      <path d="M0-70 13-48H7l13 20h-7L26-5H-26l13-23h-7l13-20h-6Z" fill={c} />
      <path d="M0-70 13-48q-6 5-9 0-4 6-8 0-4 5-9 0Z" fill="#fff" />
    </g>
  );
}

/** Snowy hills closing the bottom of the page. */
export function NoelFooter() {
  return (
    <div className="pointer-events-none hidden h-24 overflow-hidden noel:block sm:h-32" aria-hidden="true">
      <svg viewBox="0 0 1440 130" preserveAspectRatio="xMidYMax slice" className="block h-full w-full">
        <path d="M0 78Q220 34 470 70T980 60q260-34 460 14v56H0Z" fill="#dce9fc" />
        <Fir x={118} y={74} s={0.72} c="#8fb8c9" />
        <Fir x={420} y={76} s={0.6} c="#9cc2cf" />
        <Fir x={560} y={82} s={0.95} c="#5f9a94" />
        <Fir x={612} y={88} s={0.7} c="#74aaa2" />
        <Fir x={880} y={82} s={0.8} c="#74aaa2" />
        <Fir x={1040} y={70} s={0.6} c="#9cc2cf" />
        <Fir x={1290} y={76} s={0.9} c="#5f9a94" />
        <Fir x={1344} y={82} s={0.66} c="#74aaa2" />
        <g>
          <path d="M756 66h44v30h-44Z" fill="#f3dcc0" />
          <path d="M748 68l30-26 30 26q-6 5-11 0-6 6-12 0-6 5-12 0-7 6-13 0-6 4-12 0Z" fill="#fff" stroke="#c4d8f5" />
          <path d="M764 76h9v10h-9Zm19 0h9v10h-9Z" fill="#ffc94d" />
        </g>
        <path d="M0 104q300-40 640-10t800-6v42H0Z" fill="#eef5ff" />
        <path d="M0 118q420-26 800-8t640-8v28H0Z" fill="#ffffff" />
      </svg>
    </div>
  );
}
