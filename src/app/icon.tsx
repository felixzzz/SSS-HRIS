import { ImageResponse } from 'next/og';

export const size = {
  width: 512,
  height: 512,
};
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%)',
          borderRadius: 96,
          color: '#ffffff',
          fontWeight: 800,
          letterSpacing: -4,
        }}
      >
        <div style={{ fontSize: 168, lineHeight: 1 }}>SSS</div>
        <div
          style={{
            fontSize: 44,
            fontWeight: 600,
            letterSpacing: 6,
            marginTop: 12,
            opacity: 0.9,
          }}
        >
          HRIS
        </div>
      </div>
    ),
    { ...size }
  );
}
