import Link from 'next/link';
import { ShieldCheck, ArrowLeft } from 'lucide-react';

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen bg-slate-100 py-12 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Privacidad, Condiciones y Cookies</h1>
            <p className="text-xs text-slate-500">Uso interno — Control de Seguros Sociales</p>
          </div>
        </div>

        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <section className="space-y-1">
            <h2 className="font-bold text-slate-900">1. Finalidad de la plataforma</h2>
            <p>
              Esta aplicación es una herramienta interna de gestión laboral para el seguimiento mensual de liquidaciones de Seguros Sociales, convenios y empresas asignadas.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="font-bold text-slate-900">2. Política de cookies</h2>
            <p>
              Se utiliza únicamente la cookie técnica estrictamente necesaria <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">seguros_session</code> (<code className="font-mono text-xs">HttpOnly</code>, <code className="font-mono text-xs">SameSite=Lax</code>) para mantener la sesión autenticada. No se emplean cookies publicitarias ni analíticas de terceros.
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="font-bold text-slate-900">3. Auditoría y confidencialidad</h2>
            <p>
              Las acciones de acceso y modificación quedan registradas en el historial interno de auditoría por motivos de trazabilidad y seguridad. El acceso está restringido a personal autorizado.
            </p>
          </section>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-xs font-bold text-sky-600 hover:text-sky-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver al acceso
          </Link>
        </div>
      </div>
    </div>
  );
}
