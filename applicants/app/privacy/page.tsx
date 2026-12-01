import { Header } from "@/components/Header";
import { PrivacyText } from "@/components/Legal";
export default function Privacy() {
  return (
    <>
      <Header />
      <main id="main" className="page-shell legal">
        <PrivacyText />
      </main>
    </>
  );
}
