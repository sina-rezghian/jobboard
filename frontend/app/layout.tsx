import "@fontsource-variable/inter";
import "./style.css";
export const metadata = {
  title: "JobBoard — Find jobs",
  description: "Explore open roles, save vacancies and apply across the UK.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
