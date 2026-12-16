import Link from "next/link";
import { Users, ClipboardList, ArrowRight } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";

export default function AdminDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Admin Dashboard
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          System administration, user management, and patient therapy &amp; assessment curation.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link href="/admin/users" className="group block">
          <Card className="h-full transition-colors hover:border-primary/40">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <Users className="w-5 h-5" />
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
              </div>
              <CardTitle className="text-lg mt-2">User Management Directory</CardTitle>
              <CardDescription>
                Audit patient records, verify clinician licenses, and manage account statuses.
              </CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        </Link>

        <Link href="/admin/therapy-assessments" className="group block">
          <Card className="h-full transition-colors hover:border-primary/40">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
              </div>
              <CardTitle className="text-lg mt-2">Therapy &amp; Assessments JSON Studio</CardTitle>
              <CardDescription>
                View expected JSON schemas and publish new Therapy Programs and Patient Assessments directly via JSON.
              </CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        </Link>
      </div>
    </div>
  );
}
