import Link from 'next/link';
import { HeartPulse, Stethoscope, FlaskConical, ArrowUpRight, ShieldAlert } from 'lucide-react';
import { PsychologistVerificationsPanel } from '@/components/features/super-admin/psychologist-verifications-panel';

const DEMO_DASHBOARDS = [
  {
    href: '/patient',
    title: 'Patient Dashboard (Demo)',
    description: 'Test self-care, AI counseling (with engine switcher), mood tracking, journal, and assessments.',
    icon: HeartPulse,
    accentClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  },
  {
    href: '/doctor',
    title: 'Psychologist Dashboard (Demo)',
    description: 'Preview clinical UI without verification lock or real patient–psychologist links.',
    icon: Stethoscope,
    accentClass: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20',
  },
  {
    href: '/researcher',
    title: 'Researcher Dashboard (Demo)',
    description: 'Preview research analytics, study workflows, and de-identified console views.',
    icon: FlaskConical,
    accentClass: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400 border-fuchsia-500/20',
  },
];

export default function SuperAdminDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Super Admin Dashboard</h1>
        <p className="text-muted-foreground">Full system access, administrator management, and psychologist verification.</p>
      </div>

      {/* Dashboard Testing (Demo Mode) */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Dashboard Testing (Demo Mode)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Preview role dashboards in an isolated demo sandbox — not connected to real patient–psychologist relations.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DEMO_DASHBOARDS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-xl border border-border bg-background/60 hover:bg-muted/50 p-4 transition-all flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className={`p-2.5 rounded-lg border ${item.accentClass}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{item.description}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <PsychologistVerificationsPanel />
    </div>
  );
}
