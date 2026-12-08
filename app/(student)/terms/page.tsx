export const metadata = { title: 'Terms of service' };

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-[760px] px-4 py-14 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Legal placeholder</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">Terms of service</h1>
      <p className="mt-5 text-sm leading-relaxed text-muted">This is a placeholder for production terms. It must be reviewed and localised before any public launch.</p>
      <div className="mt-8 space-y-6 text-[14px] leading-relaxed text-ink-soft">
        <section><h2 className="font-bold text-ink">Demonstration data</h2><p className="mt-2">Vendor names, menus, prices, hours, riders and orders shown in demonstration mode are illustrative. They do not represent real businesses, partnerships, operating hours or delivery promises.</p></section>
        <section><h2 className="font-bold text-ink">Orders and handoff</h2><p className="mt-2">A checkout contains products from one vendor. Delivery happens only at approved campus handoff points configured by the platform. QueueLess does not authorise anyone to bypass hostel access rules.</p></section>
        <section><h2 className="font-bold text-ink">Estimates</h2><p className="mt-2">Arrival windows are estimates derived from configured preparation, queue and campus travel inputs. They are not guarantees.</p></section>
        <section><h2 className="font-bold text-ink">Payments</h2><p className="mt-2">Cash and UPI at handoff are settled directly between the customer and the vendor. QueueLess does not process those funds or simulate settlement.</p></section>
      </div>
    </div>
  );
}
