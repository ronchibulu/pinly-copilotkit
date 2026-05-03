import "./globals.css";
import "@copilotkit/react-ui/styles.css";
import "maplibre-gl/dist/maplibre-gl.css";

export const metadata = { title: "Pinly — Map-aware AI" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
