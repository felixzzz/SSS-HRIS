import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};
export const contentType = 'image/png';

export default function AppleIcon() {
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
          color: '#ffffff',
          fontWeight: 800,
        }}
      >
        <div style={{ fontSize: 64, lineHeight: 1 }}>SSS</div>
        <div
          style={{
            fontSize: 18,
            fontWeight: 600,
            letterSpacing: 2,
            marginTop: 6,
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
