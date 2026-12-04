export const dynamic = "force-dynamic";
import { Header } from "@/components/Header";
import { SubmissionForm } from "@/components/SubmissionForm";
export const metadata = { title: "Submit your project · HOL0CRON" };
export default function SubmitPage() {
  const open = process.env.SUBMISSIONS_OPEN === "true";
  return (
    <>
      <Header />
      <main id="main" className="page-shell">
        <div className="page-intro">
          <p className="eyebrow gold">ARCHIVE ACCESS / {open ? "PROJECT SUBMISSION" : "SUBMISSIONS CLOSED"}</p>
          <h1>
            {open ? "Seal your build" : "Submissions are"}
            <br />
            {open ? "into the archive." : "not open."}
          </h1>
          <p>
            {open
              ? "One submission per team: your GitHub repository and a live address. You can update it until it is evaluated."
              : "The submission window is not open. Return when the organizers announce it."}
          </p>
        </div>
        {open && <SubmissionForm />}
      </main>
    </>
  );
}
