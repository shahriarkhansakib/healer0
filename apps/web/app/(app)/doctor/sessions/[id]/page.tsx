"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchAppointmentById } from "@/lib/api/doctor";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, User, Clock, FileText, Pill, Download, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

export default function SessionDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const { data: session, isLoading } = useQuery({
    queryKey: ["appointment", id],
    queryFn: () => fetchAppointmentById(id),
  });

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse p-4">
        <div className="h-8 w-48 bg-muted rounded" />
        <div className="h-48 bg-card border border-border rounded-xl" />
        <div className="h-48 bg-card border border-border rounded-xl" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="text-center py-20 text-muted-foreground">
        <p>Session not found.</p>
        <button onClick={() => router.back()} className="text-teal-600 dark:text-teal-400 mt-4 hover:underline">
          Go back
        </button>
      </div>
    );
  }

  const d = new Date(session.appointmentDate);
  const formattedDate = d.toLocaleDateString([], { weekday: 'long', month: "long", day: "numeric", year: "numeric" });
  const formattedTime = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const handleDownload = () => {
    // In a real app, this would fetch a PDF from the server or use a library like jsPDF.
    // For now, triggering a browser print dialog is a quick way to save as PDF.
    window.print();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div className="flex items-center gap-4 print:hidden">
        <button
          onClick={() => router.push("/doctor/sessions")}
          className="p-2 -ml-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Session Details</h1>
          <p className="text-sm text-muted-foreground">Review clinical notes and prescriptions for this session.</p>
        </div>
      </div>

      {/* Patient & Session Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <User className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <h2 className="text-lg font-semibold text-foreground">Patient Details</h2>
          </div>
          <div className="space-y-3 text-sm">
            <div>
              <span className="text-muted-foreground block mb-1">Name</span>
              <p className="font-medium text-foreground">{session.patientName}</p>
            </div>
            <div>
              <span className="text-muted-foreground block mb-1">Primary Complaint / Reason</span>
              <p className="font-medium text-foreground">{session.reason || session.consultationReason || "Not specified"}</p>
            </div>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <Clock className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-lg font-semibold text-foreground">Session Information</h2>
          </div>
          <div className="space-y-3 text-sm">
            <div>
              <span className="text-muted-foreground block mb-1">Date & Time</span>
              <p className="font-medium text-foreground">{formattedDate} at {formattedTime}</p>
            </div>
            <div className="flex gap-8">
              <div>
                <span className="text-muted-foreground block mb-1">Type</span>
                <p className="font-medium text-foreground">{session.consultationType}</p>
              </div>
              <div>
                <span className="text-muted-foreground block mb-1">Status</span>
                <span
                  className={cn(
                    "text-xs px-2.5 py-1 rounded-full border font-medium capitalize",
                    session.status === "scheduled" && "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25",
                    session.status === "in-progress" && "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
                    session.status === "completed" && "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
                    session.status === "canceled" && "bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/25"
                  )}
                >
                  {session.status.replace("-", " ")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clinical Notes */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
        <div className="flex items-center gap-3 mb-6">
          <FileText className="w-5 h-5 text-sky-600 dark:text-sky-400" />
          <h2 className="text-lg font-semibold text-foreground">Clinical Notes</h2>
        </div>
        
        {session.sessionNotes && session.sessionNotes.length > 0 ? (
          <div className="space-y-6">
            {session.sessionNotes.map((note: any, idx: number) => (
              <div key={note.id} className={cn("space-y-4", idx > 0 && "pt-6 border-t border-border/60")}>
                {note.diagnosis && (
                  <div>
                    <h3 className="text-sm font-semibold text-foreground mb-1.5">Diagnosis</h3>
                    <p className="text-sm text-foreground/90 p-3 bg-muted/60 rounded-lg">{note.diagnosis}</p>
                  </div>
                )}
                <div>
                  <h3 className="text-sm font-semibold text-foreground mb-1.5">Session Summary</h3>
                  <p className="text-sm text-foreground/90 p-3 bg-muted/60 rounded-lg whitespace-pre-wrap">{note.sessionSummary}</p>
                </div>
                {note.treatmentPlan && (
                  <div>
                    <h3 className="text-sm font-semibold text-foreground mb-1.5">Treatment Plan</h3>
                    <p className="text-sm text-foreground/90 p-3 bg-muted/60 rounded-lg whitespace-pre-wrap">{note.treatmentPlan}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground italic">No clinical notes recorded for this session.</p>
        )}
      </div>

      {/* Prescriptions */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Pill className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-lg font-semibold text-foreground">Prescriptions</h2>
          </div>
        </div>
        
        {session.prescriptions && session.prescriptions.length > 0 ? (
          <div className="space-y-4">
            {session.prescriptions.map((rx: any) => (
              <div key={rx.id} className="border border-border rounded-lg overflow-hidden">
                <div className="bg-muted/60 px-4 py-3 border-b border-border">
                  <h3 className="font-semibold text-foreground">{rx.title}</h3>
                </div>
                <div className="p-4">
                  <table className="w-full text-sm text-left text-muted-foreground">
                    <thead className="text-xs text-muted-foreground uppercase bg-card">
                      <tr>
                        <th className="pb-2 font-medium">Medication</th>
                        <th className="pb-2 font-medium">Dosage</th>
                        <th className="pb-2 font-medium">Frequency</th>
                        <th className="pb-2 font-medium">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {rx.medications.map((med: any, i: number) => (
                        <tr key={i}>
                          <td className="py-3 font-medium text-foreground">{med.medicationName}</td>
                          <td className="py-3">{med.dosage}</td>
                          <td className="py-3">{med.frequency}</td>
                          <td className="py-3">{med.duration}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {rx.notes && (
                    <div className="mt-4 p-3 bg-amber-500/10 rounded-md text-sm border border-amber-500/20">
                      <span className="font-medium text-amber-700 dark:text-amber-300 block mb-1">Psychologist&apos;s Instructions:</span>
                      <span className="text-amber-700/90 dark:text-amber-200/90">{rx.notes}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground italic">No prescriptions issued for this session.</p>
        )}
      </div>

      {/* Actions */}
      {session.prescriptions && session.prescriptions.length > 0 && (
        <div className="flex justify-end pt-4 print:hidden">
          <button
            onClick={handleDownload}
            className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-6 py-2.5 rounded-xl font-medium transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            Download Prescription (PDF)
          </button>
        </div>
      )}
    </div>
  );
}
