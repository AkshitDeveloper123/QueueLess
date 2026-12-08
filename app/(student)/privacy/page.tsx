export const metadata = { title: 'Privacy policy' };

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-[760px] px-4 py-14 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Legal placeholder</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">Privacy policy</h1>
      <p className="mt-5 text-sm leading-relaxed text-muted">This is a placeholder for the production privacy notice. It is not legal advice and must be reviewed before launch.</p>
      <div className="mt-8 space-y-6 text-[14px] leading-relaxed text-ink-soft">
        <section><h2 className="font-bold text-ink">Information the product is designed to use</h2><p className="mt-2">Account identity, order contents, chosen campus handoff point, delivery milestones, notifications and audit events. Optional contact details are used only where the student consents and only for an active delivery.</p></section>
        <section><h2 className="font-bold text-ink">Payment data</h2><p className="mt-2">QueueLess does not collect card details, UPI credentials or payment secrets in this release. Cash and UPI to a vendor are direct transactions and are recorded as separate payment records awaiting vendor verification.</p></section>
        <section><h2 className="font-bold text-ink">Access controls</h2><p className="mt-2">Production data access is governed by authentication, server-side authorization and row-level security. Students can inspect their own orders, vendors their own business data, riders their assignments and administrators their platform records.</p></section>
        <section><h2 className="font-bold text-ink">Location</h2><p className="mt-2">Live GPS tracking is not part of this release. A future implementation would require explicit permission, active-order-only sharing and automatic termination after handoff.</p></section>
      </div>
    </div>
  );
}
