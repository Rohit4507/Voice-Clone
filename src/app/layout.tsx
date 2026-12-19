import "@fontsource-variable/inter";
import "./globals.css";
export const metadata = {
  title: "Voxora | Voice cloning",
  description:
    "Create a voice clone from a recording and preview it in your browser.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
