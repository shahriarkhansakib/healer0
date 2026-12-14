"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchPatientRecords, updatePatientRisk } from "@/lib/api/doctor";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { toast } from "sonner";
import { Users, AlertTriangle, Activity, Search, ShieldAlert, FileText, CheckCircle2, ChevronRight } from "lucide-react";

export default function PatientRecordsPage() {
  const queryClient = useQueryClient();
  const [selectedRisk, setSelectedRisk] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [activePatient, setActivePatient] = useState<any | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["doctor-patients", selectedRisk],
    queryFn: () => fetchPatientRecords(selectedRisk === "all" ? undefined : selectedRisk),
  });

  const updateRiskMutation = useMutation({
    mutationFn: ({ id, riskLevel, notes }: { id: string; riskLevel: string; notes?: string }) =>
      updatePatientRisk(id, riskLevel, notes),
    onSuccess: () => {
      toast.success("Patient risk status updated");
      queryClient.invalidateQueries({ queryKey: ["doctor-patients"] });
      queryClient.invalidateQueries({ queryKey: ["doctor-overview"] });
      setActivePatient(null);
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to update risk level");
    },
  });

  const patients = data?.data || [];

  const filteredPatients = patients.filter((record: any) => {
    const patientName = (record.patientName || record.patient?.user?.name || "").toLowerCase();
    const condition = record.condition?.toLowerCase() || "";
    return patientName.includes(searchTerm.toLowerCase()) || condition.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Patient Records Directory</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Access complete medical records, condition history, and manage clinical risk levels.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search patients or condition..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-card border border-input text-foreground placeholder:text-muted-foreground rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
          </div>
        </div>
      </div>

      {/* Risk Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {["all", "Low", "Moderate", "High", "Critical"].map((risk) => (
          <button
            key={risk}
            onClick={() => setSelectedRisk(risk)}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
              selectedRisk === risk
                ? "bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-500/25 shadow-2xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            )}
          >
            {risk === "all" ? "All Patients" : `${risk} Risk`}
          </button>
        ))}
      </div>

      {/* Main Table */}
      {isLoading ? (
        <div className="p-12 text-center text-muted-foreground">Loading patient directory...</div>
      ) : filteredPatients.length === 0 ? (
        <div className="p-12 text-center bg-card border border-border rounded-xl">
          <Users className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-foreground font-medium">No patient records found</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-muted-foreground">
              <thead className="bg-muted/60 border-b border-border text-foreground/85 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Patient Name</th>
                  <th className="px-5 py-3">Condition</th>
                  <th className="px-5 py-3">Risk Level</th>
                  <th className="px-5 py-3">Sessions</th>
                  <th className="px-5 py-3">Last Record Date</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredPatients.map((record: any) => {
                  const patientName = record.patientName || record.patient?.user?.name || "Patient";
                  const patientEmail = record.patient?.user?.email || "";

                  return (
                    <tr key={record.id} className="hover:bg-muted/40 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-teal-500/12 border border-teal-500/25 flex items-center justify-center font-bold text-teal-700 dark:text-teal-300">
                            {patientName[0]}
                          </div>
                          <div>
                            <span className="font-semibold text-foreground block">{patientName}</span>
                            <span className="text-muted-foreground text-[11px]">{patientEmail}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 font-medium text-foreground/90">
                        {record.condition || "General Consultation"}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1",
                            record.riskLevel === "Low" && "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
                            record.riskLevel === "Moderate" && "bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25",
                            record.riskLevel === "High" && "bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25",
                            record.riskLevel === "Critical" && "bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/35 font-bold"
                          )}
                        >
                          {(record.riskLevel === "High" || record.riskLevel === "Critical") && (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {record.riskLevel}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-semibold text-foreground/85">
                        {record.previousSessions || 0}
                      </td>
                      <td className="px-5 py-4 text-muted-foreground">
                        {new Date(record.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => setActivePatient(record)}
                          className="px-3 py-1.5 bg-secondary hover:bg-teal-500/12 hover:text-teal-700 dark:hover:text-teal-300 text-secondary-foreground rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer"
                        >
                          View Details
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal / Detail Drawer for Patient Record */}
      {activePatient && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card text-card-foreground rounded-xl max-w-lg w-full p-6 shadow-xl border border-border space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between border-b border-border/60 pb-4">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  {activePatient.patient?.user?.name || "Patient Record"}
                </h2>
                <p className="text-xs text-muted-foreground">{activePatient.patient?.user?.email}</p>
              </div>
              <button
                onClick={() => setActivePatient(null)}
                className="text-muted-foreground hover:text-foreground font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs text-foreground/90">
              <div>
                <span className="font-semibold text-foreground block mb-1">Primary Condition:</span>
                <p className="p-2.5 bg-muted/60 rounded-lg border border-border/80">
                  {activePatient.condition || "None specified"}
                </p>
              </div>

              <div>
                <span className="font-semibold text-foreground block mb-1">Medical History:</span>
                <p className="p-2.5 bg-muted/60 rounded-lg border border-border/80 whitespace-pre-wrap">
                  {activePatient.medicalHistory || "No detailed history recorded."}
                </p>
              </div>

              <div className="pt-2 border-t border-border/60">
                <span className="font-semibold text-foreground block mb-2">Update Clinical Risk Level:</span>
                <div className="flex items-center gap-2">
                  {["Low", "Moderate", "High", "Critical"].map((risk) => (
                    <button
                      key={risk}
                      onClick={() =>
                        updateRiskMutation.mutate({ id: activePatient.id, riskLevel: risk })
                      }
                      disabled={updateRiskMutation.isPending}
                      className={cn(
                        "flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer",
                        activePatient.riskLevel === risk
                          ? "bg-teal-600 text-white border-teal-600 shadow-2xs"
                          : "bg-muted/60 text-foreground border-border hover:bg-muted"
                      )}
                    >
                      {risk}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-border/60 flex justify-end">
              <button
                onClick={() => setActivePatient(null)}
                className="px-4 py-2 bg-secondary hover:bg-muted text-secondary-foreground rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
