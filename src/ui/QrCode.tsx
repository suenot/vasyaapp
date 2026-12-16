import { createMemo } from 'solid-js';
import { encode } from 'uqr';

interface QrCodeProps {
  value: string;
  size?: number;
  /** Error correction level. */
  level?: 'L' | 'M' | 'Q' | 'H';
  /** Quiet zone in modules. */
  marginSize?: number;
  bgColor?: string;
  fgColor?: string;
  class?: string;
}

/** QR code as one SVG path (same markup shape as qrcode.react's QRCodeSVG). */
export function QrCode(props: QrCodeProps) {
  const qr = createMemo(() => {
    const { data, size } = encode(props.value, { ecc: props.level ?? 'L', border: props.marginSize ?? 0 });
    let d = '';
    for (let y = 0; y < size; y++) {
      const row = data[y];
      for (let x = 0; x < size; x++) {
        if (!row[x]) continue;
        // Merge runs of dark modules into one rectangle per run.
        let run = 1;
        while (x + run < size && row[x + run]) run++;
        d += `M${x} ${y}h${run}v1H${x}z`;
        x += run - 1;
      }
    }
    return { d, size };
  });

  return (
    <svg
      class={props.class}
      width={props.size ?? 128}
      height={props.size ?? 128}
      viewBox={`0 0 ${qr().size} ${qr().size}`}
      shape-rendering="crispEdges"
      role="img"
    >
      <path fill={props.bgColor ?? '#FFFFFF'} d={`M0,0 h${qr().size}v${qr().size}H0z`} />
      <path fill={props.fgColor ?? '#000000'} d={qr().d} />
    </svg>
  );
}
