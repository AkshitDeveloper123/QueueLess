import { Mail, MessageSquareWarning } from 'lucide-react';

export const metadata = { title: 'Contact & support' };

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-[800px] px-4 py-14 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Support</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Contact & support</h1>
      <p className="mt-5 text-sm leading-relaxed text-muted">
        For a delivery problem, open a report from the order tracking page so the operations team has the order context. For general questions, use the placeholder address below.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-5"><Mail size={19} className="text-tomato" /><h2 className="mt-4 text-sm font-bold">Email (placeholder)</h2><p className="mt-2 text-[13px] text-muted">support@queueless.example</p></div>
        <div className="rounded-2xl border border-line bg-surface p-5"><MessageSquareWarning size={19} className="text-tomato" /><h2 className="mt-4 text-sm font-bold">Order-specific issue</h2><p className="mt-2 text-[13px] text-muted">Orders → select order → Report a problem</p></div>
      </div>
      <p className="mt-8 text-[12px] leading-relaxed text-muted">No support inbox is connected in demonstration mode. Reports are recorded in the isolated demo state for walkthroughs.</p>
    </div>
  );
}
