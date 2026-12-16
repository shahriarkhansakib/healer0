import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TherapyAssessmentJsonStudio } from "@/components/features/admin/therapy-assessment-json-studio";

export default function AdminTherapyAssessmentsPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin Overview
        </Link>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Therapy &amp; Assessments JSON Studio
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          Inspect the exact JSON structures and publish new Therapy Programs or Patient Assessments directly to the patient portal.
        </p>
      </div>

      <TherapyAssessmentJsonStudio />
    </div>
  );
}
