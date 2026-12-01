import { Header } from "@/components/Header";
import { TermsText } from "@/components/Legal";
export default function Terms() {
  return (
    <>
      <Header />
      <main id="main" className="page-shell legal">
        <TermsText />
      </main>
    </>
  );
}
